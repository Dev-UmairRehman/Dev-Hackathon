import { Type } from "@google/genai";
import * as cheerio from "cheerio";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { Opportunity, UserProfile } from "@/lib/types";

const DISCOVERY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    opportunities: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          organization: { type: Type.STRING },
          type: { type: Type.STRING },
          location: { type: Type.STRING },
          workMode: { type: Type.STRING },
          compensationOrFunding: { type: Type.STRING },
          deadline: { type: Type.STRING },
          url: { type: Type.STRING },
          domain: { type: Type.STRING },
          description: { type: Type.STRING },
          matchScore: { type: Type.INTEGER },
          matchSummary: { type: Type.STRING },
          recommendation: { type: Type.STRING },
          requiredDocuments: { type: Type.ARRAY, items: { type: Type.STRING } },
          detectedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          capabilityMode: { type: Type.STRING },
          capabilityNote: { type: Type.STRING },
        },
        required: [
          "title",
          "organization",
          "type",
          "location",
          "workMode",
          "compensationOrFunding",
          "deadline",
          "url",
          "domain",
          "description",
          "matchScore",
          "matchSummary",
          "recommendation",
          "requiredDocuments",
          "detectedQuestions",
          "capabilityMode",
          "capabilityNote",
        ],
      },
    },
  },
  required: ["opportunities"],
};

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  category: string;
  job_type: string;
  publication_date: string;
  candidate_required_location: string;
  salary: string;
  description: string;
}

async function fetchLiveRemoteJobs(queryHint: string): Promise<
  Array<{
    title: string;
    organization: string;
    location: string;
    salary: string;
    url: string;
    summary: string;
  }>
> {
  try {
    const searchTerm = /ai|automation|llm|python|next|react|full.?stack/i.test(queryHint)
      ? "software"
      : "AI";
    const res = await fetch(
      `https://remotive.com/api/remote-jobs?category=software-dev&search=${encodeURIComponent(searchTerm)}&limit=12`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { jobs?: RemotiveJob[] };
    const jobs = data.jobs || [];

    // Prioritize Worldwide / EMEA / APAC / Pakistan-friendly remote jobs
    const sorted = [...jobs].sort((a, b) => {
      const aGlobal = /worldwide|anywhere|emea|apac|pakistan|remote/i.test(
        a.candidate_required_location || ""
      )
        ? 1
        : 0;
      const bGlobal = /worldwide|anywhere|emea|apac|pakistan|remote/i.test(
        b.candidate_required_location || ""
      )
        ? 1
        : 0;
      return bGlobal - aGlobal;
    });

    return sorted.slice(0, 5).map((j) => {
      const $ = cheerio.load(j.description || "");
      const cleanText = $.text().replace(/\s+/g, " ").trim().slice(0, 650);
      return {
        title: j.title,
        organization: j.company_name,
        location: j.candidate_required_location || "Remote",
        salary: j.salary || "Not disclosed (Remote)",
        url: j.url,
        summary: cleanText,
      };
    });
  } catch {
    return [];
  }
}

export async function runOpportunityDiscoveryAgent(
  profile: UserProfile,
  missionPrompt: string,
  requestedCount = 4
): Promise<{
  opportunities: Opportunity[];
  liveSourceCount: number;
  mode: "gemini" | "fallback";
  modelUsed: string;
}> {
  const now = new Date().toISOString();
  const liveJobs = await fetchLiveRemoteJobs(
    missionPrompt || profile.preferences.domains.join(" ")
  );

  if (!isGeminiConfigured()) {
    const fallbackList: Opportunity[] = [
      ...(liveJobs.slice(0, 2).map((j, idx) => ({
        id: `opp_live_${Date.now()}_${idx}`,
        title: j.title,
        organization: j.organization,
        type: "job" as const,
        location: j.location,
        workMode: "remote" as const,
        compensationOrFunding: j.salary,
        deadline: "Rolling",
        url: j.url,
        domain: "remotive.com",
        description: j.summary,
        matchScore: 82,
        matchSummary: "Live remote posting fetched from Remotive API.",
        recommendation: "apply_now" as const,
        requirements: [],
        requiredDocuments: ["Resume / CV"],
        detectedQuestions: ["Full Name", "Email", "Why are you a strong fit?"],
        capabilityMode: "human_assisted" as const,
        capabilityNote: "Live external listing — use ApplyOS Chrome Extension on target form.",
        createdAt: now,
      }))),
      {
        id: `opp_disc_${Date.now()}_demo1`,
        title: "AI Workflow & Agent Developer (Remote)",
        organization: "Kinetix Cloud",
        type: "job",
        location: "Remote (Pakistan / Global)",
        workMode: "remote",
        compensationOrFunding: `$${Math.max(1500, profile.preferences.minimumSalaryUsd)} - $2,800 / mo`,
        deadline: "2026-12-28",
        url: "/demo-portals/tech-job",
        domain: "demo-portal.applyos.local",
        description:
          "Build Gemini-powered workflow automations, REST APIs, and Next.js control panels for global SaaS teams.",
        matchScore: 88,
        matchSummary: "High skill alignment with your Gemini, Next.js, and Python automation stack.",
        recommendation: "apply_now",
        requirements: [],
        requiredDocuments: ["Resume / CV"],
        detectedQuestions: ["Full Name", "Email", "Describe a production AI agent you shipped."],
        capabilityMode: "autofill_supported",
        capabilityNote: "Interactive Demo ATS Portal — full Chrome Extension autofill supported.",
        createdAt: now,
      },
    ];
    return {
      opportunities: fallbackList,
      liveSourceCount: liveJobs.length,
      mode: "fallback",
      modelUsed: "offline-curated",
    };
  }

  const { data, modelUsed } = await generateStructuredJson<{
    opportunities: Array<Omit<Opportunity, "id" | "requirements" | "createdAt">>;
  }>({
    systemInstruction: `You are the ApplyOS Opportunity Discovery Agent.
Given the candidate's verified profile, daily mission prompt, and LIVE remote job feeds fetched right now from Remotive, curate ${requestedCount} high-relevance opportunities.
RULES:
1. Include at least 2 of the LIVE Remotive jobs below using their EXACT real \`url\`, \`title\`, and \`organization\` (setting \`domain: "remotive.com"\`).
2. Also include 1-2 opportunities tailored to Pakistan / interactive testing: e.g. Erasmus+/HEC Scholarship ("/demo-portals/erasmus-scholarship") or Pakistan Innovation Fellowship ("/demo-portals/grant-fellowship") or Remote AI Engineer ("/demo-portals/tech-job").
3. Score \`matchScore\` honestly (0-100) based strictly on the verified profile and location compatibility (e.g. if a live job says USA-only and candidate is in Pakistan, lower the score and note the location restriction!).`,
    contents: `Candidate Profile:
${JSON.stringify({
  personal: profile.personal,
  education: profile.education,
  experience: profile.experience,
  skills: profile.skills,
  preferences: profile.preferences,
})}

Daily Mission Instruction:
"${missionPrompt || `Find ${profile.preferences.dailyTargetCount} opportunities in ${profile.preferences.domains.join(", ")} with minimum $${profile.preferences.minimumSalaryUsd}/mo or full scholarship funding.`}"

LIVE Jobs Fetched from Remotive Public API Today:
${JSON.stringify(liveJobs)}`,
    responseJsonSchema: DISCOVERY_SCHEMA,
    temperature: 0.25,
  });

  const opportunities: Opportunity[] = (data.opportunities || []).map((opp, idx) => ({
    ...opp,
    id: `opp_${Date.now()}_${idx}`,
    type: (["job", "scholarship", "internship", "grant", "fellowship", "admission"].includes(opp.type)
      ? opp.type
      : "job") as Opportunity["type"],
    workMode: (["remote", "hybrid", "onsite"].includes(opp.workMode)
      ? opp.workMode
      : "remote") as Opportunity["workMode"],
    recommendation: (["apply_now", "verify_gaps", "low_fit"].includes(opp.recommendation)
      ? opp.recommendation
      : opp.matchScore >= 80
        ? "apply_now"
        : "verify_gaps") as Opportunity["recommendation"],
    capabilityMode: (["autofill_supported", "human_assisted", "copilot_only"].includes(
      opp.capabilityMode
    )
      ? opp.capabilityMode
      : "human_assisted") as Opportunity["capabilityMode"],
    requirements: [],
    createdAt: now,
  }));

  return {
    opportunities,
    liveSourceCount: liveJobs.length,
    mode: "gemini",
    modelUsed,
  };
}
