import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getActiveWorkspaceId } from "@/lib/workspace";

export async function GET(req: NextRequest) {
  const host = req.nextUrl.hostname;
  const isLocalHost = host === "localhost" || host === "127.0.0.1";

  const candidateDirs = [
    path.resolve(process.cwd(), "..", "extension"),
    path.resolve(process.cwd(), "extension"),
  ];

  const extDir = isLocalHost
    ? candidateDirs.find((d) => fs.existsSync(path.join(d, "manifest.json"))) || ""
    : "";

  const chromeWebStoreUrl = (
    process.env.CHROME_WEB_STORE_URL ||
    process.env.NEXT_PUBLIC_CHROME_WEB_STORE_URL ||
    ""
  ).trim();

  return NextResponse.json({
    isLocalHost,
    hasLocalFolder: Boolean(extDir),
    localExtensionPath: extDir,
    chromeWebStoreUrl,
    repoUrl: "https://github.com/Dev-UmairRehman/Dev-Hackathon",
    workspaceId: await getActiveWorkspaceId(),
  });
}
