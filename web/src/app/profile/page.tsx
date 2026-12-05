"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import type { Opportunity, UserProfile, VaultDocument } from "@/lib/types";
import { useAgentActivity } from "@/components/AgentActivityContext";

export default function ProfilePage() {
  const router = useRouter();
  const { runWithAgent } = useAgentActivity();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [liveOpportunities, setLiveOpportunities] = useState<Opportunity[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [newCert, setNewCert] = useState("");
  const [newEdu, setNewEdu] = useState({ degree: "", institution: "", cgpaOrGrade: "", endYear: "" });
  const [newExp, setNewExp] = useState({ role: "", organization: "", startDate: "", endDate: "", highlight: "" });
  const [newProj, setNewProj] = useState({ name: "", techStack: "", summary: "" });
  const [loaded, setLoaded] = useState(false);

  const [category, setCategory] = useState<VaultDocument["category"]>("resume");
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [voiceText, setVoiceText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"en-US" | "ur-PK">("en-US");

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refreshAll() {
    try {
      const [profRes, docsRes, oppRes] = await Promise.all([
        fetch("/api/vault/profile", { cache: "no-store" }),
        fetch("/api/vault/documents", { cache: "no-store" }),
        fetch("/api/agent/discover", { cache: "no-store" }),
      ]);
      const profJson = await profRes.json();
      const docsJson = await docsRes.json();
      const oppJson = await oppRes.json();
      setProfile(profJson.profile);
      setDocuments(docsJson.documents || []);
      setLiveOpportunities(oppJson.opportunities || []);
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("fresh") === "1") {
      window.history.replaceState({}, "", "/profile");
      handleClearAll();
    } else {
      refreshAll();
    }
  }, []);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setBusy("upload");
    setNotice(null);
    const inputEl = e.target;
    try {
      const { count, lastModel } = await runWithAgent(
        {
          agentName: "Profile & Evidence Extraction Agent",
          runningDetail:
            files.length === 1
              ? `Reading and extracting "${files[0].name}" into your Profile...`
              : `Reading and extracting ${files.length} uploaded files into your Profile...`,
          completedDetail: ({ count: doneCount, lastModel: model }) =>
            `${doneCount === 1 ? "Extracted document" : `Extracted ${doneCount} documents`} and updated Verified Profile (${model}).`,
          autoHideMs: 4500,
        },
        async () => {
          let modelUsed = "gemini";
          for (let i = 0; i < files.length; i++) {
            const file = files[i];
            if (files.length > 1) {
              setNotice(`Uploading & extracting file ${i + 1} of ${files.length}: "${file.name}"...`);
            }
            const formData = new FormData();
            formData.append("file", file);
            formData.append("category", category);
            const res = await fetch("/api/vault/documents", { method: "POST", body: formData });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || `Failed to upload ${file.name}`);
            setProfile(data.profile);
            modelUsed = data.modelUsed || modelUsed;
          }
          await refreshAll();
          return { count: files.length, lastModel: modelUsed };
        }
      );
      setNotice(
        count === 1
          ? `Uploaded "${files[0].name}" and updated your profile (${lastModel}).`
          : `Uploaded ${count} files and updated your profile (${lastModel}).`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(null);
      inputEl.value = "";
    }
  }

  async function handleAddTextNote() {
    if (!pasteText.trim()) return;
    setBusy("text");
    setNotice(null);
    try {
      await runWithAgent(
        {
          agentName: "Profile & Evidence Extraction Agent",
          runningDetail: "Parsing pasted text note and synthesizing your Verified Profile...",
          completedDetail: (data) =>
            `Saved note and updated Verified Profile (${data.modelUsed || "gemini"}).`,
          autoHideMs: 4500,
        },
        async () => {
          const res = await fetch("/api/vault/documents", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "add_text",
              name: pasteTitle.trim() || "Profile_Note.txt",
              category,
              text: pasteText,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          setPasteTitle("");
          setPasteText("");
          setProfile(data.profile);
          setNotice(`Saved note and re-synthesized verified profile (${data.modelUsed}).`);
          await refreshAll();
          return data;
        }
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to save note");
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
      await refreshAll();
      setNotice("Cleared all uploaded files and profile details.");
    } finally {
      setBusy(null);
    }
  }

  async function handleReExtract() {
    setBusy("extract");
    setNotice(null);
    try {
      await runWithAgent(
        {
          agentName: "Profile & Evidence Extraction Agent",
          runningDetail:
            "Re-reading uploaded documents to extract structured facts & source citations...",
          completedDetail: (data) =>
            `Re-extracted Verified Profile and citations (${data.modelUsed || "gemini"}).`,
          autoHideMs: 4500,
        },
        async () => {
          const res = await fetch("/api/agent/extract-profile", { method: "POST" });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Extraction failed");
          setProfile(data.profile);
          setNotice(`Profile & Evidence Extraction Agent finished (${data.modelUsed}).`);
          return data;
        }
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Extraction failed");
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
      await runWithAgent(
        {
          agentName: "Voice Intake Agent (EN / اردو)",
          runningDetail: "Interpreting EN / اردو update and merging verified facts into Profile...",
          completedDetail: (data) =>
            data.assistantReply || "Voice Intake merged your updates safely into Profile.",
          autoHideMs: 4500,
        },
        async () => {
          const res = await fetch("/api/agent/voice-profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: voiceText }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Voice update failed");
          setProfile(data.profile);
          setVoiceText("");
          setNotice(data.assistantReply);
          await refreshAll();
          return data;
        }
      );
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
      const saveProfile = async () => {
        const res = await fetch("/api/vault/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(profile),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Save failed");
        setProfile(data.profile);
        return data;
      };

      if (rescoreToo) {
        await runWithAgent(
          {
            agentName: "Batch Re-Scoring Agent",
            runningDetail:
              "Saving Profile changes and re-scoring live opportunities against updated criteria...",
            completedDetail: ({ scoreData }) =>
              `Re-scored ${scoreData.opportunities?.length || 0} opportunities against your updated Profile (${scoreData.modelUsed}).`,
            autoHideMs: 4500,
          },
          async () => {
            const data = await saveProfile();
            const scoreRes = await fetch("/api/agent/rescore", { method: "POST" });
            const scoreData = await scoreRes.json();
            if (!scoreRes.ok) throw new Error(scoreData.error || "Re-score failed");
            setLiveOpportunities(scoreData.opportunities || []);
            setNotice(
              `Saved profile details for ${data.profile.personal.fullName || "you"} and re-scored ${scoreData.opportunities?.length || 0} opportunities (${scoreData.modelUsed}).`
            );
            return { data, scoreData };
          }
        );
      } else {
        await saveProfile();
        setNotice("Saved profile details.");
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
      await runWithAgent(
        {
          agentName: "Application Preparation Agent",
          runningDetail: `Drafting custom cover letter & form answers for "${opp.title}"...`,
          completedDetail: `Prepared tailored application pack for "${opp.title}". Ready for your review.`,
          autoHideMs: 4500,
        },
        async () => {
          const res = await fetch("/api/agent/prepare", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ opportunityId: opp.id }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Preparation failed");
          return data;
        }
      );
      router.push("/applications");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Preparation failed");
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
  const hasProfileData = documents.length > 0 || hasExtractedProfile;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-2 border-b border-[#e4dfd3]">
        <div>
          <div className="eyebrow text-[#315c4c] mb-1">Identity &amp; Documents</div>
          <h1 className="display text-3xl text-[#171717]">
            Profile
            <span className="inline-block w-8 h-1 rounded-full bg-[#c8a96b] ml-3 align-middle opacity-85" />
          </h1>
          <p className="text-xs text-[#6f7a74] mt-1">
            Upload your resume, experience letters, certifications, photo, or transcript—AutoApply AI extracts your data and attaches these files automatically when filling applications.
          </p>
        </div>

        {loaded && (
          <div className="flex flex-wrap gap-2">
            {hasProfileData && (
              <button
                onClick={handleClearAll}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#d2cbba] hover:border-[#9f3a2f] hover:text-[#9f3a2f] text-xs font-semibold text-[#171717] transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </button>
            )}
            {documents.length > 0 && (
              <button
                onClick={handleReExtract}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold transition cursor-pointer"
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
        <div className="rounded-xl bg-[#efebe1] border border-[#315c4c]/30 px-4 py-3 text-xs font-medium text-[#14312a]">
          {notice}
        </div>
      )}

      {!loaded ? (
        <div className="max-w-xl mx-auto rounded-[16px] bg-white border border-[#e4dfd3] p-8 flex items-center justify-center gap-2 text-sm text-[#6f7a74]">
          <Loader2 className="h-4 w-4 animate-spin text-[#315c4c]" />
          <span>Loading your profile...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Direct Upload Everything + Voice Input */}
          <div className="space-y-6">
            <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[#171717] flex items-center gap-2">
                  <Upload className="h-4 w-4 text-[#315c4c]" />
                  Upload Your Documents &amp; Photo
                </h2>
                <p className="text-[11px] text-[#6f7a74] mt-1">
                  Pick a category and upload PDF, Word (.docx), images (.png/.jpg), or text files. You can select multiple files at once.
                </p>
              </div>

              <div>
                <label className="eyebrow text-[10px] text-[#6f7a74] block mb-1">
                  Document Type
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VaultDocument["category"])}
                  className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-xs text-[#171717] focus:border-[#315c4c] outline-none"
                >
                  <option value="resume">CV / Resume (PDF, DOCX, TXT)</option>
                  <option value="photo">Profile Photo / Headshot Image</option>
                  <option value="transcript">Degree / Official Transcript</option>
                  <option value="experience_letter">Experience Letter / Reference</option>
                  <option value="certificate">Certification / Test Score (IELTS, AWS, etc.)</option>
                  <option value="identity">Passport / National ID Scan</option>
                  <option value="portfolio">Portfolio / Project Summary</option>
                  <option value="other">Other Supporting Document</option>
                </select>
              </div>

              <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#315c4c]/45 hover:border-[#315c4c] bg-[#efebe1]/60 hover:bg-[#efebe1] p-5 text-center cursor-pointer transition">
                <Upload className="h-5 w-5 text-[#315c4c] mb-1.5" />
                <span className="text-xs font-semibold text-[#171717]">
                  {busy === "upload"
                    ? "Extracting details with Gemini..."
                    : "Click to Upload Resume, Photo, or Docs"}
                </span>
                <span className="text-[11px] text-[#6f7a74] mt-0.5">
                  Supports PDF, DOCX, PNG/JPG/WebP, TXT, MD
                </span>
                <input
                  type="file"
                  multiple
                  disabled={busy !== null}
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <div className="pt-2 border-t border-[#e4dfd3] space-y-2">
                <div className="text-[11px] font-semibold text-[#171717]">
                  Or Paste Experience / Info Directly
                </div>
                <input
                  type="text"
                  placeholder="Title (e.g. IELTS_Score.txt or Bio)"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-xs text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                />
                <textarea
                  rows={3}
                  placeholder="Paste resume text, experience details, certifications, or notes..."
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-xs text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                />
                <button
                  onClick={handleAddTextNote}
                  disabled={busy !== null || !pasteText.trim()}
                  className="w-full py-2 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition"
                >
                  Save &amp; Extract Pasted Text
                </button>
              </div>
            </div>

            {/* Accessibility Voice Intake */}
            <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#171717] flex items-center gap-2">
                  <Mic className="h-4 w-4 text-[#315c4c]" />
                  Voice Input (EN / اردو)
                </h2>
                <select
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as "en-US" | "ur-PK")}
                  className="rounded-lg bg-[#f7f5f0] border border-[#d2cbba] px-2 py-1 text-[11px] text-[#171717]"
                >
                  <option value="en-US">English</option>
                  <option value="ur-PK">Urdu (اردو)</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder="Speak or type updates (e.g. skills, city, target roles)..."
                className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-xs text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
              />
              <div className="flex gap-2">
                <button
                  onClick={startVoiceCapture}
                  disabled={busy !== null}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-semibold border cursor-pointer transition ${
                    listening
                      ? "bg-[#fdf4f3] text-[#8d3329] border-[#eccbc6]"
                      : "bg-white text-[#171717] border-[#d2cbba] hover:border-[#315c4c]"
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-[#315c4c]" />}
                  {listening ? "Listening..." : "Speak"}
                </button>
                <button
                  onClick={handleSubmitVoiceUpdate}
                  disabled={busy !== null || !voiceText.trim()}
                  className="flex-1 py-2 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition"
                >
                  Apply to Profile
                </button>
              </div>
            </div>
          </div>

          {/* Right 2 Columns: Profile Summary + Uploaded Files + Real-Time Editor + Citations */}
          <div className="lg:col-span-2 space-y-6">
            {profile && hasExtractedProfile && (
              <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#e4dfd3]">
                  <div className="flex items-start gap-3">
                    <div className="size-10 rounded-[12px] bg-[#315c4c] text-white flex items-center justify-center shrink-0">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="display text-lg text-[#171717]">
                        {profile.personal.fullName || "Your Extracted Profile"}
                      </h2>
                      <div className="text-xs text-[#6f7a74] flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                        {profile.personal.email && <span>{profile.personal.email}</span>}
                        {profile.personal.phone && <span>{profile.personal.phone}</span>}
                        {profile.personal.location && <span>{profile.personal.location}</span>}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wide px-3 py-1 rounded-full bg-[#efebe1] text-[#14312a] border border-[#315c4c]/30">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#315c4c]" />
                    Verified Profile Summary
                  </span>
                </div>

                {profile.personal.summary && (
                  <p className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 text-xs text-[#171717] leading-relaxed">
                    {profile.personal.summary}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 space-y-1">
                    <div className="eyebrow text-[10px] text-[#315c4c]">
                      Education ({profile.education.length})
                    </div>
                    {profile.education.length === 0 ? (
                      <div className="text-[#9aa39d]">No degrees added yet</div>
                    ) : (
                      profile.education.slice(0, 2).map((edu, idx) => (
                        <div key={idx} className="text-[#6f7a74] leading-snug">
                          <div className="font-semibold text-[#171717] truncate">{edu.degree}</div>
                          <div className="text-[11px] truncate">
                            {edu.institution} {edu.cgpaOrGrade ? `· ${edu.cgpaOrGrade}` : ""}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 space-y-1">
                    <div className="eyebrow text-[10px] text-[#315c4c]">
                      Experience ({profile.experience.length})
                    </div>
                    {profile.experience.length === 0 ? (
                      <div className="text-[#9aa39d]">No roles added yet</div>
                    ) : (
                      profile.experience.slice(0, 2).map((exp, idx) => (
                        <div key={idx} className="text-[#6f7a74] leading-snug">
                          <div className="font-semibold text-[#171717] truncate">{exp.role}</div>
                          <div className="text-[11px] truncate">{exp.organization}</div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 space-y-1.5">
                    <div className="eyebrow text-[10px] text-[#315c4c]">
                      Skills ({profile.skills.length})
                    </div>
                    {profile.skills.length === 0 ? (
                      <div className="text-[#9aa39d]">No skills added yet</div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {profile.skills.slice(0, 6).map((skill) => (
                          <span
                            key={skill}
                            className="px-2 py-0.5 rounded-[6px] bg-white text-[#171717] border border-[#e4dfd3] font-mono text-[10px]"
                          >
                            {skill}
                          </span>
                        ))}
                        {profile.skills.length > 6 && (
                          <span className="text-[11px] text-[#6f7a74] self-center">
                            +{profile.skills.length - 6} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Uploaded Files Ready for Applications */}
            <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-sm font-bold text-[#171717]">
                  Uploaded Profile Files ({documents.length})
                </h2>
                <span className="font-mono text-[10px] text-[#6f7a74]">
                  Ready for Auto-Attach
                </span>
              </div>
              {documents.length === 0 ? (
                <p className="text-xs text-[#6f7a74]">
                  No files uploaded yet. Upload your resume, photo, transcript, or certificates on the left, or enter your details manually below.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#171717] truncate">
                          <FileText className="h-3.5 w-3.5 text-[#315c4c] shrink-0" />
                          <span className="truncate">{doc.name}</span>
                        </div>
                        <div className="font-mono text-[10px] text-[#6f7a74] mt-1">
                          {doc.category} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          await fetch(`/api/vault/documents?id=${encodeURIComponent(doc.id)}`, {
                            method: "DELETE",
                          });
                          refreshAll();
                        }}
                        className="text-[#9aa39d] hover:text-[#9f3a2f] p-1 cursor-pointer transition"
                        title="Remove file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Structured Profile Editor */}
            {profile && (
              <div className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e4dfd3]">
                  <div>
                    <h2 className="text-sm font-bold text-[#171717] flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#315c4c]" />
                      Profile Details &amp; Editor
                    </h2>
                    <p className="text-[11px] text-[#6f7a74] mt-0.5">
                      Review extracted details or fill anything manually, then save.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleSavePreferences(false)}
                      disabled={busy !== null}
                      className="px-4 py-1.5 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[#171717] text-xs font-semibold cursor-pointer transition"
                    >
                      Save Only
                    </button>
                    <button
                      onClick={() => handleSavePreferences(true)}
                      disabled={busy !== null}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold cursor-pointer transition"
                    >
                      {busy === "save_rescore" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Save &amp; Update Matches
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">Full Name *</label>
                    <input
                      placeholder="Enter your full name"
                      value={profile.personal.fullName}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          personal: { ...profile.personal, fullName: e.target.value },
                        })
                      }
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">Email *</label>
                    <input
                      placeholder="you@example.com"
                      value={profile.personal.email}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          personal: { ...profile.personal, email: e.target.value },
                        })
                      }
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">Phone / WhatsApp</label>
                    <input
                      placeholder="+92-300-..."
                      value={profile.personal.phone}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          personal: { ...profile.personal, phone: e.target.value },
                        })
                      }
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">City &amp; Country</label>
                    <input
                      placeholder="e.g. Islamabad, Pakistan"
                      value={profile.personal.location}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          personal: { ...profile.personal, location: e.target.value },
                        })
                      }
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">Country / Citizenship</label>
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
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">Min Remote Salary (USD/mo)</label>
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
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">GitHub URL</label>
                    <input
                      placeholder="https://github.com/username"
                      value={profile.personal.githubUrl}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          personal: { ...profile.personal, githubUrl: e.target.value },
                        })
                      }
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[#6f7a74] font-medium block mb-1">LinkedIn URL</label>
                    <input
                      placeholder="https://linkedin.com/in/username"
                      value={profile.personal.linkedinUrl}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          personal: { ...profile.personal, linkedinUrl: e.target.value },
                        })
                      }
                      className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                    />
                  </div>
                </div>

                <div className="text-xs">
                  <label className="text-[#6f7a74] font-medium block mb-1">Professional Summary / Bio</label>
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
                    className="w-full rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-2 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
                  />
                </div>

                {/* Skills */}
                <div className="space-y-2 text-xs">
                  <div className="text-[#171717] font-semibold">Skills</div>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.skills.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#f7f5f0] border border-[#e4dfd3] font-mono text-[11px] text-[#171717]"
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
                          className="text-[#6f7a74] hover:text-[#171717] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add skill (e.g. Python, React, Data Science)..."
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
                      className="flex-1 rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-1.5 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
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
                      className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-[#efebe1] hover:bg-[#e4dfd3] border border-[#d2cbba] text-[#14312a] font-semibold cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                {/* Certifications */}
                <div className="space-y-2 text-xs">
                  <div className="text-[#171717] font-semibold">Certifications &amp; Test Scores</div>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.certifications.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#efebe1] border border-[#315c4c]/25 font-mono text-[11px] text-[#14312a]"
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
                          className="text-[#6f7a74] hover:text-[#171717] cursor-pointer"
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
                      className="flex-1 rounded-xl bg-[#f7f5f0] border border-[#d2cbba] px-3 py-1.5 text-[#171717] placeholder:text-[#9aa39d] focus:bg-white focus:border-[#315c4c] outline-none"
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
                      className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-[#efebe1] hover:bg-[#e4dfd3] border border-[#d2cbba] text-[#14312a] font-semibold cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                {/* Education & Experience */}
                <div className="profile-history-grid gap-4 text-xs">
                  <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3.5 space-y-2.5">
                    <div className="font-bold text-[#171717]">Education</div>
                    {profile.education.map((edu, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-white border border-[#e4dfd3] p-2.5 flex items-start justify-between gap-2 text-[#6f7a74]"
                      >
                        <div>
                          <div className="text-[#171717] font-semibold">{edu.degree}</div>
                          <div>{edu.institution}</div>
                          <div className="text-[#315c4c] font-semibold">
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
                          className="text-[#9aa39d] hover:text-[#9f3a2f] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="space-y-1.5 pt-2 border-t border-[#e4dfd3]">
                      <input
                        placeholder="Degree (e.g. BS Computer Science)"
                        value={newEdu.degree}
                        onChange={(e) => setNewEdu({ ...newEdu, degree: e.target.value })}
                        className="w-full rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                      />
                      <input
                        placeholder="University / Institution"
                        value={newEdu.institution}
                        onChange={(e) => setNewEdu({ ...newEdu, institution: e.target.value })}
                        className="w-full rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                      />
                      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-1.5">
                        <input
                          placeholder="CGPA (e.g. 3.7 / 4.0)"
                          value={newEdu.cgpaOrGrade}
                          onChange={(e) => setNewEdu({ ...newEdu, cgpaOrGrade: e.target.value })}
                          className="flex-1 rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                        />
                        <input
                          placeholder="Year"
                          value={newEdu.endYear}
                          onChange={(e) => setNewEdu({ ...newEdu, endYear: e.target.value })}
                          className="w-20 rounded-xl bg-white border border-[#d2cbba] px-2 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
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
                        className="w-full py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold cursor-pointer transition"
                      >
                        + Add Education
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3.5 space-y-2.5">
                    <div className="font-bold text-[#171717]">Work Experience</div>
                    {profile.experience.map((exp, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-white border border-[#e4dfd3] p-2.5 flex items-start justify-between gap-2 text-[#6f7a74]"
                      >
                        <div>
                          <div className="text-[#171717] font-semibold">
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
                          className="text-[#9aa39d] hover:text-[#9f3a2f] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="space-y-1.5 pt-2 border-t border-[#e4dfd3]">
                      <input
                        placeholder="Role (e.g. Full-Stack Developer)"
                        value={newExp.role}
                        onChange={(e) => setNewExp({ ...newExp, role: e.target.value })}
                        className="w-full rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                      />
                      <input
                        placeholder="Company / Organization"
                        value={newExp.organization}
                        onChange={(e) => setNewExp({ ...newExp, organization: e.target.value })}
                        className="w-full rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          placeholder="Start (2024-01)"
                          value={newExp.startDate}
                          onChange={(e) => setNewExp({ ...newExp, startDate: e.target.value })}
                          className="flex-1 rounded-xl bg-white border border-[#d2cbba] px-2 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                        />
                        <input
                          placeholder="End (Present)"
                          value={newExp.endDate}
                          onChange={(e) => setNewExp({ ...newExp, endDate: e.target.value })}
                          className="flex-1 rounded-xl bg-white border border-[#d2cbba] px-2 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                        />
                      </div>
                      <input
                        placeholder="Key achievement / highlight"
                        value={newExp.highlight}
                        onChange={(e) => setNewExp({ ...newExp, highlight: e.target.value })}
                        className="w-full rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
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
                        className="w-full py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold cursor-pointer transition"
                      >
                        + Add Experience
                      </button>
                    </div>
                  </div>
                </div>

                {/* Projects */}
                <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3.5 space-y-2 text-xs">
                  <div className="font-bold text-[#171717]">Projects ({profile.projects.length})</div>
                  {profile.projects.map((p, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-white border border-[#e4dfd3] p-2.5 flex items-start justify-between gap-2 text-[#6f7a74]"
                    >
                      <div>
                        <span className="font-semibold text-[#171717]">{p.name}</span>{" "}
                        <span className="font-mono text-[11px] text-[#315c4c]">({p.techStack.join(", ")})</span>
                        <div className="text-[#6f7a74] mt-0.5">{p.summary}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            projects: profile.projects.filter((_, idx) => idx !== i),
                          })
                        }
                        className="text-[#9aa39d] hover:text-[#9f3a2f] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="profile-project-grid gap-2 pt-2 border-t border-[#e4dfd3]">
                    <input
                      placeholder="Project Name"
                      value={newProj.name}
                      onChange={(e) => setNewProj({ ...newProj, name: e.target.value })}
                      className="rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                    />
                    <input
                      placeholder="Tech Stack (comma separated)"
                      value={newProj.techStack}
                      onChange={(e) => setNewProj({ ...newProj, techStack: e.target.value })}
                      className="rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
                    />
                    <div className="flex gap-1.5">
                      <input
                        placeholder="Summary / Impact"
                        value={newProj.summary}
                        onChange={(e) => setNewProj({ ...newProj, summary: e.target.value })}
                        className="flex-1 rounded-xl bg-white border border-[#d2cbba] px-2.5 py-1.5 text-[#171717] placeholder:text-[#9aa39d]"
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
                        className="px-4 py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Opportunities Snapshot */}
                {liveOpportunities.length > 0 && (
                  <div className="rounded-[16px] bg-[#efebe1]/75 border border-[#d2cbba] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#14312a] flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-[#315c4c]" />
                        Matched Opportunities ({liveOpportunities.length})
                      </div>
                      <Link
                        href="/opportunities"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#315c4c] hover:underline"
                      >
                        <span>Open Opportunities</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    <div className="space-y-2">
                      {liveOpportunities.slice(0, 4).map((opp) => (
                        <div
                          key={opp.id}
                          className="rounded-xl bg-white border border-[#e4dfd3] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold ${
                                  opp.matchScore >= 80
                                    ? "bg-[#315c4c] text-white"
                                    : opp.matchScore >= 55
                                      ? "bg-[#f9f2e4] text-[#6b4e1e] border border-[#c8a96b]/60"
                                      : "bg-[#fdf4f3] text-[#8d3329] border border-[#eccbc6]"
                                }`}
                              >
                                {opp.matchScore}%
                              </span>
                              <span className="font-semibold text-[#171717] truncate">{opp.title}</span>
                            </div>
                            <p className="text-[11px] text-[#6f7a74] mt-1 line-clamp-2">
                              {opp.matchSummary}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              onClick={() => handleQuickPrepare(opp)}
                              disabled={busy === `prep_${opp.id}`}
                              className="px-3.5 py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold cursor-pointer"
                            >
                              {busy === `prep_${opp.id}` ? "Preparing..." : "Apply & Prepare"}
                            </button>
                            {opp.url && (
                              <a
                                href={opp.url}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3.5 py-1.5 rounded-full bg-white border border-[#d2cbba] hover:border-[#315c4c] text-[#171717] font-semibold"
                              >
                                Open
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {profile.missingInfoWarnings.length > 0 && (
                  <div className="rounded-xl bg-[#f9f2e4] border border-[#c8a96b]/65 p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#6b4e1e]">
                      <AlertTriangle className="h-3.5 w-3.5 text-[#c8a96b]" />
                      Missing / Unverified Information Guardrail
                    </div>
                    {profile.missingInfoWarnings.map((w, i) => (
                      <p key={i} className="text-xs text-[#6b4e1e]">
                        • {w}
                      </p>
                    ))}
                  </div>
                )}

                {profile.citations.length > 0 && (
                  <div>
                    <div className="text-xs font-bold text-[#171717] mb-2 flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5 text-[#315c4c]" />
                      Evidence-Based Citations (Anti-Hallucination Grounding)
                    </div>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {profile.citations.map((c, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#171717]">
                              {c.field}: <span className="text-[#315c4c]">{c.value}</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-[6px] bg-[#efebe1] border border-[#315c4c]/25 text-[#14312a] font-mono font-semibold text-[10px] uppercase">
                              {c.confidence}
                            </span>
                          </div>
                          <div className="text-[#6f7a74] mt-1">
                            Source: <span className="text-[#171717] font-medium">{c.sourceDocName}</span> — &ldquo;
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
