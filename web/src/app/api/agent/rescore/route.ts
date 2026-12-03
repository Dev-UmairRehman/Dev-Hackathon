import { NextResponse } from "next/server";
import { runOpportunityDiscoveryAgent } from "@/lib/agents/discoveryAgent";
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
      const discovered = await runOpportunityDiscoveryAgent(
        profile,
        `Find opportunities matching ${profile.preferences.domains.join(", ") || profile.skills.slice(0, 4).join(", ")} for ${profile.personal.location || "Pakistan / Remote"}`,
        4
      );
      for (const opp of discovered.opportunities) {
        await saveOpportunity(opp);
      }
      await logAgentStep({
        agent: "Real-Time Profile Matcher",
        action: `Matched ${discovered.opportunities.length} opportunities for ${profile.personal.fullName || "you"}`,
        detail: `Discovered & scored live roles for your real-time profile (${discovered.modelUsed}).`,
        timestamp: new Date().toISOString(),
      });
      return NextResponse.json({
        ok: true,
        opportunities: await listOpportunities(),
        mode: discovered.mode,
        modelUsed: discovered.modelUsed,
      });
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
