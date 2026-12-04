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
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { ExtensionIcon } from "@/components/BrandLogo";
import {
  ExtensionInstallModal,
  triggerAddExtension,
  useExtensionConnected,
  useExtensionInfo,
} from "@/components/ExtensionInstallModal";
import { SpeakButton } from "@/components/SpeakButton";
import { useAgentActivity } from "@/components/AgentActivityContext";
import type { Opportunity } from "@/lib/types";

export default function OpportunitiesPage() {
  const router = useRouter();
  const { runWithAgent, startAgent, completeAgent } = useAgentActivity();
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
      await runWithAgent(
        {
          agentName: "Opportunity Discovery Agent",
          runningDetail: missionPrompt.trim()
            ? `Searching live openings matching "${missionPrompt.trim()}"...`
            : "Scanning live openings and scoring matches against your Profile...",
          completedDetail: (data) =>
            `Matched ${data.discovered?.length || 0} live opportunities from ${data.liveSourceCount || 0} openings (${data.modelUsed}).`,
          autoHideMs: 4500,
        },
        async () => {
          const res = await fetch("/api/agent/discover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ missionPrompt, count: 4 }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Discovery failed");
          setOpportunities(data.opportunities || []);
          if (data.discovered?.[0]) setSelectedId(data.discovered[0].id);
          setStatusMsg(
            `Matched ${data.discovered?.length || 0} live opportunities from ${data.liveSourceCount || 0} openings (${data.modelUsed}).`
          );
          return data;
        }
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
    const agentName =
      endpoint === "apply-link"
        ? "Eligibility & Application Preparation Agents"
        : "Eligibility Intelligence Agent";
    const aid = startAgent(
      agentName,
      endpoint === "apply-link"
        ? "Analyzing opportunity fit and preparing custom cover letter, tailored CV & answers..."
        : "Inspecting URL / text / screenshot and scoring eligibility against your Profile..."
    );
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
          completeAgent(
            aid,
            agentName,
            "Direct access restricted — ready to analyze & fill in your Chrome Extension tab.",
            "done",
            4500
          );
          setBlockedPrompt({
            url: urlInput.trim(),
            domain: data.capability?.domain,
            reason:
              data.error ||
              "This website cannot be scraped automatically. Use the AutoApply AI Chrome Extension inside your open tab.",
          });
        } else {
          const msg = data.error || "Could not fetch URL automatically.";
          completeAgent(aid, agentName, msg, "error", 5000);
          setStatusMsg(msg);
        }
        return;
      }
      setOpportunities((prev) => [data.opportunity, ...prev]);
      setSelectedId(data.opportunity.id);
      if (endpoint === "apply-link" && data.application?.id) {
        completeAgent(
          aid,
          agentName,
          `Prepared full application pack for "${data.opportunity.title}" (${data.opportunity.matchScore}% match).`,
          "done",
          4500
        );
        router.push(`/applications?selected=${encodeURIComponent(data.application.id)}`);
        return;
      }
      completeAgent(
        aid,
        agentName,
        `Scored "${data.opportunity.title}" at ${data.opportunity.matchScore}% eligibility (${data.modelUsed}).`,
        "done",
        4500
      );
      setStatusMsg(
        `Scored "${data.opportunity.title}" at ${data.opportunity.matchScore}% (${data.modelUsed}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Analysis failed";
      completeAgent(aid, agentName, msg, "error", 5000);
      setStatusMsg(msg);
    } finally {
      setBusy(null);
    }
  }

  async function handleApplyNow(opp: Opportunity) {
    setBusy(`prep_${opp.id}`);
    setStatusMsg(null);
    try {
      const data = await runWithAgent(
        {
          agentName: "Application Preparation & Tailored CV Agents",
          runningDetail: `Drafting cover letter, tailored CV, and Q&A for "${opp.title}"...`,
          completedDetail: `Application pack ready for review: "${opp.title}".`,
          autoHideMs: 4500,
        },
        async () => {
          const res = await fetch("/api/agent/prepare", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ opportunityId: opp.id }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || "Preparation failed");
          return payload;
        }
      );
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
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-2 border-b border-[#e4dfd3]">
        <div>
          <div className="eyebrow text-[#315c4c] mb-1">Discovery &amp; Links</div>
          <h1 className="display text-3xl text-[#171717]">
            Opportunities
            <span className="inline-block w-8 h-1 rounded-full bg-[#c8a96b] ml-3 align-middle opacity-85" />
          </h1>
        </div>
        {opportunities.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleDeleteOpportunities()}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:border-[#9f3a2f] border border-[#d2cbba] text-[#171717] hover:text-[#9f3a2f] text-xs font-semibold cursor-pointer transition"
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
                  await runWithAgent(
                    {
                      agentName: "Batch Re-Scoring Agent",
                      runningDetail: "Re-scoring all opportunities against your latest Profile...",
                      completedDetail: (data) =>
                        `Re-scored ${data.opportunities?.length || 0} opportunities (${data.modelUsed}).`,
                      autoHideMs: 4500,
                    },
                    async () => {
                      const res = await fetch("/api/agent/rescore", { method: "POST" });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || "Re-score failed");
                      setOpportunities(data.opportunities || []);
                      if (data.opportunities?.[0]) setSelectedId(data.opportunities[0].id);
                      setStatusMsg(
                        `Scored ${data.opportunities?.length || 0} opportunities against your profile (${data.modelUsed}).`
                      );
                      return data;
                    }
                  );
                } catch (err) {
                  setStatusMsg(err instanceof Error ? err.message : "Re-score failed");
                } finally {
                  setBusy(null);
                }
              }}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#efebe1] hover:bg-[#e4dfd3] border border-[#315c4c]/30 text-[#14312a] text-xs font-semibold cursor-pointer transition"
            >
              {busy === "rescore" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#315c4c]" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#315c4c]" />
              )}
              Re-Score All
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-[#efebe1] border border-[#315c4c]/30 px-4 py-3 text-xs font-medium text-[#14312a]">
          {statusMsg}
        </div>
      )}

      {blockedPrompt && (
        <div className="rounded-[16px] bg-[#f9f2e4] border border-[#c8a96b]/65 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <ExtensionIcon className="h-5 w-5 text-[#6b4e1e] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#171717]">
                Automated scraping is restricted on {blockedPrompt.domain || "this site"} — Use the Chrome Extension
              </h3>
              <p className="text-xs text-[#6b4e1e] leading-relaxed">
                {blockedPrompt.reason}
              </p>
              <p className="text-xs text-[#6f7a74]">
                Add or open the <strong className="text-[#171717]">AutoApply AI Chrome Extension</strong> directly inside your open browser tab (or paste the description / attach a screenshot below).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pl-8">
            <button
              type="button"
              onClick={() => triggerAddExtension(extInfo, () => setShowExtModal(true), extConnected)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold text-xs cursor-pointer transition"
            >
              <ExtensionIcon className="h-3.5 w-3.5" />
              {extConnected ? "Extension Connected" : "Add to Chrome Extension"}
            </button>

            {blockedPrompt.url && (
              <a
                href={blockedPrompt.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#d2cbba] hover:border-[#315c4c] text-[#171717] hover:text-[#315c4c] text-xs font-semibold transition"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#d2cbba] hover:border-[#315c4c] text-[#171717] hover:text-[#315c4c] text-xs font-semibold cursor-pointer transition"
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
        <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-[10px] bg-[#efebe1] text-[#315c4c] flex items-center justify-center">
                <Compass className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-[#171717]">
                Discover Live Jobs
              </h2>
            </div>
            <textarea
              rows={4}
              placeholder="e.g. Remote Python / AI Automation developer..."
              value={missionPrompt}
              onChange={(e) => setMissionPrompt(e.target.value)}
              className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-xs text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
            />
          </div>
          <div>
            <button
              onClick={handleRunDiscovery}
              disabled={busy === "discover"}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold cursor-pointer transition"
            >
              {busy === "discover" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Search &amp; Match
            </button>
          </div>
        </div>

        <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-[10px] bg-[#efebe1] text-[#315c4c] flex items-center justify-center">
              <Search className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-[#171717]">
              Analyze URL / Text / Screenshot
            </h2>
          </div>
          <input
            type="text"
            placeholder="Paste job or scholarship URL (https://...)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-xs text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
          />
          <textarea
            id="opportunity-raw-text"
            rows={2}
            placeholder="Optional description text (for login-walled sites like LinkedIn)..."
            value={rawTextInput}
            onChange={(e) => setRawTextInput(e.target.value)}
            className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-xs text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f7f5f0] hover:bg-[#efebe1] border border-[#d2cbba] text-xs font-medium text-[#171717] cursor-pointer transition">
              <ImagePlus className="h-3.5 w-3.5 text-[#315c4c]" />
              <span>{screenshot ? screenshot.name : "Attach Screenshot (VLM)"}</span>
              <input type="file" accept="image/*" onChange={handleScreenshotPick} className="hidden" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => submitLinkPipeline("analyze")}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[#171717] hover:text-[#315c4c] text-xs font-semibold cursor-pointer transition"
              >
                {busy === "analyze" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#315c4c]" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5 text-[#315c4c]" />
                )}
                Analyze Link
              </button>
              <button
                onClick={() => submitLinkPipeline("apply-link")}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold cursor-pointer transition"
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
                className={`w-full text-left rounded-[16px] p-4 border transition cursor-pointer ${
                  selected?.id === opp.id
                    ? "bg-[#efebe1]/80 border-[#315c4c]"
                    : "bg-white border-[#e4dfd3] hover:border-[#315c4c]/45"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-[#171717]">{opp.title}</div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold ${
                        opp.matchScore >= 80
                          ? "bg-[#315c4c] text-white"
                          : opp.matchScore >= 65
                            ? "bg-[#f9f2e4] text-[#6b4e1e] border border-[#c8a96b]/60"
                            : "bg-[#fdf4f3] text-[#8d3329] border border-[#eccbc6]"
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
                      className="p-1 rounded-lg text-[#9aa39d] hover:text-[#9f3a2f] cursor-pointer"
                      title="Remove opportunity"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-xs text-[#6f7a74] mt-1">
                  {opp.organization} · {opp.workMode}
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-3">
            {selected && (
              <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <h2 className="display text-2xl text-[#171717]">{selected.title}</h2>
                    <p className="text-xs text-[#6f7a74] mt-1">
                      {selected.organization} · {selected.compensationOrFunding} · Deadline: {selected.deadline}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="display text-2xl text-[#315c4c]">{selected.matchScore}%</div>
                    <div className="eyebrow text-[10px] text-[#9aa39d]">Match Score</div>
                  </div>
                </div>

                {selected.missingRequiredUploads && selected.missingRequiredUploads.length > 0 && (
                  <div className="rounded-xl bg-[#fdf4f3] border border-[#eccbc6] p-4 space-y-2 text-xs text-[#8d3329]">
                    <div className="font-semibold flex items-center gap-2 text-[#6e241c]">
                      <AlertTriangle className="h-4 w-4 text-[#9f3a2f] shrink-0" />
                      Required by this form but missing in your Profile:
                    </div>
                    <p>
                      Please upload{" "}
                      <strong>{selected.missingRequiredUploads.join(", ")}</strong> in your Profile tab so AutoApply AI can fetch and attach it automatically.
                    </p>
                    <Link
                      href="/profile"
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#9f3a2f] hover:bg-[#7d2c23] text-white font-semibold"
                    >
                      Upload in Profile
                    </Link>
                  </div>
                )}

                <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-4 text-xs text-[#6f7a74] leading-relaxed space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#171717]">Agent Summary</span>
                    <SpeakButton
                      text={`${selected.title} at ${selected.organization}. Match score ${selected.matchScore} percent. ${selected.matchSummary}`}
                      label="Listen"
                    />
                  </div>
                  <p className="text-[#171717]">{selected.matchSummary}</p>
                </div>

                <div className="rounded-xl bg-[#efebe1]/75 border border-[#e4dfd3] p-3.5 text-xs flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-[#315c4c] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#171717]">
                      Form Mode:{" "}
                      <span className="font-mono text-[#315c4c] uppercase">{selected.capabilityMode}</span>
                    </div>
                    <p className="text-[#6f7a74] mt-0.5">{selected.capabilityNote}</p>
                  </div>
                </div>

                <div>
                  <h3 className="eyebrow text-[#6f7a74] mb-2">
                    Requirements Check
                  </h3>
                  {selected.requirements.length === 0 ? (
                    <p className="text-xs text-[#6f7a74]">{selected.description}</p>
                  ) : (
                    <div className="space-y-2">
                      {selected.requirements.map((req, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 flex items-start justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#171717]">{req.requirement}</div>
                            <div className="text-[#6f7a74] mt-0.5">{req.evidence}</div>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-[6px] font-mono text-[10px] font-semibold uppercase ${
                              req.status === "matched"
                                ? "bg-[#efebe1] text-[#14312a] border border-[#315c4c]/30"
                                : req.status === "partial"
                                  ? "bg-[#f9f2e4] text-[#6b4e1e] border border-[#c8a96b]/60"
                                  : "bg-[#fdf4f3] text-[#8d3329] border border-[#eccbc6]"
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#e4dfd3]">
                  <button
                    onClick={() => handleApplyNow(selected)}
                    disabled={busy === `prep_${selected.id}`}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold cursor-pointer transition"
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
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[#171717] hover:text-[#315c4c] text-xs font-semibold transition"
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
