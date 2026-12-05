"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { SpeakButton } from "@/components/SpeakButton";
import { useAgentActivity } from "@/components/AgentActivityContext";
import type { ApplicationRecord } from "@/lib/types";

export default function ApplicationsPage() {
  const { runWithAgent } = useAgentActivity();
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [message, setMessage] = useState<string | null>(null);
  const [tailoring, setTailoring] = useState(false);
  const [busy, setBusy] = useState(false);

  async function loadApps() {
    const res = await fetch("/api/applications");
    const data = await res.json();
    const list = (data.applications || []) as ApplicationRecord[];
    setApplications(list);
    const paramId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("selected")
        : null;
    if (paramId && list.some((a) => a.id === paramId)) {
      setSelectedId(paramId);
    } else if (list.length > 0 && !selectedId) {
      setSelectedId(list[0].id);
    }
  }

  useEffect(() => {
    loadApps();
  }, []);

  const filtered = applications.filter((a) =>
    filter === "all" ? true : a.status === filter
  );
  const selected =
    filtered.find((a) => a.id === selectedId) || filtered[0] || null;

  async function updateSelected(patch: Partial<ApplicationRecord>, noticeText?: string) {
    if (!selected) return;
    const isSubmission = patch.status === "submitted";
    const sendPatch = async () => {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...selected, ...patch, id: selected.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update application");
      setApplications((prev) =>
        prev.map((a) => (a.id === selected.id ? data.application : a))
      );
      if (noticeText) setMessage(noticeText);
      return data;
    };

    if (isSubmission) {
      try {
        await runWithAgent(
          {
            agentName: "Application Submission Agent",
            runningDetail: `Recording final human approval & logging submission for "${selected.title}"...`,
            completedDetail: `Approved & logged submission for "${selected.title}".`,
            autoHideMs: 4500,
          },
          sendPatch
        );
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "Submission failed");
      }
      return;
    }

    await sendPatch();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-2 border-b border-[#e4dfd3]">
        <div>
          <div className="eyebrow text-[#315c4c] mb-1">Review Queue</div>
          <h1 className="display text-3xl text-[#171717]">
            Applications
            <span className="inline-block w-8 h-1 rounded-full bg-[#c8a96b] ml-3 align-middle opacity-85" />
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "All" },
            { id: "ready_for_review", label: "Ready for Review" },
            { id: "submitted", label: "Submitted" },
            { id: "draft", label: "Drafts" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                filter === tab.id
                  ? "bg-[#315c4c] text-white"
                  : "bg-white text-[#6f7a74] border border-[#d2cbba] hover:border-[#315c4c] hover:text-[#171717]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="rounded-xl bg-[#efebe1] border border-[#315c4c]/30 px-4 py-3 text-xs font-medium text-[#14312a]">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-8 text-center text-xs text-[#6f7a74] min-h-[104px] flex items-center justify-center">
              No applications in this filter.
            </div>
          ) : (
            filtered.map((app) => (
              <button
                key={app.id}
                onClick={() => setSelectedId(app.id)}
                className={`w-full text-left rounded-[16px] p-4 border transition cursor-pointer ${
                  selected?.id === app.id
                    ? "bg-[#efebe1]/80 border-[#315c4c]"
                    : "bg-white border-[#e4dfd3] hover:border-[#315c4c]/45"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-[#171717]">{app.title}</div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-[6px] font-mono text-[10px] font-semibold uppercase ${
                      app.status === "submitted"
                        ? "bg-[#315c4c] text-white"
                        : app.status === "ready_for_review"
                          ? "bg-[#f9f2e4] text-[#6b4e1e] border border-[#c8a96b]/60"
                          : "bg-[#f7f5f0] text-[#6f7a74] border border-[#e4dfd3]"
                    }`}
                  >
                    {app.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="text-xs text-[#6f7a74] mt-1">
                  {app.organization} · {app.fieldsCompleted}/{app.fieldsTotal} fields ·{" "}
                  {app.matchScore}% match
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-3">
          {selected ? (
            <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 eyebrow text-[#6b4e1e] mb-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#c8a96b]" />
                    Human Review Before Final Submission
                  </div>
                  <h2 className="display text-2xl text-[#171717]">{selected.title}</h2>
                  <p className="text-xs text-[#6f7a74] mt-0.5">
                    {selected.organization} · Match {selected.matchScore}% · Fields completed:{" "}
                    {selected.fieldsCompleted}/{selected.fieldsTotal}
                  </p>
                </div>

                <button
                  onClick={async () => {
                    await fetch(`/api/applications?id=${encodeURIComponent(selected.id)}`, {
                      method: "DELETE",
                    });
                    setSelectedId(null);
                    loadApps();
                  }}
                  className="p-2 rounded-lg text-[#9aa39d] hover:text-[#9f3a2f] cursor-pointer self-start"
                  title="Delete application"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {selected.notes && (
                <div role="note" className="rounded-xl border border-[#c8a96b] bg-[#f9f2e4] p-3 text-xs text-[#6b4e1e]">
                  {selected.notes}
                </div>
              )}
              {selected.missingRequiredUploads && selected.missingRequiredUploads.length > 0 && (
                <div className="rounded-xl bg-[#fdf4f3] border border-[#eccbc6] p-4 space-y-2 text-xs text-[#8d3329]">
                  <div className="font-semibold flex items-center gap-2 text-[#6e241c]">
                    <AlertTriangle className="h-4 w-4 text-[#9f3a2f] shrink-0" />
                    Required upload missing in your Profile
                  </div>
                  <p>
                    This application requires{" "}
                    <strong>{selected.missingRequiredUploads.join(", ")}</strong>, which was not found in your uploaded files. Please upload it in the Profile tab so AutoApply AI can attach it automatically.
                  </p>
                  <Link
                    href="/profile"
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#9f3a2f] hover:bg-[#7d2c23] text-white font-semibold"
                  >
                    Upload in Profile
                  </Link>
                </div>
              )}

              {selected.unverifiedCount > 0 && (
                <div className="rounded-xl bg-[#f9f2e4] border border-[#c8a96b]/60 p-3 text-xs text-[#6b4e1e] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#c8a96b] shrink-0" />
                  <span>
                    {selected.unverifiedCount} field(s) need your verification or manual input below.
                  </span>
                </div>
              )}

              {/linkedin\.com/i.test(selected.url || "") && (
                <div className="rounded-xl bg-[#efebe1] border border-[#d2cbba] p-3.5 text-xs text-[#14312a] space-y-1.5">
                  <div className="font-semibold">
                    LinkedIn Safe Copilot Mode Active
                  </div>
                  <p className="text-[#6f7a74] leading-relaxed">
                    To protect your LinkedIn account, AutoApply AI never clicks Easy Apply automatically. Use your Tailored CV and prepared answers below (or open the AutoApply AI Chrome Extension inside LinkedIn), submit manually, then click <strong className="text-[#171717]">Approve &amp; Mark Submitted</strong>.
                  </p>
                </div>
              )}

              {/* Attached Documents */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#6f7a74] flex items-center gap-1">
                  <FileCheck className="h-3.5 w-3.5 text-[#315c4c]" />
                  Ready from Profile:
                </span>
                {selected.attachedDocuments.length === 0 ? (
                  <span className="text-[#9aa39d]">None attached yet</span>
                ) : (
                  selected.attachedDocuments.map((doc) => (
                    <span
                      key={doc}
                      className="px-2.5 py-1 rounded-[6px] bg-[#efebe1] border border-[#e4dfd3] font-mono text-[11px] text-[#14312a]"
                    >
                      {doc}
                    </span>
                  ))
                )}
              </div>

              {/* Cover Letter */}
              {selected.status !== "submitted" && selected.opportunityId && (
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#315c4c] hover:bg-[#efebe1] px-4 py-2 text-xs font-semibold text-[#315c4c] disabled:opacity-50 cursor-pointer transition"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await runWithAgent(
                        {
                          agentName: "Application Preparation & Tailored CV Agents",
                          runningDetail: `Regenerating cover letter, tailored CV, and Q&A from your latest Profile for "${selected.title}"...`,
                          completedDetail: `Regenerated draft pack for "${selected.title}". Ready for your review.`,
                          autoHideMs: 4500,
                        },
                        async () => {
                          const response = await fetch("/api/agent/prepare", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ opportunityId: selected.opportunityId }),
                          });
                          const result = await response.json();
                          if (!response.ok) throw new Error(result.error || "Could not refresh application");
                          setApplications((items) =>
                            items.map((item) => (item.id === result.application.id ? result.application : item))
                          );
                          setMessage("Existing draft regenerated from your latest Profile. Review the refreshed CV, cover letter and answers.");
                          return result;
                        }
                      );
                    } catch (error) {
                      setMessage(error instanceof Error ? error.message : "Refresh failed");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Refresh draft from latest Profile (replaces generated text)
                </button>
              )}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-[#171717]">
                    Tailored Cover Letter / Statement (Editable)
                  </label>
                  <div className="flex items-center gap-2">
                    <SpeakButton text={selected.coverLetter} label="Read Aloud" />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(selected.coverLetter);
                        setMessage("Copied tailored cover letter to clipboard.");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[11px] font-semibold text-[#171717] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  value={selected.coverLetter}
                  onChange={(e) =>
                    setApplications((prev) =>
                      prev.map((a) =>
                        a.id === selected.id ? { ...a, coverLetter: e.target.value } : a
                      )
                    )
                  }
                  className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2.5 text-xs text-[#171717] leading-relaxed focus:bg-white focus:border-[#315c4c] outline-none"
                />
              </div>

              {/* Tailored CV Studio */}
              <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-[#315c4c]" />
                    ATS Tailored Resume / CV
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={tailoring}
                      onClick={async () => {
                        setTailoring(true);
                        setMessage(null);
                        try {
                          await runWithAgent(
                            {
                              agentName: "Tailored CV & Dossier Agent",
                              runningDetail: `Generating ATS-ready tailored CV strictly from your verified Profile for "${selected.title}"...`,
                              completedDetail: (data) =>
                                `Generated ATS-ready tailored CV for "${selected.title}" (${data.modelUsed}).`,
                              autoHideMs: 4500,
                            },
                            async () => {
                              const res = await fetch("/api/agent/tailor-cv", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ applicationId: selected.id }),
                              });
                              const data = await res.json();
                              if (!res.ok) throw new Error(data.error || "Failed to tailor CV");
                              setApplications((prev) =>
                                prev.map((a) => (a.id === selected.id ? data.application : a))
                              );
                              setMessage(`Generated tailored CV via ${data.modelUsed}.`);
                              return data;
                            }
                          );
                        } catch (err) {
                          setMessage(
                            err instanceof Error ? err.message : "Failed to tailor CV"
                          );
                        } finally {
                          setTailoring(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold cursor-pointer transition"
                    >
                      {tailoring ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {selected.tailoredCv ? "Regenerate Tailored CV" : "Generate Tailored CV"}
                    </button>

                    {selected.tailoredCv && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(selected.tailoredCv || "");
                            setMessage("Copied tailored CV to clipboard.");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[11px] font-semibold text-[#171717] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          Copy CV
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([selected.tailoredCv || ""], {
                              type: "text/plain;charset=utf-8",
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `${selected.organization.replace(/[^a-z0-9]/gi, "_")}_Tailored_CV.txt`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#efebe1] hover:bg-[#e4dfd3] border border-[#315c4c]/30 text-[11px] font-semibold text-[#14312a] cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          Download (.txt)
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {selected.tailoredCv ? (
                  <pre className="whitespace-pre-wrap font-mono text-[11px] text-[#171717] bg-white border border-[#e4dfd3] rounded-lg p-3 max-h-64 overflow-y-auto leading-relaxed">
                    {selected.tailoredCv}
                  </pre>
                ) : (
                  <p className="text-xs text-[#6f7a74]">
                    Click &ldquo;Generate Tailored CV&rdquo; to tailor your verified profile for {selected.title}.
                  </p>
                )}
              </div>

              {/* Prepared Form Answers */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-[#171717]">
                    Prepared Form Answers &amp; Evidence
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const pack = selected.answers
                        .map((a) => `Q: ${a.question}\nA: ${a.answer}`)
                        .join("\n\n");
                      navigator.clipboard.writeText(pack);
                      setMessage("Copied all prepared Q&A answers to clipboard.");
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[#315c4c] font-semibold hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    Copy All Answers
                  </button>
                </div>
                {selected.answers.map((ans, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#171717]">{ans.question}</span>
                      <span
                        className={`px-2 py-0.5 rounded-[6px] font-mono text-[10px] font-semibold uppercase ${
                          ans.source === "verified_profile"
                            ? "bg-[#efebe1] text-[#14312a] border border-[#315c4c]/25"
                            : ans.source === "needs_user_input"
                              ? "bg-[#fdf4f3] text-[#8d3329] border border-[#eccbc6]"
                              : "bg-white text-[#6f7a74] border border-[#e4dfd3]"
                        }`}
                      >
                        {ans.source.replace(/_/g, " ")}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={ans.answer}
                      onChange={(e) => {
                        const val = e.target.value;
                        setApplications((prev) =>
                          prev.map((a) =>
                            a.id === selected.id
                              ? {
                                  ...a,
                                  answers: a.answers.map((item, j) =>
                                    j === idx ? { ...item, answer: val } : item
                                  ),
                                }
                              : a
                          )
                        );
                      }}
                      className="w-full rounded-lg bg-white border border-[#d2cbba] px-2.5 py-2 text-[#171717] focus:border-[#315c4c] outline-none"
                    />
                    <div className="text-[11px] text-[#6f7a74]">{ans.evidenceNote}</div>
                  </div>
                ))}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#e4dfd3]">
                <button
                  onClick={() =>
                    updateSelected(
                      { status: "submitted" },
                      `Approved & logged submission for "${selected.title}".`
                    )
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold cursor-pointer transition"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve &amp; Mark Submitted
                </button>

                <button
                  onClick={() =>
                    updateSelected(
                      { status: selected.status },
                      "Saved edits."
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[#171717] hover:text-[#315c4c] text-xs font-semibold cursor-pointer transition"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#315c4c]" />
                  Save Edits
                </button>

                {selected.url && (
                  <a
                    href={selected.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#efebe1] hover:bg-[#e4dfd3] border border-[#315c4c]/30 text-[#14312a] text-xs font-semibold transition"
                  >
                    <span>Open Application Form &amp; Apply</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const pack = [
                      `COVER LETTER\n${selected.coverLetter}`,
                      selected.tailoredCv ? `TAILORED CV\n${selected.tailoredCv}` : "",
                      `FORM ANSWERS\n${selected.answers.map((a) => `Q: ${a.question}\nA: ${a.answer}`).join("\n\n")}`,
                    ]
                      .filter(Boolean)
                      .join("\n\n---\n\n");
                    navigator.clipboard.writeText(pack);
                    setMessage("Copied full application pack (Cover Letter + Tailored CV + Answers)!");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[#171717] text-xs font-semibold cursor-pointer transition"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Full Pack
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-8 text-center text-sm text-[#6f7a74] min-h-[104px] flex items-center justify-center">
              Select an application to inspect and submit.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
