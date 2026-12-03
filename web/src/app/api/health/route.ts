import { NextResponse } from "next/server";
import { getDatabaseBackend } from "@/lib/db";
import { isGoogleDriveConfigured } from "@/lib/drive";
import { isGeminiConfigured } from "@/lib/gemini";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "ApplyOS Backend",
    databaseBackend: getDatabaseBackend(),
    geminiConfigured: isGeminiConfigured(),
    googleDriveConfigured: await isGoogleDriveConfigured(),
    timestamp: new Date().toISOString(),
  });
}
