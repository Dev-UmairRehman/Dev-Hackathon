import {
  runApplicationPreparationAgent,
  runEligibilityAnalysisAgent,
  runTailorCvAgent,
} from "@/lib/agents/eligibilityAgent";
import {
  getProfile,
  listApplications,
  listDocuments,
  logAgentStep,
  saveApplication,
  saveOpportunity,
} from "@/lib/db";
import {
  type DomainCapability,
  normalizeOpportunityUrl,
  safeFetchPublicOpportunity,
} from "@/lib/scraper";
import type {
  ApplicationRecord,
  Opportunity,
  UserProfile,
  VaultDocument,
} from "@/lib/types";
import { canonicalApplicationUrl, applicationIdForUrl } from "@/lib/applicationIdentity";

export interface AnalyzeRequestInput {
  url?: string;
  rawText?: string;
  screenshotBase64?: string;
  screenshotMimeType?: string;
}

export type AnalyzeOutcome =
  | {
      ok: true;
      opportunity: Opportunity;
      fetchWarning?: string;
      mode: "gemini" | "fallback";
      modelUsed: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
      blocked?: boolean;
      capability?: DomainCapability;
    };

function hasMatchingVaultUpload(
  requirementLabel: string,
  docs: VaultDocument[],
  profile: UserProfile
): boolean {
  const req = requirementLabel.toLowerCase();

  if (/image|photo|headshot|portrait|avatar|picture/i.test(req)) {
    return docs.some(
      (d) =>
        d.category === "photo" ||
        d.mimeType.startsWith("image/") ||
        /photo|image|headshot|portrait|avatar|pic/i.test(d.name)
    );
  }
  if (/passport|national\s*id|cnic|identity/i.test(req)) {
    return docs.some(
      (d) =>
        d.category === "identity" || /passport|cnic|identity|\bid\b/i.test(d.name)
    );
  }
  if (/transcript|degree|diploma|marksheet/i.test(req)) {
    return docs.some(
      (d) =>
        d.category === "transcript" || /transcript|degree|diploma/i.test(d.name)
    );
  }
  if (/experience\s*letter|recommendation|reference/i.test(req)) {
    return docs.some(
      (d) =>
        d.category === "experience_letter" ||
        /experience|reference|recommendation/i.test(d.name)
    );
  }
  if (/certificate|ielts|toefl|gre|sat|award/i.test(req)) {
    return (
      profile.certifications.length > 0 ||
      docs.some(
        (d) =>
          d.category === "certificate" ||
          /cert|ielts|toefl|gre|sat|award/i.test(d.name)
      )
    );
  }
  if (/resume|cv/i.test(req)) {
    return docs.some(
      (d) => d.category === "resume" || /cv|resume/i.test(d.name)
    );
  }
  if (/cover\s*letter|statement\s*of\s*purpose|sop|essay|job\s*application|online\s*application|application\s*form/i.test(req)) {
    // AutoApply AI prepares cover letters, statements, and online applications directly
    return true;
  }

  const words = req.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  if (docs.length === 0) return false;
  return words.some((w) => docs.some((d) => d.name.toLowerCase().includes(w)));
}

export function findMissingRequiredUploads(
  opp: Pick<Opportunity, "requiredDocuments" | "requirements">,
  docs: VaultDocument[],
  profile: UserProfile
): string[] {
  const candidates = new Set<string>(opp.requiredDocuments || []);

  for (const req of opp.requirements || []) {
    if (
      req.category === "document" ||
      (req.status === "missing" &&
        /upload|image|photo|transcript|passport|certificate|cv|resume|portfolio|id\b/i.test(
          req.requirement
        ))
    ) {
      candidates.add(req.requirement);
    }
  }

  const missing: string[] = [];
  for (const label of candidates) {
    const clean = label.trim();
    if (!clean) continue;
    if (!hasMatchingVaultUpload(clean, docs, profile)) {
      missing.push(clean);
    }
  }
  return missing;
}

export async function analyzeAndSaveOpportunity(
  input: AnalyzeRequestInput
): Promise<AnalyzeOutcome> {
  const url = normalizeOpportunityUrl(input.url || "");
  let rawText = (input.rawText || "").trim();
  let targetApplyUrl = url;
  let fetchWarning: string | undefined;

  if (url && !rawText) {
    const fetched = await safeFetchPublicOpportunity(url);
    if (fetched.ok && fetched.text) {
      rawText = `Page Title: ${fetched.title}\n\n${fetched.text}`;
      if (
        fetched.applyUrl &&
        /\/apply|greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|docs\.google\.com\/forms/i.test(
          fetched.applyUrl
        )
      ) {
        targetApplyUrl = fetched.applyUrl;
      }
    } else {
      fetchWarning = fetched.error;
      if (!input.screenshotBase64) {
        return {
          ok: false,
          status: 422,
          blocked: fetched.blocked,
          capability: fetched.capability,
          error:
            fetched.error ||
            "Could not read page automatically. Paste the job/scholarship description or upload a screenshot.",
        };
      }
    }
  }

  if (!rawText && !input.screenshotBase64) {
    return {
      ok: false,
      status: 400,
      error: "Provide an opportunity URL, pasted listing text, or a screenshot.",
    };
  }

  const [profile, docs] = await Promise.all([getProfile(), listDocuments()]);
  const result = await runEligibilityAnalysisAgent({
    url: targetApplyUrl || url,
    rawText: rawText || "Analyze the attached opportunity screenshot.",
    screenshotBase64: input.screenshotBase64,
    screenshotMimeType: input.screenshotMimeType,
    profile,
  });

  const missingRequiredUploads = findMissingRequiredUploads(
    result.opportunity,
    docs,
    profile
  );

  const saved = await saveOpportunity({
    ...result.opportunity,
    missingRequiredUploads,
  });

  await logAgentStep({
    agent: "Eligibility Intelligence Agent",
    action: `Analyzed ${saved.title}`,
    detail: `Match score: ${saved.matchScore}% (${saved.recommendation}) via ${result.modelUsed}.`,
    timestamp: new Date().toISOString(),
  });

  return {
    ok: true,
    opportunity: saved,
    fetchWarning,
    mode: result.mode,
    modelUsed: result.modelUsed,
  };
}

export async function prepareAndTailorForOpportunity(
  opportunity: Opportunity
): Promise<{
  application: ApplicationRecord;
  mode: "gemini" | "fallback";
  modelUsed: string;
}> {
  const [profile, docs] = await Promise.all([getProfile(), listDocuments()]);

  if (!profile.personal.fullName.trim() || !profile.personal.email.trim() ||
      (profile.skills.length === 0 && profile.experience.length === 0 && profile.education.length === 0)) {
    throw new Error("Complete your Profile with your name, email and relevant skills, education or experience before preparing an application.");
  }

  const existingApplications = (await listApplications()).filter((app) =>
    canonicalApplicationUrl(app.url) === canonicalApplicationUrl(opportunity.url)
  );
  if (existingApplications.some((app) => app.status === "submitted")) {
    throw new Error("Duplicate application: you already marked this job as submitted. Open Applications to review the existing record.");
  }
  const existingDraft = existingApplications[0];
  const refreshed = await safeFetchPublicOpportunity(opportunity.url);
  if (refreshed.ok && refreshed.text) {
    opportunity = { ...opportunity, description: refreshed.text };
  }

  const prepared = await runApplicationPreparationAgent({
    opportunity,
    profile,
    memory: [],
    availableDocNames: docs.map((d) => d.name),
  });

  const tailored = await runTailorCvAgent({
    application: prepared.application,
    profile,
  });

  const missingRequiredUploads = findMissingRequiredUploads(opportunity, docs, profile);

  const savedApp = await saveApplication({
    ...prepared.application,
    id: existingDraft?.id || applicationIdForUrl(opportunity.url),
    createdAt: existingDraft?.createdAt || prepared.application.createdAt,
    notes: `${existingDraft ? "Duplicate detected: updated your existing draft using the latest Profile instead of creating another application. " : ""}${prepared.application.notes}`,
    tailoredCv: tailored.tailoredCv,
    ...(/take[ -]home assignment/i.test(opportunity.description) ? {
      status: "draft" as const,
      notes: `${existingDraft ? "Duplicate detected: existing draft updated from your latest Profile. " : ""}Employer requires a take-home assignment. Complete and review the deliverables in the full listing before submitting. Generated documents do not complete that requirement.`,
    } : {}),
    missingRequiredUploads,
  });

  await logAgentStep({
    agent: "Application Preparation Agent",
    action: `Prepared & tailored application for ${savedApp.title}`,
    detail: `Completed ${savedApp.fieldsCompleted}/${savedApp.fieldsTotal} answers (${prepared.modelUsed} / ${tailored.modelUsed}).`,
    timestamp: new Date().toISOString(),
  });

  return {
    application: savedApp,
    mode: prepared.mode,
    modelUsed: prepared.modelUsed,
  };
}
