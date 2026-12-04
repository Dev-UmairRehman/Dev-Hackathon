"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Copy,
  FileText,
  FolderSync,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { Opportunity, UserProfile, VaultDocument } from "@/lib/types";

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
}

export default function VaultPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [liveOpportunities, setLiveOpportunities] = useState<Opportunity[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [newCert, setNewCert] = useState("");
  const [newEdu, setNewEdu] = useState({ degree: "", institution: "", cgpaOrGrade: "", endYear: "" });
  const [newExp, setNewExp] = useState({ role: "", organization: "", startDate: "", endDate: "", highlight: "" });
  const [newProj, setNewProj] = useState({ name: "", techStack: "", summary: "" });
  const [driveStatus, setDriveStatus] = useState<{
    configured: boolean;
    connected: boolean;
    userEmail: string | null;
    configSource?: string;
    clientIdHint?: string;
    redirectUri?: string;
  }>({ configured: false, connected: false, userEmail: null });
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [driveFilesLoading, setDriveFilesLoading] = useState(false);
  const [driveFilesError, setDriveFilesError] = useState<string | null>(null);
  const [selectedDriveIds, setSelectedDriveIds] = useState<string[]>([]);
  const [showDriveSetup, setShowDriveSetup] = useState(false);
  const [driveClientId, setDriveClientId] = useState("");
  const [driveClientSecret, setDriveClientSecret] = useState("");
  const [driveRedirectUri, setDriveRedirectUri] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [manualEditMode, setManualEditMode] = useState(false);

  const [category, setCategory] = useState<VaultDocument["category"]>("resume");
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [voiceText, setVoiceText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"en-US" | "ur-PK">("en-US");

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadDriveFilesList() {
    setDriveFilesLoading(true);
    setDriveFilesError(null);
    try {
      const filesRes = await fetch("/api/google-drive/files");
      const filesJson = await filesRes.json();
      if (!filesRes.ok) {
        throw new Error(filesJson.error || "Failed to list Google Drive files");
      }
      setDriveFiles(filesJson.files || []);
    } catch (err) {
      setDriveFiles([]);
      setDriveFilesError(
        err instanceof Error ? err.message : "Failed to load Google Drive files"
      );
    } finally {
      setDriveFilesLoading(false);
    }
  }

  async function refreshAll() {
    try {
      const [profRes, docsRes, driveRes, oppRes] = await Promise.all([
        fetch("/api/vault/profile"),
        fetch("/api/vault/documents"),
        fetch("/api/google-drive/auth?status=1"),
        fetch("/api/agent/discover"),
      ]);
      const profJson = await profRes.json();
      const docsJson = await docsRes.json();
      const driveJson = await driveRes.json();
      const oppJson = await oppRes.json();
      setProfile(profJson.profile);
      setDocuments(docsJson.documents || []);
      setLiveOpportunities(oppJson.opportunities || []);
      setDriveStatus(driveJson);
      setDriveRedirectUri(
        driveJson.redirectUri || `${window.location.origin}/api/google-drive/callback`
      );
      if (!driveJson.configured) {
        setShowDriveSetup(true);
      }

      if (driveJson.connected) {
        await loadDriveFilesList();
      } else {
        setDriveFiles([]);
        setDriveFilesError(null);
      }
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("driveConnected") === "1") {
      setNotice("Google Drive connected! Select files below to extract your profile.");
      window.history.replaceState({}, "", "/vault");
    } else if (params.get("driveError")) {
      setNotice(`Google Drive OAuth error: ${params.get("driveError")}`);
    }
    if (params.get("fresh") === "1") {
      window.history.replaceState({}, "", "/vault");
      handleClearAll();
    } else {
      refreshAll();
    }
  }, []);

  async function handleSaveDriveCredentials(e: React.FormEvent) {
    e.preventDefault();
    setBusy("drive_cfg");
    setNotice(null);
    try {
      const res = await fetch("/api/google-drive/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: driveClientId,
          clientSecret: driveClientSecret,
          redirectUri: driveRedirectUri,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setDriveClientSecret("");
      setShowDriveSetup(false);
      setNotice("Google Drive OAuth credentials saved! Click 'Connect Google Drive' to sign in.");
      await refreshAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to save Drive credentials");
    } finally {
      setBusy(null);
    }
  }

  async function handleDisconnectDrive() {
    setBusy("drive_disc");
    try {
      await fetch("/api/google-drive/auth", { method: "DELETE" });
      setManualEditMode(false);
      setSelectedDriveIds([]);
      setNotice("Disconnected Google Drive session.");
      await refreshAll();
    } finally {
      setBusy(null);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy("upload");
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", category);
      const res = await fetch("/api/vault/documents", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProfile(data.profile);
      setNotice(`Indexed "${file.name}" and updated profile via ${data.modelUsed}.`);
      await refreshAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(null);
      e.target.value = "";
    }
  }

  async function handleAddTextNote() {
    if (!pasteText.trim()) return;
    setBusy("text");
    setNotice(null);
    try {
      const res = await fetch("/api/vault/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_text",
          name: pasteTitle.trim() || "Profile_Document.txt",
          category,
          text: pasteText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPasteTitle("");
      setPasteText("");
      setProfile(data.profile);
      setNotice(`Added document and re-synthesized verified profile (${data.modelUsed}).`);
      await refreshAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to add document");
    } finally {
      setBusy(null);
    }
  }

  async function handleClearAll() {
    setBusy("clear_all");
    try {
      const res = await fetch("/api/vault/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_all" }),
      });
      const data = await res.json();
      setProfile(data.profile);
      setDocuments(data.documents || []);
      setSelectedDriveIds([]);
      setManualEditMode(false);
      await refreshAll();
      setNotice("Cleared Vault.");
    } finally {
      setBusy(null);
    }
  }

  async function handleReExtract() {
    setBusy("extract");
    setNotice(null);
    try {
      const res = await fetch("/api/agent/extract-profile", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProfile(data.profile);
      setNotice(`Profile & Evidence Agent finished (${data.modelUsed}).`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleSyncDrive() {
    if (selectedDriveIds.length === 0) return;
    setBusy("drive_sync");
    setNotice(null);
    try {
      const chosen = driveFiles.filter((f) => selectedDriveIds.includes(f.id));
      const res = await fetch("/api/google-drive/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: chosen }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProfile(data.profile);
      setNotice(`Synced ${chosen.length} Google Drive file(s) via ${data.modelUsed}.`);
      await refreshAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Drive sync failed");
    } finally {
      setBusy(null);
    }
  }

  function startVoiceCapture() {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setNotice("Browser SpeechRecognition unavailable — type your update in English or Urdu below.");
      return;
    }
    const recognition = new Rec();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join(" ");
      setVoiceText((prev) => `${prev} ${transcript}`.trim());
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.start();
  }

  async function handleSubmitVoiceUpdate() {
    if (!voiceText.trim()) return;
    setBusy("voice");
    setNotice(null);
    try {
      const res = await fetch("/api/agent/voice-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: voiceText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProfile(data.profile);
      setVoiceText("");
      setNotice(data.assistantReply);
      await refreshAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Voice update failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleSavePreferences(rescoreToo = false) {
    if (!profile) return;
    setBusy(rescoreToo ? "save_rescore" : "save_pref");
    setNotice(null);
    try {
      const res = await fetch("/api/vault/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setProfile(data.profile);

      if (rescoreToo) {
        const scoreRes = await fetch("/api/agent/rescore", { method: "POST" });
        const scoreData = await scoreRes.json();
        if (!scoreRes.ok) throw new Error(scoreData.error || "Re-score failed");
        setLiveOpportunities(scoreData.opportunities || []);
        setNotice(
          `Saved real-time details for ${data.profile.personal.fullName || "you"} and re-scored ${scoreData.opportunities?.length || 0} opportunities (${scoreData.modelUsed})!`
        );
      } else {
        setNotice("Saved real-time profile & preferences.");
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setBusy(null);
    }
  }

  async function handleQuickPrepare(opp: Opportunity) {
    setBusy(`prep_${opp.id}`);
    try {
      const res = await fetch("/api/agent/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opportunityId: opp.id }),
      });
      if (res.ok) router.push("/applications");
    } finally {
      setBusy(null);
    }
  }

  const hasExtractedProfile = Boolean(
    profile &&
      (profile.personal.fullName.trim() ||
        profile.personal.email.trim() ||
        profile.education.length > 0 ||
        profile.experience.length > 0 ||
        profile.skills.length > 0 ||
        profile.projects.length > 0 ||
        profile.certifications.length > 0)
  );
  const hasVaultData = documents.length > 0 || hasExtractedProfile;
  const showWorkspaceDetails = driveStatus.connected && (hasVaultData || manualEditMode);
  const allDriveSelected =
    driveFiles.length > 0 && selectedDriveIds.length === driveFiles.length;

  const driveCard = (
    <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2">
          <Cloud className="h-4 w-4 text-sky-400" />
          Google Drive Vault Sync
        </h2>
        <div className="flex items-center gap-1.5">
          {driveStatus.connected && (
            <button
              type="button"
              onClick={loadDriveFilesList}
              disabled={driveFilesLoading}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="Refresh Google Drive files"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${driveFilesLoading ? "animate-spin" : ""}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowDriveSetup((v) => !v)}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Configure Google Drive OAuth Client ID & Secret"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full border ${
              driveStatus.connected
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                : driveStatus.configured
                  ? "bg-sky-500/10 text-sky-300 border-sky-500/30"
                  : "bg-slate-800 text-slate-400 border-slate-700"
            }`}
          >
            {driveStatus.connected
              ? "Connected"
              : driveStatus.configured
                ? "Ready to Connect"
                : "Setup Required"}
          </span>
        </div>
      </div>

      {showDriveSetup && (
        <form
          onSubmit={handleSaveDriveCredentials}
          className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2.5 text-xs"
        >
          <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
            <KeyRound className="h-3.5 w-3.5" />
            <span>Google Cloud OAuth Credentials</span>
          </div>
          <input
            type="text"
            required
            placeholder="Google Client ID (xxx.apps.googleusercontent.com)"
            value={driveClientId}
            onChange={(e) => setDriveClientId(e.target.value)}
            className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-2 text-slate-100"
          />
          <input
            type="password"
            required
            placeholder="Google Client Secret"
            value={driveClientSecret}
            onChange={(e) => setDriveClientSecret(e.target.value)}
            className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-2 text-slate-100"
          />
          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
              <span>Authorized Redirect URI (add in Google Cloud)</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(driveRedirectUri);
                  setNotice("Copied Redirect URI to clipboard!");
                }}
                className="inline-flex items-center gap-1 text-sky-400 hover:underline cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </div>
            <input
              type="text"
              value={driveRedirectUri}
              onChange={(e) => setDriveRedirectUri(e.target.value)}
              className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-[11px] text-slate-300"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy === "drive_cfg"}
              className="flex-1 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer"
            >
              {busy === "drive_cfg" ? "Saving..." : "Save Credentials"}
            </button>
            {driveStatus.configured && (
              <button
                type="button"
                onClick={() => setShowDriveSetup(false)}
                className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {driveStatus.connected ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Signed in as{" "}
              <span className="text-slate-200">{driveStatus.userEmail || "Google User"}</span>. Select files to extract:
            </span>
            {driveFiles.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedDriveIds(
                    allDriveSelected ? [] : driveFiles.map((file) => file.id)
                  )
                }
                className="text-sky-400 hover:underline shrink-0 cursor-pointer"
              >
                {allDriveSelected ? "Deselect All" : "Select All"}
              </button>
            )}
          </div>

          {driveFilesLoading ? (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              <span>Loading your Google Drive files...</span>
            </div>
          ) : driveFilesError ? (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 space-y-2">
              <p>{driveFilesError}</p>
              <button
                type="button"
                onClick={loadDriveFilesList}
                className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-medium cursor-pointer"
              >
                Retry Loading Files
              </button>
            </div>
          ) : driveFiles.length === 0 ? (
            <p className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-400">
              No PDF, Word, Google Docs, text, or image files found in your Drive yet.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {driveFiles.map((file) => {
                const checked = selectedDriveIds.includes(file.id);
                return (
                  <label
                    key={file.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-950/70 border border-slate-800 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedDriveIds((prev) =>
                          e.target.checked
                            ? [...prev, file.id]
                            : prev.filter((id) => id !== file.id)
                        )
                      }
                    />
                    <span className="truncate text-slate-200">{file.name}</span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={handleSyncDrive}
              disabled={busy === "drive_sync" || selectedDriveIds.length === 0}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              {busy === "drive_sync" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FolderSync className="h-4 w-4" />
              )}
              {busy === "drive_sync" ? "Extracting Data..." : "Sync & Extract Selected"}
            </button>
            <button
              type="button"
              onClick={handleDisconnectDrive}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
            >
              Disconnect
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-400 leading-relaxed">
            Connect your Google Drive first so ApplyOS can access your CVs, transcripts, and documents and extract your profile.
          </p>
          {driveStatus.configured ? (
            <div className="space-y-2">
              <a
                href="/api/google-drive/auth"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 font-semibold text-xs hover:bg-slate-200 transition"
              >
                Connect Google Drive OAuth
              </a>
              <div className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>Client: {driveStatus.clientIdHint}</span>
                <button
                  type="button"
                  onClick={() => setShowDriveSetup(true)}
                  className="text-sky-400 hover:underline cursor-pointer"
                >
                  Edit Credentials
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">
              Enter your Google OAuth Client ID &amp; Secret above to connect Google Drive.
            </p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Data Vault</h1>
        </div>

        {loaded && driveStatus.connected && (
          <div className="flex flex-wrap gap-2">
            {hasVaultData && (
              <button
                onClick={handleClearAll}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-500/50 text-xs font-medium text-slate-300 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </button>
            )}
            {documents.length > 0 && (
              <button
                onClick={handleReExtract}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition cursor-pointer"
              >
                {busy === "extract" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Run Profile Agent
              </button>
            )}
          </div>
        )}
      </div>

      {notice && (
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-4 py-3 text-xs text-sky-200">
          {notice}
        </div>
      )}

      {!loaded ? (
        <div className="max-w-xl mx-auto rounded-2xl bg-slate-900/70 border border-slate-800 p-8 flex items-center justify-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
          <span>Checking Google Drive connection...</span>
        </div>
      ) : !driveStatus.connected ? (
        <div className="max-w-xl mx-auto">{driveCard}</div>
      ) : !showWorkspaceDetails ? (
        <div className="max-w-2xl mx-auto space-y-5">
          {driveCard}

          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-white">Or Add Details Directly</div>
              <p className="text-xs text-slate-400 mt-0.5">
                Upload a local CV/transcript or open the full profile editor.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-emerald-400" />
                <span>{busy === "upload" ? "Uploading..." : "Upload File"}</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setManualEditMode(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold cursor-pointer"
              >
                Open Profile Editor
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Drive + Upload + Voice */}
        <div className="space-y-6">
          {driveCard}

          {/* Direct File / Text Upload */}
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Upload className="h-4 w-4 text-emerald-400" />
              Upload Document (PDF / DOCX / Image / Text)
            </h2>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VaultDocument["category"])}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
            >
              <option value="resume">CV / Resume</option>
              <option value="transcript">Degree / Official Transcript</option>
              <option value="experience_letter">Experience Letter</option>
              <option value="certificate">Certification / Award</option>
              <option value="portfolio">Portfolio / Project Summary</option>
              <option value="other">Other Supporting Doc</option>
            </select>

            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 hover:border-sky-500/60 bg-slate-950/50 p-4 text-center cursor-pointer transition">
              <Upload className="h-5 w-5 text-sky-400 mb-1" />
              <span className="text-xs font-medium text-slate-200">
                {busy === "upload" ? "Gemini is parsing document..." : "Choose PDF, DOCX, PNG/JPG, or TXT"}
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <input
                type="text"
                placeholder="Document title (e.g. IELTS_Score.txt)"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
              />
              <textarea
                rows={3}
                placeholder="Or paste CV / transcript / certificate text directly..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
              />
              <button
                onClick={handleAddTextNote}
                disabled={busy === "text" || !pasteText.trim()}
                className="w-full py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/30 text-sky-300 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Index Pasted Document
              </button>
            </div>
          </div>

          {/* Accessibility Voice Intake */}
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Mic className="h-4 w-4 text-purple-400" />
                Voice Input (EN / اردو)
              </h2>
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as "en-US" | "ur-PK")}
                className="rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 text-[11px] text-slate-300"
              >
                <option value="en-US">English</option>
                <option value="ur-PK">Urdu (اردو)</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
              placeholder="Speak or type profile details..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
            />
            <div className="flex gap-2">
              <button
                onClick={startVoiceCapture}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  listening
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                    : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
                }`}
              >
                {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {listening ? "Listening..." : "Speak"}
              </button>
              <button
                onClick={handleSubmitVoiceUpdate}
                disabled={busy === "voice" || !voiceText.trim()}
                className="flex-1 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Apply to Profile
              </button>
            </div>
          </div>
        </div>

        {/* Right 2 Columns: Indexed Docs + Verified Structured Profile + Citations */}
        <div className="lg:col-span-2 space-y-6">
          {/* Indexed Vault Docs */}
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
            <h2 className="text-sm font-semibold text-white mb-3">
              Indexed Vault Documents ({documents.length})
            </h2>
            {documents.length === 0 ? (
              <p className="text-xs text-slate-400">No documents in Vault yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
                        <FileText className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">{doc.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {doc.category} · {doc.source} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        await fetch(`/api/vault/documents?id=${encodeURIComponent(doc.id)}`, {
                          method: "DELETE",
                        });
                        refreshAll();
                      }}
                      className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                      title="Delete document"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Structured Identity Profile */}
          {profile && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Real-Time Identity Profile Editor
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Edit any detail directly or upload documents, then click Save &amp; Show Live Results.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleSavePreferences(false)}
                    disabled={busy !== null}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Save Only
                  </button>
                  <button
                    onClick={() => handleSavePreferences(true)}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    {busy === "save_rescore" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Save &amp; Show Live Results
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Full Name *</label>
                  <input
                    placeholder="Enter your full name"
                    value={profile.personal.fullName}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        personal: { ...profile.personal, fullName: e.target.value },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Email *</label>
                  <input
                    placeholder="you@example.com"
                    value={profile.personal.email}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        personal: { ...profile.personal, email: e.target.value },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Phone / WhatsApp</label>
                  <input
                    placeholder="+92-300-..."
                    value={profile.personal.phone}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        personal: { ...profile.personal, phone: e.target.value },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">City &amp; Country</label>
                  <input
                    placeholder="e.g. Islamabad, Pakistan"
                    value={profile.personal.location}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        personal: { ...profile.personal, location: e.target.value },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Country / Citizenship</label>
                  <input
                    placeholder="Pakistan"
                    value={profile.personal.country}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        personal: {
                          ...profile.personal,
                          country: e.target.value,
                          nationality: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Min Remote Salary (USD/mo)</label>
                  <input
                    type="number"
                    value={profile.preferences.minimumSalaryUsd}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        preferences: {
                          ...profile.preferences,
                          minimumSalaryUsd: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">GitHub URL</label>
                  <input
                    placeholder="https://github.com/username"
                    value={profile.personal.githubUrl}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        personal: { ...profile.personal, githubUrl: e.target.value },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">LinkedIn URL</label>
                  <input
                    placeholder="https://linkedin.com/in/username"
                    value={profile.personal.linkedinUrl}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        personal: { ...profile.personal, linkedinUrl: e.target.value },
                      })
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="text-slate-400 block mb-1">Professional Summary / Bio</label>
                <textarea
                  rows={2}
                  placeholder="Describe your degree, years of experience, and target roles/scholarships..."
                  value={profile.personal.summary}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      personal: { ...profile.personal, summary: e.target.value },
                    })
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100"
                />
              </div>

              {/* Skills (Interactive Add / Remove) */}
              <div className="space-y-2 text-xs">
                <div className="text-slate-400 font-medium">Your Skills</div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-300"
                    >
                      {s}
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            skills: profile.skills.filter((item) => item !== s),
                          })
                        }
                        className="hover:text-white cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add skill (e.g. Python, React, IELTS 7.5, Data Science)..."
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newSkill.trim()) {
                        e.preventDefault();
                        if (!profile.skills.includes(newSkill.trim())) {
                          setProfile({ ...profile, skills: [...profile.skills, newSkill.trim()] });
                        }
                        setNewSkill("");
                      }
                    }}
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSkill.trim()) return;
                      if (!profile.skills.includes(newSkill.trim())) {
                        setProfile({ ...profile, skills: [...profile.skills, newSkill.trim()] });
                      }
                      setNewSkill("");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Certifications (Interactive Add / Remove) */}
              <div className="space-y-2 text-xs">
                <div className="text-slate-400 font-medium">Certifications &amp; Test Scores</div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.certifications.map((c) => (
                    <span
                      key={c}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/25 text-purple-300"
                    >
                      {c}
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            certifications: profile.certifications.filter((item) => item !== c),
                          })
                        }
                        className="hover:text-white cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add certification or score (e.g. AWS SAA, IELTS 7.5)..."
                    value={newCert}
                    onChange={(e) => setNewCert(e.target.value)}
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCert.trim()) return;
                      setProfile({
                        ...profile,
                        certifications: [...profile.certifications, newCert.trim()],
                      });
                      setNewCert("");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Education & Experience Interactive Editors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2.5">
                  <div className="font-semibold text-slate-200">Education</div>
                  {profile.education.map((edu, i) => (
                    <div
                      key={i}
                      className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 flex items-start justify-between gap-2 text-slate-400"
                    >
                      <div>
                        <div className="text-slate-200 font-medium">{edu.degree}</div>
                        <div>{edu.institution}</div>
                        <div className="text-emerald-400">
                          CGPA/Grade: {edu.cgpaOrGrade} {edu.endYear ? `· ${edu.endYear}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            education: profile.education.filter((_, idx) => idx !== i),
                          })
                        }
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="space-y-1.5 pt-1 border-t border-slate-800">
                    <input
                      placeholder="Degree (e.g. BS Computer Science)"
                      value={newEdu.degree}
                      onChange={(e) => setNewEdu({ ...newEdu, degree: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                    />
                    <input
                      placeholder="University / Institution"
                      value={newEdu.institution}
                      onChange={(e) => setNewEdu({ ...newEdu, institution: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                    />
                    <div className="flex gap-1.5">
                      <input
                        placeholder="CGPA (e.g. 3.7 / 4.0)"
                        value={newEdu.cgpaOrGrade}
                        onChange={(e) => setNewEdu({ ...newEdu, cgpaOrGrade: e.target.value })}
                        className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                      />
                      <input
                        placeholder="Year"
                        value={newEdu.endYear}
                        onChange={(e) => setNewEdu({ ...newEdu, endYear: e.target.value })}
                        className="w-20 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1.5 text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newEdu.degree.trim() || !newEdu.institution.trim()) return;
                        setProfile({
                          ...profile,
                          education: [
                            ...profile.education,
                            {
                              degree: newEdu.degree.trim(),
                              field: newEdu.degree.trim(),
                              institution: newEdu.institution.trim(),
                              location: profile.personal.location,
                              startYear: "",
                              endYear: newEdu.endYear.trim(),
                              cgpaOrGrade: newEdu.cgpaOrGrade.trim() || "Verified",
                            },
                          ],
                        });
                        setNewEdu({ degree: "", institution: "", cgpaOrGrade: "", endYear: "" });
                      }}
                      className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                    >
                      + Add Education
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2.5">
                  <div className="font-semibold text-slate-200">Work Experience</div>
                  {profile.experience.map((exp, i) => (
                    <div
                      key={i}
                      className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 flex items-start justify-between gap-2 text-slate-400"
                    >
                      <div>
                        <div className="text-slate-200 font-medium">
                          {exp.role} · {exp.organization}
                        </div>
                        <div>
                          {exp.startDate} – {exp.endDate}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            experience: profile.experience.filter((_, idx) => idx !== i),
                          })
                        }
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="space-y-1.5 pt-1 border-t border-slate-800">
                    <input
                      placeholder="Role (e.g. Full-Stack Developer)"
                      value={newExp.role}
                      onChange={(e) => setNewExp({ ...newExp, role: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                    />
                    <input
                      placeholder="Company / Organization"
                      value={newExp.organization}
                      onChange={(e) => setNewExp({ ...newExp, organization: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                    />
                    <div className="flex gap-1.5">
                      <input
                        placeholder="Start (2024-01)"
                        value={newExp.startDate}
                        onChange={(e) => setNewExp({ ...newExp, startDate: e.target.value })}
                        className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1.5 text-slate-100"
                      />
                      <input
                        placeholder="End (Present)"
                        value={newExp.endDate}
                        onChange={(e) => setNewExp({ ...newExp, endDate: e.target.value })}
                        className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1.5 text-slate-100"
                      />
                    </div>
                    <input
                      placeholder="Key achievement / highlight"
                      value={newExp.highlight}
                      onChange={(e) => setNewExp({ ...newExp, highlight: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newExp.role.trim() || !newExp.organization.trim()) return;
                        setProfile({
                          ...profile,
                          experience: [
                            ...profile.experience,
                            {
                              role: newExp.role.trim(),
                              organization: newExp.organization.trim(),
                              location: profile.personal.location,
                              startDate: newExp.startDate.trim() || "2024",
                              endDate: newExp.endDate.trim() || "Present",
                              isCurrent: /present/i.test(newExp.endDate || "Present"),
                              highlights: newExp.highlight.trim() ? [newExp.highlight.trim()] : [],
                            },
                          ],
                        });
                        setNewExp({ role: "", organization: "", startDate: "", endDate: "", highlight: "" });
                      }}
                      className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                    >
                      + Add Experience
                    </button>
                  </div>
                </div>
              </div>

              {/* Projects Quick Add */}
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2 text-xs">
                <div className="font-semibold text-slate-200">Projects ({profile.projects.length})</div>
                {profile.projects.map((p, i) => (
                  <div
                    key={i}
                    className="rounded-lg bg-slate-900/70 border border-slate-800 p-2 flex items-start justify-between gap-2 text-slate-300"
                  >
                    <div>
                      <span className="font-semibold text-white">{p.name}</span>{" "}
                      <span className="text-sky-300">({p.techStack.join(", ")})</span>
                      <div className="text-slate-400">{p.summary}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          projects: profile.projects.filter((_, idx) => idx !== i),
                        })
                      }
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-slate-800">
                  <input
                    placeholder="Project Name"
                    value={newProj.name}
                    onChange={(e) => setNewProj({ ...newProj, name: e.target.value })}
                    className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                  />
                  <input
                    placeholder="Tech Stack (comma separated)"
                    value={newProj.techStack}
                    onChange={(e) => setNewProj({ ...newProj, techStack: e.target.value })}
                    className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                  />
                  <div className="flex gap-1.5">
                    <input
                      placeholder="Summary / Impact"
                      value={newProj.summary}
                      onChange={(e) => setNewProj({ ...newProj, summary: e.target.value })}
                      className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newProj.name.trim()) return;
                        setProfile({
                          ...profile,
                          projects: [
                            ...profile.projects,
                            {
                              name: newProj.name.trim(),
                              role: "Builder",
                              techStack: newProj.techStack
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean),
                              summary: newProj.summary.trim() || "Built production solution",
                              impact: "",
                            },
                          ],
                        });
                        setNewProj({ name: "", techStack: "", summary: "" });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Instant Real-Time Results Panel */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-950/40 via-slate-950 to-sky-950/30 border border-emerald-500/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    Matched Opportunities ({liveOpportunities.length})
                  </div>
                  <Link
                    href="/opportunities"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:underline"
                  >
                    <span>Open Opportunities</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {liveOpportunities.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Click <strong>Save &amp; Show Live Results</strong> to find and score live matches.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {liveOpportunities.slice(0, 4).map((opp) => (
                      <div
                        key={opp.id}
                        className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                opp.matchScore >= 80
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : opp.matchScore >= 55
                                    ? "bg-amber-500/20 text-amber-300"
                                    : "bg-rose-500/20 text-rose-300"
                              }`}
                            >
                              {opp.matchScore}%
                            </span>
                            <span className="font-semibold text-white truncate">{opp.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                            {opp.matchSummary}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <button
                            type="button"
                            onClick={() => handleQuickPrepare(opp)}
                            disabled={busy === `prep_${opp.id}`}
                            className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer"
                          >
                            {busy === `prep_${opp.id}` ? "Preparing..." : "Prepare"}
                          </button>
                          {opp.url && (
                            <a
                              href={opp.url}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                            >
                              Open
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Missing Info Warnings */}
              {profile.missingInfoWarnings.length > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Missing / Unverified Information Guardrail
                  </div>
                  {profile.missingInfoWarnings.map((w, i) => (
                    <p key={i} className="text-xs text-amber-200/80">
                      • {w}
                    </p>
                  ))}
                </div>
              )}

              {/* Evidence Citations */}
              {profile.citations.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-emerald-400" />
                    Evidence-Based Citations (Anti-Hallucination Grounding)
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {profile.citations.map((c, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-200">
                            {c.field}: <span className="text-sky-300">{c.value}</span>
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] uppercase">
                            {c.confidence}
                          </span>
                        </div>
                        <div className="text-slate-400 mt-1">
                          Source: <span className="text-slate-300">{c.sourceDocName}</span> — &ldquo;
                          {c.excerpt}&rdquo;
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
