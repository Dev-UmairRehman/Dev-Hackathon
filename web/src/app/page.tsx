"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Compass,
  FileCheck2,
  FolderLock,
  ShieldCheck,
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
  databaseBackend: "supabase-postgres" | "supabase-rest" | "sqlite";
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

  useEffect(() => {
    (async () => {
      try {
        const [profRes, docsRes, oppRes, appRes, memRes, healthRes] = await Promise.all([
          fetch("/api/vault/profile"),
          fetch("/api/vault/documents"),
          fetch("/api/agent/discover"),
          fetch("/api/applications"),
          fetch("/api/memory"),
          fetch("/api/health"),
        ]);
        const [profJson, docsJson, oppJson, appJson, memJson, healthJson] = await Promise.all([
          profRes.json(),
          docsRes.json(),
          oppRes.json(),
          appRes.json(),
          memRes.json(),
          healthRes.json(),
        ]);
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
    })();
  }, []);

  const pendingReview = applications.filter((a) => a.status === "ready_for_review");
  const submitted = applications.filter((a) => a.status === "submitted");

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Dashboard</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {profile?.personal.fullName
              ? `Active Profile: ${profile.personal.fullName}`
              : "No profile yet — open Data Vault to upload your CV or enter details."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${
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
            {health?.geminiConfigured ? "Gemini Active" : "Gemini Key Missing"}
          </span>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border bg-slate-900 text-slate-300 border-slate-800">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {health?.databaseBackend === "supabase-postgres" ||
            health?.databaseBackend === "supabase-rest"
              ? "Supabase"
              : "SQLite"}
          </span>

          <Link
            href="/vault"
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition"
          >
            {profile?.personal.fullName ? "Edit Profile / Vault" : "Setup Profile"}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Vault Documents</span>
            <FolderLock className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{loading ? "—" : docs.length}</div>
          <div className="text-xs text-slate-500 mt-1">{profile?.skills.length || 0} skills</div>
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Opportunities</span>
            <Compass className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">
            {loading ? "—" : opportunities.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Avg match{" "}
            {opportunities.length
              ? Math.round(
                  opportunities.reduce((acc, o) => acc + o.matchScore, 0) / opportunities.length
                )
              : 0}
            %
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Pending Approval</span>
            <ShieldCheck className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300">
            {loading ? "—" : pendingReview.length}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Submitted</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-300">
            {loading ? "—" : submitted.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">{memory.length} saved answers</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-amber-400" />
              Ready for Review
            </h2>
            <Link href="/applications" className="text-xs text-sky-400 hover:underline">
              Open
            </Link>
          </div>

          {pendingReview.length === 0 ? (
            <p className="text-xs text-slate-500">No applications awaiting review.</p>
          ) : (
            <div className="space-y-2.5">
              {pendingReview.map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{app.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {app.organization} · {app.matchScore}% match
                    </div>
                  </div>
                  <Link
                    href="/applications"
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 text-xs font-medium"
                  >
                    Review
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
            <Activity className="h-4 w-4 text-emerald-400" />
            Recent Activity
          </h2>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">No activity yet.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {logs.map((log, i) => (
                <div
                  key={`${log.timestamp}-${i}`}
                  className="rounded-xl bg-slate-950/60 border border-slate-800/80 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sky-300">{log.agent}</span>
                    <span className="text-[11px] text-slate-500">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-slate-200 mt-0.5">{log.action}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
