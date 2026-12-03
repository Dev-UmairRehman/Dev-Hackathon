import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export async function GET() {
  const candidateDirs = [
    path.resolve(process.cwd(), "..", "extension"),
    path.resolve(process.cwd(), "extension"),
  ];

  const extDir = candidateDirs.find((d) => fs.existsSync(path.join(d, "manifest.json"))) || "";
  const chromeWebStoreUrl = (
    process.env.CHROME_WEB_STORE_URL ||
    process.env.NEXT_PUBLIC_CHROME_WEB_STORE_URL ||
    ""
  ).trim();

  return NextResponse.json({
    hasLocalFolder: Boolean(extDir),
    localExtensionPath: extDir,
    chromeWebStoreUrl,
  });
}
