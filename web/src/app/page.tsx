"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  FileCheck2,
  FolderLock,
  Puzzle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  AgentTraceStep,
  ApplicationRecord,
  Opportunity,
  SmartMemoryItem,
  UserProfile,
  VaultDocument,
} from "@/lib/types";

interface HealthInfo {
  databaseBackend: "supabase-postgres" | "sqlite";
  geminiConfigured: boolean;
  googleDriveConfigured: boolean;
}

export default function CommandCenterPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [docs, setDocs] = useState<VaultDocument[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [memory, setMemory] = useState<SmartMemoryItem[]>([]);
  const [logs, setLogs] = useState<AgentTraceStep[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [profRes, docsRes, oppRes, appRes, memRes, healthRes] = await Promise.all([
        fetch("/api/vault/profile"),
        fetch("/api/vault/documents"),
        fetch("/api/agent/discover"),
        fetch("/api/applications"),
        fetch("/api/memory"),
        fetch("/api/health"),
      ]);
      const profJson = await profRes.json();
      const docsJson = await docsRes.json();
      const oppJson = await oppRes.json();
      const appJson = await appRes.json();
      const memJson = await memRes.json();
      const healthJson = await healthRes.json();

      setProfile(profJson.profile);
      setLogs(profJson.logs || []);
      setDocs(docsJson.documents || []);
      setOpportunities(oppJson.opportunities || []);
      setApplications(appJson.applications || []);
      setMemory(memJson.memory || []);
      setHealth(healthJson);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const pendingReview = applications.filter((a) => a.status === "ready_for_review");
  const submitted = applications.filter((a) => a.status === "submitted");

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/25 text-sky-300 text-xs font-medium mb-3">
            <Sparkles className="h-3.5 w-3.5" />
            DevFest Pakistan 2026 Buildathon · Agents of Change
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            ApplyOS Command Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Personal AI Application Agent — grounded in your Google Drive &amp; Vault, with Chrome Extension autofill and human approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border ${
              health?.geminiConfigured
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                : "bg-amber-500/10 text-amber-300 border-amber-500/30"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.geminiConfigured ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {health?.geminiConfigured
              ? "Gemini AI Agents: Live"
              : "Offline Fallback Mode (Add GEMINI_API_KEY)"}
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border bg-indigo-500/10 text-indigo-300 border-indigo-500/30">
            <span
              className={`h-2 w-2 rounded-full ${
                health?.databaseBackend === "supabase-postgres" ? "bg-emerald-400" : "bg-sky-400"
              }`}
            />
            {health?.databaseBackend === "supabase-postgres"
              ? "Supabase PostgreSQL: Connected"
              : "Database: Local SQLite"}
          </div>

          <Link
            href="/vault?fresh=1"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
          >
            Enter My Real Details
          </Link>

          <Link
            href="/demo-portals"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition"
          >
            <Puzzle className="h-4 w-4" />
            Test Live Demo Portals
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Verified Vault Docs</span>
            <FolderLock className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{loading ? "—" : docs.length}</div>
          <p className="text-xs text-slate-400 mt-1">
            {profile?.citations.length || 0} evidence citations extracted
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Analyzed Opportunities</span>
            <Compass className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">
            {loading ? "—" : opportunities.length}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Avg eligibility{" "}
            {opportunities.length
              ? Math.round(
                  opportunities.reduce((acc, o) => acc + o.matchScore, 0) / opportunities.length
                )
              : 0}
            %
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Awaiting Your Approval</span>
            <ShieldCheck className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300">
            {loading ? "—" : pendingReview.length}
          </div>
          <p className="text-xs text-slate-400 mt-1">Zero auto-submit without review</p>
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Submitted &amp; Learned</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-300">
            {loading ? "—" : submitted.length}
          </div>
          <p className="text-xs text-slate-400 mt-1">{memory.length} Smart Memory answers stored</p>
        </div>
      </div>

      {/* Live End-to-End Readiness Checklist */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900/90 via-slate-900/70 to-sky-950/40 border border-slate-800 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-300">
            End-to-End Journey Progress
          </div>
          <div className="text-xs text-slate-400">
            Active Profile:{" "}
            <span className="text-white font-semibold">
              {profile?.personal.fullName || "Unverified"}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {[
            { label: "1. Vault & Citations", done: docs.length > 0 && (profile?.citations.length || 0) > 0, href: "/vault" },
            { label: "2. Opportunities Scored", done: opportunities.length > 0, href: "/opportunities" },
            { label: "3. Package Prepared", done: applications.length > 0, href: "/applications" },
            { label: "4. Approved & Learned", done: submitted.length > 0 && memory.length > 0, href: "/memory" },
          ].map((step) => (
            <Link
              key={step.label}
              href={step.href}
              className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between transition ${
                step.done
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                  : "bg-slate-950/60 border-slate-800 text-slate-300 hover:border-sky-500/40"
              }`}
            >
              <span className="font-medium">{step.label}</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  step.done ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400"
                }`}
              >
                {step.done ? "DONE" : "NEXT"}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Multi-Agent Pipeline */}
      <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Bot className="h-5 w-5 text-sky-400" />
            ApplyOS Multi-Agent Architecture
          </h2>
          <span className="text-xs text-slate-400">End-to-End Evidence-Grounded Loop</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {[
            {
              step: "1. Profile & Evidence Agent",
              desc: "Reads Google Drive / PDFs / Voice (EN+Urdu) into a verified identity with citations.",
              href: "/vault",
              cta: "Open Data Vault",
            },
            {
              step: "2. Eligibility Intelligence Agent",
              desc: "Parses jobs & scholarships (URL, text, or screenshot), scores fit, and flags missing docs.",
              href: "/opportunities",
              cta: "Analyze Opportunity",
            },
            {
              step: "3. Chrome Form Copilot",
              desc: "Inspects live DOM fields dynamically, fills permitted inputs, and respects LinkedIn/CAPTCHA limits.",
              href: "/demo-portals",
              cta: "Open Demo Portals",
            },
            {
              step: "4. Human Approval & Memory",
              desc: "You review every answer before submission. Approved edits train Smart Memory.",
              href: "/applications",
              cta: "Review Queue",
            },
          ].map((card) => (
            <Link
              key={card.step}
              href={card.href}
              className="group rounded-xl bg-slate-950/70 border border-slate-800 hover:border-sky-500/40 p-4 flex flex-col justify-between transition"
            >
              <div>
                <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition">
                  {card.step}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{card.desc}</p>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-sky-400">
                <span>{card.cta}</span>
                <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Two-Column Bottom Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Human Review */}
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-amber-400" />
              Applications Ready for Your Review
            </h2>
            <Link href="/applications" className="text-xs text-sky-400 hover:underline">
              View all
            </Link>
          </div>

          {pendingReview.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
              No applications waiting right now. Analyze an opportunity and click &ldquo;Prepare Application&rdquo;.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingReview.map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{app.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {app.organization} · {app.fieldsCompleted}/{app.fieldsTotal} fields ready ·{" "}
                      <span className="text-emerald-400">{app.matchScore}% match</span>
                    </div>
                  </div>
                  <Link
                    href="/applications"
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 text-xs font-medium hover:bg-amber-500/25 transition"
                  >
                    Review &amp; Approve
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Agent Activity Log */}
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              Live Agent Execution Log
            </h2>
            <span className="text-xs text-slate-500">Persistent SQLite Trace</span>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {logs.length === 0 ? (
              <p className="text-xs text-slate-400">No agent events yet.</p>
            ) : (
              logs.map((log, i) => (
                <div
                  key={`${log.timestamp}-${i}`}
                  className="rounded-xl bg-slate-950/60 border border-slate-800/80 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-sky-300">{log.agent}</span>
                    <span className="text-[11px] text-slate-500">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-xs text-slate-200 font-medium mt-0.5">{log.action}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{log.detail}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
