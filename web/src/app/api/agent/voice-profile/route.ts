import { NextRequest, NextResponse } from "next/server";
import { runVoiceProfileUpdateAgent } from "@/lib/agents/profileAgent";
import { getProfile, logAgentStep, saveDocument, saveProfile } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { text?: string };
    if (!body.text || !body.text.trim()) {
      return NextResponse.json({ error: "Please speak or type your profile update." }, { status: 400 });
    }

    const current = await getProfile();
    const result = await runVoiceProfileUpdateAgent(body.text.trim(), current);
    const saved = await saveProfile(result.profile);

    await saveDocument({
      id: `doc_voice_${Date.now()}`,
      name: `Voice_Intake_${new Date().toLocaleDateString("en-CA")}.txt`,
      mimeType: "text/plain",
      sizeBytes: Buffer.byteLength(body.text, "utf8"),
      source: "voice_intake",
      category: "other",
      extractedText: body.text.trim(),
      status: "indexed",
      createdAt: new Date().toISOString(),
    });

    await logAgentStep({
      agent: "Accessibility Voice Agent",
      action: "Processed voice/bilingual update",
      detail: result.assistantReply,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      profile: saved,
      assistantReply: result.assistantReply,
      mode: result.mode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Voice intake failed" },
      { status: 500 }
    );
  }
}
