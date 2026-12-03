import { NextRequest, NextResponse } from "next/server";
import { deleteOAuthToken, getOAuthToken } from "@/lib/db";
import {
  getGoogleOAuthUrl,
  type GoogleDriveTokenData,
  isGoogleDriveConfigured,
} from "@/lib/drive";

export async function GET(req: NextRequest) {
  const statusOnly = req.nextUrl.searchParams.get("status") === "1";
  const token = await getOAuthToken<GoogleDriveTokenData>("google_drive");

  if (statusOnly) {
    return NextResponse.json({
      configured: isGoogleDriveConfigured(),
      connected: Boolean(token?.access_token),
      userEmail: token?.userEmail || null,
    });
  }

  if (!isGoogleDriveConfigured()) {
    return NextResponse.json(
      {
        error:
          "Google Drive OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local, or use direct PDF/document upload in the Vault.",
      },
      { status: 400 }
    );
  }

  const origin = req.nextUrl.origin;
  return NextResponse.redirect(getGoogleOAuthUrl(origin));
}

export async function DELETE() {
  await deleteOAuthToken("google_drive");
  return NextResponse.json({ ok: true });
}
