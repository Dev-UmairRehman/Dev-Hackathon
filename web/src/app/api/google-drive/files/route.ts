import { NextResponse } from "next/server";
import { getOAuthToken, saveOAuthToken } from "@/lib/db";
import {
  type GoogleDriveTokenData,
  listDriveDocuments,
  refreshGoogleAccessToken,
} from "@/lib/drive";

export async function GET() {
  try {
    const stored = await getOAuthToken<GoogleDriveTokenData>("google_drive");
    if (!stored) {
      return NextResponse.json({ error: "Google Drive is not connected" }, { status: 401 });
    }
    const fresh = await refreshGoogleAccessToken(stored);
    await saveOAuthToken("google_drive", fresh as unknown as Record<string, unknown>);
    const files = await listDriveDocuments(fresh.access_token);
    return NextResponse.json({ files });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list Google Drive files" },
      { status: 500 }
    );
  }
}
