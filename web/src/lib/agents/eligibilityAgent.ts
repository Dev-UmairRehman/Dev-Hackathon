import { Type, type Part } from "@google/genai";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import { detectDomainCapability } from "@/lib/scraper";
import type {
  ApplicationRecord,
  Opportunity,
  PreparedFieldAnswer,
  RequirementCheck,
  SmartMemoryItem,
  UserProfile,
} from "@/lib/types";

const ELIGIBILITY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    organization: { type: Type.STRING },
    type: { type: Type.STRING },
    location: { type: Type.STRING },
    workMode: { type: Type.STRING },
    compensationOrFunding: { type: Type.STRING },
    deadline: { type: Type.STRING },
    description: { type: Type.STRING },
    matchScore: { type: Type.INTEGER },
    matchSummary: { type: Type.STRING },
    recommendation: { type: Type.STRING },
    requirements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          requirement: { type: Type.STRING },
          category: { type: Type.STRING },
          status: { type: Type.STRING },
          evidence: { type: Type.STRING },
          sourceDocName: { type: Type.STRING },
        },
        required: ["requirement", "category", "status", "evidence"],
      },
    },
    requiredDocuments: { type: Type.ARRAY, items: { type: Type.STRING } },
    detectedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    "title",
    "organization",
    "type",
    "location",
    "workMode",
    "compensationOrFunding",
    "description",
    "matchScore",
    "matchSummary",
    "recommendation",
    "requirements",
    "requiredDocuments",
    "detectedQuestions",
  ],
};

const PREPARE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    coverLetter: { type: Type.STRING },
    answers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
          source: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
          evidenceNote: { type: Type.STRING },
        },
        required: ["question", "answer", "source", "confidence", "evidenceNote"],
      },
    },
    attachedDocuments: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["coverLetter", "answers", "attachedDocuments"],
};

export async function runEligibilityAnalysisAgent(input: {
  url: string;
  rawText: string;
  screenshotBase64?: string;
  screenshotMimeType?: string;
  profile: UserProfile;
}): Promise<{ opportunity: Opportunity; mode: "gemini" | "fallback"; modelUsed: string }> {
  const capability = detectDomainCapability(input.url || "https://applyos.local");
  const now = new Date().toISOString();

  if (!isGeminiConfigured()) {
    const matchedSkills = input.profile.skills.filter((s) =>
      input.rawText.toLowerCase().includes(s.toLowerCase())
    );
    const score = Math.min(94, 65 + matchedSkills.length * 6);
    const opp: Opportunity = {
      id: `opp_${Date.now()}`,
      title: input.rawText.split("\n")[0]?.slice(0, 70) || "Analyzed Opportunity",
      organization: capability.domain,
      type: /scholarship|erasmus|hec|fellowship/i.test(input.rawText) ? "scholarship" : "job",
      location: "Remote / Global",
      workMode: "remote",
      compensationOrFunding: "Listed in posting",
      deadline: "Rolling",
      url: input.url || "/demo-portals/tech-job",
      domain: capability.domain,
      description: input.rawText.slice(0, 500),
      matchScore: score,
      matchSummary: `Matched ${matchedSkills.length} verified skills from your Vault (${matchedSkills.join(", ") || "general profile"}).`,
      recommendation: score >= 75 ? "apply_now" : "verify_gaps",
      requirements: matchedSkills.map((skill) => ({
        requirement: skill,
        category: "skill",
        status: "matched",
        evidence: `${skill} verified in Vault`,
      })),
      requiredDocuments: ["Resume / CV"],
      detectedQuestions: ["Full Name", "Email", "Why are you a strong fit for this opportunity?"],
      capabilityMode: capability.mode,
      capabilityNote: capability.reason,
      createdAt: now,
    };
    return { opportunity: opp, mode: "fallback", modelUsed: "offline-analyzer" };
  }

  const contents: Array<string | Part> = [
    `You are the ApplyOS Opportunity Intelligence & Eligibility Agent.
Analyze the opportunity listing below (from URL text and/or screenshot) against the user's VERIFIED profile.
RULES:
1. Extract every clear eligibility requirement (education, CGPA, skills, experience years, nationality/location, documents).
2. Mark each requirement as "matched", "partial", "unverified", or "missing" using ONLY verified profile facts and citations.
3. Compute an honest \`matchScore\` (0-100). If critical info is missing or unverified, flag it clearly in \`matchSummary\` and set \`recommendation\` to "verify_gaps" or "low_fit".
4. Extract all application questions and required documents.

Opportunity URL: ${input.url || "(user pasted text / screenshot)"}
Listing Content:
${input.rawText.slice(0, 14000)}

Verified Candidate Profile:
${JSON.stringify({
  personal: input.profile.personal,
  education: input.profile.education,
  experience: input.profile.experience,
  projects: input.profile.projects,
  skills: input.profile.skills,
  certifications: input.profile.certifications,
  citations: input.profile.citations,
})}`,
  ];

  if (input.screenshotBase64 && input.screenshotMimeType) {
    contents.push({
      inlineData: {
        data: input.screenshotBase64,
        mimeType: input.screenshotMimeType,
      },
    });
  }

  const { data, modelUsed } = await generateStructuredJson<{
    title: string;
    organization: string;
    type: string;
    location: string;
    workMode: string;
    compensationOrFunding: string;
    deadline: string;
    description: string;
    matchScore: number;
    matchSummary: string;
    recommendation: string;
    requirements: RequirementCheck[];
    requiredDocuments: string[];
    detectedQuestions: string[];
  }>({
    systemInstruction:
      "Analyze opportunity eligibility strictly from verified candidate documents. Return valid JSON.",
    contents,
    responseJsonSchema: ELIGIBILITY_SCHEMA,
    temperature: 0.15,
  });

  const opportunity: Opportunity = {
    id: `opp_${Date.now()}`,
    title: data.title,
    organization: data.organization,
    type: (["job", "scholarship", "internship", "grant", "fellowship", "admission"].includes(data.type)
      ? data.type
      : "job") as Opportunity["type"],
    location: data.location,
    workMode: (["remote", "hybrid", "onsite"].includes(data.workMode)
      ? data.workMode
      : "remote") as Opportunity["workMode"],
    compensationOrFunding: data.compensationOrFunding || "Not specified",
    deadline: data.deadline || "Rolling",
    url: input.url || "/demo-portals/tech-job",
    domain: capability.domain,
    description: data.description,
    matchScore: Math.max(0, Math.min(100, data.matchScore)),
    matchSummary: data.matchSummary,
    recommendation: (["apply_now", "verify_gaps", "low_fit"].includes(data.recommendation)
      ? data.recommendation
      : "verify_gaps") as Opportunity["recommendation"],
    requirements: (data.requirements || []).map((r) => ({
      ...r,
      category: (["education", "skill", "experience", "location", "document", "other"].includes(
        r.category
      )
        ? r.category
        : "other") as RequirementCheck["category"],
      status: (["matched", "partial", "unverified", "missing"].includes(r.status)
        ? r.status
        : "unverified") as RequirementCheck["status"],
    })),
    requiredDocuments: data.requiredDocuments || ["CV / Resume"],
    detectedQuestions: data.detectedQuestions || ["Why are you interested in this role?"],
    capabilityMode: capability.mode,
    capabilityNote: capability.reason,
    createdAt: now,
  };

  return { opportunity, mode: "gemini", modelUsed };
}

export async function runApplicationPreparationAgent(input: {
  opportunity: Opportunity;
  profile: UserProfile;
  memory: SmartMemoryItem[];
  availableDocNames: string[];
}): Promise<{ application: ApplicationRecord; mode: "gemini" | "fallback"; modelUsed: string }> {
  const now = new Date().toISOString();
  const questions =
    input.opportunity.detectedQuestions.length > 0
      ? input.opportunity.detectedQuestions
      : ["Full Name", "Email", "Why are you a strong fit for this opportunity?"];

  if (!isGeminiConfigured()) {
    const answers: PreparedFieldAnswer[] = questions.map((q) => ({
      question: q,
      answer: /name/i.test(q)
        ? input.profile.personal.fullName || "[Needs Name]"
        : /email/i.test(q)
          ? input.profile.personal.email || "[Needs Email]"
          : `Based on my background in ${input.profile.skills.slice(0, 4).join(", ")}, I align closely with ${input.opportunity.title} at ${input.opportunity.organization}.`,
      source: /name|email/i.test(q) ? "verified_profile" : "ai_generated",
      confidence: /name|email/i.test(q) ? 1 : 0.82,
      evidenceNote: "Prepared in offline mode",
    }));

    const app: ApplicationRecord = {
      id: `app_${Date.now()}`,
      opportunityId: input.opportunity.id,
      title: input.opportunity.title,
      organization: input.opportunity.organization,
      type: input.opportunity.type,
      url: input.opportunity.url,
      status: "ready_for_review",
      matchScore: input.opportunity.matchScore,
      fieldsTotal: answers.length,
      fieldsCompleted: answers.length,
      unverifiedCount: 0,
      attachedDocuments: input.availableDocNames.slice(0, 2),
      coverLetter: `Dear ${input.opportunity.organization} Team,\n\nI am writing to apply for ${input.opportunity.title}. My verified background in ${input.profile.skills.slice(0, 5).join(", ")} makes me eager to contribute.\n\nBest regards,\n${input.profile.personal.fullName || "Applicant"}`,
      answers,
      notes: "Prepared for human review.",
      createdAt: now,
      updatedAt: now,
    };
    return { application: app, mode: "fallback", modelUsed: "offline-preparer" };
  }

  const { data, modelUsed } = await generateStructuredJson<{
    coverLetter: string;
    answers: PreparedFieldAnswer[];
    attachedDocuments: string[];
  }>({
    systemInstruction: `You are the ApplyOS Application Preparation Agent.
Prepare a complete, evidence-grounded application package for HUMAN REVIEW (never auto-submit).
RULES:
1. Reuse matching answers from Smart Application Memory when relevant (\`source: "smart_memory"\`).
2. Pull exact verified facts from the Profile (\`source: "verified_profile"\`).
3. Draft tailored open-ended answers strictly grounded in real projects/experience (\`source: "ai_generated"\`).
4. If a question asks for information NOT in the profile (e.g. passport number, IELTS score, salary not given), set \`source: "needs_user_input"\`, \`confidence: 0.2\`, and clearly state what the user must verify!
5. Select matching documents from \`availableDocNames\`.`,
    contents: `Opportunity:
${JSON.stringify(input.opportunity)}

Questions to answer:
${JSON.stringify(questions)}

Verified Profile:
${JSON.stringify(input.profile)}

Smart Application Memory:
${JSON.stringify(input.memory)}

Available Vault Documents:
${JSON.stringify(input.availableDocNames)}`,
    responseJsonSchema: PREPARE_SCHEMA,
    temperature: 0.25,
  });

  const normalizedAnswers: PreparedFieldAnswer[] = (data.answers || []).map((a) => ({
    ...a,
    source: (["verified_profile", "smart_memory", "ai_generated", "needs_user_input"].includes(
      a.source
    )
      ? a.source
      : "ai_generated") as PreparedFieldAnswer["source"],
  }));

  const unverifiedCount = normalizedAnswers.filter(
    (a) => a.source === "needs_user_input" || a.confidence < 0.6
  ).length;

  const application: ApplicationRecord = {
    id: `app_${Date.now()}`,
    opportunityId: input.opportunity.id,
    title: input.opportunity.title,
    organization: input.opportunity.organization,
    type: input.opportunity.type,
    url: input.opportunity.url,
    status: "ready_for_review",
    matchScore: input.opportunity.matchScore,
    fieldsTotal: normalizedAnswers.length,
    fieldsCompleted: normalizedAnswers.filter((a) => a.source !== "needs_user_input").length,
    unverifiedCount,
    attachedDocuments: data.attachedDocuments || [],
    coverLetter: data.coverLetter,
    answers: normalizedAnswers,
    notes: `${input.opportunity.capabilityNote} Ready for your review and approval.`,
    createdAt: now,
    updatedAt: now,
  };

  return { application, mode: "gemini", modelUsed };
}

export async function runTailorCvAgent(input: {
  application: ApplicationRecord;
  profile: UserProfile;
}): Promise<{ tailoredCv: string; mode: "gemini" | "fallback"; modelUsed: string }> {
  const { application, profile } = input;

  if (!isGeminiConfigured()) {
    const lines = [
      profile.personal.fullName || "Candidate",
      `${profile.personal.location} | ${profile.personal.email} | ${profile.personal.phone}`,
      [profile.personal.githubUrl, profile.personal.linkedinUrl, profile.personal.portfolioUrl]
        .filter(Boolean)
        .join(" | "),
      "",
      `TARGET ROLE: ${application.title} — ${application.organization}`,
      "",
      "TAILORED SUMMARY",
      profile.personal.summary,
      "",
      "CORE SKILLS",
      profile.skills.join(" • "),
      "",
      "EXPERIENCE",
      ...profile.experience.map(
        (e) =>
          `${e.role} — ${e.organization} (${e.startDate} – ${e.endDate})\n${e.highlights.map((h) => `  • ${h}`).join("\n")}`
      ),
      "",
      "EDUCATION",
      ...profile.education.map(
        (edu) => `${edu.degree} — ${edu.institution} | CGPA/Grade: ${edu.cgpaOrGrade}`
      ),
      "",
      "SELECTED PROJECTS",
      ...profile.projects.map((p) => `${p.name} (${p.techStack.join(", ")}): ${p.summary} ${p.impact}`),
    ];
    return {
      tailoredCv: lines.join("\n"),
      mode: "fallback",
      modelUsed: "offline-cv-formatter",
    };
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      tailoredCv: { type: Type.STRING },
    },
    required: ["tailoredCv"],
  };

  const { data, modelUsed } = await generateStructuredJson<{ tailoredCv: string }>({
    systemInstruction: `You are the ApplyOS Tailored Resume & Dossier Agent.
Generate a clean, ATS-friendly plain-text resume tailored specifically for the target job/scholarship below.
STRICT ANTI-HALLUCINATION RULES:
1. Use ONLY verified facts, companies, dates, degrees, CGPA, projects, and skills present in the candidate's Verified Profile.
2. Reorder and emphasize the most relevant verified experience, projects, and skills for "${application.title}" at "${application.organization}".
3. Format cleanly with clear uppercase section headings (SUMMARY, SKILLS, EXPERIENCE, PROJECTS, EDUCATION, CERTIFICATIONS) and bullet points.`,
    contents: `Target Opportunity:
Title: ${application.title}
Organization: ${application.organization}
Type: ${application.type}
Cover Letter / Notes: ${application.coverLetter}

Verified Candidate Profile:
${JSON.stringify(profile)}`,
    responseJsonSchema: schema,
    temperature: 0.2,
  });

  return {
    tailoredCv: data.tailoredCv,
    mode: "gemini",
    modelUsed,
  };
}

export async function runBatchRescoreAgent(input: {
  opportunities: Opportunity[];
  profile: UserProfile;
}): Promise<{
  opportunities: Opportunity[];
  mode: "gemini" | "fallback";
  modelUsed: string;
}> {
  const { opportunities, profile } = input;
  if (opportunities.length === 0) {
    return { opportunities: [], mode: "fallback", modelUsed: "none" };
  }

  if (!isGeminiConfigured()) {
    const updated = opportunities.map((opp) => {
      const hay = `${opp.title} ${opp.description}`.toLowerCase();
      const matched = profile.skills.filter((s) => hay.includes(s.toLowerCase()));
      const score = Math.min(96, Math.max(25, 40 + matched.length * 12));
      return {
        ...opp,
        matchScore: score,
        matchSummary: `Live re-scored for ${profile.personal.fullName || "your profile"}: matched ${matched.length} skills (${matched.join(", ") || "general profile"}).`,
        recommendation: (score >= 80 ? "apply_now" : score >= 55 ? "verify_gaps" : "low_fit") as Opportunity["recommendation"],
      };
    });
    return { opportunities: updated, mode: "fallback", modelUsed: "offline-rescorer" };
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      results: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            matchScore: { type: Type.INTEGER },
            matchSummary: { type: Type.STRING },
            recommendation: { type: Type.STRING },
            requirements: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  requirement: { type: Type.STRING },
                  category: { type: Type.STRING },
                  status: { type: Type.STRING },
                  evidence: { type: Type.STRING },
                },
                required: ["requirement", "category", "status", "evidence"],
              },
            },
          },
          required: ["id", "matchScore", "matchSummary", "recommendation", "requirements"],
        },
      },
    },
    required: ["results"],
  };

  const { data, modelUsed } = await generateStructuredJson<{
    results: Array<{
      id: string;
      matchScore: number;
      matchSummary: string;
      recommendation: string;
      requirements: RequirementCheck[];
    }>;
  }>({
    systemInstruction: `You are the ApplyOS Real-Time Eligibility Re-Scoring Agent.
Re-evaluate each listed opportunity strictly against the candidate's CURRENT profile (which the user may have just edited in real time).
RULES:
1. Keep exact \`id\` for every opportunity.
2. Score \`matchScore\` (0-100) honestly based ONLY on the current profile's skills, education/CGPA, experience, location, and preferences.
3. Explicitly mention the candidate's real qualifications or real gaps in \`matchSummary\`.`,
    contents: `Current Candidate Profile:
${JSON.stringify({
  personal: profile.personal,
  education: profile.education,
  experience: profile.experience,
  projects: profile.projects,
  skills: profile.skills,
  certifications: profile.certifications,
  preferences: profile.preferences,
})}

Opportunities to Re-Score:
${JSON.stringify(
  opportunities.slice(0, 8).map((o) => ({
    id: o.id,
    title: o.title,
    organization: o.organization,
    type: o.type,
    location: o.location,
    workMode: o.workMode,
    compensationOrFunding: o.compensationOrFunding,
    description: o.description.slice(0, 700),
  }))
)}`,
    responseJsonSchema: schema,
    temperature: 0.15,
  });

  const byId = new Map((data.results || []).map((r) => [r.id, r]));
  const updated = opportunities.map((opp) => {
    const scored = byId.get(opp.id);
    if (!scored) return opp;
    return {
      ...opp,
      matchScore: Math.max(0, Math.min(100, scored.matchScore)),
      matchSummary: scored.matchSummary,
      recommendation: (["apply_now", "verify_gaps", "low_fit"].includes(scored.recommendation)
        ? scored.recommendation
        : scored.matchScore >= 80
          ? "apply_now"
          : scored.matchScore >= 55
            ? "verify_gaps"
            : "low_fit") as Opportunity["recommendation"],
      requirements: (scored.requirements || []).map((r) => ({
        ...r,
        category: (["education", "skill", "experience", "location", "document", "other"].includes(
          r.category
        )
          ? r.category
          : "other") as RequirementCheck["category"],
        status: (["matched", "partial", "unverified", "missing"].includes(r.status)
          ? r.status
          : "unverified") as RequirementCheck["status"],
      })),
    };
  });

  return { opportunities: updated, mode: "gemini", modelUsed };
}


