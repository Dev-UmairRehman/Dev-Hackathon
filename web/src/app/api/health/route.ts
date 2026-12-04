import { NextResponse } from "next/server";
import { getDatabaseBackend } from "@/lib/db";
import { isGeminiConfigured } from "@/lib/gemini";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "AutoApply AI Backend",
    databaseBackend: getDatabaseBackend(),
    geminiConfigured: isGeminiConfigured(),
    timestamp: new Date().toISOString(),
  });
}
