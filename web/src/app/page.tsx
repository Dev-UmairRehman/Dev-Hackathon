"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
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
        const urls = [
          "/api/vault/profile",
          "/api/vault/documents",
          "/api/agent/discover",
          "/api/applications",
          "/api/health",
          "/api/google-drive/auth?status=1",
        ];
        const results = await Promise.allSettled(
          urls.map(async (u) => {
            const res = await fetch(u, { cache: "no-store" });
            return res.ok ? res.json() : null;
          })
        );
        const val = (idx: number) =>
          results[idx]?.status === "fulfilled" ? results[idx].value : null;

        const profJson = val(0);
        const docsJson = val(1);
        const oppJson = val(2);
        const appJson = val(3);
        const healthJson = val(4);
        const driveJson = val(5);

        if (profJson) {
          setProfile(profJson.profile);
          setLogs(profJson.logs || []);
        }
        if (docsJson) setDocs(docsJson.documents || []);
        if (oppJson) setOpportunities(oppJson.opportunities || []);
        if (appJson) setApplications(appJson.applications || []);
        if (healthJson) setHealth(healthJson);
        if (driveJson) {
          setDriveConnected(Boolean(driveJson.connected));
          setDriveEmail(driveJson.userEmail || null);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const pendingReview = applications.filter((a) => a.status === "ready_for_review");
  const submitted = applications.filter((a) => a.status === "submitted");

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-2 border-b border-[#e4dfd3]">
        <div>
          <div className="eyebrow text-[#315c4c] mb-1">Overview</div>
          <h1 className="display text-3xl text-[#171717]">
            Dashboard
            <span className="inline-block w-8 h-1 rounded-full bg-[#c8a96b] ml-3 align-middle opacity-85" />
          </h1>
          <p className="text-sm text-[#6f7a74] mt-1">
            {profile?.personal.fullName
              ? `Active Profile: ${profile.personal.fullName}`
              : driveConnected
                ? "Google Drive connected — open Data Vault to sync & summarize your documents."
                : "No profile yet — open Data Vault to connect your Google Drive."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
              !health
                ? "bg-[#f7f5f0] text-[#6f7a74] border-[#d2cbba]"
                : health.geminiConfigured
                  ? "bg-[#efebe1] text-[#14312a] border-[#315c4c]/30"
                  : "bg-[#f9f2e4] text-[#7c5c26] border-[#c8a96b]/50"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                !health
                  ? "bg-[#9aa39d]"
                  : health.geminiConfigured
                    ? "bg-[#315c4c]"
                    : "bg-[#c8a96b]"
              }`}
            />
            {!health
              ? "Checking Gemini..."
              : health.geminiConfigured
                ? "Gemini Active"
                : "Gemini Key Missing"}
          </span>

          <Link
            href="/vault"
            className="px-5 py-2 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold text-xs transition"
          >
            {profile?.personal.fullName ? "Edit Profile / Vault" : "Setup Profile"}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-[16px] bg-white border border-[#e4dfd3] hover:border-[#315c4c]/45 transition p-5">
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[#6f7a74]">Google Drive</span>
            <div className="size-9 rounded-[10px] bg-[#efebe1] text-[#315c4c] flex items-center justify-center">
              <Cloud className="h-4 w-4" />
            </div>
          </div>
          <div
            className={`display mt-3 text-xl ${
              driveConnected ? "text-[#315c4c]" : "text-[#171717]"
            }`}
          >
            {loading ? "—" : driveConnected ? "Connected" : "Not Connected"}
          </div>
          <div className="text-xs text-[#6f7a74] mt-1 truncate">
            {driveEmail || "Connect in Data Vault"}
          </div>
        </div>

        <div className="rounded-[16px] bg-white border border-[#e4dfd3] hover:border-[#315c4c]/45 transition p-5">
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[#6f7a74]">Vault Docs</span>
            <div className="size-9 rounded-[10px] bg-[#efebe1] text-[#315c4c] flex items-center justify-center">
              <FolderLock className="h-4 w-4" />
            </div>
          </div>
          <div className="display mt-3 text-2xl text-[#171717]">
            {loading ? "—" : docs.length}
          </div>
          <div className="text-xs text-[#6f7a74] mt-1">{profile?.skills.length || 0} skills indexed</div>
        </div>

        <div className="rounded-[16px] bg-white border border-[#e4dfd3] hover:border-[#315c4c]/45 transition p-5">
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[#6f7a74]">Opportunities</span>
            <div className="size-9 rounded-[10px] bg-[#efebe1] text-[#315c4c] flex items-center justify-center">
              <Compass className="h-4 w-4" />
            </div>
          </div>
          <div className="display mt-3 text-2xl text-[#171717]">
            {loading ? "—" : opportunities.length}
          </div>
          <div className="text-xs text-[#6f7a74] mt-1">
            Avg match{" "}
            {opportunities.length
              ? Math.round(
                  opportunities.reduce((acc, o) => acc + o.matchScore, 0) / opportunities.length
                )
              : 0}
            %
          </div>
        </div>

        <div className="rounded-[16px] bg-white border border-[#e4dfd3] hover:border-[#315c4c]/45 transition p-5">
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[#6f7a74]">Applications</span>
            <div className="size-9 rounded-[10px] bg-[#efebe1] text-[#315c4c] flex items-center justify-center">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="display mt-3 text-2xl text-[#315c4c]">
            {loading ? "—" : submitted.length}
          </div>
          <div className="text-xs text-[#6f7a74] mt-1">
            {pendingReview.length} pending approval
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#171717] flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#315c4c]" />
              Ready for Review
            </h2>
            <Link href="/applications" className="text-xs font-semibold text-[#315c4c] hover:underline">
              Open →
            </Link>
          </div>

          {pendingReview.length === 0 ? (
            <p className="text-xs text-[#6f7a74]">No applications awaiting review.</p>
          ) : (
            <div className="space-y-2.5">
              {pendingReview.map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#171717] truncate">{app.title}</div>
                    <div className="text-xs text-[#6f7a74] mt-0.5">
                      {app.organization} · {app.matchScore}% match
                    </div>
                  </div>
                  <Link
                    href={`/applications?selected=${encodeURIComponent(app.id)}`}
                    className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold transition"
                  >
                    Review
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5">
          <h2 className="text-sm font-semibold text-[#171717] flex items-center gap-2 mb-4">
            <Activity className="h-4 w-4 text-[#315c4c]" />
            Recent Activity
          </h2>
          {logs.length === 0 ? (
            <p className="text-xs text-[#6f7a74]">No activity yet.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {logs.map((log, i) => (
                <div
                  key={`${log.timestamp}-${i}`}
                  className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[#315c4c]">
                      {log.agent}
                    </span>
                    <span className="font-mono text-[11px] text-[#9aa39d]">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-[#171717] mt-0.5">{log.action}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
