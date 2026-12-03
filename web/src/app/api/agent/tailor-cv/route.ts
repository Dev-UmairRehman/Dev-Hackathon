import { NextRequest, NextResponse } from "next/server";
import { runTailorCvAgent } from "@/lib/agents/eligibilityAgent";
import { getApplication, getProfile, logAgentStep, saveApplication } from "@/lib/db";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { applicationId?: string };
    if (!body.applicationId) {
      return NextResponse.json({ error: "Missing applicationId" }, { status: 400 });
    }

    const [application, profile] = await Promise.all([
      getApplication(body.applicationId),
      getProfile(),
    ]);

    if (!application) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    const result = await runTailorCvAgent({ application, profile });
    const updated = await saveApplication({
      ...application,
      tailoredCv: result.tailoredCv,
    });

    await logAgentStep({
      agent: "Tailored CV Agent",
      action: `Generated tailored CV for ${updated.title}`,
      detail: `Created ATS-ready resume grounded in verified Vault facts (${result.modelUsed}).`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      tailoredCv: result.tailoredCv,
      application: updated,
      mode: result.mode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to tailor CV" },
      { status: 500 }
    );
  }
}
