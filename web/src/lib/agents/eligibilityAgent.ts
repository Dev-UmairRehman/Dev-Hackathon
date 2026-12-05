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

function extractField(rawText: string, pattern: RegExp): string {
  const m = rawText.match(pattern);
  return m?.[1]?.trim() || "";
}

function fallbackAnalyzeOpportunity(
  input: { url: string; rawText: string; profile: UserProfile },
  capability: ReturnType<typeof detectDomainCapability>,
  modelUsed: string
): { opportunity: Opportunity; mode: "fallback"; modelUsed: string } {
  const now = new Date().toISOString();
  const raw = input.rawText || "";
  const lower = raw.toLowerCase();

  const title =
    extractField(raw, /^(?:Job Title|Page Title|Meta Title):\s*(.+)$/im) ||
    raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 3 && l.length < 90) ||
    "Analyzed Opportunity";

  const organization =
    extractField(raw, /^Organization:\s*(.+)$/im) || capability.domain || "External Organization";
  const deadline = extractField(raw, /^Deadline:\s*(.+)$/im) || "Rolling";
  const salaryMatch = raw.match(/(\$[0-9,]+(?:\s*-\s*\$[0-9,]+)?(?:\s*\/\s*(?:mo|month|yr|year))?)/i);

  const oppType: Opportunity["type"] = /scholarship|erasmus|fellowship/i.test(raw)
    ? /fellowship/i.test(raw)
      ? "fellowship"
      : "scholarship"
    : /intern/i.test(raw)
      ? "internship"
      : "job";

  const matchedSkills = input.profile.skills.filter((s) => lower.includes(s.toLowerCase()));
  const commonRoleTerms = [
    "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js",
    "PostgreSQL", "Docker", "AWS", "AI", "Machine Learning", "SQL",
  ];
  const listingTerms = commonRoleTerms.filter((t) => lower.includes(t.toLowerCase()));
  const missingTerms = listingTerms.filter(
    (t) => !input.profile.skills.some((s) => s.toLowerCase().includes(t.toLowerCase()))
  );

  const requirements: RequirementCheck[] = [
    ...matchedSkills.map((skill) => ({
      requirement: skill,
      category: "skill" as const,
      status: "matched" as const,
      evidence: `${skill} verified in your Vault`,
    })),
    ...missingTerms.map((term) => ({
      requirement: term,
      category: "skill" as const,
      status: "missing" as const,
      evidence: `Listed in opportunity posting; not listed in your profile yet`,
    })),
  ];

  const baseScore = listingTerms.length
    ? Math.round((matchedSkills.length / Math.max(1, matchedSkills.length + missingTerms.length)) * 45 + 45)
    : 65 + matchedSkills.length * 6;
  const score = Math.min(95, Math.max(35, baseScore));

  const opp: Opportunity = {
    id: `opp_${Date.now()}`,
    title: title.slice(0, 100),
    organization,
    type: oppType,
    location: /remote/i.test(raw) ? "Remote" : "Listed on posting",
    workMode: /hybrid/i.test(raw) ? "hybrid" : /on-?site|onsite/i.test(raw) ? "onsite" : "remote",
    compensationOrFunding: salaryMatch?.[1] || "Listed in posting",
    deadline,
    url: input.url || "",
    domain: capability.domain,
    description: raw.slice(0, 600),
    matchScore: score,
    matchSummary: matchedSkills.length
      ? `Matched ${matchedSkills.length} verified skill(s): ${matchedSkills.slice(0, 6).join(", ")}.${missingTerms.length ? ` Missing keywords: ${missingTerms.slice(0, 4).join(", ")}.` : ""}`
      : `Evaluated in deterministic mode (${modelUsed}). Review profile skills & requirements before applying.`,
    recommendation: score >= 78 ? "apply_now" : score >= 55 ? "verify_gaps" : "low_fit",
    requirements,
    requiredDocuments: ["Resume / CV"],
    detectedQuestions:
      oppType === "scholarship"
        ? ["Full Name", "Email", "Degree & CGPA", "Statement of Purpose / Why this program?"]
        : ["Full Name", "Email", "Phone", "LinkedIn / GitHub URL", "Why are you a strong fit for this role?"],
    capabilityMode: capability.mode,
    capabilityNote: capability.reason,
    createdAt: now,
  };

  return { opportunity: opp, mode: "fallback", modelUsed };
}

export async function runEligibilityAnalysisAgent(input: {
  url: string;
  rawText: string;
  screenshotBase64?: string;
  screenshotMimeType?: string;
  profile: UserProfile;
}): Promise<{ opportunity: Opportunity; mode: "gemini" | "fallback"; modelUsed: string }> {
  const capability = detectDomainCapability(input.url || "https://autoapply-ai.local");
  const now = new Date().toISOString();

  if (!isGeminiConfigured()) {
    return fallbackAnalyzeOpportunity(input, capability, "offline-analyzer");
  }

  const contents: Array<string | Part> = [
    `You are the AutoApply AI Opportunity Intelligence & Eligibility Agent.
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

  try {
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
      url: input.url || "",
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
  } catch {
    return fallbackAnalyzeOpportunity(input, capability, "fallback-analyzer");
  }
}

function fallbackPrepareApplication(
  input: {
    opportunity: Opportunity;
    profile: UserProfile;
    memory: SmartMemoryItem[];
    availableDocNames: string[];
  },
  modelUsed: string
): { application: ApplicationRecord; mode: "fallback"; modelUsed: string } {
  const now = new Date().toISOString();
  const questions =
    input.opportunity.detectedQuestions.length > 0
      ? input.opportunity.detectedQuestions
      : ["Full Name", "Email", "Why are you a strong fit for this opportunity?"];

  const answers: PreparedFieldAnswer[] = questions.map((q) => {
    const memHit = input.memory.find((m) => {
      try {
        return new RegExp(m.questionPattern, "i").test(q);
      } catch {
        return false;
      }
    });
    if (memHit) {
      return {
        question: q,
        answer: memHit.approvedAnswer,
        source: "smart_memory",
        confidence: 0.95,
        evidenceNote: `Reused from Smart Memory (${memHit.canonicalQuestion})`,
      };
    }

    if (/full.?name|^name$/i.test(q)) {
      const val = input.profile.personal.fullName;
      return {
        question: q,
        answer: val,
        source: val ? "verified_profile" : "needs_user_input",
        confidence: val ? 1 : 0.1,
        evidenceNote: val ? "Verified Profile Name" : "Please enter your name in Profile",
      };
    }
    if (/email/i.test(q)) {
      const val = input.profile.personal.email;
      return {
        question: q,
        answer: val,
        source: val ? "verified_profile" : "needs_user_input",
        confidence: val ? 1 : 0.1,
        evidenceNote: val ? "Verified Profile Email" : "Please enter your email in Profile",
      };
    }
    if (/phone|whatsapp|mobile/i.test(q)) {
      const val = input.profile.personal.phone;
      return {
        question: q,
        answer: val,
        source: val ? "verified_profile" : "needs_user_input",
        confidence: val ? 1 : 0.1,
        evidenceNote: val ? "Verified Profile Phone" : "Optional — enter phone number",
      };
    }
    if (/linkedin|github|portfolio|url|link/i.test(q)) {
      const val = [input.profile.personal.linkedinUrl, input.profile.personal.githubUrl, input.profile.personal.portfolioUrl]
        .filter(Boolean)
        .join(" | ");
      return {
        question: q,
        answer: val,
        source: val ? "verified_profile" : "needs_user_input",
        confidence: val ? 0.95 : 0.2,
        evidenceNote: val ? "Verified Profile Links" : "Add LinkedIn/GitHub URL if needed",
      };
    }
    if (/degree|cgpa|gpa|education/i.test(q)) {
      const edu = input.profile.education[0];
      const val = edu ? `${edu.degree} — ${edu.institution} (${edu.cgpaOrGrade})` : "";
      return {
        question: q,
        answer: val,
        source: val ? "verified_profile" : "needs_user_input",
        confidence: val ? 0.95 : 0.2,
        evidenceNote: val ? "Verified Education Record" : "Add education details in Profile",
      };
    }

    const skillsText = input.profile.skills.slice(0, 6).join(", ");
    const expText = input.profile.experience[0]
      ? `${input.profile.experience[0].role} at ${input.profile.experience[0].organization}`
      : "";
    const drafted = `With ${expText ? `experience as ${expText}` : "hands-on experience"}${skillsText ? ` in ${skillsText}` : ""}, I am excited to contribute to ${input.opportunity.title} at ${input.opportunity.organization}.`;

    return {
      question: q,
      answer: drafted,
      source: "ai_generated",
      confidence: 0.8,
      evidenceNote: `Drafted from Verified Profile (${modelUsed})`,
    };
  });

  const completed = answers.filter((a) => a.source !== "needs_user_input" && a.answer.trim()).length;
  const unverified = answers.length - completed;
  const skillsLine = input.profile.skills.slice(0, 6).join(", ") || "relevant technical and analytical skills";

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
    fieldsCompleted: completed,
    unverifiedCount: unverified,
    attachedDocuments: input.availableDocNames.slice(0, 2),
    coverLetter: `Dear ${input.opportunity.organization} Team,\n\nI am writing to apply for the ${input.opportunity.title} position. My verified background in ${skillsLine}${input.profile.experience[0] ? `, including my work as ${input.profile.experience[0].role} at ${input.profile.experience[0].organization}` : ""}, aligns directly with your requirements.\n\nThank you for your consideration.\n\nBest regards,\n${input.profile.personal.fullName || "Applicant"}`,
    answers,
    notes: `${input.opportunity.capabilityNote} (${modelUsed}) Ready for your review.`,
    createdAt: now,
    updatedAt: now,
  };

  return { application: app, mode: "fallback", modelUsed };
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
    return fallbackPrepareApplication(input, "offline-preparer");
  }

  try {
    const { data, modelUsed } = await generateStructuredJson<{
      coverLetter: string;
      answers: PreparedFieldAnswer[];
      attachedDocuments: string[];
    }>({
      systemInstruction: `You are the AutoApply AI Application Preparation Agent.
Prepare a complete, evidence-grounded application package for HUMAN REVIEW (never auto-submit).
RULES:
1. Pull exact verified facts from the Profile (\`source: "verified_profile"\`).
2. Draft tailored open-ended answers strictly grounded in real projects/experience (\`source: "ai_generated"\`).
3. If a question asks for information NOT in the profile (e.g. passport number, IELTS score, salary not given), set \`source: "needs_user_input"\`, \`confidence: 0.2\`, and clearly state what the user must verify!
4. Select matching documents from \`availableDocNames\`.`,
      contents: `Opportunity:
${JSON.stringify(input.opportunity)}

Questions to answer:
${JSON.stringify(questions)}

Verified Profile:
${JSON.stringify(input.profile)}

Available Uploaded Profile Documents:
${JSON.stringify(input.availableDocNames)}`,
      responseJsonSchema: PREPARE_SCHEMA,
      temperature: 0.25,
    });

    const generatedAnswers: PreparedFieldAnswer[] = (data.answers || []).map((a) => ({
      ...a,
      source: (["verified_profile", "smart_memory", "ai_generated", "needs_user_input"].includes(
        a.source
      )
        ? a.source
        : "ai_generated") as PreparedFieldAnswer["source"],
    }));

    // Copy factual identity from the current Profile even if AI omits it.
    const normalizedAnswers: PreparedFieldAnswer[] = questions.map((question) => {
      const key = question.toLowerCase().replace(/[?*:]/g, "").trim();
      const personal = input.profile.personal;
      let value: string | undefined;
      if (/^(full name|name|applicant name|your name|your full name|what is your (full )?name)$/.test(key)) value = personal.fullName;
      else if (/^(email|email address|your email|your email address|what is your email( address)?)$/.test(key)) value = personal.email;
      else if (/^(phone|phone number|mobile|mobile number|contact number)$/.test(key)) value = personal.phone;
      if (value?.trim()) return { question, answer: value.trim(), source: "verified_profile", confidence: 1, evidenceNote: "Copied from your latest saved Profile." };
      return generatedAnswers.find((answer) => answer.question.trim().toLowerCase() === question.trim().toLowerCase()) || {
        question, answer: "", source: "needs_user_input", confidence: 0, evidenceNote: "No supported answer was generated. Please review this field.",
      };
    });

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
      fieldsCompleted: normalizedAnswers.filter((a) => a.source !== "needs_user_input" && a.answer.trim()).length,
      unverifiedCount,
      attachedDocuments: data.attachedDocuments || [],
      coverLetter: data.coverLetter,
      answers: normalizedAnswers,
      notes: `${input.opportunity.capabilityNote} Ready for your review and approval.`,
      createdAt: now,
      updatedAt: now,
    };

    return { application, mode: "gemini", modelUsed };
  } catch {
    return fallbackPrepareApplication(input, "fallback-preparer");
  }
}

function fallbackTailorCv(
  application: ApplicationRecord,
  profile: UserProfile,
  modelUsed: string
): { tailoredCv: string; mode: "fallback"; modelUsed: string } {
  const lines = [
    profile.personal.fullName || "Candidate",
    [profile.personal.location, profile.personal.email, profile.personal.phone]
      .filter(Boolean)
      .join(" | "),
    [profile.personal.githubUrl, profile.personal.linkedinUrl, profile.personal.portfolioUrl]
      .filter(Boolean)
      .join(" | "),
    "",
    `TARGET ROLE: ${application.title} — ${application.organization}`,
    "",
    "SUMMARY",
    profile.personal.summary || `Candidate applying for ${application.title}.`,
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
    ...(profile.projects.length
      ? [
          "",
          "SELECTED PROJECTS",
          ...profile.projects.map(
            (p) => `${p.name} (${p.techStack.join(", ")}): ${p.summary} ${p.impact}`
          ),
        ]
      : []),
    ...(profile.certifications.length ? ["", "CERTIFICATIONS", ...profile.certifications] : []),
  ];

  return {
    tailoredCv: lines.filter((line) => line !== undefined).join("\n"),
    mode: "fallback",
    modelUsed,
  };
}

export async function runTailorCvAgent(input: {
  application: ApplicationRecord;
  profile: UserProfile;
}): Promise<{ tailoredCv: string; mode: "gemini" | "fallback"; modelUsed: string }> {
  const { application, profile } = input;

  if (!isGeminiConfigured()) {
    return fallbackTailorCv(application, profile, "offline-cv-formatter");
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      tailoredCv: { type: Type.STRING },
    },
    required: ["tailoredCv"],
  };

  try {
    const { data, modelUsed } = await generateStructuredJson<{ tailoredCv: string }>({
      systemInstruction: `You are the AutoApply AI Tailored Resume & Dossier Agent.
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
  } catch {
    return fallbackTailorCv(application, profile, "fallback-cv-formatter");
  }
}

function fallbackBatchRescore(
  opportunities: Opportunity[],
  profile: UserProfile,
  modelUsed: string
): { opportunities: Opportunity[]; mode: "fallback"; modelUsed: string } {
  const updated = opportunities.map((opp) => {
    const hay = `${opp.title} ${opp.description}`.toLowerCase();
    const matched = profile.skills.filter((s) => hay.includes(s.toLowerCase()));
    const score = Math.min(96, Math.max(35, 45 + matched.length * 11));
    return {
      ...opp,
      matchScore: score,
      matchSummary: `Scored (${modelUsed}) for ${profile.personal.fullName || "your profile"}: matched ${matched.length} skills (${matched.join(", ") || "general profile"}).`,
      recommendation: (score >= 80 ? "apply_now" : score >= 55 ? "verify_gaps" : "low_fit") as Opportunity["recommendation"],
    };
  });
  return { opportunities: updated, mode: "fallback", modelUsed };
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
    return fallbackBatchRescore(opportunities, profile, "offline-rescorer");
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

  try {
    const { data, modelUsed } = await generateStructuredJson<{
      results: Array<{
        id: string;
        matchScore: number;
        matchSummary: string;
        recommendation: string;
        requirements: RequirementCheck[];
      }>;
    }>({
      systemInstruction: `You are the AutoApply AI Real-Time Eligibility Re-Scoring Agent.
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
  } catch {
    return fallbackBatchRescore(opportunities, profile, "fallback-rescorer");
  }
}


