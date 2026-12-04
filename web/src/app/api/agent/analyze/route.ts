import { NextRequest, NextResponse } from "next/server";
import { analyzeAndSaveOpportunity } from "@/lib/agents/analyzePipeline";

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

    return NextResponse.json(outcome);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Opportunity analysis failed" },
      { status: 500 }
    );
  }
}
