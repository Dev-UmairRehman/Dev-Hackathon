"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Cloud,
  Compass,
  FileCheck2,
  FolderLock,
  ShieldCheck,
} from "lucide-react";
import type {
  AgentTraceStep,
  ApplicationRecord,
  Opportunity,
  UserProfile,
  VaultDocument,
} from "@/lib/types";

interface HealthInfo {
  geminiConfigured: boolean;
}

export default function DashboardPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [docs, setDocs] = useState<VaultDocument[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [logs, setLogs] = useState<AgentTraceStep[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveEmail, setDriveEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [profRes, docsRes, oppRes, appRes, healthRes, driveRes] = await Promise.all([
          fetch("/api/vault/profile"),
          fetch("/api/vault/documents"),
          fetch("/api/agent/discover"),
          fetch("/api/applications"),
          fetch("/api/health"),
          fetch("/api/google-drive/auth?status=1"),
        ]);
        const [profJson, docsJson, oppJson, appJson, healthJson, driveJson] = await Promise.all([
          profRes.json(),
          docsRes.json(),
          oppRes.json(),
          appRes.json(),
          healthRes.json(),
          driveRes.json(),
        ]);
        setProfile(profJson.profile);
        setLogs(profJson.logs || []);
        setDocs(docsJson.documents || []);
        setOpportunities(oppJson.opportunities || []);
        setApplications(appJson.applications || []);
        setHealth(healthJson);
        setDriveConnected(Boolean(driveJson.connected));
        setDriveEmail(driveJson.userEmail || null);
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {profile?.personal.fullName
              ? `Active Profile: ${profile.personal.fullName}`
              : driveConnected
                ? "Google Drive connected — open Data Vault to sync & summarize your documents."
                : "No profile yet — open Data Vault to connect your Google Drive."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
              health?.geminiConfigured
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-700 border-amber-200"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.geminiConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            {health?.geminiConfigured ? "Gemini Active" : "Gemini Key Missing"}
          </span>

          <Link
            href="/vault"
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-semibold text-xs shadow-sm shadow-indigo-500/20 transition"
          >
            {profile?.personal.fullName ? "Edit Profile / Vault" : "Setup Profile"}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Google Drive</span>
            <Cloud className="h-4 w-4 text-blue-600" />
          </div>
          <div
            className={`mt-2 text-lg font-bold ${
              driveConnected ? "text-emerald-600" : "text-slate-800"
            }`}
          >
            {loading ? "—" : driveConnected ? "Connected" : "Not Connected"}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {driveEmail || "Connect in Data Vault"}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Vault Documents</span>
            <FolderLock className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? "—" : docs.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">{profile?.skills.length || 0} skills</div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Opportunities</span>
            <Compass className="h-4 w-4 text-violet-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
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

        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Applications</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {loading ? "—" : submitted.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {pendingReview.length} pending approval
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-amber-500" />
              Ready for Review
            </h2>
            <Link href="/applications" className="text-xs font-medium text-indigo-600 hover:underline">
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
                  className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{app.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {app.organization} · {app.matchScore}% match
                    </div>
                  </div>
                  <Link
                    href={`/applications?selected=${encodeURIComponent(app.id)}`}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 text-xs font-semibold"
                  >
                    Review
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
            <Activity className="h-4 w-4 text-emerald-600" />
            Recent Activity
          </h2>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">No activity yet.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {logs.map((log, i) => (
                <div
                  key={`${log.timestamp}-${i}`}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-indigo-700">{log.agent}</span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-slate-700 mt-0.5">{log.action}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
