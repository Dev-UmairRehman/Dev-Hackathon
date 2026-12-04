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
import type { ApplicationRecord } from "@/lib/types";

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [message, setMessage] = useState<string | null>(null);
  const [tailoring, setTailoring] = useState(false);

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
    const res = await fetch("/api/applications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...selected, ...patch, id: selected.id }),
    });
    const data = await res.json();
    if (res.ok) {
      setApplications((prev) =>
        prev.map((a) => (a.id === selected.id ? data.application : a))
      );
      if (noticeText) setMessage(noticeText);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Applications</h1>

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
              className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition ${
                filter === tab.id
                  ? "bg-indigo-600 text-white font-semibold shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 text-center text-xs text-slate-500">
              No applications in this filter.
            </div>
          ) : (
            filtered.map((app) => (
              <button
                key={app.id}
                onClick={() => setSelectedId(app.id)}
                className={`w-full text-left rounded-2xl p-4 border transition cursor-pointer shadow-sm ${
                  selected?.id === app.id
                    ? "bg-indigo-50/70 border-indigo-300"
                    : "bg-white border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-900">{app.title}</div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                      app.status === "submitted"
                        ? "bg-emerald-100 text-emerald-700"
                        : app.status === "ready_for_review"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {app.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {app.organization} · {app.fieldsCompleted}/{app.fieldsTotal} fields ·{" "}
                  {app.matchScore}% match
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-3">
          {selected ? (
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 mb-1">
                    <ShieldCheck className="h-4 w-4 text-amber-600" />
                    Human Review Before Final Submission
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">{selected.title}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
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
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer self-start"
                  title="Delete application"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {selected.missingRequiredUploads && selected.missingRequiredUploads.length > 0 && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-2 text-xs text-rose-800">
                  <div className="font-semibold flex items-center gap-2 text-rose-900">
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                    Required upload missing in your Google Drive
                  </div>
                  <p>
                    This application requires{" "}
                    <strong>{selected.missingRequiredUploads.join(", ")}</strong>, which was not found in your synced Google Drive. Please upload it to your Google Drive and sync Data Vault so AutoApply AI can attach it automatically.
                  </p>
                  <Link
                    href="/vault"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                  >
                    Upload to Google Drive &amp; Sync
                  </Link>
                </div>
              )}

              {selected.unverifiedCount > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    {selected.unverifiedCount} field(s) need your verification or manual input below.
                  </span>
                </div>
              )}

              {/linkedin\.com/i.test(selected.url || "") && (
                <div className="rounded-xl bg-violet-50 border border-violet-200 p-3.5 text-xs text-violet-900 space-y-1.5">
                  <div className="font-semibold">
                    LinkedIn Safe Copilot Mode Active
                  </div>
                  <p className="text-violet-800 leading-relaxed">
                    To protect your LinkedIn account, AutoApply AI never clicks Easy Apply automatically. Use your Tailored CV and prepared answers below (or open the AutoApply AI Chrome Extension inside LinkedIn), submit manually, then click <strong>Approve &amp; Mark Submitted</strong>.
                  </p>
                </div>
              )}

              {/* Attached Documents */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-600 flex items-center gap-1">
                  <FileCheck className="h-3.5 w-3.5 text-indigo-600" />
                  Ready from Google Drive:
                </span>
                {selected.attachedDocuments.length === 0 ? (
                  <span className="text-slate-500">None attached yet</span>
                ) : (
                  selected.attachedDocuments.map((doc) => (
                    <span
                      key={doc}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-medium"
                    >
                      {doc}
                    </span>
                  ))
                )}
              </div>

              {/* Cover Letter */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-800">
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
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
                  className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2.5 text-xs text-slate-900 leading-relaxed"
                />
              </div>

              {/* Tailored CV Studio */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-indigo-600" />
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
                          const res = await fetch("/api/agent/tailor-cv", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ applicationId: selected.id }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data.error);
                          setApplications((prev) =>
                            prev.map((a) => (a.id === selected.id ? data.application : a))
                          );
                          setMessage(`Generated tailored CV via ${data.modelUsed}.`);
                        } catch (err) {
                          setMessage(
                            err instanceof Error ? err.message : "Failed to tailor CV"
                          );
                        } finally {
                          setTailoring(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] text-emerald-700 cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          Download (.txt)
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {selected.tailoredCv ? (
                  <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-800 bg-white border border-slate-200 rounded-lg p-3 max-h-64 overflow-y-auto leading-relaxed">
                    {selected.tailoredCv}
                  </pre>
                ) : (
                  <p className="text-xs text-slate-600">
                    Click &ldquo;Generate Tailored CV&rdquo; to tailor your verified profile for {selected.title}.
                  </p>
                )}
              </div>

              {/* Prepared Form Answers */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-800">
                    Prepared Form Answers &amp; Evidence
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const pack = selected.answers
                        .map((a) => `Q: ${a.question}\nA: ${a.answer}`)
                        .join("\n\n");
                      navigator.clipboard.writeText(pack);
                      setMessage("Copied all prepared Q&A answers to clipboard!");
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-indigo-600 font-medium hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    Copy All Answers
                  </button>
                </div>
                {selected.answers.map((ans, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{ans.question}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          ans.source === "verified_profile"
                            ? "bg-emerald-100 text-emerald-700"
                            : ans.source === "needs_user_input"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-indigo-100 text-indigo-700"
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
                      className="w-full rounded-lg bg-white border border-slate-300 px-2.5 py-2 text-slate-900"
                    />
                    <div className="text-[11px] text-slate-500">{ans.evidenceNote}</div>
                  </div>
                ))}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200">
                <button
                  onClick={() =>
                    updateSelected(
                      { status: "submitted" },
                      `Approved & logged submission for "${selected.title}".`
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-medium cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  Save Edits
                </button>

                {selected.url && (
                  <a
                    href={selected.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-semibold shadow-sm"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Full Pack
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-8 text-center text-sm text-slate-500">
              Select an application to inspect and submit.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
