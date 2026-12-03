"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldAlert } from "lucide-react";
import { DemoCopilotBar } from "@/components/DemoCopilotBar";

export default function GrantFellowshipPortalPage() {
  const [form, setForm] = useState({
    applicantName: "",
    email: "",
    city: "",
    projectTitle: "",
    track: "",
    impactEssay: "",
    humanCheckInput: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.humanCheckInput.trim().toUpperCase() !== "PK2026") {
      setError("Human verification code mismatch. Type PK2026 manually to pass the CAPTCHA gate.");
      return;
    }
    setError(null);
    setSubmitted(true);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        href="/demo-portals"
        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Demo Portals
      </Link>

      <DemoCopilotBar formContainerId="grant-portal-root" />

      <div id="grant-portal-root" className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 sm:p-8 space-y-6">
        <div className="border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold uppercase">
            <ShieldAlert className="h-4 w-4" />
            National Innovation Grant · Human-Assisted Verification Demo
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">
            Pakistan Innovation &amp; AI Research Fellowship
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            PKR 250,000/month + Cloud Credits · Demonstrates how ApplyOS fills permitted fields and pauses cleanly at a CAPTCHA gate for human completion.
          </p>
        </div>

        {submitted ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-6 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-bold text-white">Fellowship Application Submitted!</h2>
            <p className="text-xs text-slate-300">
              Project &ldquo;{form.projectTitle}&rdquo; by {form.applicantName} has been logged.
            </p>
            <button
              onClick={() => setSubmitted(false)}
              className="mt-2 px-4 py-2 rounded-lg bg-slate-800 text-xs text-white cursor-pointer"
            >
              Reset Form
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="gr-name" className="block text-slate-300 font-medium mb-1">
                  Lead Builder Name *
                </label>
                <input
                  id="gr-name"
                  name="lead_builder_name"
                  required
                  value={form.applicantName}
                  onChange={(e) => setForm({ ...form, applicantName: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="gr-email" className="block text-slate-300 font-medium mb-1">
                  Contact Email *
                </label>
                <input
                  id="gr-email"
                  name="contact_email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="gr-city" className="block text-slate-300 font-medium mb-1">
                  City in Pakistan *
                </label>
                <input
                  id="gr-city"
                  name="pakistan_city"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="gr-track" className="block text-slate-300 font-medium mb-1">
                  Fellowship Track *
                </label>
                <select
                  id="gr-track"
                  name="fellowship_track"
                  required
                  value={form.track}
                  onChange={(e) => setForm({ ...form, track: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                >
                  <option value="">Select track...</option>
                  <option value="AI Automation & Agents">AI Automation &amp; Agents</option>
                  <option value="EdTech & Scholarships">EdTech &amp; Scholarships</option>
                  <option value="Accessibility & Inclusion">Accessibility &amp; Inclusion</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="gr-proj" className="block text-slate-300 font-medium mb-1">
                Flagship Project Title
              </label>
              <input
                id="gr-proj"
                name="project_title"
                value={form.projectTitle}
                onChange={(e) => setForm({ ...form, projectTitle: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="gr-impact" className="block text-slate-300 font-medium mb-1">
                How will your work create measurable impact in Pakistan? *
              </label>
              <textarea
                id="gr-impact"
                name="pakistan_impact_essay"
                required
                rows={4}
                value={form.impactEssay}
                onChange={(e) => setForm({ ...form, impactEssay: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
              />
            </div>

            {/* Simulated Human Verification / CAPTCHA Gate */}
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-2">
              <div className="font-semibold text-amber-300">
                Human Verification Gate (Simulated CAPTCHA)
              </div>
              <p className="text-amber-200/80">
                ApplyOS intentionally does NOT bypass CAPTCHAs. Extension fills everything above and pauses here so you manually enter{" "}
                <strong className="text-white">PK2026</strong>.
              </p>
              <input
                id="gr-captcha"
                name="captcha_verification_code"
                data-applyos-captcha="true"
                value={form.humanCheckInput}
                onChange={(e) => setForm({ ...form, humanCheckInput: e.target.value })}
                placeholder="Human enters verification code: PK2026"
                className="w-full rounded-xl bg-slate-950 border border-amber-500/40 px-3 py-2 text-slate-100"
              />
              {error && <p className="text-rose-400">{error}</p>}
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer"
            >
              Complete Verification &amp; Submit
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
