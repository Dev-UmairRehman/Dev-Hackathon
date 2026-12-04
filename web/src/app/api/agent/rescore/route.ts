import { NextResponse } from "next/server";
import { runBatchRescoreAgent } from "@/lib/agents/eligibilityAgent";
import {
  getProfile,
  listOpportunities,
  logAgentStep,
  saveOpportunity,
} from "@/lib/db";

export async function POST() {
  try {
    const [profile, existing] = await Promise.all([
      getProfile(),
      listOpportunities(),
    ]);

    if (existing.length === 0) {
      return NextResponse.json(
        {
          error:
            "No opportunities in your list yet. Search with role keywords or paste a job link first.",
        },
        { status: 400 }
      );
    }

    const rescore = await runBatchRescoreAgent({
      opportunities: existing,
      profile,
    });

    for (const opp of rescore.opportunities) {
      await saveOpportunity(opp);
    }

    await logAgentStep({
      agent: "Real-Time Profile Matcher",
      action: `Re-scored ${rescore.opportunities.length} opportunities`,
      detail: `Updated eligibility scores for ${profile.personal.fullName || "your real-time profile"} (${rescore.modelUsed}).`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      opportunities: await listOpportunities(),
      mode: rescore.mode,
      modelUsed: rescore.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Re-scoring failed" },
      { status: 500 }
    );
  }
}
