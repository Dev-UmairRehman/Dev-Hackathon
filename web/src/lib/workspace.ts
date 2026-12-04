import { cookies, headers } from "next/headers";

const SAFE_WS = /^[a-zA-Z0-9-]{3,64}$/;

export const WORKSPACE_COOKIE_NAME = "autoapply_ws";

export function normalizeWorkspaceId(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  return SAFE_WS.test(cleaned) ? cleaned : null;
}

export async function getActiveWorkspaceId(explicitWs?: string): Promise<string> {
  const fromExplicit = normalizeWorkspaceId(explicitWs);
  if (fromExplicit) return fromExplicit;

  try {
    const h = await headers();
    const fromHeader = normalizeWorkspaceId(
      h.get("x-autoapply-workspace") || h.get("x-autoapply-ws")
    );
    if (fromHeader) return fromHeader;

    const c = await cookies();
    const fromCookie = normalizeWorkspaceId(c.get(WORKSPACE_COOKIE_NAME)?.value);
    if (fromCookie) return fromCookie;
  } catch {
    // Outside request context (e.g., build/script invocation)
  }

  return "default";
}
