import { NextRequest, NextResponse } from "next/server";
import { WORKSPACE_COOKIE_NAME, normalizeWorkspaceId } from "@/lib/workspace";

export function middleware(req: NextRequest) {
  const headerWs = normalizeWorkspaceId(
    req.headers.get("x-autoapply-workspace") || req.headers.get("x-autoapply-ws")
  );
  const cookieWs = normalizeWorkspaceId(req.cookies.get(WORKSPACE_COOKIE_NAME)?.value);
  const existing = headerWs || cookieWs;
  const ws =
    existing || `ws-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-autoapply-ws", ws);

  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });

  if (!cookieWs && !headerWs) {
    res.cookies.set(WORKSPACE_COOKIE_NAME, ws, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      sameSite: "lax",
      httpOnly: true,
    });
  }

  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
