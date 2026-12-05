import { NextRequest, NextResponse } from "next/server";
import { prepareAndTailorForOpportunity } from "@/lib/agents/analyzePipeline";
import { listOpportunities } from "@/lib/db";
import type { Opportunity } from "@/lib/types";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      opportunityId?: string;
      opportunity?: Opportunity;
    };

    const opportunity =
      body.opportunity ||
      (await listOpportunities()).find((o) => o.id === body.opportunityId);

    if (!opportunity) {
      return NextResponse.json({ error: "Opportunity not found" }, { status: 404 });
    }

    const result = await prepareAndTailorForOpportunity(opportunity);

    return NextResponse.json({
      ok: true,
      application: result.application,
      mode: result.mode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare application" },
      { status: err instanceof Error && err.message.startsWith("Duplicate application:") ? 409 : 500 }
    );
  }
}
