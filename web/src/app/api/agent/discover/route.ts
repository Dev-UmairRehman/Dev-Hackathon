import { NextRequest, NextResponse } from "next/server";
import { runOpportunityDiscoveryAgent } from "@/lib/agents/discoveryAgent";
import {
  getProfile,
  listOpportunities,
  logAgentStep,
  saveOpportunity,
} from "@/lib/db";

export async function GET() {
  const opportunities = await listOpportunities();
  return NextResponse.json({ opportunities });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      missionPrompt?: string;
      count?: number;
    };

    const profile = await getProfile();
    const result = await runOpportunityDiscoveryAgent(
      profile,
      body.missionPrompt || "",
      Math.min(6, Math.max(2, body.count || 4))
    );

    for (const opp of result.opportunities) {
      await saveOpportunity(opp);
    }

    await logAgentStep({
      agent: "Opportunity Discovery Agent",
      action: `Discovered ${result.opportunities.length} opportunities`,
      detail: `Fetched ${result.liveSourceCount} live remote jobs from Remotive and ranked against verified profile (${result.modelUsed}).`,
      timestamp: new Date().toISOString(),
    });

    const opportunities = await listOpportunities();
    return NextResponse.json({
      ok: true,
      discovered: result.opportunities,
      liveSourceCount: result.liveSourceCount,
      opportunities,
      mode: result.mode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Discovery failed" },
      { status: 500 }
    );
  }
}
