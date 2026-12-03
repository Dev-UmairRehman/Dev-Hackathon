import { NextRequest, NextResponse } from "next/server";
import { runApplicationPreparationAgent } from "@/lib/agents/eligibilityAgent";
import {
  getProfile,
  listDocuments,
  listOpportunities,
  listSmartMemory,
  logAgentStep,
  saveApplication,
} from "@/lib/db";
import type { Opportunity } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      opportunityId?: string;
      opportunity?: Opportunity;
    };

    const opportunity =
      body.opportunity ||
      listOpportunities().find((o) => o.id === body.opportunityId);

    if (!opportunity) {
      return NextResponse.json({ error: "Opportunity not found" }, { status: 404 });
    }

    const profile = getProfile();
    const memory = listSmartMemory();
    const docNames = listDocuments().map((d) => d.name);

    const result = await runApplicationPreparationAgent({
      opportunity,
      profile,
      memory,
      availableDocNames: docNames,
    });

    const saved = saveApplication(result.application);

    logAgentStep({
      agent: "Application Preparation Agent",
      action: `Prepared ${saved.title}`,
      detail: `Completed ${saved.fieldsCompleted}/${saved.fieldsTotal} answers, awaiting human approval (${result.modelUsed}).`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      application: saved,
      mode: result.mode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to prepare application" },
      { status: 500 }
    );
  }
}
