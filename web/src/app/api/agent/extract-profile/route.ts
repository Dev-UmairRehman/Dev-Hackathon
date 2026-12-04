import { NextResponse } from "next/server";
import { runProfileExtractionAgent } from "@/lib/agents/profileAgent";
import { getProfile, listDocuments, logAgentStep, saveProfile } from "@/lib/db";

export async function POST() {
  try {
    const docs = await listDocuments();
    if (docs.length === 0) {
      return NextResponse.json(
        { error: "Your Profile has no uploaded documents yet. Upload a CV, transcript, or certificate first." },
        { status: 400 }
      );
    }

    const current = await getProfile();
    const result = await runProfileExtractionAgent(docs, current);
    const saved = await saveProfile(result.profile);

    await logAgentStep({
      agent: "Profile & Evidence Agent",
      action: "Re-extracted Identity Profile",
      detail: `Synthesized ${saved.skills.length} skills, ${saved.education.length} education entries, and ${saved.citations.length} citations (${result.modelUsed}).`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      profile: saved,
      mode: result.mode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Profile extraction failed" },
      { status: 500 }
    );
  }
}
