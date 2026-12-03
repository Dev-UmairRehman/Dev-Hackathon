import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { buildZipBufferFromDir } from "@/lib/zip";

export async function GET() {
  const candidateDirs = [
    path.resolve(process.cwd(), "..", "extension"),
    path.resolve(process.cwd(), "extension"),
  ];

  const extDir = candidateDirs.find((d) => fs.existsSync(path.join(d, "manifest.json")));
  if (extDir) {
    const zipBuffer = buildZipBufferFromDir(extDir, "applyos-copilot-extension");
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="applyos-copilot-extension.zip"',
        "Cache-Control": "no-store",
      },
    });
  }

  const prebuiltZip = path.resolve(process.cwd(), "public", "applyos-copilot-extension.zip");
  if (fs.existsSync(prebuiltZip)) {
    const zipBuffer = fs.readFileSync(prebuiltZip);
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="applyos-copilot-extension.zip"',
      },
    });
  }

  return NextResponse.json({ error: "Extension bundle not found" }, { status: 404 });
}
