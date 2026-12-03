import { NextRequest, NextResponse } from "next/server";
import {
  clearWorkspace,
  deleteDocument,
  getProfile,
  listDocuments,
  logAgentStep,
  saveDocument,
  saveProfile,
  seedDemoWorkspace,
} from "@/lib/db";
import { runProfileExtractionAgent } from "@/lib/agents/profileAgent";
import type { VaultDocument } from "@/lib/types";

export async function GET() {
  const docs = await listDocuments();
  return NextResponse.json({
    documents: docs.map((d) => ({
      ...d,
      rawBase64: undefined,
    })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        action?: "seed_demo" | "clear_all" | "add_text";
        name?: string;
        category?: VaultDocument["category"];
        text?: string;
      };

      if (body.action === "seed_demo") {
        await seedDemoWorkspace();
        const [profile, docs] = await Promise.all([getProfile(), listDocuments()]);
        return NextResponse.json({
          ok: true,
          profile,
          documents: docs.map((d) => ({ ...d, rawBase64: undefined })),
        });
      }

      if (body.action === "clear_all") {
        const empty = await clearWorkspace();
        return NextResponse.json({ ok: true, profile: empty, documents: [] });
      }

      if (body.action === "add_text" && body.text) {
        const doc: VaultDocument = {
          id: `doc_${Date.now()}`,
          name: body.name || `Note_${Date.now()}.txt`,
          mimeType: "text/plain",
          sizeBytes: Buffer.byteLength(body.text, "utf8"),
          source: "upload",
          category: body.category || "resume",
          extractedText: body.text,
          status: "indexed",
          createdAt: new Date().toISOString(),
        };
        await saveDocument(doc);
        const [allDocs, currentProfile] = await Promise.all([listDocuments(), getProfile()]);
        const extracted = await runProfileExtractionAgent(allDocs, currentProfile);
        await saveProfile(extracted.profile);
        await logAgentStep({
          agent: "Profile & Evidence Agent",
          action: `Indexed ${doc.name}`,
          detail: `Re-synthesized identity profile (${extracted.modelUsed}).`,
          timestamp: new Date().toISOString(),
        });
        return NextResponse.json({
          ok: true,
          document: { ...doc, rawBase64: undefined },
          profile: extracted.profile,
          mode: extracted.mode,
          modelUsed: extracted.modelUsed,
        });
      }
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const category =
      (formData.get("category") as VaultDocument["category"]) || "resume";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = file.type || "application/octet-stream";
    const isText =
      mimeType.startsWith("text/") ||
      file.name.endsWith(".txt") ||
      file.name.endsWith(".md") ||
      file.name.endsWith(".json");

    const extractedText = isText
      ? buffer.toString("utf8")
      : `[Uploaded ${mimeType} document: ${file.name} (${Math.round(buffer.length / 1024)} KB) — parsed directly by Gemini Multimodal]`;

    const doc: VaultDocument = {
      id: `doc_${Date.now()}`,
      name: file.name,
      mimeType: isText ? "text/plain" : mimeType,
      sizeBytes: buffer.length,
      source: "upload",
      category,
      extractedText,
      rawBase64: isText ? undefined : buffer.toString("base64"),
      status: "indexed",
      createdAt: new Date().toISOString(),
    };

    await saveDocument(doc);
    const [allDocs, currentProfile] = await Promise.all([listDocuments(), getProfile()]);
    const extracted = await runProfileExtractionAgent(allDocs, currentProfile);
    await saveProfile(extracted.profile);

    await logAgentStep({
      agent: "Profile & Evidence Agent",
      action: `Uploaded & parsed ${file.name}`,
      detail: `Extracted ${extracted.profile.citations.length} verified citations via ${extracted.modelUsed}.`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      document: { ...doc, rawBase64: undefined },
      profile: extracted.profile,
      mode: extracted.mode,
      modelUsed: extracted.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload document" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing document id" }, { status: 400 });
  }
  await deleteDocument(id);
  return NextResponse.json({ ok: true });
}
