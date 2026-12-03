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

export async function runProfileExtractionAgent(
  documents: VaultDocument[],
  currentProfile: UserProfile
): Promise<{ profile: UserProfile; mode: "gemini" | "fallback"; modelUsed: string }> {
  if (documents.length === 0) {
    return { profile: currentProfile, mode: "fallback", modelUsed: "none" };
  }

  if (!isGeminiConfigured()) {
    // Deterministic fallback extraction from plain text so local demo works even without API key
    const mergedText = documents.map((d) => `--- ${d.name} ---\n${d.extractedText}`).join("\n\n");
    const emailMatch = mergedText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const phoneMatch = mergedText.match(/(\+?\d[\d\s-]{8,15}\d)/);
    const cgpaMatch = mergedText.match(/(?:CGPA|GPA)[:\s]+([0-9.]+(?:\s*\/\s*[0-9.]+)?)/i);
    const firstLineName = documents[0]?.extractedText.split("\n")[0]?.trim();

    const updated: UserProfile = {
      ...currentProfile,
      personal: {
        ...currentProfile.personal,
        fullName: currentProfile.personal.fullName || (firstLineName && firstLineName.length < 50 ? firstLineName : "Candidate"),
        email: emailMatch?.[0] || currentProfile.personal.email,
        phone: phoneMatch?.[0] || currentProfile.personal.phone,
        summary:
          currentProfile.personal.summary ||
          mergedText.slice(0, 280).replace(/\s+/g, " ").trim(),
      },
      citations: [
        ...currentProfile.citations,
        ...(cgpaMatch
          ? [
              {
                field: "education.cgpaOrGrade",
                value: cgpaMatch[1],
                sourceDocId: documents[0].id,
                sourceDocName: documents[0].name,
                excerpt: cgpaMatch[0],
                confidence: "verified" as const,
              },
            ]
          : []),
      ],
      missingInfoWarnings: [
        "Running in offline parser mode — set GEMINI_API_KEY for full multimodal PDF/image & deep profile synthesis.",
      ],
      updatedAt: new Date().toISOString(),
    };
    return { profile: updated, mode: "fallback", modelUsed: "offline-parser" };
  }

  const parts: Array<string | Part> = [
    `You are the ApplyOS Profile & Evidence Extraction Agent.
Analyze all provided user documents (CVs, transcripts, experience letters, certificates, voice transcripts) and synthesize ONE accurate, structured identity profile.
STRICT GROUNDING RULES:
1. NEVER invent qualifications, grades, dates, companies, or skills not supported by the documents.
2. Preserve existing user-entered fields if documents do not contradict them.
3. For every key fact (degree, CGPA, role, dates, contact info, certifications), add an entry in \`citations\` with \`sourceDocId\`, \`sourceDocName\`, exact short \`excerpt\`, and \`confidence\` ("verified" or "inferred").
4. List important gaps commonly needed for jobs/scholarships (e.g., IELTS/TOEFL, passport, reference letters, portfolio URL) in \`missingInfoWarnings\`.

Existing Profile Preferences/Context:
${JSON.stringify({ personal: currentProfile.personal, skills: currentProfile.skills })}

Documents Inventory:`,
  ];

  for (const doc of documents) {
    parts.push(
      `\n[Document ID: ${doc.id} | Name: ${doc.name} | Category: ${doc.category} | MimeType: ${doc.mimeType}]\nText Content:\n${doc.extractedText.slice(0, 12000)}`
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
    id: "default",
    personal: {
      fullName: data.personal.fullName || currentProfile.personal.fullName,
      email: data.personal.email || currentProfile.personal.email,
      phone: data.personal.phone || currentProfile.personal.phone,
      location: data.personal.location || currentProfile.personal.location,
      city: data.personal.city || currentProfile.personal.city,
      country: data.personal.country || currentProfile.personal.country || "Pakistan",
      nationality: data.personal.nationality || currentProfile.personal.nationality || "Pakistani",
      linkedinUrl: data.personal.linkedinUrl || currentProfile.personal.linkedinUrl,
      githubUrl: data.personal.githubUrl || currentProfile.personal.githubUrl,
      portfolioUrl: data.personal.portfolioUrl || currentProfile.personal.portfolioUrl,
      summary: data.personal.summary || currentProfile.personal.summary,
    },
    education: data.education?.length ? data.education : currentProfile.education,
    experience: data.experience?.length ? data.experience : currentProfile.experience,
    projects: data.projects?.length ? data.projects : currentProfile.projects,
    skills: data.skills?.length ? data.skills : currentProfile.skills,
    certifications: data.certifications?.length ? data.certifications : currentProfile.certifications,
    languages: data.languages?.length ? data.languages : currentProfile.languages,
    preferences: currentProfile.preferences,
    citations: normalizedCitations,
    missingInfoWarnings: data.missingInfoWarnings || [],
    updatedAt: new Date().toISOString(),
  };

  return { profile: mergedProfile, mode: "gemini", modelUsed };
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
    const updated: UserProfile = {
      ...currentProfile,
      personal: {
        ...currentProfile.personal,
        summary: `${currentProfile.personal.summary} ${spokenText}`.trim(),
      },
      updatedAt: new Date().toISOString(),
    };
    return {
      profile: updated,
      assistantReply:
        "Saved your voice note into your profile summary (offline mode — add GEMINI_API_KEY for bilingual Urdu/English structured extraction).",
      mode: "fallback",
      modelUsed: "offline-parser",
    };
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
      "You are an inclusive, bilingual (English + Urdu / Roman Urdu) Accessibility Profile Assistant for ApplyOS. Understand spoken user updates and cleanly merge new verified skills, summary details, city, salary expectations, or domains without deleting existing facts.",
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
}
