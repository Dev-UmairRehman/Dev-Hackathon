import { NextRequest, NextResponse } from "next/server";
import {
  clearWorkspace,
  deleteDocument,
  getProfile,
  listDocuments,
  logAgentStep,
  saveDocument,
  saveProfile,
} from "@/lib/db";
import { runProfileExtractionAgent } from "@/lib/agents/profileAgent";
import { extractDocxText } from "@/lib/docx";
import type { VaultDocument } from "@/lib/types";

export async function GET(req: NextRequest) {
  const downloadId = req.nextUrl.searchParams.get("downloadId");
  const docs = await listDocuments();

  if (downloadId) {
    const found = docs.find((d) => d.id === downloadId);
    if (!found) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    return NextResponse.json({
      ok: true,
      document: {
        id: found.id,
        name: found.name,
        mimeType: found.mimeType,
        rawBase64: found.rawBase64 || null,
        extractedText: found.extractedText,
      },
    });
  }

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
        action?: "clear_all" | "add_text";
        name?: string;
        category?: VaultDocument["category"];
        text?: string;
      };

      if (body.action === "clear_all") {
        const empty = await clearWorkspace();
        return NextResponse.json({ ok: true, profile: empty, documents: [] });
      }

      if (body.action === "add_text" && body.text) {
        const doc: VaultDocument = {
          id: `doc_${Date.now()}`,
          name: body.name || `Document_${Date.now()}.txt`,
          mimeType: "text/plain",
          sizeBytes: Buffer.byteLength(body.text, "utf8"),
          source: "upload",
          category: body.category || "resume",
          extractedText: body.text,
          rawBase64: Buffer.from(body.text, "utf8").toString("base64"),
          status: "indexed",
          createdAt: new Date().toISOString(),
        };
        await saveDocument(doc);
        const [allDocs, currentProfile] = await Promise.all([listDocuments(), getProfile()]);
        const extracted = await runProfileExtractionAgent(allDocs, currentProfile);
        await saveProfile(extracted.profile);
        await logAgentStep({
          agent: "Profile Agent",
          action: `Indexed ${doc.name}`,
          detail: `Updated profile (${extracted.modelUsed}).`,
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
    const isDocx =
      mimeType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.name.toLowerCase().endsWith(".docx");
    const isText =
      mimeType.startsWith("text/") ||
      file.name.endsWith(".txt") ||
      file.name.endsWith(".md") ||
      file.name.endsWith(".json");

    const extractedText = isDocx
      ? extractDocxText(buffer) || `[Uploaded DOCX: ${file.name}]`
      : isText
        ? buffer.toString("utf8")
        : `[Uploaded ${mimeType}: ${file.name}]`;

    const resolvedMime =
      isDocx &&
      !mimeType.includes("wordprocessingml")
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : isText
          ? "text/plain"
          : mimeType;

    const doc: VaultDocument = {
      id: `doc_${Date.now()}`,
      name: file.name,
      mimeType: resolvedMime,
      sizeBytes: buffer.length,
      source: "upload",
      category,
      extractedText,
      rawBase64: buffer.toString("base64"),
      status: "indexed",
      createdAt: new Date().toISOString(),
    };

    await saveDocument(doc);
    const [allDocs, currentProfile] = await Promise.all([listDocuments(), getProfile()]);

    // A profile headshot photo carries binary image evidence for form uploads rather than resume text.
    if (
      category === "photo" &&
      mimeType.startsWith("image/") &&
      currentProfile.personal.fullName.trim()
    ) {
      await logAgentStep({
        agent: "Profile Agent",
        action: `Stored photo ${file.name}`,
        detail: "Profile photo ready for automatic attachment in application forms.",
        timestamp: new Date().toISOString(),
      });
      return NextResponse.json({
        ok: true,
        document: { ...doc, rawBase64: undefined },
        profile: currentProfile,
        mode: "direct",
        modelUsed: "binary-photo-vault",
      });
    }

    const extracted = await runProfileExtractionAgent(allDocs, currentProfile);
    await saveProfile(extracted.profile);

    await logAgentStep({
      agent: "Profile Agent",
      action: `Parsed ${file.name}`,
      detail: `${extracted.profile.citations.length} citations (${extracted.modelUsed}).`,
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
