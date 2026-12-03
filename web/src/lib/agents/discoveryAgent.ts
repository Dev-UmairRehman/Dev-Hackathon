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

interface LiveListing {
  title: string;
  organization: string;
  location: string;
  workMode: "remote" | "hybrid" | "onsite";
  salary: string;
  url: string;
  domain: string;
  summary: string;
}

async function fetchRemotiveJobs(queryHint: string): Promise<LiveListing[]> {
  try {
    const searchTerm = queryHint.trim().split(/\s+/).slice(0, 2).join(" ") || "software";
    const res = await fetch(
      `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(searchTerm)}&limit=12`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      jobs?: Array<{
        url: string;
        title: string;
        company_name: string;
        candidate_required_location: string;
        salary: string;
        description: string;
      }>;
    };
    return (data.jobs || []).slice(0, 6).map((j) => {
      const $ = cheerio.load(j.description || "");
      return {
        title: j.title,
        organization: j.company_name,
        location: j.candidate_required_location || "Remote",
        workMode: "remote",
        salary: j.salary || "Not specified",
        url: j.url,
        domain: "remotive.com",
        summary: $.text().replace(/\s+/g, " ").trim().slice(0, 600),
      };
    });
  } catch {
    return [];
  }
}

async function fetchArbeitnowJobs(queryHint: string): Promise<LiveListing[]> {
  try {
    const res = await fetch("https://www.arbeitnow.com/api/job-board-api", {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      data?: Array<{
        url: string;
        title: string;
        company_name: string;
        location: string;
        remote: boolean;
        description: string;
      }>;
    };
    const terms = queryHint
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2);
    const jobs = data.data || [];
    const filtered = jobs.filter((j) => {
      if (terms.length === 0) return true;
      const hay = `${j.title} ${j.description}`.toLowerCase();
      return terms.some((t) => hay.includes(t));
    });
    const pool = filtered.length > 0 ? filtered : jobs;
    return pool.slice(0, 6).map((j) => {
      const $ = cheerio.load(j.description || "");
      return {
        title: j.title,
        organization: j.company_name,
        location: j.location || (j.remote ? "Remote" : "On-site"),
        workMode: j.remote ? "remote" : "onsite",
        salary: "Listed on posting",
        url: j.url,
        domain: "arbeitnow.com",
        summary: $.text().replace(/\s+/g, " ").trim().slice(0, 600),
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
  const queryHint =
    missionPrompt || profile.preferences.domains.join(" ") || profile.skills.slice(0, 3).join(" ");

  const [remotive, arbeitnow] = await Promise.all([
    fetchRemotiveJobs(queryHint),
    fetchArbeitnowJobs(queryHint),
  ]);
  const liveListings = [...remotive, ...arbeitnow];

  if (liveListings.length === 0) {
    return {
      opportunities: [],
      liveSourceCount: 0,
      mode: "fallback",
      modelUsed: "none",
    };
  }

  if (!isGeminiConfigured()) {
    const mapped: Opportunity[] = liveListings.slice(0, requestedCount).map((j, idx) => ({
      id: `opp_live_${Date.now()}_${idx}`,
      title: j.title,
      organization: j.organization,
      type: "job",
      location: j.location,
      workMode: j.workMode,
      compensationOrFunding: j.salary,
      deadline: "Rolling",
      url: j.url,
      domain: j.domain,
      description: j.summary,
      matchScore: 70,
      matchSummary: "Live listing fetched from public job feed.",
      recommendation: "verify_gaps",
      requirements: [],
      requiredDocuments: ["CV / Resume"],
      detectedQuestions: ["Full Name", "Email", "Why are you a strong fit?"],
      capabilityMode: "human_assisted",
      capabilityNote: "External portal — use ApplyOS Chrome Extension on target page.",
      createdAt: now,
    }));
    return {
      opportunities: mapped,
      liveSourceCount: liveListings.length,
      mode: "fallback",
      modelUsed: "offline-matcher",
    };
  }

  const { data, modelUsed } = await generateStructuredJson<{
    opportunities: Array<Omit<Opportunity, "id" | "requirements" | "createdAt">>;
  }>({
    systemInstruction: `Select and rank up to ${requestedCount} REAL listings from \`liveListings\` that best match the candidate's profile and mission.
RULES:
1. ONLY use listings provided in \`liveListings\`, preserving their EXACT \`url\`, \`title\`, \`organization\`, and \`domain\`. Do NOT invent any job or URL.
2. Score \`matchScore\` (0-100) honestly against the candidate's actual skills, experience, education, and location.`,
    contents: `Profile:
${JSON.stringify({
  personal: profile.personal,
  education: profile.education,
  experience: profile.experience,
  skills: profile.skills,
  preferences: profile.preferences,
})}

Mission: "${missionPrompt || "Best matches for my current profile"}"

liveListings:
${JSON.stringify(liveListings)}`,
    responseJsonSchema: DISCOVERY_SCHEMA,
    temperature: 0.15,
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
    liveSourceCount: liveListings.length,
    mode: "gemini",
    modelUsed,
  };
}
