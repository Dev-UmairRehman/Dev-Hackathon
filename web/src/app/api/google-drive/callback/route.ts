import { NextRequest, NextResponse } from "next/server";
import { logAgentStep, saveOAuthToken } from "@/lib/db";
import { exchangeCodeForTokens } from "@/lib/drive";
import { WORKSPACE_COOKIE_NAME, normalizeWorkspaceId } from "@/lib/workspace";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const stateWs = normalizeWorkspaceId(req.nextUrl.searchParams.get("state")) || undefined;

  if (error) {
    return NextResponse.redirect(
      new URL(`/vault?driveError=${encodeURIComponent(error)}`, req.url)
    );
  }

  if (!code) {
    return NextResponse.redirect(new URL("/vault?driveError=missing_code", req.url));
  }

  try {
    const tokenData = await exchangeCodeForTokens(code, req.nextUrl.origin, stateWs);
    await saveOAuthToken(
      "google_drive",
      tokenData as unknown as Record<string, unknown>,
      stateWs
    );
    await logAgentStep(
      {
        agent: "Google Drive Connector",
        action: "Connected Google Drive",
        detail: `Authorized read-only vault sync${tokenData.userEmail ? ` for ${tokenData.userEmail}` : ""}.`,
        timestamp: new Date().toISOString(),
      },
      stateWs
    );
    const res = NextResponse.redirect(new URL("/vault?driveConnected=1", req.url));
    if (stateWs) {
      res.cookies.set(WORKSPACE_COOKIE_NAME, stateWs, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
        sameSite: "lax",
        httpOnly: true,
      });
    }
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "OAuth failed";
    return NextResponse.redirect(
      new URL(`/vault?driveError=${encodeURIComponent(message)}`, req.url)
    );
  }
}
