import { Type } from "@google/genai";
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

export async function runOpportunityDiscoveryAgent(
  profile: UserProfile,
  missionPrompt: string,
  requestedCount = 4
): Promise<{ opportunities: Opportunity[]; mode: "gemini" | "fallback"; modelUsed: string }> {
  const now = new Date().toISOString();

  if (!isGeminiConfigured()) {
    const fallbackList: Opportunity[] = [
      {
        id: `opp_disc_${Date.now()}_1`,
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
        requirements: [
          {
            requirement: "TypeScript / Python + LLM integration",
            category: "skill",
            status: "matched",
            evidence: profile.skills.slice(0, 4).join(", ") || "Verified in Vault",
          },
        ],
        requiredDocuments: ["Resume / CV"],
        detectedQuestions: ["Full Name", "Email", "Describe a production AI agent you shipped."],
        capabilityMode: "autofill_supported",
        capabilityNote: "Interactive Demo ATS Portal — full Chrome Extension autofill supported.",
        createdAt: now,
      },
      {
        id: `opp_disc_${Date.now()}_2`,
        title: "Pakistan Innovation & AI Research Fellowship",
        organization: "Ignite / National Tech Fund",
        type: "fellowship",
        location: "Islamabad / Hybrid",
        workMode: "hybrid",
        compensationOrFunding: "PKR 250,000/month + Cloud Grant",
        deadline: "2027-01-10",
        url: "/demo-portals/grant-fellowship",
        domain: "demo-portal.applyos.local",
        description:
          "6-month applied AI fellowship supporting Pakistani builders tackling local healthcare, education, and fintech automation.",
        matchScore: 86,
        matchSummary: "Strong local fit based on Pakistan residency and applied AI projects.",
        recommendation: "apply_now",
        requirements: [
          {
            requirement: "Pakistani citizen with BS degree in CS/Engineering",
            category: "education",
            status: "matched",
            evidence: profile.education[0]?.degree || "Verified degree in Vault",
          },
        ],
        requiredDocuments: ["CV", "Project Proposal"],
        detectedQuestions: ["Full Name", "CNIC / City", "Project Impact in Pakistan"],
        capabilityMode: "human_assisted",
        capabilityNote: "Includes human verification gate — Extension fills fields and pauses for user check.",
        createdAt: now,
      },
    ];
    return { opportunities: fallbackList, mode: "fallback", modelUsed: "offline-curated" };
  }

  const { data, modelUsed } = await generateStructuredJson<{
    opportunities: Array<Omit<Opportunity, "id" | "requirements" | "createdAt">>;
  }>({
    systemInstruction: `You are the ApplyOS Opportunity Discovery Agent.
Given the candidate's verified profile and daily mission prompt, curate ${requestedCount} realistic, high-relevance opportunities (jobs, scholarships, fellowships, grants, internships) tailored to Pakistan & global remote seekers.
IMPORTANT:
- Include 1-2 opportunities pointing to ApplyOS interactive portals ("/demo-portals/tech-job", "/demo-portals/erasmus-scholarship", "/demo-portals/grant-fellowship") so the user can test live end-to-end autofill immediately, plus real-world scholarship/job tracks (e.g., Erasmus+, DAAD, HEC, Remote AI roles, LinkedIn Copilot examples).
- Score \`matchScore\` honestly (0-100) based ONLY on the candidate's verified profile.
- Set \`capabilityMode\` to "copilot_only" for LinkedIn URLs, "autofill_supported" for standard/demo portals, or "human_assisted" for scholarship/grant portals.`,
    contents: `Candidate Profile:
${JSON.stringify({
  personal: profile.personal,
  education: profile.education,
  experience: profile.experience,
  skills: profile.skills,
  preferences: profile.preferences,
})}

Daily Mission Instruction:
"${missionPrompt || `Find ${profile.preferences.dailyTargetCount} opportunities in ${profile.preferences.domains.join(", ")} with minimum $${profile.preferences.minimumSalaryUsd}/mo or full scholarship funding.`}"`,
    responseJsonSchema: DISCOVERY_SCHEMA,
    temperature: 0.35,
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

  return { opportunities, mode: "gemini", modelUsed };
}
