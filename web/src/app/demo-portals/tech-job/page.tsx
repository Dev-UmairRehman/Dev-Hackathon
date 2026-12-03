"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Briefcase, CheckCircle2 } from "lucide-react";
import { DemoCopilotBar } from "@/components/DemoCopilotBar";

export default function TechJobPortalPage() {
  const [form, setForm] = useState({
    candidateName: "",
    contactEmail: "",
    phoneNumber: "",
    cityCountry: "",
    githubProfile: "",
    linkedinProfile: "",
    workArrangement: "",
    experienceTier: "",
    productionAgentStory: "",
    confirmAccuracy: false,
  });
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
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

      <DemoCopilotBar formContainerId="tech-job-portal-root" />

      <div id="tech-job-portal-root" className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 sm:p-8 space-y-6">
        <div className="border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2 text-sky-400 text-xs font-semibold uppercase">
            <Briefcase className="h-4 w-4" />
            NexaFlow Systems Careers · ATS Portal
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">
            AI Automation Engineer (Remote Global)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Compensation: $2,400 – $3,500/month · Remote (Pakistan / EMEA Friendly) · Requires BS CS, Gemini/LLM APIs, TypeScript &amp; Python.
          </p>
        </div>

        {submitted ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-6 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-bold text-white">Application Received by NexaFlow ATS!</h2>
            <p className="text-xs text-slate-300">
              Submitted for <span className="font-semibold">{form.candidateName}</span> (
              {form.contactEmail}).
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
                <label htmlFor="nf-name" className="block text-slate-300 font-medium mb-1">
                  Candidate Full Name *
                </label>
                <input
                  id="nf-name"
                  name="candidate_full_name"
                  required
                  value={form.candidateName}
                  onChange={(e) => setForm({ ...form, candidateName: e.target.value })}
                  placeholder="Enter your legal full name"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="nf-email" className="block text-slate-300 font-medium mb-1">
                  Email Address *
                </label>
                <input
                  id="nf-email"
                  name="applicant_email"
                  type="email"
                  required
                  value={form.contactEmail}
                  onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                  placeholder="you@domain.com"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="nf-phone" className="block text-slate-300 font-medium mb-1">
                  Phone / WhatsApp Number
                </label>
                <input
                  id="nf-phone"
                  name="phone_whatsapp"
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  placeholder="+92-300-..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="nf-loc" className="block text-slate-300 font-medium mb-1">
                  Current City &amp; Country *
                </label>
                <input
                  id="nf-loc"
                  name="location_city_country"
                  required
                  value={form.cityCountry}
                  onChange={(e) => setForm({ ...form, cityCountry: e.target.value })}
                  placeholder="e.g. Lahore, Pakistan"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="nf-github" className="block text-slate-300 font-medium mb-1">
                  GitHub URL
                </label>
                <input
                  id="nf-github"
                  name="github_url"
                  value={form.githubProfile}
                  onChange={(e) => setForm({ ...form, githubProfile: e.target.value })}
                  placeholder="https://github.com/..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="nf-linkedin" className="block text-slate-300 font-medium mb-1">
                  LinkedIn Profile URL
                </label>
                <input
                  id="nf-linkedin"
                  name="linkedin_url"
                  value={form.linkedinProfile}
                  onChange={(e) => setForm({ ...form, linkedinProfile: e.target.value })}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="nf-mode" className="block text-slate-300 font-medium mb-1">
                  Preferred Work Arrangement *
                </label>
                <select
                  id="nf-mode"
                  name="work_arrangement"
                  required
                  value={form.workArrangement}
                  onChange={(e) => setForm({ ...form, workArrangement: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                >
                  <option value="">Select arrangement...</option>
                  <option value="Remote">Remote</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="On-site">On-site</option>
                </select>
              </div>

              <div>
                <label htmlFor="nf-exp" className="block text-slate-300 font-medium mb-1">
                  AI Automation Experience *
                </label>
                <select
                  id="nf-exp"
                  name="experience_years"
                  required
                  value={form.experienceTier}
                  onChange={(e) => setForm({ ...form, experienceTier: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                >
                  <option value="">Select experience...</option>
                  <option value="0-1 years">0-1 years</option>
                  <option value="1-3 years">1-3 years</option>
                  <option value="3-5 years">3-5 years</option>
                  <option value="5+ years">5+ years</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="nf-cv" className="block text-slate-300 font-medium mb-1">
                Upload Resume / CV (PDF)
              </label>
              <input
                id="nf-cv"
                name="resume_upload"
                type="file"
                accept=".pdf,.txt,.doc,.docx"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-slate-300"
              />
            </div>

            <div>
              <label htmlFor="nf-story" className="block text-slate-300 font-medium mb-1">
                Describe an AI agent or automation workflow you deployed to production. *
              </label>
              <textarea
                id="nf-story"
                name="production_agent_workflow"
                required
                rows={4}
                value={form.productionAgentStory}
                onChange={(e) => setForm({ ...form, productionAgentStory: e.target.value })}
                placeholder="Share architecture, tools (Gemini, Cloud Run, Python, etc.) and measurable impact..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                id="nf-consent"
                name="accuracy_consent"
                type="checkbox"
                checked={form.confirmAccuracy}
                onChange={(e) => setForm({ ...form, confirmAccuracy: e.target.checked })}
              />
              <span>I confirm all provided details are accurate and verified by my records.</span>
            </label>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer"
            >
              Submit Application to NexaFlow
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
