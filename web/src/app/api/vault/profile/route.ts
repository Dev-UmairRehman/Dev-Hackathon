import { NextRequest, NextResponse } from "next/server";
import { getProfile, listAgentLogs, logAgentStep, saveProfile } from "@/lib/db";
import type { EvidenceCitation, UserProfile } from "@/lib/types";

export async function GET() {
  const [profile, logs] = await Promise.all([getProfile(), listAgentLogs(15)]);
  return NextResponse.json({ profile, logs });
}

export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<UserProfile>;
    const current = await getProfile();

    const merged: UserProfile = {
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
      education: body.education ?? current.education,
      experience: body.experience ?? current.experience,
      projects: body.projects ?? current.projects,
      skills: body.skills ?? current.skills,
      certifications: body.certifications ?? current.certifications,
      languages: body.languages ?? current.languages,
    };

    // Keep document citations and refresh self-entered real-time profile citations
    const docCitations = (merged.citations || []).filter(
      (c) => c.sourceDocId !== "direct_user_input"
    );
    const liveCitations: EvidenceCitation[] = [];
    if (merged.personal.fullName) {
      liveCitations.push({
        field: "personal.fullName",
        value: merged.personal.fullName,
        sourceDocId: "direct_user_input",
        sourceDocName: "Real-Time Profile Form",
        excerpt: `${merged.personal.fullName}${merged.personal.location ? ` · ${merged.personal.location}` : ""}`,
        confidence: "verified",
      });
    }
    if (merged.education[0]?.degree) {
      liveCitations.push({
        field: "education[0]",
        value: `${merged.education[0].degree} (${merged.education[0].cgpaOrGrade || "entered"})`,
        sourceDocId: "direct_user_input",
        sourceDocName: "Real-Time Profile Form",
        excerpt: `${merged.education[0].degree} at ${merged.education[0].institution}`,
        confidence: "verified",
      });
    }
    if (merged.skills.length > 0) {
      liveCitations.push({
        field: "skills",
        value: merged.skills.slice(0, 6).join(", "),
        sourceDocId: "direct_user_input",
        sourceDocName: "Real-Time Profile Form",
        excerpt: `${merged.skills.length} skills entered by user`,
        confidence: "verified",
      });
    }

    const warnings: string[] = [];
    if (!merged.personal.fullName || !merged.personal.email) {
      warnings.push("Enter your Full Name and Email to autofill applications.");
    }
    if (merged.education.length === 0) {
      warnings.push("Add at least one Education entry for scholarship and graduate roles.");
    }
    if (merged.skills.length === 0) {
      warnings.push("Add your core technical or domain skills for accurate eligibility matching.");
    }

    const updated = await saveProfile({
      ...merged,
      citations: [...liveCitations, ...docCitations],
      missingInfoWarnings: warnings,
    });

    await logAgentStep({
      agent: "Real-Time Profile Editor",
      action: `Updated profile for ${updated.personal.fullName || "Candidate"}`,
      detail: `Saved ${updated.skills.length} skills, ${updated.education.length} education, and ${updated.experience.length} experience entries.`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid profile payload" },
      { status: 400 }
    );
  }
}
