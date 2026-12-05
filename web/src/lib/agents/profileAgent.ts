import { Type, type Part } from "@google/genai";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { UserProfile, VaultDocument } from "@/lib/types";

const PROFILE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    personal: {
      type: Type.OBJECT,
      properties: {
        fullName: { type: Type.STRING },
        email: { type: Type.STRING },
        phone: { type: Type.STRING },
        location: { type: Type.STRING },
        city: { type: Type.STRING },
        country: { type: Type.STRING },
        nationality: { type: Type.STRING },
        linkedinUrl: { type: Type.STRING },
        githubUrl: { type: Type.STRING },
        portfolioUrl: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ["fullName", "email", "location", "country", "summary"],
    },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          degree: { type: Type.STRING },
          field: { type: Type.STRING },
          institution: { type: Type.STRING },
          location: { type: Type.STRING },
          startYear: { type: Type.STRING },
          endYear: { type: Type.STRING },
          cgpaOrGrade: { type: Type.STRING },
          honors: { type: Type.STRING },
        },
        required: ["degree", "field", "institution", "cgpaOrGrade"],
      },
    },
    experience: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          organization: { type: Type.STRING },
          location: { type: Type.STRING },
          startDate: { type: Type.STRING },
          endDate: { type: Type.STRING },
          isCurrent: { type: Type.BOOLEAN },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["role", "organization", "startDate", "endDate", "isCurrent", "highlights"],
      },
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          role: { type: Type.STRING },
          techStack: { type: Type.ARRAY, items: { type: Type.STRING } },
          summary: { type: Type.STRING },
          impact: { type: Type.STRING },
          url: { type: Type.STRING },
        },
        required: ["name", "role", "techStack", "summary", "impact"],
      },
    },
    skills: { type: Type.ARRAY, items: { type: Type.STRING } },
    certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
    languages: { type: Type.ARRAY, items: { type: Type.STRING } },
    citations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          field: { type: Type.STRING },
          value: { type: Type.STRING },
          sourceDocId: { type: Type.STRING },
          sourceDocName: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          confidence: { type: Type.STRING },
        },
        required: ["field", "value", "sourceDocId", "sourceDocName", "excerpt", "confidence"],
      },
    },
    missingInfoWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    "personal",
    "education",
    "experience",
    "projects",
    "skills",
    "certifications",
    "languages",
    "citations",
    "missingInfoWarnings",
  ],
};

type ExtractedProfilePayload = Omit<UserProfile, "id" | "preferences" | "updatedAt">;

const KNOWN_SKILLS = [
  "Python", "TypeScript", "JavaScript", "React", "Next.js", "Node.js", "FastAPI",
  "Django", "Flask", "PostgreSQL", "Supabase", "MongoDB", "Docker", "Kubernetes",
  "AWS", "GCP", "Azure", "SQL", "Git", "Tailwind CSS", "Java", "C++", "Go",
  "Machine Learning", "Deep Learning", "Data Science", "NLP", "PyTorch", "TensorFlow",
  "REST API", "GraphQL", "HTML", "CSS", "Linux",
];

function mergeEntries<T>(oldItems: T[], newItems: T[] | undefined, key: (item: T) => string): T[] {
  const entries = new Map(oldItems.map((item) => [key(item).toLowerCase().trim(), item]));
  for (const item of newItems || []) entries.set(key(item).toLowerCase().trim(), item);
  return [...entries.values()];
}

function fallbackProfileExtraction(
  documents: VaultDocument[],
  currentProfile: UserProfile,
  modelUsed: string
): { profile: UserProfile; mode: "fallback"; modelUsed: string } {
  const mergedText = documents.map((d) => `--- ${d.name} ---\n${d.extractedText}`).join("\n\n");
  const primaryDoc = documents.find((doc) => doc.category === "resume") || documents.find((doc) => doc.extractedText?.trim()) || documents[0];
  const emailMatch = mergedText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = mergedText.match(/(\+?\d[\d\s()-]{8,16}\d)/);
  const linkedinMatch = mergedText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[^\s,;)]+/i);
  const githubMatch = mergedText.match(/https?:\/\/(?:www\.)?github\.com\/[^\s,;)]+/i);
  const cgpaMatch = mergedText.match(/(?:CGPA|GPA)[:\s]+([0-9.]+(?:\s*\/\s*[0-9.]+)?)/i);
  const firstLineName = primaryDoc?.extractedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("[") && l.length < 50);

  const lower = mergedText.toLowerCase();
  const matchedSkills = KNOWN_SKILLS.filter((skill) => lower.includes(skill.toLowerCase()));
  const mergedSkills = Array.from(new Set([...currentProfile.skills, ...matchedSkills]));

  const citations = [
    ...currentProfile.citations,
    ...(emailMatch
      ? [
          {
            field: "personal.email",
            value: emailMatch[0],
            sourceDocId: primaryDoc.id,
            sourceDocName: primaryDoc.name,
            excerpt: emailMatch[0],
            confidence: "verified" as const,
          },
        ]
      : []),
    ...(cgpaMatch
      ? [
          {
            field: "education.cgpaOrGrade",
            value: cgpaMatch[1],
            sourceDocId: primaryDoc.id,
            sourceDocName: primaryDoc.name,
            excerpt: cgpaMatch[0],
            confidence: "verified" as const,
          },
        ]
      : []),
  ];

  const updated: UserProfile = {
    ...currentProfile,
    personal: {
      ...currentProfile.personal,
      fullName: currentProfile.personal.fullName || firstLineName || "",
      email: emailMatch?.[0] || currentProfile.personal.email,
      phone: phoneMatch?.[0]?.trim() || currentProfile.personal.phone,
      linkedinUrl: linkedinMatch?.[0] || currentProfile.personal.linkedinUrl,
      githubUrl: githubMatch?.[0] || currentProfile.personal.githubUrl,
      summary:
        currentProfile.personal.summary ||
        mergedText.replace(/\s+/g, " ").trim().slice(0, 320),
    },
    skills: mergedSkills,
    citations,
    missingInfoWarnings: [
      `Extracted in deterministic parser mode (${modelUsed}) — review details in editor.`,
    ],
    updatedAt: new Date().toISOString(),
  };

  return { profile: updated, mode: "fallback", modelUsed };
}

function ensureHttpsUrl(raw?: string): string {
  const val = (raw || "").trim();
  if (!val) return "";
  if (/^https?:\/\//i.test(val)) return val;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(val)) {
    return `https://${val}`;
  }
  return val;
}

export async function runProfileExtractionAgent(
  documents: VaultDocument[],
  currentProfile: UserProfile
): Promise<{ profile: UserProfile; mode: "gemini" | "fallback"; modelUsed: string }> {
  if (documents.length === 0) {
    return { profile: currentProfile, mode: "fallback", modelUsed: "none" };
  }

  if (!isGeminiConfigured()) {
    return fallbackProfileExtraction(documents, currentProfile, "offline-parser");
  }

  // Recover explicit contact details from document text if the model omits them.
  currentProfile = fallbackProfileExtraction(documents, currentProfile, "contact-parser").profile;
  const parts: Array<string | Part> = [
    `You are the AutoApply AI Profile & Evidence Extraction Agent.
Analyze all provided user documents (CVs, transcripts, experience letters, certificates, voice transcripts) and synthesize ONE accurate, structured identity profile.
STRICT GROUNDING RULES:
1. NEVER invent qualifications, grades, dates, companies, or skills not supported by the documents.
2. Preserve existing user-entered fields if documents do not contradict them.
3. For every key fact (degree, CGPA, role, dates, contact info, certifications), add an entry in \`citations\` with \`sourceDocId\`, \`sourceDocName\`, exact short \`excerpt\`, and \`confidence\` ("verified" or "inferred").
4. List important gaps commonly needed for jobs/scholarships (e.g., IELTS/TOEFL, passport, reference letters, portfolio URL) in \`missingInfoWarnings\`.

Existing Profile Preferences/Context:
${JSON.stringify(currentProfile)}

Documents Inventory:`,
  ];

  for (const doc of documents) {
    parts.push(
      `\n[Document ID: ${doc.id} | Name: ${doc.name} | Category: ${doc.category} | MimeType: ${doc.mimeType}]\nText Content:\n${doc.extractedText.slice(0, 48000)}`
    );
    if (
      doc.rawBase64 &&
      (doc.mimeType === "application/pdf" || doc.mimeType.startsWith("image/"))
    ) {
      parts.push({
        inlineData: {
          mimeType: doc.mimeType,
          data: doc.rawBase64,
        },
      });
    }
  }

  try {
    const { data, modelUsed } = await generateStructuredJson<ExtractedProfilePayload>({
      systemInstruction:
        "Extract strictly verified candidate identity data with exact document citations. Output valid JSON matching the schema.",
      contents: parts,
      responseJsonSchema: PROFILE_SCHEMA,
      temperature: 0.1,
    });

    const normalizedCitations = (data.citations || []).map((c) => ({
      ...c,
      confidence:
        c.confidence === "verified" || c.confidence === "inferred" || c.confidence === "missing"
          ? c.confidence
          : ("verified" as const),
    }));

    const mergedProfile: UserProfile = {
      id: currentProfile.id,
      personal: {
        fullName: data.personal.fullName || currentProfile.personal.fullName,
        email: data.personal.email || currentProfile.personal.email,
        phone: data.personal.phone || currentProfile.personal.phone,
        location: data.personal.location || currentProfile.personal.location,
        city: data.personal.city || currentProfile.personal.city,
        country: data.personal.country || currentProfile.personal.country || "",
        nationality: data.personal.nationality || currentProfile.personal.nationality || "",
        linkedinUrl: ensureHttpsUrl(data.personal.linkedinUrl || currentProfile.personal.linkedinUrl),
        githubUrl: ensureHttpsUrl(data.personal.githubUrl || currentProfile.personal.githubUrl),
        portfolioUrl: ensureHttpsUrl(data.personal.portfolioUrl || currentProfile.personal.portfolioUrl),
        summary: data.personal.summary || currentProfile.personal.summary,
      },
      education: mergeEntries(currentProfile.education, data.education, (item) => `${item.institution}|${item.degree}`),
      experience: mergeEntries(currentProfile.experience, data.experience, (item) => `${item.organization}|${item.role}|${item.startDate}`),
      projects: mergeEntries(currentProfile.projects, data.projects, (item) => item.name),
      skills: mergeEntries(currentProfile.skills, data.skills, (item) => item),
      certifications: mergeEntries(currentProfile.certifications, data.certifications, (item) => item),
      languages: mergeEntries(currentProfile.languages, data.languages, (item) => item),
      preferences: currentProfile.preferences,
      citations: [...currentProfile.citations, ...normalizedCitations],
      missingInfoWarnings: data.missingInfoWarnings || [],
      updatedAt: new Date().toISOString(),
    };

    return { profile: mergedProfile, mode: "gemini", modelUsed };
  } catch {
    return fallbackProfileExtraction(documents, currentProfile, "fallback-parser");
  }
}

function fallbackVoiceUpdate(
  spokenText: string,
  currentProfile: UserProfile,
  modelUsed: string
): {
  profile: UserProfile;
  assistantReply: string;
  mode: "fallback";
  modelUsed: string;
} {
  const lower = spokenText.toLowerCase();
  const addedSkills = KNOWN_SKILLS.filter((s) => lower.includes(s.toLowerCase()));
  const emailMatch = spokenText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);

  const updated: UserProfile = {
    ...currentProfile,
    personal: {
      ...currentProfile.personal,
      email: emailMatch?.[0] || currentProfile.personal.email,
      summary: `${currentProfile.personal.summary} ${spokenText}`.trim(),
    },
    skills: Array.from(new Set([...currentProfile.skills, ...addedSkills])),
    updatedAt: new Date().toISOString(),
  };

  return {
    profile: updated,
    assistantReply: `Saved your voice/text update to your profile (${modelUsed}).`,
    mode: "fallback",
    modelUsed,
  };
}

export async function runVoiceProfileUpdateAgent(
  spokenText: string,
  currentProfile: UserProfile
): Promise<{
  profile: UserProfile;
  assistantReply: string;
  mode: "gemini" | "fallback";
  modelUsed: string;
}> {
  if (!isGeminiConfigured()) {
    return fallbackVoiceUpdate(spokenText, currentProfile, "offline-parser");
  }

  const schema = {
    type: Type.OBJECT,
    properties: {
      assistantReply: { type: Type.STRING },
      updatedPersonalSummary: { type: Type.STRING },
      addedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      addedCertifications: { type: Type.ARRAY, items: { type: Type.STRING } },
      city: { type: Type.STRING },
      minimumSalaryUsd: { type: Type.NUMBER },
      targetDomains: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ["assistantReply", "updatedPersonalSummary", "addedSkills", "addedCertifications"],
  };

  try {
    const { data, modelUsed } = await generateStructuredJson<{
      assistantReply: string;
      updatedPersonalSummary: string;
      addedSkills: string[];
      addedCertifications: string[];
      city?: string;
      minimumSalaryUsd?: number;
      targetDomains?: string[];
    }>({
      systemInstruction:
        "You are an inclusive, bilingual (English + Urdu / Roman Urdu) Accessibility Profile Assistant for AutoApply AI. Understand spoken user updates and cleanly merge new verified skills, summary details, city, salary expectations, or domains without deleting existing facts.",
      contents: `Current Profile: ${JSON.stringify(currentProfile)}
Spoken / Typed User Update (may be English, Urdu, or Roman Urdu):
"${spokenText}"`,
      responseJsonSchema: schema,
      temperature: 0.2,
    });

    const mergedSkills = Array.from(new Set([...currentProfile.skills, ...(data.addedSkills || [])]));
    const mergedCerts = Array.from(
      new Set([...currentProfile.certifications, ...(data.addedCertifications || [])])
    );
    const mergedDomains = data.targetDomains?.length
      ? Array.from(new Set([...currentProfile.preferences.domains, ...data.targetDomains]))
      : currentProfile.preferences.domains;

    const updated: UserProfile = {
      ...currentProfile,
      personal: {
        ...currentProfile.personal,
        city: data.city || currentProfile.personal.city,
        summary: data.updatedPersonalSummary || currentProfile.personal.summary,
      },
      skills: mergedSkills,
      certifications: mergedCerts,
      preferences: {
        ...currentProfile.preferences,
        minimumSalaryUsd: data.minimumSalaryUsd || currentProfile.preferences.minimumSalaryUsd,
        domains: mergedDomains,
      },
      citations: [
        {
          field: "voice_intake",
          value: spokenText.slice(0, 120),
          sourceDocId: `voice_${Date.now()}`,
          sourceDocName: "Accessibility Voice Intake",
          excerpt: spokenText.slice(0, 180),
          confidence: "verified",
        },
        ...currentProfile.citations,
      ],
      updatedAt: new Date().toISOString(),
    };

    return {
      profile: updated,
      assistantReply: data.assistantReply,
      mode: "gemini",
      modelUsed,
    };
  } catch {
    return fallbackVoiceUpdate(spokenText, currentProfile, "fallback-parser");
  }
}
