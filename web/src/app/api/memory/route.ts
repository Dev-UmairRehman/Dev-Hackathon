import { NextRequest, NextResponse } from "next/server";
import { deleteSmartMemory, listSmartMemory, saveSmartMemory } from "@/lib/db";
import type { SmartMemoryItem } from "@/lib/types";

export async function GET() {
  const memory = await listSmartMemory();
  return NextResponse.json({ memory });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<SmartMemoryItem>;
    if (!body.canonicalQuestion || !body.approvedAnswer) {
      return NextResponse.json(
        { error: "canonicalQuestion and approvedAnswer are required" },
        { status: 400 }
      );
    }
    const now = new Date().toISOString();
    const item: SmartMemoryItem = {
      id: body.id || `mem_${Date.now()}`,
      questionPattern:
        body.questionPattern ||
        body.canonicalQuestion
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, "")
          .split(/\s+/)
          .filter((w) => w.length > 3)
          .slice(0, 4)
          .join("|"),
      canonicalQuestion: body.canonicalQuestion,
      approvedAnswer: body.approvedAnswer,
      category: body.category || "other",
      usageCount: body.usageCount ?? 0,
      lastUsedAt: now,
      createdAt: now,
    };
    return NextResponse.json({ ok: true, item: await saveSmartMemory(item) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save memory" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing memory id" }, { status: 400 });
  }
  await deleteSmartMemory(id);
  return NextResponse.json({ ok: true });
}
