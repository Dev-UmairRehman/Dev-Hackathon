"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Copy,
  FileText,
  FolderSync,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import type { UserProfile, VaultDocument } from "@/lib/types";

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
}

export default function VaultPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [driveStatus, setDriveStatus] = useState<{
    configured: boolean;
    connected: boolean;
    userEmail: string | null;
    configSource?: string;
    clientIdHint?: string;
    redirectUri?: string;
  }>({ configured: false, connected: false, userEmail: null });
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [selectedDriveIds, setSelectedDriveIds] = useState<string[]>([]);
  const [showDriveSetup, setShowDriveSetup] = useState(false);
  const [driveClientId, setDriveClientId] = useState("");
  const [driveClientSecret, setDriveClientSecret] = useState("");
  const [driveRedirectUri, setDriveRedirectUri] = useState("");

  const [category, setCategory] = useState<VaultDocument["category"]>("resume");
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [voiceText, setVoiceText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"en-US" | "ur-PK">("en-US");

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refreshAll() {
    const [profRes, docsRes, driveRes] = await Promise.all([
      fetch("/api/vault/profile"),
      fetch("/api/vault/documents"),
      fetch("/api/google-drive/auth?status=1"),
    ]);
    const profJson = await profRes.json();
    const docsJson = await docsRes.json();
    const driveJson = await driveRes.json();
    setProfile(profJson.profile);
    setDocuments(docsJson.documents || []);
    setDriveStatus(driveJson);
    setDriveRedirectUri(
      driveJson.redirectUri || `${window.location.origin}/api/google-drive/callback`
    );
    if (!driveJson.configured) {
      setShowDriveSetup(true);
    }

    if (driveJson.connected) {
      const filesRes = await fetch("/api/google-drive/files");
      if (filesRes.ok) {
        const filesJson = await filesRes.json();
        setDriveFiles(filesJson.files || []);
      }
    } else {
      setDriveFiles([]);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("driveConnected") === "1") {
      setNotice("Google Drive connected! Select files below to sync into your Vault.");
    } else if (params.get("driveError")) {
      setNotice(`Google Drive OAuth error: ${params.get("driveError")}`);
    }
    refreshAll();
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

  async function handleSeedOrClear(action: "seed_demo" | "clear_all") {
    setBusy(action);
    try {
      const res = await fetch("/api/vault/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      setProfile(data.profile);
      setDocuments(data.documents || []);
      setNotice(
        action === "seed_demo"
          ? "Loaded sample Pakistani CS graduate Vault (Umair Rehman)."
          : "Cleared Vault so you can upload your own documents."
      );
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

  async function handleSavePreferences() {
    if (!profile) return;
    setBusy("save_pref");
    try {
      const res = await fetch("/api/vault/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = await res.json();
      if (res.ok) {
        setProfile(data.profile);
        setNotice("Saved verified profile & preferences.");
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Personal Data Vault &amp; Google Drive</h1>
          <p className="text-sm text-slate-400 mt-1">
            Connect Google Drive or upload CVs, transcripts, and certificates. Gemini builds an evidence-cited identity profile.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleSeedOrClear("seed_demo")}
            disabled={busy !== null}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
          >
            Load Sample PK Vault
          </button>
          <button
            onClick={() => handleSeedOrClear("clear_all")}
            disabled={busy !== null}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-500/50 text-xs font-medium text-slate-300 transition cursor-pointer"
          >
            Clear Vault
          </button>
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
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-4 py-3 text-xs text-sky-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Drive + Upload + Voice */}
        <div className="space-y-6">
          {/* Google Drive OAuth Card */}
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Cloud className="h-4 w-4 text-sky-400" />
                Google Drive Vault Sync
              </h2>
              <div className="flex items-center gap-1.5">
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
                <p className="text-xs text-slate-400">
                  Signed in as <span className="text-slate-200">{driveStatus.userEmail || "Google User"}</span>. Select files to index into your Vault:
                </p>
                <div className="max-h-44 overflow-y-auto space-y-1.5">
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
                <div className="flex gap-2">
                  <button
                    onClick={handleSyncDrive}
                    disabled={busy === "drive_sync" || selectedDriveIds.length === 0}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    <FolderSync className="h-4 w-4" />
                    Sync Selected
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
              <div className="space-y-2.5">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Authorize read-only Google Drive access to pull your CVs, Google Docs, and transcripts automatically.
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
                    Enter your Google OAuth Client ID &amp; Secret above to enable live Drive OAuth, or upload files directly below.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Direct File / Text Upload */}
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Upload className="h-4 w-4 text-emerald-400" />
              Upload Document (PDF / Image / Text)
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
                {busy === "upload" ? "Gemini is parsing document..." : "Choose PDF, PNG/JPG, or TXT"}
              </span>
              <input
                type="file"
                accept=".pdf,.txt,.md,.png,.jpg,.jpeg"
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
                Voice Profile Assistant (EN / اردو)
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
            <p className="text-xs text-slate-400">
              Accessibility &amp; Inclusion: Speak or type updates in English, Urdu, or Roman Urdu (e.g. &ldquo;Meri CGPA 3.7 hai aur main remote AI jobs chahta hoon&rdquo;).
            </p>
            <textarea
              rows={2}
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
              placeholder="Click mic or type your spoken update..."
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
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  AI-Readable Verified Identity Profile
                </h2>
                <button
                  onClick={handleSavePreferences}
                  disabled={busy === "save_pref"}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                >
                  Save Edits
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Full Name</label>
                  <input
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
                  <label className="text-slate-400 block mb-1">Email</label>
                  <input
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
                  <label className="text-slate-400 block mb-1">Location / City</label>
                  <input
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
              </div>

              {/* Skills */}
              <div>
                <div className="text-xs text-slate-400 mb-2">Verified Skills</div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((s) => (
                    <span
                      key={s}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-300 text-xs"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              {/* Education & Experience */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2">
                  <div className="font-semibold text-slate-200">Education</div>
                  {profile.education.map((edu, i) => (
                    <div key={i} className="text-slate-400">
                      <div className="text-slate-200 font-medium">{edu.degree}</div>
                      <div>{edu.institution}</div>
                      <div className="text-emerald-400">CGPA/Grade: {edu.cgpaOrGrade}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2">
                  <div className="font-semibold text-slate-200">Experience</div>
                  {profile.experience.map((exp, i) => (
                    <div key={i} className="text-slate-400">
                      <div className="text-slate-200 font-medium">
                        {exp.role} · {exp.organization}
                      </div>
                      <div>
                        {exp.startDate} – {exp.endDate}
                      </div>
                    </div>
                  ))}
                </div>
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
