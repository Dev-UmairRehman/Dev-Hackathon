import { NextResponse } from "next/server";
import { getDatabaseBackend } from "@/lib/db";
import { isGoogleDriveConfigured } from "@/lib/drive";
import { isGeminiConfigured } from "@/lib/gemini";

export async function GET() {
  const googleDriveConfigured = await isGoogleDriveConfigured();
  return NextResponse.json({
    ok: true,
    service: "AutoApply AI Backend",
    databaseBackend: getDatabaseBackend(),
    geminiConfigured: isGeminiConfigured(),
    googleDriveConfigured,
    timestamp: new Date().toISOString(),
  });
}
