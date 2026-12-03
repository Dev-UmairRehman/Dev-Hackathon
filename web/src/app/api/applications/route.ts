import { NextRequest, NextResponse } from "next/server";
import {
  deleteApplication,
  getApplication,
  listApplications,
  logAgentStep,
  saveApplication,
  saveSmartMemory,
} from "@/lib/db";
import type { ApplicationRecord, PreparedFieldAnswer } from "@/lib/types";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET() {
  const applications = await listApplications();
  return NextResponse.json({ applications });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ApplicationRecord>;
    const now = new Date().toISOString();

    const answers: PreparedFieldAnswer[] = body.answers || [];
    const app: ApplicationRecord = {
      id: body.id || `app_${Date.now()}`,
      opportunityId: body.opportunityId,
      title: body.title || "Browser Copilot Application",
      organization: body.organization || "External Portal",
      type: body.type || "job",
      url: body.url || "",
      status: body.status || "submitted",
      matchScore: body.matchScore ?? 85,
      fieldsTotal: body.fieldsTotal ?? answers.length,
      fieldsCompleted: body.fieldsCompleted ?? answers.length,
      unverifiedCount: body.unverifiedCount ?? 0,
      attachedDocuments: body.attachedDocuments || [],
      coverLetter: body.coverLetter || "",
      answers,
      notes: body.notes || "Logged after explicit human approval.",
      submittedAt: body.status === "submitted" ? body.submittedAt || now : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveApplication(app);

    for (const ans of answers) {
      if (ans.answer.length >= 40 && ans.question.length >= 8) {
        await saveSmartMemory({
          id: `mem_${Buffer.from(ans.question).toString("base64url").slice(0, 16)}`,
          questionPattern:
            ans.question
              .toLowerCase()
              .replace(/[^a-z0-9\s]/g, "")
              .split(/\s+/)
              .filter((w) => w.length > 3)
              .slice(0, 4)
              .join("|") || ans.question.toLowerCase(),
          canonicalQuestion: ans.question,
          approvedAnswer: ans.answer,
          category: "other",
          usageCount: 1,
          lastUsedAt: now,
          createdAt: now,
        });
      }
    }

    await logAgentStep({
      agent: "Human Approval Gate",
      action: `${saved.status === "submitted" ? "Submitted" : "Saved"} ${saved.title}`,
      detail: `Explicit user approval recorded for ${saved.organization}.`,
      timestamp: now,
    });

    return NextResponse.json({ ok: true, application: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save application" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ApplicationRecord> & { id: string };
    const existing = await getApplication(body.id);
    if (!existing) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const nextStatus = body.status || existing.status;
    const updated = await saveApplication({
      ...existing,
      ...body,
      status: nextStatus,
      submittedAt:
        nextStatus === "submitted" ? existing.submittedAt || now : existing.submittedAt,
      updatedAt: now,
    });

    if (nextStatus === "approved" || nextStatus === "submitted") {
      for (const ans of updated.answers) {
        if (ans.answer.length >= 40) {
          await saveSmartMemory({
            id: `mem_${Buffer.from(ans.question).toString("base64url").slice(0, 16)}`,
            questionPattern:
              ans.question
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, "")
                .split(/\s+/)
                .filter((w) => w.length > 3)
                .slice(0, 4)
                .join("|") || ans.question.toLowerCase(),
            canonicalQuestion: ans.question,
            approvedAnswer: ans.answer,
            category: "other",
            usageCount: 1,
            lastUsedAt: now,
            createdAt: now,
          });
        }
      }
      await logAgentStep({
        agent: "Human Approval Gate",
        action: `User ${nextStatus} ${updated.title}`,
        detail: `Synced ${updated.answers.length} approved answers to Smart Memory.`,
        timestamp: now,
      });
    }

    return NextResponse.json({ ok: true, application: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update application" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing application id" }, { status: 400 });
  }
  await deleteApplication(id);
  return NextResponse.json({ ok: true });
}
