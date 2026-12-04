import { NextRequest, NextResponse } from "next/server";
import { WORKSPACE_COOKIE_NAME, normalizeWorkspaceId } from "@/lib/workspace";

function applyCorsHeaders(req: NextRequest, res: NextResponse): NextResponse {
  if (!req.nextUrl.pathname.startsWith("/api/")) return res;
  const origin = req.headers.get("origin");
  if (!origin) return res;

  const allowedOrigin =
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:") ||
    origin.startsWith("https://");
  if (!allowedOrigin) return res;

  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Credentials", "true");
  res.headers.set("Vary", "Origin");
  res.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-AutoApply-Client, X-AutoApply-Workspace, X-AutoApply-Ws"
  );
  return res;
}

export function middleware(req: NextRequest) {
  if (req.method === "OPTIONS" && req.nextUrl.pathname.startsWith("/api/")) {
    return applyCorsHeaders(req, new NextResponse(null, { status: 204 }));
  }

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

  return applyCorsHeaders(req, res);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
