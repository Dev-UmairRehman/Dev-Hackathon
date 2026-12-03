import { NextRequest, NextResponse } from "next/server";
import { deleteOAuthToken, getOAuthToken, logAgentStep, saveOAuthToken } from "@/lib/db";
import {
  getGoogleOAuthUrl,
  getResolvedDriveConfig,
  type GoogleDriveTokenData,
} from "@/lib/drive";

export async function GET(req: NextRequest) {
  const statusOnly = req.nextUrl.searchParams.get("status") === "1";
  const origin = req.nextUrl.origin;
  const [token, cfg] = await Promise.all([
    getOAuthToken<GoogleDriveTokenData>("google_drive"),
    getResolvedDriveConfig(origin),
  ]);

  const configured = Boolean(cfg.clientId && cfg.clientSecret);

  if (statusOnly) {
    return NextResponse.json({
      configured,
      connected: Boolean(token?.access_token),
      userEmail: token?.userEmail || null,
      configSource: cfg.source,
      clientIdHint: cfg.clientId ? `${cfg.clientId.slice(0, 14)}...` : "",
      redirectUri: cfg.redirectUri,
    });
  }

  if (!configured) {
    return NextResponse.json(
      {
        error:
          "Google Drive OAuth is not configured yet. Enter your Client ID and Client Secret in the Data Vault dashboard first.",
      },
      { status: 400 }
    );
  }

  return NextResponse.redirect(await getGoogleOAuthUrl(origin));
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      clientId?: string;
      clientSecret?: string;
      redirectUri?: string;
    };

    const clientId = (body.clientId || "").trim();
    const clientSecret = (body.clientSecret || "").trim();
    const redirectUri =
      (body.redirectUri || "").trim() || `${req.nextUrl.origin}/api/google-drive/callback`;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: "Both Google Client ID and Client Secret are required." },
        { status: 400 }
      );
    }

    await saveOAuthToken("google_drive_config", {
      clientId,
      clientSecret,
      redirectUri,
    });

    await logAgentStep({
      agent: "Google Drive Connector",
      action: "Saved Google OAuth Credentials",
      detail: `Configured OAuth Client (${clientId.slice(0, 14)}...) with redirect ${redirectUri}.`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      configured: true,
      configSource: "dashboard",
      clientIdHint: `${clientId.slice(0, 14)}...`,
      redirectUri,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save Drive credentials" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const clearConfig = req.nextUrl.searchParams.get("clearConfig") === "1";
  await deleteOAuthToken("google_drive");
  if (clearConfig) {
    await deleteOAuthToken("google_drive_config");
  }
  return NextResponse.json({ ok: true });
}
