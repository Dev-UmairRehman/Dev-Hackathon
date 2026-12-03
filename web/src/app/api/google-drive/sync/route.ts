import { NextRequest, NextResponse } from "next/server";
import { runProfileExtractionAgent } from "@/lib/agents/profileAgent";
import {
  getOAuthToken,
  getProfile,
  listDocuments,
  logAgentStep,
  saveDocument,
  saveOAuthToken,
  saveProfile,
} from "@/lib/db";
import {
  downloadDriveFile,
  type DriveFileSummary,
  type GoogleDriveTokenData,
  refreshGoogleAccessToken,
} from "@/lib/drive";
import type { VaultDocument } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const stored = await getOAuthToken<GoogleDriveTokenData>("google_drive");
    if (!stored) {
      return NextResponse.json({ error: "Google Drive is not connected" }, { status: 401 });
    }

    const body = (await req.json()) as {
      files: Array<DriveFileSummary & { category?: VaultDocument["category"] }>;
    };

    if (!body.files || body.files.length === 0) {
      return NextResponse.json({ error: "Select at least one Drive file to sync" }, { status: 400 });
    }

    const fresh = await refreshGoogleAccessToken(stored);
    await saveOAuthToken("google_drive", fresh as unknown as Record<string, unknown>);

    const synced: VaultDocument[] = [];
    for (const file of body.files) {
      const downloaded = await downloadDriveFile(fresh.access_token, file);
      const doc: VaultDocument = {
        id: `drive_${file.id}`,
        name: file.name,
        mimeType: downloaded.mimeType,
        sizeBytes: downloaded.sizeBytes,
        source: "google_drive",
        driveFileId: file.id,
        category: file.category || "resume",
        extractedText: downloaded.text,
        rawBase64: downloaded.base64,
        status: "indexed",
        createdAt: new Date().toISOString(),
      };
      await saveDocument(doc);
      synced.push({ ...doc, rawBase64: undefined });
    }

    const [allDocs, currentProfile] = await Promise.all([listDocuments(), getProfile()]);
    const extracted = await runProfileExtractionAgent(allDocs, currentProfile);
    await saveProfile(extracted.profile);

    await logAgentStep({
      agent: "Google Drive Sync + Profile Agent",
      action: `Synced ${synced.length} Drive file(s)`,
      detail: `Updated structured profile with ${extracted.profile.citations.length} verified citations via ${extracted.modelUsed}.`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      synced,
      profile: extracted.profile,
      mode: extracted.mode,
      modelUsed: extracted.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Drive sync failed" },
      { status: 500 }
    );
  }
}
