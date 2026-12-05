import { Type } from "@google/genai";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import { detectDomainCapability } from "@/lib/scraper";
import type {
  FormFieldInput,
  MappedFormField,
  SmartMemoryItem,
  UserProfile,
} from "@/lib/types";

const FORM_MAP_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    opportunityTitle: { type: Type.STRING },
    organizationName: { type: Type.STRING },
    matchScore: { type: Type.INTEGER },
    matchNote: { type: Type.STRING },
    mappings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          value: { type: Type.STRING },
          source: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
          evidenceNote: { type: Type.STRING },
          action: { type: Type.STRING },
        },
        required: ["id", "label", "value", "source", "confidence", "evidenceNote", "action"],
      },
    },
  },
  required: ["opportunityTitle", "organizationName", "matchScore", "matchNote", "mappings"],
};

export interface VaultDocumentHint {
  id: string;
  name: string;
  mimeType: string;
  category: string;
  hasBinary: boolean;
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

function resolveFileFieldMapping(
  f: FormFieldInput,
  documents: VaultDocumentHint[]
): MappedFormField {
  const labelKey = `${f.label} ${f.name} ${f.placeholder}`.toLowerCase();
  const fullKey = `${labelKey} ${f.helperText || ""}`.toLowerCase();
  const binaryDocs = documents.filter((d) => d.hasBinary);

  let matched: VaultDocumentHint | undefined;
  if (/passport|cnic|national\s*id|identity|(?:^|[^a-z])id(?:[^a-z]|$)/i.test(labelKey)) {
    matched = binaryDocs.find(
      (d) =>
        d.category === "identity" ||
        /passport|cnic|identity|(?:^|[^a-z])id(?:[^a-z]|$)/i.test(d.name)
    );
  } else if (/transcript|degree|diploma|marksheet/i.test(labelKey)) {
    matched = binaryDocs.find(
      (d) => d.category === "transcript" || /transcript|degree|diploma/i.test(d.name)
    );
  } else if (/certificate|ielts|toefl|award/i.test(labelKey)) {
    matched = binaryDocs.find(
      (d) => d.category === "certificate" || /cert|ielts|toefl/i.test(d.name)
    );
  } else if (/experience\s*letter|recommendation|reference/i.test(labelKey)) {
    matched = binaryDocs.find(
      (d) =>
        d.category === "experience_letter" ||
        /experience|recommendation|reference/i.test(d.name)
    );
  } else if (
    /photo|image|headshot|avatar|portrait|picture/i.test(labelKey) ||
    (/(?:image\/|[.]png|[.]jpe?g)/i.test(fullKey) &&
      !/resume|curriculum|cv|cover|authorization|visa|license|tax|document/i.test(labelKey))
  ) {
    matched = binaryDocs.find(
      (d) =>
        d.category === "photo" ||
        d.mimeType.startsWith("image/") ||
        /photo|image|headshot|portrait|avatar|pic/i.test(d.name)
    );
  } else if (
    /resume|curriculum|(?:^|[^a-z])cv(?:[^a-z]|$)/i.test(labelKey) &&
    !/cover/i.test(labelKey)
  ) {
    matched =
      binaryDocs.find((d) => d.category === "resume" || /cv|resume/i.test(d.name)) ||
      binaryDocs.find(
        (d) =>
          d.mimeType === "application/pdf" ||
          d.mimeType.includes("wordprocessingml") ||
          /[.]docx?$/i.test(d.name)
      );
  }

  if (matched) {
    return {
      id: f.id,
      label: f.label || f.name || "Document Upload",
      value: matched.name,
      source: "verified_profile",
      confidence: 0.95,
      evidenceNote: `Ready from Profile: ${matched.name}`,
      action: "fill",
      vaultDocId: matched.id,
      vaultDocName: matched.name,
    };
  }

  const labelName = f.label || f.name || "Document / Image";
  return {
    id: f.id,
    label: labelName,
    value: "",
    source: "needs_user_input",
    confidence: 0.2,
    evidenceNote: `Required "${labelName}" is missing in your Profile — please upload it in the Profile tab.`,
    action: "manual_upload",
  };
}

function heuristicFallbackMap(
  fields: FormFieldInput[],
  profile: UserProfile,
  memory: SmartMemoryItem[],
  pageTitle: string,
  documents: VaultDocumentHint[] = []
): MappedFormField[] {
  return fields.map((f) => {
    const key = `${f.label} ${f.name} ${f.placeholder} ${f.helperText || ""}`.toLowerCase();

    if (f.type === "file") {
      return resolveFileFieldMapping(f, documents);
    }

    const memHit = memory.find((m) => {
      try {
        return new RegExp(m.questionPattern, "i").test(key);
      } catch {
        return false;
      }
    });
    if (memHit) {
      return {
        id: f.id,
        label: f.label || f.name,
        value: memHit.approvedAnswer,
        source: "smart_memory",
        confidence: 0.94,
        evidenceNote: `Reused from Smart Memory (${memHit.canonicalQuestion})`,
        action: f.type === "select" ? "select" : "fill",
      };
    }

    let value = "";
    let source: MappedFormField["source"] = "verified_profile";
    let evidenceNote = "Matched from Verified Profile";
    let action: MappedFormField["action"] = f.type === "select" ? "select" : f.type === "checkbox" ? "check" : "fill";

    if (/full.?name|applicant.?name|^name$/i.test(key)) {
      value = profile.personal.fullName;
    } else if (/email/i.test(key)) {
      value = profile.personal.email;
    } else if (/phone|mobile|whatsapp|contact/i.test(key)) {
      value = profile.personal.phone;
    } else if (/linkedin/i.test(key)) {
      value = ensureHttpsUrl(profile.personal.linkedinUrl);
    } else if (/github/i.test(key)) {
      value = ensureHttpsUrl(profile.personal.githubUrl);
    } else if (/portfolio|website/i.test(key)) {
      value = ensureHttpsUrl(profile.personal.portfolioUrl);
    } else if (/country|citizenship|nationality/i.test(key)) {
      value = /citizenship|nationality/i.test(key) ? profile.personal.nationality : profile.personal.country;
    } else if (/city|location|address/i.test(key)) {
      value = profile.personal.location || profile.personal.city;
    } else if (/university|institution|college/i.test(key)) {
      value = profile.education[0]?.institution || "";
    } else if (/degree|qualification|program/i.test(key)) {
      value = profile.education[0]?.degree || "";
    } else if (/cgpa|gpa|grade/i.test(key)) {
      value = profile.education[0]?.cgpaOrGrade || "";
    } else if (/arrangement|work.?mode|remote/i.test(key)) {
      value = profile.preferences.workModes[0] || "";
    } else if (/experience.*year|years.*experience|experience_years/i.test(key) || (f.type === "select" && /experience/i.test(key))) {
      const years = computeVerifiedExperienceYears(profile);
      value = years > 0 ? String(years) : "";
    } else if (f.type === "select" && /track|domain/i.test(key)) {
      value = profile.preferences.domains[0] || "";
    } else if (/project.?title/i.test(key)) {
      value = profile.projects[0]?.name || "";
    } else if (/skill/i.test(key)) {
      value = profile.skills.join(", ");
    } else if (/why|motivation|statement|describe|cover|experience|project/i.test(key)) {
      source = "ai_generated";
      evidenceNote = "Drafted from your verified profile for this page";
      value = `With my ${profile.education[0]?.degree || "academic"} background${profile.education[0]?.cgpaOrGrade ? ` (${profile.education[0].cgpaOrGrade})` : ""} and experience in ${profile.skills.slice(0, 5).join(", ") || "relevant technologies"}, I am excited to apply for ${pageTitle}.`;
    } else if (f.type === "checkbox" && /confirm|agree|accurate|consent/i.test(key)) {
      value = "true";
      evidenceNote = "Standard accuracy confirmation (review before submitting)";
    } else {
      source = "needs_user_input";
      evidenceNote = "Not found in Vault — please fill manually";
      action = "ask_user";
    }

    if (f.type === "select" && f.options && f.options.length > 0 && value) {
      const matchedOpt = f.options.find(
        (opt) =>
          opt.toLowerCase().includes(value.toLowerCase()) ||
          value.toLowerCase().includes(opt.toLowerCase())
      );
      value = matchedOpt || "";
    }

    return {
      id: f.id,
      label: f.label || f.name || f.placeholder || f.id,
      value,
      source: value ? source : "needs_user_input",
      confidence: value ? (source === "verified_profile" ? 0.97 : 0.84) : 0.2,
      evidenceNote,
      action: value ? action : "ask_user",
    };
  });
}

function computeVerifiedExperienceYears(profile: UserProfile): number {
  let totalMonths = 0;
  const now = new Date();
  for (const exp of profile.experience || []) {
    const startMatch = exp.startDate?.match(/(\d{4})(?:-(\d{1,2}))?/);
    if (!startMatch) continue;
    const startYear = Number(startMatch[1]);
    const startMonth = startMatch[2] ? Number(startMatch[2]) : 1;
    let endYear = now.getFullYear();
    let endMonth = now.getMonth() + 1;
    if (!exp.isCurrent && !/present|current/i.test(exp.endDate || "")) {
      const endMatch = exp.endDate?.match(/(\d{4})(?:-(\d{1,2}))?/);
      if (endMatch) {
        endYear = Number(endMatch[1]);
        endMonth = endMatch[2] ? Number(endMatch[2]) : 12;
      }
    }
    const months = Math.max(1, (endYear - startYear) * 12 + (endMonth - startMonth) + 1);
    totalMonths += months;
  }
  return Math.round((totalMonths / 12) * 10) / 10;
}

export async function runDynamicFormCopilotAgent(input: {
  url: string;
  pageTitle: string;
  pageContextText: string;
  fields: FormFieldInput[];
  profile: UserProfile;
  memory: SmartMemoryItem[];
  documents?: VaultDocumentHint[];
}): Promise<{
  opportunityTitle: string;
  organizationName: string;
  matchScore: number;
  matchNote: string;
  capability: ReturnType<typeof detectDomainCapability>;
  mappings: MappedFormField[];
  mode: "gemini" | "fallback";
  modelUsed: string;
}> {
  const capability = detectDomainCapability(input.url);
  const documents = input.documents || [];

  const fallbackResult = {
    opportunityTitle: input.pageTitle || "Detected Application Form",
    organizationName: capability.domain,
    matchScore: 80,
    matchNote: "Mapped using Verified Profile (deterministic fallback).",
    capability,
    mappings: heuristicFallbackMap(
      input.fields,
      input.profile,
      input.memory,
      input.pageTitle,
      documents
    ),
    mode: "fallback" as const,
  };

  if (!isGeminiConfigured() || input.fields.length === 0) {
    return { ...fallbackResult, modelUsed: "offline-mapper" };
  }

  const verifiedYears = computeVerifiedExperienceYears(input.profile);

  try {
    const { data, modelUsed } = await generateStructuredJson<{
      opportunityTitle: string;
      organizationName: string;
      matchScore: number;
      matchNote: string;
      mappings: MappedFormField[];
    }>({
      systemInstruction: `You are the AutoApply AI Dynamic Form Intelligence Agent inside the user's browser Copilot.
Given live DOM form fields (labels, types, options, helper text) from ANY unfamiliar website, map every field accurately to the candidate's Verified Profile and uploaded Profile documents.
STRICT RULES:
1. Preserve exact \`id\` for every field.
2. For \`select\` / \`radio\` fields with \`options\`, output a \`value\` that EXACTLY matches one of the provided \`options\`.
3. For \`checkbox\` fields, output "true" or "false".
4. For \`file\` inputs, note which Profile document (CV, photo, transcript, passport) applies; our file resolver attaches matched files automatically.
5. NEVER fabricate or inflate numbers (like Passport ID, CNIC, IELTS score, or years of experience). For years-of-experience questions, strictly use \`computedVerifiedExperienceYears\` (${verifiedYears} years — e.g. "${Math.max(1, Math.round(verifiedYears))}" if integer required, or "${verifiedYears}"). If unknown, set \`value: ""\`, \`source: "needs_user_input"\`, \`action: "ask_user"\`, \`confidence: 0.1\`.
6. Use \`"verified_profile"\` for factual profile fields, and \`"ai_generated"\` for tailored open-ended essay/motivation responses grounded in the user's real background.`,
      contents: `Page URL: ${input.url}
Page Title: ${input.pageTitle}
Current Date: ${new Date().toISOString().slice(0, 10)}
computedVerifiedExperienceYears: ${verifiedYears}
Visible Page Context:
${input.pageContextText.slice(0, 5000)}

Detected DOM Form Fields:
${JSON.stringify(input.fields)}

Verified Candidate Profile:
${JSON.stringify(input.profile)}`,
      responseJsonSchema: FORM_MAP_SCHEMA,
      temperature: 0.15,
    });

    const fieldById = new Map(input.fields.map((f) => [f.id, f]));

    const normalizedMappings: MappedFormField[] = (data.mappings || []).map((m) => {
      const field = fieldById.get(m.id);
      if (field?.type === "file") {
        return resolveFileFieldMapping(field, documents);
      }
      const normalizedValue =
        field?.type === "url" || /linkedin|github|portfolio|website/i.test(m.label || "")
          ? ensureHttpsUrl(m.value)
          : m.value;
      return {
        ...m,
        value: normalizedValue,
        source: (["verified_profile", "smart_memory", "ai_generated", "needs_user_input"].includes(
          m.source
        )
          ? m.source
          : "ai_generated") as MappedFormField["source"],
        action: (["fill", "select", "check", "manual_upload", "ask_user"].includes(m.action)
          ? m.action
          : "fill") as MappedFormField["action"],
      };
    });

    return {
      opportunityTitle: data.opportunityTitle || input.pageTitle,
      organizationName: data.organizationName || capability.domain,
      matchScore: Math.max(0, Math.min(100, data.matchScore)),
      matchNote: data.matchNote,
      capability,
      mappings: normalizedMappings,
      mode: "gemini",
      modelUsed,
    };
  } catch {
    return { ...fallbackResult, modelUsed: "fallback-mapper" };
  }
}
