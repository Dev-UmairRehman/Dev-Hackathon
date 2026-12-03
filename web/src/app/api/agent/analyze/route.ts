import { NextRequest, NextResponse } from "next/server";
import { runEligibilityAnalysisAgent } from "@/lib/agents/eligibilityAgent";
import { getProfile, logAgentStep, saveOpportunity } from "@/lib/db";
import { safeFetchPublicOpportunity } from "@/lib/scraper";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      url?: string;
      rawText?: string;
      screenshotBase64?: string;
      screenshotMimeType?: string;
    };

    const url = (body.url || "").trim();
    let rawText = (body.rawText || "").trim();
    let fetchWarning: string | undefined;

    if (url && !rawText) {
      const fetched = await safeFetchPublicOpportunity(url);
      if (fetched.ok && fetched.text) {
        rawText = `Page Title: ${fetched.title}\n\n${fetched.text}`;
      } else {
        fetchWarning = fetched.error;
        if (!body.screenshotBase64) {
          return NextResponse.json(
            {
              blocked: fetched.blocked,
              capability: fetched.capability,
              error:
                fetched.error ||
                "Could not read page automatically. Paste the job/scholarship description or upload a screenshot.",
            },
            { status: 422 }
          );
        }
      }
    }

    if (!rawText && !body.screenshotBase64) {
      return NextResponse.json(
        { error: "Provide an opportunity URL, pasted listing text, or a screenshot." },
        { status: 400 }
      );
    }

    const profile = await getProfile();
    const result = await runEligibilityAnalysisAgent({
      url,
      rawText: rawText || "Analyze the attached opportunity screenshot.",
      screenshotBase64: body.screenshotBase64,
      screenshotMimeType: body.screenshotMimeType,
      profile,
    });

    const saved = await saveOpportunity(result.opportunity);

    await logAgentStep({
      agent: "Eligibility Intelligence Agent",
      action: `Analyzed ${saved.title}`,
      detail: `Match score: ${saved.matchScore}% (${saved.recommendation}) via ${result.modelUsed}.`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      opportunity: saved,
      fetchWarning,
      mode: result.mode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Opportunity analysis failed" },
      { status: 500 }
    );
  }
}
