"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Download,
  GraduationCap,
  Puzzle,
  ShieldAlert,
} from "lucide-react";
import { ExtensionInstallModal } from "@/components/ExtensionInstallModal";

const PORTALS = [
  {
    href: "/demo-portals/tech-job",
    title: "1. Remote AI Automation Engineer (ATS Portal)",
    org: "NexaFlow Systems · Global Remote",
    badge: "React Controlled Form",
    desc: "Tests dynamic mapping of personal details, GitHub/LinkedIn URLs, experience dropdowns, work-mode select, and open-ended technical essay.",
    icon: Briefcase,
    color: "text-sky-400",
  },
  {
    href: "/demo-portals/erasmus-scholarship",
    title: "2. Erasmus+ / HEC MSc Intelligent Systems Portal",
    org: "European Consortium & HEC Pakistan",
    badge: "Scholarship Form",
    desc: "Completely different HTML structure & field names: citizenship, university, CGPA, degree status radio, and Pakistan-impact Statement of Purpose.",
    icon: GraduationCap,
    color: "text-emerald-400",
  },
  {
    href: "/demo-portals/grant-fellowship",
    title: "3. Pakistan Innovation Fellowship (With Human Verification Gate)",
    org: "National Tech Grant · Islamabad",
    badge: "Human-Assist CAPTCHA Gate",
    desc: "Demonstrates ApplyOS filling all permitted fields automatically and pausing cleanly when a human verification / CAPTCHA check is required.",
    icon: ShieldAlert,
    color: "text-amber-400",
  },
];

export default function DemoPortalsHubPage() {
  const [showExtModal, setShowExtModal] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Puzzle className="h-6 w-6 text-sky-400" />
            Live Demo Portals (Test Chrome Extension End-to-End)
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Open any of these 3 structurally different application portals, then click the{" "}
            <span className="text-sky-300 font-medium">ApplyOS Chrome Extension</span> to watch Gemini inspect the live DOM, fill verified answers, flag gaps, and log your approved submission back to the dashboard.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const a = document.createElement("a");
            a.href = "/api/extension/download";
            a.download = "applyos-copilot-extension.zip";
            a.click();
            setShowExtModal(true);
          }}
          className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Add Chrome Extension
        </button>
      </div>

      <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-4 text-xs text-sky-200 space-y-1">
        <div className="font-semibold">How to load the ApplyOS Chrome Extension in 15 seconds:</div>
        <ol className="list-decimal list-inside space-y-0.5 text-sky-100/90">
          <li>Click <strong>Add Chrome Extension</strong> above (or use your local <code>extension/</code> folder)</li>
          <li>Open Chrome and go to <code>chrome://extensions</code> and enable <strong>Developer mode</strong></li>
          <li>Click <strong>Load unpacked</strong> and select the extension folder</li>
          <li>Open any portal below (or a real job site like LinkedIn/Greenhouse) and click the ApplyOS Extension icon!</li>
        </ol>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {PORTALS.map((portal) => {
          const Icon = portal.icon;
          return (
            <Link
              key={portal.href}
              href={portal.href}
              className="group rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-sky-500/50 p-5 flex flex-col justify-between transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Icon className={`h-6 w-6 ${portal.color}`} />
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px] font-medium">
                    {portal.badge}
                  </span>
                </div>
                <h2 className="text-base font-bold text-white group-hover:text-sky-300 transition">
                  {portal.title}
                </h2>
                <div className="text-xs text-slate-400">{portal.org}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{portal.desc}</p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                <span>Open Application Form</span>
                <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

      <ExtensionInstallModal open={showExtModal} onClose={() => setShowExtModal(false)} />
    </div>
  );
}
