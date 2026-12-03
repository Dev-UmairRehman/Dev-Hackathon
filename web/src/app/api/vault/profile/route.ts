import { NextRequest, NextResponse } from "next/server";
import { getProfile, listAgentLogs, saveProfile } from "@/lib/db";
import type { UserProfile } from "@/lib/types";

export async function GET() {
  return NextResponse.json({
    profile: getProfile(),
    logs: listAgentLogs(15),
  });
}

export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<UserProfile>;
    const current = getProfile();
    const updated = saveProfile({
      ...current,
      ...body,
      personal: {
        ...current.personal,
        ...(body.personal || {}),
      },
      preferences: {
        ...current.preferences,
        ...(body.preferences || {}),
      },
    });
    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid profile payload" },
      { status: 400 }
    );
  }
}
