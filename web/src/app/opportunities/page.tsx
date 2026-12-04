"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Compass,
  ExternalLink,
  ImagePlus,
  Loader2,
  Puzzle,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  ExtensionInstallModal,
  triggerAddExtension,
  useExtensionConnected,
  useExtensionInfo,
} from "@/components/ExtensionInstallModal";
import { SpeakButton } from "@/components/SpeakButton";
import type { Opportunity } from "@/lib/types";

export default function OpportunitiesPage() {
  const router = useRouter();
  const extInfo = useExtensionInfo();
  const extConnected = useExtensionConnected();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [missionPrompt, setMissionPrompt] = useState("");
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
        `Matched ${data.discovered?.length || 0} live opportunities from ${data.liveSourceCount || 0} openings (${data.modelUsed}).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Discovery failed");
    } finally {
      setBusy(null);
    }
  }

  async function submitLinkPipeline(endpoint: "analyze" | "apply-link") {
    if (!urlInput.trim() && !rawTextInput.trim() && !screenshot) return;
    setBusy(endpoint);
    setStatusMsg(null);
    setBlockedPrompt(null);
    try {
      const res = await fetch(`/api/agent/${endpoint}`, {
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
              "This website cannot be scraped automatically. Use the AutoApply AI Chrome Extension inside your open tab.",
          });
        } else {
          setStatusMsg(data.error || "Could not fetch URL automatically.");
        }
        return;
      }
      setOpportunities((prev) => [data.opportunity, ...prev]);
      setSelectedId(data.opportunity.id);
      if (endpoint === "apply-link" && data.application?.id) {
        router.push(`/applications?selected=${encodeURIComponent(data.application.id)}`);
        return;
      }
      setStatusMsg(
        `Scored "${data.opportunity.title}" at ${data.opportunity.matchScore}% (${data.modelUsed}).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleApplyNow(opp: Opportunity) {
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
      const nextUrl = data.application?.id
        ? `/applications?selected=${encodeURIComponent(data.application.id)}`
        : "/applications";
      router.push(nextUrl);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Preparation failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleDeleteOpportunities(id?: string) {
    setBusy(id ? `del_${id}` : "clear_opps");
    try {
      const res = await fetch(
        id ? `/api/agent/discover?id=${encodeURIComponent(id)}` : "/api/agent/discover",
        { method: "DELETE" }
      );
      const data = await res.json();
      if (res.ok) {
        const list = (data.opportunities || []) as Opportunity[];
        setOpportunities(list);
        if (!id || selectedId === id) {
          setSelectedId(list[0]?.id || null);
        }
        setStatusMsg(id ? "Removed opportunity." : "Cleared opportunities list.");
      }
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
        <h1 className="text-2xl font-bold text-slate-900">Opportunities</h1>
        {opportunities.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleDeleteOpportunities()}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 hover:border-rose-300 border border-slate-200 text-slate-700 hover:text-rose-700 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear List
            </button>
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
                    `Scored ${data.opportunities?.length || 0} opportunities against your profile (${data.modelUsed}).`
                  );
                } catch (err) {
                  setStatusMsg(err instanceof Error ? err.message : "Re-score failed");
                } finally {
                  setBusy(null);
                }
              }}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold cursor-pointer"
            >
              {busy === "rescore" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Re-Score All
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-xs text-indigo-800">
          {statusMsg}
        </div>
      )}

      {blockedPrompt && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <Puzzle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-amber-900">
                Automated scraping is restricted on {blockedPrompt.domain || "this site"} — Use the Chrome Extension
              </h3>
              <p className="text-xs text-amber-800 leading-relaxed">
                {blockedPrompt.reason}
              </p>
              <p className="text-xs text-slate-700">
                Add or open the <strong>AutoApply AI Chrome Extension</strong> directly inside your open browser tab (or paste the description / attach a screenshot below).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pl-8">
            <button
              type="button"
              onClick={() => triggerAddExtension(extInfo, () => setShowExtModal(true), extConnected)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer"
            >
              <Puzzle className="h-3.5 w-3.5" />
              {extConnected ? "Extension Connected" : "Add to Chrome Extension"}
            </button>

            {blockedPrompt.url && (
              <a
                href={blockedPrompt.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-medium"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-medium cursor-pointer"
            >
              Paste Description Instead
            </button>
          </div>
        </div>
      )}

      <ExtensionInstallModal
        open={showExtModal}
        onClose={() => setShowExtModal(false)}
        targetUrl={blockedPrompt?.url || urlInput.trim() || undefined}
        info={extInfo}
      />

      {/* Top Forms: Live Discovery + Analyze / Apply from URL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Compass className="h-4 w-4 text-blue-600" />
            Discover Live Jobs
          </h2>
          <textarea
            rows={2}
            placeholder="e.g. Remote Python / AI Automation developer..."
            value={missionPrompt}
            onChange={(e) => setMissionPrompt(e.target.value)}
            className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />
          <button
            onClick={handleRunDiscovery}
            disabled={busy === "discover"}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            {busy === "discover" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Search &amp; Match
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Search className="h-4 w-4 text-emerald-600" />
            Analyze URL / Text / Screenshot
          </h2>
          <input
            type="text"
            placeholder="Paste job or scholarship URL (https://...)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />
          <textarea
            id="opportunity-raw-text"
            rows={2}
            placeholder="Optional description text (for login-walled sites like LinkedIn)..."
            value={rawTextInput}
            onChange={(e) => setRawTextInput(e.target.value)}
            className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs text-slate-700 cursor-pointer">
              <ImagePlus className="h-3.5 w-3.5 text-indigo-600" />
              <span>{screenshot ? screenshot.name : "Attach Screenshot (VLM)"}</span>
              <input type="file" accept="image/*" onChange={handleScreenshotPick} className="hidden" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => submitLinkPipeline("analyze")}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                {busy === "analyze" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
                )}
                Analyze Link
              </button>
              <button
                onClick={() => submitLinkPipeline("apply-link")}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                {busy === "apply-link" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Prepare &amp; Apply Now
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results View (only shown when user has searched/analyzed real opportunities) */}
      {opportunities.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-3">
            {opportunities.map((opp) => (
              <div
                key={opp.id}
                onClick={() => setSelectedId(opp.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(opp.id);
                  }
                }}
                className={`w-full text-left rounded-2xl p-4 border transition cursor-pointer ${
                  selected?.id === opp.id
                    ? "bg-indigo-50/70 border-indigo-300 shadow-sm"
                    : "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-900">{opp.title}</div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-lg text-xs font-bold ${
                        opp.matchScore >= 80
                          ? "bg-emerald-100 text-emerald-700"
                          : opp.matchScore >= 65
                            ? "bg-amber-100 text-amber-700"
                            : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {opp.matchScore}%
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteOpportunities(opp.id);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove opportunity"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {opp.organization} · {opp.workMode}
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-3">
            {selected && (
              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{selected.title}</h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {selected.organization} · {selected.compensationOrFunding} · Deadline: {selected.deadline}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-emerald-600">{selected.matchScore}%</div>
                    <div className="text-[11px] text-slate-500">Match Score</div>
                  </div>
                </div>

                {selected.missingRequiredUploads && selected.missingRequiredUploads.length > 0 && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-2 text-xs text-rose-800">
                    <div className="font-semibold flex items-center gap-2 text-rose-900">
                      <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                      Required by this form but missing in your Google Drive:
                    </div>
                    <p>
                      Please upload{" "}
                      <strong>{selected.missingRequiredUploads.join(", ")}</strong> to your Google Drive and sync Data Vault so AutoApply AI can fetch and attach it.
                    </p>
                    <Link
                      href="/vault"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                    >
                      Upload to Google Drive &amp; Sync
                    </Link>
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 leading-relaxed space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">Agent Summary</span>
                    <SpeakButton
                      text={`${selected.title} at ${selected.organization}. Match score ${selected.matchScore} percent. ${selected.matchSummary}`}
                      label="Listen"
                    />
                  </div>
                  <p>{selected.matchSummary}</p>
                </div>

                <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3.5 text-xs flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-slate-900">
                      Form Mode:{" "}
                      <span className="text-indigo-700 uppercase">{selected.capabilityMode}</span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{selected.capabilityNote}</p>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-700 mb-2">
                    Requirements Check
                  </h3>
                  {selected.requirements.length === 0 ? (
                    <p className="text-xs text-slate-600">{selected.description}</p>
                  ) : (
                    <div className="space-y-2">
                      {selected.requirements.map((req, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-start justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-medium text-slate-900">{req.requirement}</div>
                            <div className="text-slate-600 mt-0.5">{req.evidence}</div>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                              req.status === "matched"
                                ? "bg-emerald-100 text-emerald-700"
                                : req.status === "partial"
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200">
                  <button
                    onClick={() => handleApplyNow(selected)}
                    disabled={busy === `prep_${selected.id}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    {busy === `prep_${selected.id}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Apply &amp; Fill Application
                  </button>

                  {selected.url && (
                    <a
                      href={selected.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
                    >
                      <span>View Listing</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
