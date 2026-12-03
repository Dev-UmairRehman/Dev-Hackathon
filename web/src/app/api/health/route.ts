import { NextResponse } from "next/server";
import { isGoogleDriveConfigured } from "@/lib/drive";
import { isGeminiConfigured } from "@/lib/gemini";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "ApplyOS Backend",
    geminiConfigured: isGeminiConfigured(),
    googleDriveConfigured: isGoogleDriveConfigured(),
    timestamp: new Date().toISOString(),
  });
}
