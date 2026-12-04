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
        <div>
          <h1 className="text-2xl font-bold text-white">Applications</h1>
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
              className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition ${
                filter === tab.id
                  ? "bg-sky-500 text-slate-950 font-semibold"
                  : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-200">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-6 text-center text-xs text-slate-400">
              No applications in this filter.
            </div>
          ) : (
            filtered.map((app) => (
              <button
                key={app.id}
                onClick={() => setSelectedId(app.id)}
                className={`w-full text-left rounded-2xl p-4 border transition cursor-pointer ${
                  selected?.id === app.id
                    ? "bg-sky-500/10 border-sky-500/40"
                    : "bg-slate-900/70 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-white">{app.title}</div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                      app.status === "submitted"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : app.status === "ready_for_review"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {app.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  {app.organization} · {app.fieldsCompleted}/{app.fieldsTotal} fields ·{" "}
                  {app.matchScore}% match
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-3">
          {selected ? (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 mb-1">
                    <ShieldCheck className="h-4 w-4" />
                    Human Authorization Required Before Final Submission
                  </div>
                  <h2 className="text-xl font-bold text-white">{selected.title}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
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
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 cursor-pointer self-start"
                  title="Delete application"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {selected.unverifiedCount > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {selected.unverifiedCount} field(s) need your verification or manual input below.
                  </span>
                </div>
              )}

              {/linkedin\.com/i.test(selected.url || "") && (
                <div className="rounded-xl bg-purple-500/10 border border-purple-500/35 p-3.5 text-xs text-purple-100 space-y-1.5">
                  <div className="font-semibold text-purple-200">
                    LinkedIn Safe Copilot Mode Active
                  </div>
                  <p className="text-purple-200/80 leading-relaxed">
                    To protect your LinkedIn account, ApplyOS never clicks Easy Apply or submits automatically. Generate your Tailored CV below, copy your answers (or open the ApplyOS Chrome Extension inside LinkedIn), submit manually, then click <strong>Approve &amp; Mark Submitted</strong> to record it &amp; train Smart Memory.
                  </p>
                </div>
              )}

              {/* Attached Documents */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400 flex items-center gap-1">
                  <FileCheck className="h-3.5 w-3.5 text-sky-400" />
                  Documents attached:
                </span>
                {selected.attachedDocuments.length === 0 ? (
                  <span className="text-slate-500">None selected</span>
                ) : (
                  selected.attachedDocuments.map((doc) => (
                    <span
                      key={doc}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200"
                    >
                      {doc}
                    </span>
                  ))
                )}
              </div>

              {/* Cover Letter */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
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
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-xs text-slate-200 leading-relaxed"
                />
              </div>

              {/* Tailored CV Studio */}
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-sky-400" />
                    ATS Tailored Resume / CV Studio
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/35 text-sky-300 text-xs font-semibold cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] text-emerald-300 cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          Download (.txt)
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {selected.tailoredCv ? (
                  <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-200 bg-slate-900/90 border border-slate-800 rounded-lg p-3 max-h-64 overflow-y-auto leading-relaxed">
                    {selected.tailoredCv}
                  </pre>
                ) : (
                  <p className="text-xs text-slate-400">
                    Click &ldquo;Generate Tailored CV&rdquo; to emphasize your verified skills and projects specifically for {selected.title}.
                  </p>
                )}
              </div>

              {/* Prepared Form Answers */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-300">
                    Mapped Form Answers &amp; Evidence Sources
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
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    Copy All Answers
                  </button>
                </div>
                {selected.answers.map((ans, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{ans.question}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          ans.source === "verified_profile"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : ans.source === "smart_memory"
                              ? "bg-purple-500/15 text-purple-300"
                              : ans.source === "needs_user_input"
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-sky-500/15 text-sky-300"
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
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-2 text-slate-200"
                    />
                    <div className="text-[11px] text-slate-500">{ans.evidenceNote}</div>
                  </div>
                ))}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-800">
                <button
                  onClick={() =>
                    updateSelected(
                      { status: "submitted" },
                      `Approved & logged submission for "${selected.title}". Long-form answers saved to Smart Memory!`
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve &amp; Mark Submitted
                </button>

                <button
                  onClick={() =>
                    updateSelected(
                      { status: selected.status },
                      "Saved edits & synced approved answers to Smart Memory."
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                  Save Edits
                </button>

                {selected.url && (
                  <Link
                    href={selected.url}
                    target={selected.url.startsWith("http") ? "_blank" : undefined}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold"
                  >
                    <span>Open Application Form &amp; Apply</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Full Pack
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-8 text-center text-sm text-slate-400">
              Select an application to inspect and approve.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
