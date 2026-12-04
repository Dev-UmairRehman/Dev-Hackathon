import { NextRequest, NextResponse } from "next/server";
import { runOpportunityDiscoveryAgent } from "@/lib/agents/discoveryAgent";
import {
  clearOpportunities,
  deleteOpportunity,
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

    const missionPrompt = (body.missionPrompt || "").trim();
    const profile = await getProfile();
    const hasProfileInfo =
      profile.skills.length > 0 ||
      profile.preferences.domains.length > 0 ||
      profile.experience.length > 0 ||
      profile.education.length > 0 ||
      Boolean(profile.personal.summary.trim());

    if (!missionPrompt && !hasProfileInfo) {
      return NextResponse.json(
        {
          error:
            "Enter a job role or keywords (e.g. React Developer), or complete your Profile first.",
        },
        { status: 400 }
      );
    }

    const result = await runOpportunityDiscoveryAgent(
      profile,
      missionPrompt,
      Math.min(6, Math.max(2, body.count || 4))
    );

    const existingByUrl = new Map((await listOpportunities()).map((opp) => [opp.url, opp]));
    for (const opp of result.opportunities) {
      const existing = existingByUrl.get(opp.url);
      if (existing) opp.id = existing.id;
      await saveOpportunity(opp);
      existingByUrl.set(opp.url, opp);
    }

    await logAgentStep({
      agent: "Opportunity Discovery Agent",
      action: `Discovered ${result.opportunities.length} opportunities`,
      detail: `Fetched ${result.liveSourceCount} live jobs and ranked against verified profile (${result.modelUsed}).`,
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

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    await deleteOpportunity(id);
  } else {
    await clearOpportunities();
  }
  return NextResponse.json({ ok: true, opportunities: await listOpportunities() });
}
