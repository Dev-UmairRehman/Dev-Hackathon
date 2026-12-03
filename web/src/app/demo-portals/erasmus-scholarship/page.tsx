"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, GraduationCap } from "lucide-react";
import { DemoCopilotBar } from "@/components/DemoCopilotBar";

export default function ErasmusScholarshipPortalPage() {
  const [form, setForm] = useState({
    familyAndGivenName: "",
    citizenship: "",
    emailAddr: "",
    universityName: "",
    degreeTitle: "",
    cgpaScore: "",
    englishStatus: "",
    ieltsScore: "",
    motivationEssay: "",
    declaration: false,
  });
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        href="/demo-portals"
        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Demo Portals
      </Link>

      <DemoCopilotBar formContainerId="erasmus-portal-root" />

      <div id="erasmus-portal-root" className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 sm:p-8 space-y-6">
        <div className="border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase">
            <GraduationCap className="h-4 w-4" />
            European Consortium &amp; HEC Pakistan Scholarship Portal
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">
            Erasmus+ / HEC Joint MSc in Intelligent Systems
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Full Tuition + EUR 1,400/month Stipend · Minimum 3.2/4.0 CGPA in CS/Engineering · Deadline: Jan 15, 2027.
          </p>
        </div>

        {submitted ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-6 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-bold text-white">Scholarship Dossier Submitted!</h2>
            <p className="text-xs text-slate-300">
              Applicant: {form.familyAndGivenName} · CGPA: {form.cgpaScore}
            </p>
            <button
              onClick={() => setSubmitted(false)}
              className="mt-2 px-4 py-2 rounded-lg bg-slate-800 text-xs text-white cursor-pointer"
            >
              Reset Form
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="er-name" className="block text-slate-300 font-medium mb-1">
                  Applicant Name (as on Passport) *
                </label>
                <input
                  id="er-name"
                  name="scholarship_applicant_name"
                  required
                  value={form.familyAndGivenName}
                  onChange={(e) => setForm({ ...form, familyAndGivenName: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="er-cit" className="block text-slate-300 font-medium mb-1">
                  Country of Citizenship *
                </label>
                <input
                  id="er-cit"
                  name="citizenship_country"
                  required
                  value={form.citizenship}
                  onChange={(e) => setForm({ ...form, citizenship: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="er-email" className="block text-slate-300 font-medium mb-1">
                  Primary Academic Email *
                </label>
                <input
                  id="er-email"
                  name="academic_email"
                  type="email"
                  required
                  value={form.emailAddr}
                  onChange={(e) => setForm({ ...form, emailAddr: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="er-uni" className="block text-slate-300 font-medium mb-1">
                  Undergraduate University / Institution *
                </label>
                <input
                  id="er-uni"
                  name="undergrad_university"
                  required
                  value={form.universityName}
                  onChange={(e) => setForm({ ...form, universityName: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="er-deg" className="block text-slate-300 font-medium mb-1">
                  Bachelor&apos;s Degree Title *
                </label>
                <input
                  id="er-deg"
                  name="bachelor_degree_title"
                  required
                  value={form.degreeTitle}
                  onChange={(e) => setForm({ ...form, degreeTitle: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="er-cgpa" className="block text-slate-300 font-medium mb-1">
                  Cumulative GPA / Percentage *
                </label>
                <input
                  id="er-cgpa"
                  name="cumulative_cgpa"
                  required
                  value={form.cgpaScore}
                  onChange={(e) => setForm({ ...form, cgpaScore: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="er-eng" className="block text-slate-300 font-medium mb-1">
                  English Proficiency Proof Type
                </label>
                <select
                  id="er-eng"
                  name="english_proof_type"
                  value={form.englishStatus}
                  onChange={(e) => setForm({ ...form, englishStatus: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                >
                  <option value="">Select proof...</option>
                  <option value="IELTS Academic">IELTS Academic</option>
                  <option value="TOEFL iBT">TOEFL iBT</option>
                  <option value="Medium of Instruction (MOI)">Medium of Instruction (MOI)</option>
                </select>
              </div>

              <div>
                <label htmlFor="er-ielts" className="block text-slate-300 font-medium mb-1">
                  IELTS / TOEFL Score (Leave blank if not yet taken)
                </label>
                <input
                  id="er-ielts"
                  name="ielts_band_score"
                  value={form.ieltsScore}
                  onChange={(e) => setForm({ ...form, ieltsScore: e.target.value })}
                  placeholder="Notice ApplyOS should NOT hallucinate this!"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="er-sop" className="block text-slate-300 font-medium mb-1">
                Statement of Motivation: Why Intelligent Systems &amp; how will you apply this for Pakistan? *
              </label>
              <textarea
                id="er-sop"
                name="statement_of_motivation"
                required
                rows={4}
                value={form.motivationEssay}
                onChange={(e) => setForm({ ...form, motivationEssay: e.target.value })}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-slate-100"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                id="er-decl"
                name="scholarship_declaration"
                type="checkbox"
                checked={form.declaration}
                onChange={(e) => setForm({ ...form, declaration: e.target.checked })}
              />
              <span>I declare that all academic records match my official university transcript.</span>
            </label>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer"
            >
              Submit Scholarship Application
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
