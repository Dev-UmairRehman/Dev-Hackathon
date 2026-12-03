"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  Puzzle,
  Search,
  Sparkles,
  Wand2,
} from "lucide-react";
import { ExtensionInstallModal } from "@/components/ExtensionInstallModal";
import { SpeakButton } from "@/components/SpeakButton";
import type { Opportunity } from "@/lib/types";

export default function OpportunitiesPage() {
  const router = useRouter();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [missionPrompt, setMissionPrompt] = useState(
    "Daily mission: Find remote AI Automation jobs ($1,500+/mo) and funded international AI scholarships for Pakistani CS graduates (75%+ eligibility)."
  );
  const [urlInput, setUrlInput] = useState("");
  const [rawTextInput, setRawTextInput] = useState("");
  const [screenshot, setScreenshot] = useState<{ base64: string; mimeType: string; name: string } | null>(
    null
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [blockedPrompt, setBlockedPrompt] = useState<{
    url: string;
    reason: string;
    domain?: string;
  } | null>(null);
  const [showExtModal, setShowExtModal] = useState(false);

  async function loadOpportunities() {
    const res = await fetch("/api/agent/discover");
    const data = await res.json();
    const list = (data.opportunities || []) as Opportunity[];
    setOpportunities(list);
    if (list.length > 0 && !selectedId) {
      setSelectedId(list[0].id);
    }
  }

  useEffect(() => {
    loadOpportunities();
  }, []);

  async function handleRunDiscovery() {
    setBusy("discover");
    setStatusMsg(null);
    try {
      const res = await fetch("/api/agent/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missionPrompt, count: 4 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setOpportunities(data.opportunities || []);
      if (data.discovered?.[0]) setSelectedId(data.discovered[0].id);
      setStatusMsg(
        `Discovery Agent pulled ${data.liveSourceCount || 0} live jobs from Remotive and ranked ${data.discovered?.length || 0} opportunities (${data.modelUsed}).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Discovery failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleAnalyzeListing() {
    if (!urlInput.trim() && !rawTextInput.trim() && !screenshot) return;
    setBusy("analyze");
    setStatusMsg(null);
    setBlockedPrompt(null);
    try {
      const res = await fetch("/api/agent/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: urlInput.trim(),
          rawText: rawTextInput.trim(),
          screenshotBase64: screenshot?.base64,
          screenshotMimeType: screenshot?.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 422 || data.blocked) {
          setBlockedPrompt({
            url: urlInput.trim(),
            domain: data.capability?.domain,
            reason:
              data.error ||
              "This website cannot be scraped automatically. Please add the ApplyOS Chrome Extension to read and apply directly from your browser tab.",
          });
        } else {
          setStatusMsg(data.error || "Could not fetch URL automatically.");
        }
        return;
      }
      setOpportunities((prev) => [data.opportunity, ...prev]);
      setSelectedId(data.opportunity.id);
      setStatusMsg(
        `Eligibility Agent scored "${data.opportunity.title}" at ${data.opportunity.matchScore}% (${data.modelUsed}).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setBusy(null);
    }
  }

  async function handlePrepareApplication(opp: Opportunity) {
    setBusy(`prep_${opp.id}`);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/agent/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opportunityId: opp.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push("/applications");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Preparation failed");
    } finally {
      setBusy(null);
    }
  }

  function handleScreenshotPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.split(",")[1] || "";
      setScreenshot({ base64, mimeType: file.type || "image/png", name: file.name });
    };
    reader.readAsDataURL(file);
  }

  const selected = opportunities.find((o) => o.id === selectedId) || opportunities[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Opportunity Discovery &amp; Intelligence</h1>
          <p className="text-sm text-slate-400 mt-1">
            Run your Daily Opportunity Mission or paste any job, scholarship, or grant URL / text / screenshot for instant eligibility verification.
          </p>
        </div>
        <button
          type="button"
          disabled={busy === "rescore"}
          onClick={async () => {
            setBusy("rescore");
            setStatusMsg(null);
            try {
              const res = await fetch("/api/agent/rescore", { method: "POST" });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error);
              setOpportunities(data.opportunities || []);
              if (data.opportunities?.[0]) setSelectedId(data.opportunities[0].id);
              setStatusMsg(
                `Re-scored ${data.opportunities?.length || 0} opportunities against your latest profile (${data.modelUsed}).`
              );
            } catch (err) {
              setStatusMsg(err instanceof Error ? err.message : "Re-score failed");
            } finally {
              setBusy(null);
            }
          }}
          className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold cursor-pointer"
        >
          {busy === "rescore" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          Re-Score for My Real Profile
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-4 py-3 text-xs text-sky-200">
          {statusMsg}
        </div>
      )}

      {blockedPrompt && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <Puzzle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-amber-200">
                Automated scraping is restricted on {blockedPrompt.domain || "this site"} — Use the Chrome Extension
              </h3>
              <p className="text-xs text-amber-100/80 leading-relaxed">
                {blockedPrompt.reason}
              </p>
              <p className="text-xs text-slate-300">
                Please add the <strong>ApplyOS Chrome Extension</strong> to analyze this job and prepare/fill answers directly inside your open browser tab (or paste the job description / upload a screenshot below).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pl-8">
            <button
              type="button"
              onClick={() => {
                const a = document.createElement("a");
                a.href = "/api/extension/download";
                a.download = "applyos-copilot-extension.zip";
                a.click();
                setShowExtModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Add to Chrome Extension
            </button>

            {blockedPrompt.url && (
              <a
                href={blockedPrompt.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium"
              >
                <span>Open Job in Browser Tab</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("opportunity-raw-text");
                if (el) el.focus();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-medium cursor-pointer"
            >
              Paste Job Description Instead
            </button>
          </div>
        </div>
      )}

      <ExtensionInstallModal
        open={showExtModal}
        onClose={() => setShowExtModal(false)}
        targetUrl={blockedPrompt?.url || urlInput.trim() || undefined}
      />

      {/* Top Forms: Daily Mission + URL/Text/Screenshot Analyzer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Compass className="h-4 w-4 text-sky-400" />
            Daily Opportunity Mission Agent
          </h2>
          <textarea
            rows={3}
            value={missionPrompt}
            onChange={(e) => setMissionPrompt(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
          />
          <button
            onClick={handleRunDiscovery}
            disabled={busy === "discover"}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            {busy === "discover" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Discover &amp; Rank Opportunities
          </button>
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Search className="h-4 w-4 text-emerald-400" />
              Analyze Any Opportunity (URL / Text / Screenshot)
            </h2>
            <button
              onClick={() => {
                setUrlInput("https://www.linkedin.com/jobs/view/ai-automation-engineer");
                setRawTextInput(
                  "AI Automation Engineer (Remote)\nCompany: CloudScale EMEA\nRequirements:\n- BS in Computer Science\n- Python, TypeScript, Next.js, Gemini/LLM APIs\n- 2+ years automation workflow experience\n- Remote PKT/EMEA overlap\nQuestions: Describe your production AI agent project."
                );
              }}
              className="text-[11px] text-sky-400 hover:underline cursor-pointer"
            >
              Load LinkedIn Copilot Sample
            </button>
          </div>
          <input
            type="text"
            placeholder="Paste URL (e.g. /demo-portals/tech-job or https://...)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
          />
          <textarea
            id="opportunity-raw-text"
            rows={2}
            placeholder="Paste job/scholarship description (recommended for login-walled sites like LinkedIn)..."
            value={rawTextInput}
            onChange={(e) => setRawTextInput(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer">
              <ImagePlus className="h-3.5 w-3.5 text-sky-400" />
              <span>{screenshot ? screenshot.name : "Attach Screenshot (VLM)"}</span>
              <input type="file" accept="image/*" onChange={handleScreenshotPick} className="hidden" />
            </label>
            <button
              onClick={handleAnalyzeListing}
              disabled={busy === "analyze"}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              {busy === "analyze" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              Analyze Eligibility
            </button>
          </div>
        </div>
      </div>

      {/* Main Split View: Opportunity List + Eligibility Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 space-y-3">
          {opportunities.map((opp) => (
            <button
              key={opp.id}
              onClick={() => setSelectedId(opp.id)}
              className={`w-full text-left rounded-2xl p-4 border transition cursor-pointer ${
                selected?.id === opp.id
                  ? "bg-sky-500/10 border-sky-500/40"
                  : "bg-slate-900/70 border-slate-800 hover:border-slate-700"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm text-white">{opp.title}</div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-lg text-xs font-bold ${
                    opp.matchScore >= 80
                      ? "bg-emerald-500/15 text-emerald-300"
                      : opp.matchScore >= 65
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {opp.matchScore}%
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {opp.organization} · {opp.type.toUpperCase()} · {opp.workMode}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">{opp.compensationOrFunding}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-3">
          {selected ? (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                    {selected.type} · {selected.location}
                  </span>
                  <h2 className="text-xl font-bold text-white mt-0.5">{selected.title}</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    {selected.organization} · {selected.compensationOrFunding} · Deadline: {selected.deadline}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold text-emerald-400">{selected.matchScore}%</div>
                  <div className="text-[11px] text-slate-400">Eligibility Score</div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 text-xs text-slate-300 leading-relaxed space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">Agent Verdict</span>
                  <SpeakButton
                    text={`${selected.title} at ${selected.organization}. Eligibility score ${selected.matchScore} percent. ${selected.matchSummary}`}
                    label="Listen"
                  />
                </div>
                <p>{selected.matchSummary}</p>
              </div>

              {/* Capability Mode */}
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 text-xs flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-200">
                    Website Interaction Mode:{" "}
                    <span className="text-sky-300 uppercase">{selected.capabilityMode}</span>
                  </div>
                  <p className="text-slate-400 mt-0.5">{selected.capabilityNote}</p>
                </div>
              </div>

              {/* Requirements Breakdown */}
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2">
                  Requirements Intelligence
                </h3>
                {selected.requirements.length === 0 ? (
                  <p className="text-xs text-slate-400">{selected.description}</p>
                ) : (
                  <div className="space-y-2">
                    {selected.requirements.map((req, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 flex items-start justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-medium text-slate-200">{req.requirement}</div>
                          <div className="text-slate-400 mt-0.5">{req.evidence}</div>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                            req.status === "matched"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : req.status === "partial"
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
                <button
                  onClick={() => handlePrepareApplication(selected)}
                  disabled={busy === `prep_${selected.id}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  {busy === `prep_${selected.id}` ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Prepare Application for Review
                </button>

                {selected.url && (
                  <Link
                    href={selected.url.startsWith("/") ? selected.url : selected.url}
                    target={selected.url.startsWith("http") ? "_blank" : undefined}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
                  >
                    <span>Open Target Form</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-8 text-center text-sm text-slate-400">
              Select or analyze an opportunity to inspect eligibility.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
