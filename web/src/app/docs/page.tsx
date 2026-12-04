import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckSquare,
  Compass,
  LayoutDashboard,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { ExtensionIcon } from "@/components/BrandLogo";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Upload Your Profile Data",
    detail:
      "Open the Profile tab and upload your CV (PDF/DOCX), profile photo, certificates, transcripts, or pasted experience—no external account setup needed.",
  },
  {
    step: "02",
    title: "Verify Extracted Summary",
    detail:
      "AI extracts your education, experience, skills, test scores, and source citations into a single editable summary—never inventing unverified claims.",
  },
  {
    step: "03",
    title: "Discover or Paste Link",
    detail:
      "Search live jobs (Remotive & Arbeitnow) or paste any job/scholarship URL, description, or screenshot. Missing required files are flagged automatically.",
  },
  {
    step: "04",
    title: "Tailor & Auto-Fill",
    detail:
      "Generate an ATS-tailored CV, cover letter, and answers, then use the Chrome Extension side panel to fill fields and attach your Profile files cleanly.",
  },
];

const APP_TABS = [
  {
    name: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    shows:
      "Gemini backend health, profile readiness, uploaded file/skill count, opportunity match average, pending vs. submitted applications, and recent agent logs.",
    how: "Gives a single-glance status check and one-click jump into Pending Reviews or Profile setup.",
  },
  {
    name: "Profile",
    href: "/profile",
    icon: UserCheck,
    shows:
      "Multi-file upload (CVs, photos, transcripts, experience letters, certificates, IDs), text notes, EN/Urdu voice intake, Verified Profile Summary, live editor, and citations.",
    how: "Stores your files and verified facts once, so agents reuse real evidence and attach documents dynamically.",
  },
  {
    name: "Opportunities",
    href: "/opportunities",
    icon: Compass,
    shows:
      "Live remote job discovery (Remotive & Arbeitnow), URL/text/screenshot analyzer, match score breakdown, capability mode, and missing upload alerts.",
    how: "Click Analyze Link to inspect fit and gaps first, or Prepare & Apply Now to generate your full application pack.",
  },
  {
    name: "Applications",
    href: "/applications",
    icon: CheckSquare,
    shows:
      "Approval queue split by All, Ready for Review, Submitted, and Drafts—plus editable cover letter, ATS Tailored CV studio (.txt download), prepared Q&A, and ready files.",
    how: "Human review gate before submission: edit text, copy packs or open the target form, then click Approve & Mark Submitted.",
  },
  {
    name: "Chrome Extension",
    href: "/opportunities",
    icon: null,
    shows:
      "Manifest V3 Side Panel Copilot that auto-pairs with your Profile workspace, inspects open tabs & iframes, maps text/select/radio/checkbox/file inputs, and highlights gaps.",
    how: "Attaches uploaded Profile files (resumes, photos, transcripts) via DataTransfer, ignores passwords, and pauses on CAPTCHAs or restricted sites.",
  },
  {
    name: "Documentation",
    href: "/docs",
    icon: BookOpen,
    shows:
      "End-to-end architecture overview: 4-step workflow, tab reference guide, all 8 AI agents, and safety guardrails.",
    how: "Lets judges and first-time users understand the entire system and agent responsibilities in one minute.",
  },
];

const AGENTS = [
  {
    num: "01",
    name: "Profile & Evidence Extraction Agent",
    where: "Profile",
    does: "Reads uploaded PDFs, DOCX, images, and text; extracts structured education, roles, skills, and source citations[]; warns on common missing items.",
  },
  {
    num: "02",
    name: "Voice Intake Agent (EN / اردو)",
    where: "Profile",
    does: "Understands spoken or typed updates in English, Urdu, and Roman Urdu and merges verified skills, city, minimum salary, and bio without erasing prior data.",
  },
  {
    num: "03",
    name: "Opportunity Discovery Agent",
    where: "Opportunities",
    does: "Fetches live openings from Remotive and Arbeitnow, filters by your query and skills, and ranks top opportunities with match notes.",
  },
  {
    num: "04",
    name: "Eligibility Intelligence Agent",
    where: "Opportunities",
    does: "Analyzes target URLs, pasted descriptions, or uploaded screenshots (VLM); scores fit (0–100); extracts required docs/questions; and flags missing Profile files.",
  },
  {
    num: "05",
    name: "Application Preparation Agent",
    where: "Prepare & Apply",
    does: "Drafts a custom cover letter and maps answers to form questions solely from your verified profile, tagging unknown items as needs_user_input.",
  },
  {
    num: "06",
    name: "Tailored CV & Dossier Agent",
    where: "Applications",
    does: "Generates a clean, ATS-ready plain-text CV customized to the specific job or scholarship strictly from verified companies, dates, degrees, and projects.",
  },
  {
    num: "07",
    name: "Batch Re-Scoring Agent",
    where: "Profile & Opportunities",
    does: "Re-evaluates saved opportunities in real time whenever you add skills, upload a document, or update profile preferences.",
  },
  {
    num: "08",
    name: "Dynamic Form Copilot Agent",
    where: "Chrome Extension",
    does: "Maps live DOM inputs, dropdown options, checkboxes, and file upload slots across unfamiliar job portals and attaches matched Profile files.",
  },
];

export default function DocumentationPage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-3 border-b border-[#e4dfd3]">
        <div>
          <div className="eyebrow text-[#315c4c] mb-1">Architecture &amp; Judge Guide</div>
          <h1 className="display text-3xl text-[#171717]">
            Documentation
            <span className="inline-block w-8 h-1 rounded-full bg-[#c8a96b] ml-3 align-middle opacity-85" />
          </h1>
          <p className="text-sm text-[#6f7a74] mt-1 max-w-2xl">
            How AutoApply AI turns your uploaded Profile documents into verified, human-approved job and scholarship applications using 8 specialized AI agents.
          </p>
        </div>

        <Link
          href="/profile"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white text-xs font-semibold shrink-0 transition"
        >
          <span>Setup Your Profile</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* How It Works */}
      <section className="space-y-3">
        <div className="eyebrow text-[#315c4c]">01 · How It Works</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WORKFLOW_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 space-y-2"
            >
              <span className="inline-block font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#efebe1] text-[#315c4c] border border-[#315c4c]/25">
                Step {item.step}
              </span>
              <h2 className="text-sm font-bold text-[#171717]">{item.title}</h2>
              <p className="text-xs text-[#6f7a74] leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Tabs Explained */}
      <section className="space-y-3">
        <div className="eyebrow text-[#315c4c]">02 · Tabs &amp; Core Features</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {APP_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <div
                key={tab.name}
                className="rounded-[16px] bg-white border border-[#e4dfd3] p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-[10px] bg-[#efebe1] text-[#315c4c] flex items-center justify-center shrink-0">
                      {Icon ? <Icon className="h-4 w-4" /> : <ExtensionIcon className="h-4 w-4" />}
                    </div>
                    <h2 className="text-sm font-bold text-[#171717]">{tab.name}</h2>
                  </div>
                  <Link
                    href={tab.href}
                    className="font-mono text-[11px] font-semibold text-[#315c4c] hover:underline"
                  >
                    Open →
                  </Link>
                </div>
                <p className="text-xs text-[#171717] leading-relaxed">
                  <strong className="text-[#315c4c]">Shows:</strong> {tab.shows}
                </p>
                <p className="text-xs text-[#6f7a74] leading-relaxed">
                  <strong className="text-[#171717]">How it works:</strong> {tab.how}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 8 Specialized Agents */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="eyebrow text-[#315c4c]">03 · 8 Specialized AI Agents</div>
          <span className="font-mono text-[11px] text-[#6f7a74]">
            Gemini 2.5 Flash Chain + Deterministic Offline Fallback
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {AGENTS.map((agent) => (
            <div
              key={agent.num}
              className="rounded-[16px] bg-white border border-[#e4dfd3] p-4 flex items-start gap-3"
            >
              <div className="size-8 rounded-[10px] bg-[#315c4c] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                {agent.num}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                    <Bot className="h-3.5 w-3.5 text-[#315c4c] shrink-0" />
                    <span>{agent.name}</span>
                  </h3>
                  <span className="px-2 py-0.5 rounded-[6px] bg-[#f7f5f0] border border-[#e4dfd3] font-mono text-[10px] text-[#6f7a74]">
                    {agent.where}
                  </span>
                </div>
                <p className="text-xs text-[#6f7a74] leading-relaxed">{agent.does}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Guardrails & Stack */}
      <section className="rounded-[16px] bg-[#efebe1] border border-[#d2cbba] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#14312a]">
          <ShieldCheck className="h-4 w-4 text-[#315c4c]" />
          Safety Guardrails &amp; Architecture Guarantees
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[#171717]">
          <div className="rounded-xl bg-white border border-[#e4dfd3] p-3.5 space-y-1">
            <div className="font-semibold text-[#315c4c]">Human-in-the-Loop Gate</div>
            <p className="text-[#6f7a74] leading-relaxed">
              Never blindly clicks Final Submit, ignores password fields, pauses on CAPTCHAs, and uses Safe Copilot mode on restricted platforms like LinkedIn.
            </p>
          </div>
          <div className="rounded-xl bg-white border border-[#e4dfd3] p-3.5 space-y-1">
            <div className="font-semibold text-[#315c4c]">Anti-Hallucination &amp; Upload Checks</div>
            <p className="text-[#6f7a74] leading-relaxed">
              Profile facts cite exact uploaded file excerpts. Missing documents or photos required by a link are flagged upfront before application prep.
            </p>
          </div>
          <div className="rounded-xl bg-white border border-[#e4dfd3] p-3.5 space-y-1">
            <div className="font-semibold text-[#315c4c]">Zero-Setup Private Workspaces</div>
            <p className="text-[#6f7a74] leading-relaxed">
              No external OAuth required: each user gets an isolated workspace cookie backed by Supabase PostgreSQL (with SQLite fallback).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
