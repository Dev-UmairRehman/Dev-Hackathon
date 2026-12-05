import { createHash } from "node:crypto";

export function canonicalApplicationUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_|^(trackingId|refId|trk|lipi)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.toString();
  } catch { return raw.trim(); }
}

export function applicationIdForUrl(url: string): string {
  return `app_${createHash("sha256").update(canonicalApplicationUrl(url)).digest("hex").slice(0, 24)}`;
}
