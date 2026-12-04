import { NextRequest, NextResponse } from "next/server";
import { runDynamicFormCopilotAgent } from "@/lib/agents/formCopilotAgent";
import { getProfile, listDocuments, logAgentStep } from "@/lib/db";
import type { FormFieldInput } from "@/lib/types";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      url?: string;
      pageTitle?: string;
      pageContextText?: string;
      fields?: FormFieldInput[];
    };

    const [profile, docs] = await Promise.all([getProfile(), listDocuments()]);

    const result = await runDynamicFormCopilotAgent({
      url: body.url || "https://unknown.local",
      pageTitle: body.pageTitle || "Application Form",
      pageContextText: body.pageContextText || "",
      fields: body.fields || [],
      profile,
      memory: [],
      documents: docs.map((d) => ({
        id: d.id,
        name: d.name,
        mimeType: d.mimeType,
        category: d.category,
        hasBinary: Boolean(d.rawBase64),
      })),
    });

    await logAgentStep({
      agent: "Chrome Extension Form Copilot",
      action: `Mapped ${result.mappings.length} fields on ${result.capability.domain}`,
      detail: `Mode: ${result.capability.mode}, Match: ${result.matchScore}% (${result.modelUsed}).`,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Form mapping failed" },
      { status: 500 }
    );
  }
}
