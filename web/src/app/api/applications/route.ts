import { NextRequest, NextResponse } from "next/server";
import {
  deleteApplication,
  getApplication,
  listApplications,
  logAgentStep,
  saveApplication,
} from "@/lib/db";
import type { ApplicationRecord, PreparedFieldAnswer } from "@/lib/types";
import { canonicalApplicationUrl } from "@/lib/applicationIdentity";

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
    if (body.url) {
      const existing = (await listApplications()).find((app) =>
        app.id !== body.id && canonicalApplicationUrl(app.url) === canonicalApplicationUrl(body.url!)
      );
      if (existing) return NextResponse.json({
        error: "Duplicate application: this job already has an application. Update the existing record in Applications.",
        existingApplicationId: existing.id,
      }, { status: 409 });
    }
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
      missingRequiredUploads: body.missingRequiredUploads || [],
      coverLetter: body.coverLetter || "",
      answers,
      notes: body.notes || "Logged after explicit human approval.",
      submittedAt: body.status === "submitted" ? body.submittedAt || now : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveApplication(app);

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
      await logAgentStep({
        agent: "Human Approval Gate",
        action: `User ${nextStatus} ${updated.title}`,
        detail: `Recorded ${updated.answers.length} application answers.`,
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
