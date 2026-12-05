import { NextRequest, NextResponse } from "next/server";
import {
  analyzeAndSaveOpportunity,
  prepareAndTailorForOpportunity,
} from "@/lib/agents/analyzePipeline";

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

    const outcome = await analyzeAndSaveOpportunity(body);
    if (!outcome.ok) {
      return NextResponse.json(
        {
          blocked: outcome.blocked,
          capability: outcome.capability,
          error: outcome.error,
        },
        { status: outcome.status }
      );
    }

    const prepared = await prepareAndTailorForOpportunity(outcome.opportunity);

    return NextResponse.json({
      ok: true,
      opportunity: outcome.opportunity,
      application: prepared.application,
      fetchWarning: outcome.fetchWarning,
      mode: prepared.mode,
      modelUsed: prepared.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Quick apply preparation failed" },
      { status: err instanceof Error && err.message.startsWith("Duplicate application:") ? 409 : 500 }
    );
  }
}
