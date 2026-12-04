import {
  runApplicationPreparationAgent,
  runEligibilityAnalysisAgent,
  runTailorCvAgent,
} from "@/lib/agents/eligibilityAgent";
import {
  getProfile,
  listDocuments,
  listSmartMemory,
  logAgentStep,
  saveApplication,
  saveOpportunity,
} from "@/lib/db";
import {
  type DomainCapability,
  normalizeOpportunityUrl,
  safeFetchPublicOpportunity,
} from "@/lib/scraper";
import type { ApplicationRecord, Opportunity } from "@/lib/types";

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

  const profile = await getProfile();
  const result = await runEligibilityAnalysisAgent({
    url: targetApplyUrl || url,
    rawText: rawText || "Analyze the attached opportunity screenshot.",
    screenshotBase64: input.screenshotBase64,
    screenshotMimeType: input.screenshotMimeType,
    profile,
  });

  const saved = await saveOpportunity(result.opportunity);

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

export async function prepareAndTailorForOpportunity(opportunity: Opportunity): Promise<{
  application: ApplicationRecord;
  mode: "gemini" | "fallback";
  modelUsed: string;
}> {
  const [profile, memory, docs] = await Promise.all([
    getProfile(),
    listSmartMemory(),
    listDocuments(),
  ]);

  const prepared = await runApplicationPreparationAgent({
    opportunity,
    profile,
    memory,
    availableDocNames: docs.map((d) => d.name),
  });

  const tailored = await runTailorCvAgent({
    application: prepared.application,
    profile,
  });

  const savedApp = await saveApplication({
    ...prepared.application,
    tailoredCv: tailored.tailoredCv,
  });

  await logAgentStep({
    agent: "Application Preparation Agent",
    action: `Prepared & tailored CV for ${savedApp.title}`,
    detail: `Completed ${savedApp.fieldsCompleted}/${savedApp.fieldsTotal} answers (${prepared.modelUsed} / ${tailored.modelUsed}).`,
    timestamp: new Date().toISOString(),
  });

  return {
    application: savedApp,
    mode: prepared.mode,
    modelUsed: prepared.modelUsed,
  };
}
