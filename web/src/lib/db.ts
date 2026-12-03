import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AgentTraceStep,
  ApplicationRecord,
  Opportunity,
  SmartMemoryItem,
  UserProfile,
  VaultDocument,
} from "./types";

const DB_PATH =
  process.env.APPLYOS_DB_PATH || path.join(process.cwd(), "data", "applyos.db");

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      source TEXT NOT NULL,
      drive_file_id TEXT,
      category TEXT NOT NULL,
      extracted_text TEXT NOT NULL,
      raw_base64 TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS opportunities (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS smart_memory (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      provider TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );
  `);
  dbInstance = db;
  ensureSeeded(db);
  return db;
}

export function createEmptyProfile(): UserProfile {
  return {
    id: "default",
    personal: {
      fullName: "",
      email: "",
      phone: "",
      location: "",
      city: "",
      country: "Pakistan",
      nationality: "Pakistani",
      linkedinUrl: "",
      githubUrl: "",
      portfolioUrl: "",
      summary: "",
    },
    education: [],
    experience: [],
    projects: [],
    skills: [],
    certifications: [],
    languages: ["English", "Urdu"],
    preferences: {
      opportunityTypes: ["job", "scholarship", "internship", "fellowship"],
      domains: ["AI Automation", "Full-Stack Engineering", "LLM Agents"],
      workModes: ["remote", "hybrid"],
      targetCountries: ["Remote / Global", "Pakistan", "Germany", "United Kingdom"],
      minimumSalaryUsd: 1200,
      minimumMatchScore: 70,
      dailyTargetCount: 10,
      preferredWebsites: ["RemoteOK", "DAAD / Erasmus", "HEC Scholarships", "Greenhouse", "LinkedIn (Copilot)"],
    },
    citations: [],
    missingInfoWarnings: [],
    updatedAt: new Date().toISOString(),
  };
}

export function getDemoSeedData() {
  const now = new Date().toISOString();

  const docs: VaultDocument[] = [
    {
      id: "doc_cv_umair",
      name: "Umair_Rehman_AI_Automation_CV.txt",
      mimeType: "text/plain",
      sizeBytes: 1840,
      source: "demo_seed",
      category: "resume",
      status: "indexed",
      createdAt: now,
      extractedText: `UMAIR REHMAN
Lahore, Pakistan | umair.rehman@example.pk | +92-300-5550192
GitHub: https://github.com/umair-ai-pk | LinkedIn: https://linkedin.com/in/umair-rehman-pk

SUMMARY
AI Automation & Full-Stack Engineer with 2 years of hands-on experience building Gemini-powered workflows, Next.js SaaS dashboards, n8n/Python automation pipelines, and document intelligence systems for international remote clients and Pakistani startups.

EDUCATION
BS Computer Science — National University of Computer and Emerging Sciences (FAST-NUCES), Lahore (2020 - 2024)
CGPA: 3.68 / 4.00 (Dean's List Honor, Final Year Project: Automated Urdu-English Legal Document Copilot)

EXPERIENCE
AI Automation Engineer — TechBridge Labs (Remote, Islamabad / Dubai) | July 2024 - Present
- Built multi-step LLM document extraction pipelines cutting client onboarding time by 74%.
- Deployed Next.js + FastAPI + Gemini workflows on Google Cloud Run serving 4,500+ monthly documents.
- Integrated Google Workspace APIs (Drive, Gmail, Sheets) with structured JSON verification.

Software Engineering Intern — Systems Limited, Lahore | June 2023 - September 2023
- Developed React/TypeScript internal portals and automated QA regression suites using Playwright.

PROJECTS
- PakScholar AI: Open-source scholarship eligibility matcher for Pakistani STEM graduates.
- AutoInvoice PK: Bilingual Urdu/English receipt parser using multimodal vision models.

SKILLS
Python, TypeScript, Next.js, React, Gemini API, Google Cloud Run, Node.js, n8n, Playwright, PostgreSQL, REST APIs, Tailwind CSS

CERTIFICATIONS
- Google Cloud Digital Leader (2025)
- DeepLearning.AI Building Systems with LLM APIs (2024)`,
    },
    {
      id: "doc_transcript_fast",
      name: "FAST_NUCES_Official_Transcript.txt",
      mimeType: "text/plain",
      sizeBytes: 620,
      source: "demo_seed",
      category: "transcript",
      status: "indexed",
      createdAt: now,
      extractedText: `OFFICIAL ACADEMIC TRANSCRIPT — FAST-NUCES LAHORE
Student: Umair Rehman | Roll No: 20L-1142 | Program: BS (Computer Science)
Cumulative GPA: 3.68 / 4.00 | Credits Completed: 134 / 134
Status: Degree Completed (June 2024)
Key Coursework: Artificial Intelligence (A), Machine Learning (A-), Distributed Systems (A), Database Systems (A), Software Engineering (A)`,
    },
    {
      id: "doc_exp_techbridge",
      name: "TechBridge_Experience_Verification.txt",
      mimeType: "text/plain",
      sizeBytes: 420,
      source: "demo_seed",
      category: "experience_letter",
      status: "indexed",
      createdAt: now,
      extractedText: `EXPERIENCE VERIFICATION LETTER — TechBridge Labs
This certifies that Umair Rehman has been employed full-time as AI Automation Engineer since July 1, 2024 (1.5+ years total experience including 2023 internship). Verified monthly compensation tier: Remote international contractor. Commended for production Google Cloud and Gemini agent deployments.`,
    },
  ];

  const profile: UserProfile = {
    id: "default",
    personal: {
      fullName: "Umair Rehman",
      email: "umair.rehman@example.pk",
      phone: "+92-300-5550192",
      location: "Lahore, Pakistan",
      city: "Lahore",
      country: "Pakistan",
      nationality: "Pakistani",
      linkedinUrl: "https://linkedin.com/in/umair-rehman-pk",
      githubUrl: "https://github.com/umair-ai-pk",
      portfolioUrl: "https://umair-ai.dev",
      summary:
        "AI Automation & Full-Stack Engineer from Lahore, Pakistan with a BS CS (3.68 CGPA, FAST-NUCES) and experience building production Gemini, Next.js, Python, and Google Cloud automation pipelines.",
    },
    education: [
      {
        degree: "BS Computer Science",
        field: "Computer Science",
        institution: "FAST-NUCES (National University of Computer and Emerging Sciences)",
        location: "Lahore, Pakistan",
        startYear: "2020",
        endYear: "2024",
        cgpaOrGrade: "3.68 / 4.00",
        honors: "Dean's List Honor",
      },
    ],
    experience: [
      {
        role: "AI Automation Engineer",
        organization: "TechBridge Labs",
        location: "Remote (Islamabad / Dubai)",
        startDate: "2024-07",
        endDate: "Present",
        isCurrent: true,
        highlights: [
          "Built multi-step LLM document extraction pipelines cutting client onboarding time by 74%.",
          "Deployed Next.js + FastAPI + Gemini workflows on Google Cloud Run serving 4,500+ monthly documents.",
          "Integrated Google Workspace APIs (Drive, Gmail, Sheets) with structured JSON verification.",
        ],
      },
      {
        role: "Software Engineering Intern",
        organization: "Systems Limited",
        location: "Lahore, Pakistan",
        startDate: "2023-06",
        endDate: "2023-09",
        isCurrent: false,
        highlights: [
          "Developed React/TypeScript internal portals and automated QA regression suites using Playwright.",
        ],
      },
    ],
    projects: [
      {
        name: "PakScholar AI",
        role: "Creator",
        techStack: ["Next.js", "Gemini API", "PostgreSQL"],
        summary: "Open-source scholarship eligibility matcher for Pakistani STEM graduates.",
        impact: "Helped 800+ students evaluate HEC and Erasmus requirements.",
      },
      {
        name: "AutoInvoice PK",
        role: "Lead Developer",
        techStack: ["Python", "Gemini Vision", "Google Cloud Run"],
        summary: "Bilingual Urdu/English receipt parser using multimodal vision models.",
        impact: "96% field extraction accuracy on local vendor invoices.",
      },
    ],
    skills: [
      "AI Automation",
      "Gemini API",
      "Python",
      "TypeScript",
      "Next.js",
      "React",
      "Google Cloud Run",
      "n8n",
      "Playwright",
      "PostgreSQL",
      "REST APIs",
      "Tailwind CSS",
    ],
    certifications: [
      "Google Cloud Digital Leader (2025)",
      "DeepLearning.AI Building Systems with LLM APIs (2024)",
    ],
    languages: ["English (Fluent)", "Urdu (Native)"],
    preferences: {
      opportunityTypes: ["job", "scholarship", "internship", "grant", "fellowship"],
      domains: ["AI Automation", "LLM Agents", "Full-Stack Engineering", "AI Scholarships"],
      workModes: ["remote", "hybrid"],
      targetCountries: ["Remote / Global", "Pakistan", "Germany", "United Kingdom"],
      minimumSalaryUsd: 1500,
      minimumMatchScore: 70,
      dailyTargetCount: 10,
      preferredWebsites: ["Demo Portals", "Greenhouse", "DAAD / Erasmus", "HEC Portal", "LinkedIn (Copilot)"],
    },
    citations: [
      {
        field: "education.cgpaOrGrade",
        value: "3.68 / 4.00",
        sourceDocId: "doc_transcript_fast",
        sourceDocName: "FAST_NUCES_Official_Transcript.txt",
        excerpt: "Cumulative GPA: 3.68 / 4.00 | Degree Completed (June 2024)",
        confidence: "verified",
      },
      {
        field: "experience[0].role",
        value: "AI Automation Engineer at TechBridge Labs",
        sourceDocId: "doc_exp_techbridge",
        sourceDocName: "TechBridge_Experience_Verification.txt",
        excerpt: "employed full-time as AI Automation Engineer since July 1, 2024",
        confidence: "verified",
      },
      {
        field: "personal.fullName",
        value: "Umair Rehman",
        sourceDocId: "doc_cv_umair",
        sourceDocName: "Umair_Rehman_AI_Automation_CV.txt",
        excerpt: "UMAIR REHMAN | Lahore, Pakistan",
        confidence: "verified",
      },
    ],
    missingInfoWarnings: [
      "IELTS / TOEFL score not found in Vault (needed for some European/UK scholarships).",
      "Passport number not stored (recommended to enter manually during final review).",
    ],
    updatedAt: now,
  };

  const opportunities: Opportunity[] = [
    {
      id: "opp_remote_ai_eng",
      title: "AI Automation Engineer (Remote Global)",
      organization: "NexaFlow Systems",
      type: "job",
      location: "Remote (Pakistan / EMEA Friendly)",
      workMode: "remote",
      compensationOrFunding: "$2,400 - $3,500 / month",
      deadline: "2026-12-20",
      url: "/demo-portals/tech-job",
      domain: "demo-portal.applyos.local",
      description:
        "Seeking an AI Automation Engineer to build Gemini/LLM agent pipelines, TypeScript/Next.js internal tools, and browser-assisted workflow integrations. Requires BS in Computer Science, Python/TypeScript fluency, and 1+ year production automation experience.",
      matchScore: 91,
      matchSummary:
        "Strong match: BS CS (3.68 CGPA), TypeScript/Next.js/Python, and TechBridge Labs Google Cloud Run agent experience align directly. Note: 3-year senior preference is partially met (1.8 years verified).",
      recommendation: "apply_now",
      requirements: [
        {
          requirement: "BS in Computer Science or related field",
          category: "education",
          status: "matched",
          evidence: "BS Computer Science, FAST-NUCES (3.68/4.00)",
          sourceDocName: "FAST_NUCES_Official_Transcript.txt",
        },
        {
          requirement: "Production experience with Gemini / LLM APIs & TypeScript",
          category: "skill",
          status: "matched",
          evidence: "Next.js + FastAPI + Gemini workflows on Google Cloud Run",
          sourceDocName: "Umair_Rehman_AI_Automation_CV.txt",
        },
        {
          requirement: "2+ years automation / software experience",
          category: "experience",
          status: "partial",
          evidence: "1.5+ years full-time + internship verified (~1.8 yrs total)",
          sourceDocName: "TechBridge_Experience_Verification.txt",
        },
        {
          requirement: "Remote EMEA/PK timezone overlap",
          category: "location",
          status: "matched",
          evidence: "Based in Lahore, Pakistan (PKT / UTC+5)",
          sourceDocName: "Umair_Rehman_AI_Automation_CV.txt",
        },
      ],
      requiredDocuments: ["Resume / CV", "GitHub or Portfolio link"],
      detectedQuestions: [
        "Full Name",
        "Email Address",
        "University & Degree",
        "Years of AI/Automation Experience",
        "Describe an AI agent workflow you deployed to production.",
      ],
      capabilityMode: "autofill_supported",
      capabilityNote: "Standard SPA application form — Chrome Extension autofill + Human Review supported.",
      createdAt: now,
    },
    {
      id: "opp_erasmus_ai",
      title: "Erasmus+ / HEC Joint MSc in Intelligent Systems Scholarship",
      organization: "European Consortium & HEC Pakistan",
      type: "scholarship",
      location: "Germany / Netherlands (Full Scholarship)",
      workMode: "onsite",
      compensationOrFunding: "Full Tuition + EUR 1,400/month stipend + Travel",
      deadline: "2027-01-15",
      url: "/demo-portals/erasmus-scholarship",
      domain: "demo-portal.applyos.local",
      description:
        "Fully funded 2-year MSc scholarship open to Pakistani Computer Science graduates with minimum 3.2/4.0 CGPA, strong AI/ML coursework, and demonstrated technical impact.",
      matchScore: 84,
      matchSummary:
        "Eligible on academics (3.68 CGPA exceeds 3.2 threshold) and AI project portfolio. Missing verified English proficiency score (IELTS/MOI) — flag before submission.",
      recommendation: "verify_gaps",
      requirements: [
        {
          requirement: "4-year BS in CS/Engineering with CGPA >= 3.2/4.0",
          category: "education",
          status: "matched",
          evidence: "BS Computer Science, CGPA 3.68 / 4.00 (Dean's List)",
          sourceDocName: "FAST_NUCES_Official_Transcript.txt",
        },
        {
          requirement: "Pakistani / Partner Country Nationality",
          category: "location",
          status: "matched",
          evidence: "Lahore, Pakistan",
          sourceDocName: "Umair_Rehman_AI_Automation_CV.txt",
        },
        {
          requirement: "English Proficiency (IELTS 6.5+ or Medium of Instruction)",
          category: "document",
          status: "unverified",
          evidence: "No IELTS or MOI certificate currently indexed in Vault",
        },
      ],
      requiredDocuments: ["Official Transcript", "CV", "Statement of Purpose", "English Proficiency Certificate"],
      detectedQuestions: [
        "Applicant Full Name",
        "Country of Citizenship",
        "Undergraduate Institution & CGPA",
        "Statement of Motivation (Why Intelligent Systems & how will you apply this for Pakistan?)",
      ],
      capabilityMode: "autofill_supported",
      capabilityNote: "Multi-section scholarship form — Chrome Extension autofill + evidence attachment checklist supported.",
      createdAt: now,
    },
  ];

  const applications: ApplicationRecord[] = [
    {
      id: "app_ready_nexaflow",
      opportunityId: "opp_remote_ai_eng",
      title: "AI Automation Engineer (Remote Global)",
      organization: "NexaFlow Systems",
      type: "job",
      url: "/demo-portals/tech-job",
      status: "ready_for_review",
      matchScore: 91,
      fieldsTotal: 8,
      fieldsCompleted: 8,
      unverifiedCount: 0,
      attachedDocuments: ["Umair_Rehman_AI_Automation_CV.txt"],
      coverLetter:
        "Dear NexaFlow Systems Hiring Team,\n\nI am excited to apply for the AI Automation Engineer role. At TechBridge Labs, I designed and deployed production Gemini and FastAPI document intelligence pipelines on Google Cloud Run that reduced client onboarding time by 74% across 4,500+ monthly documents. Combined with my BS in Computer Science from FAST-NUCES (3.68 CGPA) and Next.js/Playwright experience, I can contribute immediately to your remote automation team from Lahore (PKT).\n\nSincerely,\nUmair Rehman",
      answers: [
        {
          question: "Full Name",
          answer: "Umair Rehman",
          source: "verified_profile",
          confidence: 1,
          evidenceNote: "From CV & FAST-NUCES Transcript",
        },
        {
          question: "Describe an AI agent workflow you deployed to production.",
          answer:
            "At TechBridge Labs, I built a multi-step Gemini + FastAPI document extraction pipeline deployed on Google Cloud Run that connects to Google Drive/Sheets, validates structured JSON outputs, and cut client onboarding time by 74%.",
          source: "smart_memory",
          confidence: 0.96,
          evidenceNote: "Grounded in TechBridge Labs CV & Experience Letter",
        },
      ],
      notes: "Prepared by ApplyOS Preparation Agent. Waiting for human review & approval.",
      createdAt: now,
      updatedAt: now,
    },
  ];

  const memory: SmartMemoryItem[] = [
    {
      id: "mem_ai_workflow",
      questionPattern: "ai agent workflow|automation project|production llm",
      canonicalQuestion: "Describe an AI agent or automation workflow you deployed to production.",
      approvedAnswer:
        "At TechBridge Labs, I built a multi-step Gemini + FastAPI document extraction pipeline deployed on Google Cloud Run that integrates Google Workspace APIs with structured JSON verification, cutting client onboarding time by 74% across 4,500+ monthly documents.",
      category: "experience",
      usageCount: 3,
      lastUsedAt: now,
      createdAt: now,
    },
    {
      id: "mem_motivation_pk",
      questionPattern: "why.*scholarship|impact.*pakistan|motivation",
      canonicalQuestion: "How will this opportunity create impact in your community or Pakistan?",
      approvedAnswer:
        "Having built PakScholar AI and AutoInvoice PK in Lahore, my goal is to bring reliable, bilingual AI automation and accessible digital workflows to Pakistani students, SMEs, and public-sector services.",
      category: "scholarship",
      usageCount: 2,
      lastUsedAt: now,
      createdAt: now,
    },
    {
      id: "mem_remote_availability",
      questionPattern: "timezone|remote availability|notice period",
      canonicalQuestion: "What is your timezone and remote availability?",
      approvedAnswer:
        "I am based in Lahore, Pakistan (PKT / UTC+5) with full overlap for EMEA and async global remote teams, and I am available immediately / within 2 weeks notice.",
      category: "eligibility",
      usageCount: 4,
      lastUsedAt: now,
      createdAt: now,
    },
  ];

  return { docs, profile, opportunities, applications, memory };
}

function ensureSeeded(db: DatabaseSync) {
  const row = db.prepare("SELECT COUNT(*) as count FROM profiles").get() as { count: number };
  if (row.count === 0) {
    seedDemoWorkspace(db);
  }
}

export function seedDemoWorkspace(dbInstanceParam?: DatabaseSync) {
  const db = dbInstanceParam || getDb();
  const { docs, profile, opportunities, applications, memory } = getDemoSeedData();
  const now = new Date().toISOString();

  db.exec("DELETE FROM profiles; DELETE FROM documents; DELETE FROM opportunities; DELETE FROM applications; DELETE FROM smart_memory; DELETE FROM agent_logs;");

  db.prepare("INSERT INTO profiles (id, data, updated_at) VALUES (?, ?, ?)").run(
    "default",
    JSON.stringify(profile),
    now
  );

  const insertDoc = db.prepare(
    `INSERT INTO documents (id, name, mime_type, size_bytes, source, drive_file_id, category, extracted_text, raw_base64, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const d of docs) {
    insertDoc.run(
      d.id,
      d.name,
      d.mimeType,
      d.sizeBytes,
      d.source,
      d.driveFileId ?? null,
      d.category,
      d.extractedText,
      d.rawBase64 ?? null,
      d.status,
      d.createdAt
    );
  }

  const insertOpp = db.prepare("INSERT INTO opportunities (id, data, created_at) VALUES (?, ?, ?)");
  for (const o of opportunities) {
    insertOpp.run(o.id, JSON.stringify(o), o.createdAt);
  }

  const insertApp = db.prepare("INSERT INTO applications (id, data, updated_at) VALUES (?, ?, ?)");
  for (const a of applications) {
    insertApp.run(a.id, JSON.stringify(a), a.updatedAt);
  }

  const insertMem = db.prepare("INSERT INTO smart_memory (id, data, updated_at) VALUES (?, ?, ?)");
  for (const m of memory) {
    insertMem.run(m.id, JSON.stringify(m), m.createdAt);
  }

  db.prepare("INSERT INTO agent_logs (agent, action, detail, timestamp) VALUES (?, ?, ?, ?)").run(
    "Profile & Evidence Agent",
    "Indexed 3 Vault documents",
    "Verified FAST-NUCES transcript (3.68 CGPA), TechBridge Labs letter, and CV into structured identity profile.",
    now
  );
}

export function clearWorkspace() {
  const db = getDb();
  const empty = createEmptyProfile();
  db.exec("DELETE FROM profiles; DELETE FROM documents; DELETE FROM opportunities; DELETE FROM applications; DELETE FROM smart_memory; DELETE FROM agent_logs;");
  db.prepare("INSERT INTO profiles (id, data, updated_at) VALUES (?, ?, ?)").run(
    "default",
    JSON.stringify(empty),
    empty.updatedAt
  );
  return empty;
}

export function getProfile(): UserProfile {
  const db = getDb();
  const row = db.prepare("SELECT data FROM profiles WHERE id = 'default'").get() as
    | { data: string }
    | undefined;
  if (!row) return createEmptyProfile();
  return JSON.parse(row.data) as UserProfile;
}

export function saveProfile(profile: UserProfile): UserProfile {
  const db = getDb();
  const updated = { ...profile, id: "default", updatedAt: new Date().toISOString() };
  db.prepare(
    `INSERT INTO profiles (id, data, updated_at) VALUES ('default', ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(JSON.stringify(updated), updated.updatedAt);
  return updated;
}

export function listDocuments(): VaultDocument[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM documents ORDER BY created_at DESC").all() as Array<{
    id: string;
    name: string;
    mime_type: string;
    size_bytes: number;
    source: VaultDocument["source"];
    drive_file_id: string | null;
    category: VaultDocument["category"];
    extracted_text: string;
    raw_base64: string | null;
    status: VaultDocument["status"];
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    mimeType: r.mime_type,
    sizeBytes: r.size_bytes,
    source: r.source,
    driveFileId: r.drive_file_id ?? undefined,
    category: r.category,
    extractedText: r.extracted_text,
    rawBase64: r.raw_base64 ?? undefined,
    status: r.status,
    createdAt: r.created_at,
  }));
}

export function saveDocument(doc: VaultDocument): VaultDocument {
  const db = getDb();
  db.prepare(
    `INSERT INTO documents (id, name, mime_type, size_bytes, source, drive_file_id, category, extracted_text, raw_base64, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       extracted_text = excluded.extracted_text,
       raw_base64 = excluded.raw_base64,
       status = excluded.status`
  ).run(
    doc.id,
    doc.name,
    doc.mimeType,
    doc.sizeBytes,
    doc.source,
    doc.driveFileId ?? null,
    doc.category,
    doc.extractedText,
    doc.rawBase64 ?? null,
    doc.status,
    doc.createdAt
  );
  return doc;
}

export function deleteDocument(id: string) {
  const db = getDb();
  db.prepare("DELETE FROM documents WHERE id = ?").run(id);
}

export function listOpportunities(): Opportunity[] {
  const db = getDb();
  const rows = db.prepare("SELECT data FROM opportunities ORDER BY created_at DESC").all() as Array<{
    data: string;
  }>;
  return rows.map((r) => JSON.parse(r.data) as Opportunity);
}

export function saveOpportunity(opp: Opportunity): Opportunity {
  const db = getDb();
  db.prepare(
    `INSERT INTO opportunities (id, data, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data`
  ).run(opp.id, JSON.stringify(opp), opp.createdAt);
  return opp;
}

export function listApplications(): ApplicationRecord[] {
  const db = getDb();
  const rows = db.prepare("SELECT data FROM applications ORDER BY updated_at DESC").all() as Array<{
    data: string;
  }>;
  return rows.map((r) => JSON.parse(r.data) as ApplicationRecord);
}

export function getApplication(id: string): ApplicationRecord | null {
  const db = getDb();
  const row = db.prepare("SELECT data FROM applications WHERE id = ?").get(id) as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as ApplicationRecord) : null;
}

export function saveApplication(app: ApplicationRecord): ApplicationRecord {
  const db = getDb();
  const updated = { ...app, updatedAt: new Date().toISOString() };
  db.prepare(
    `INSERT INTO applications (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(updated.id, JSON.stringify(updated), updated.updatedAt);
  return updated;
}

export function deleteApplication(id: string) {
  const db = getDb();
  db.prepare("DELETE FROM applications WHERE id = ?").run(id);
}

export function listSmartMemory(): SmartMemoryItem[] {
  const db = getDb();
  const rows = db.prepare("SELECT data FROM smart_memory ORDER BY updated_at DESC").all() as Array<{
    data: string;
  }>;
  return rows.map((r) => JSON.parse(r.data) as SmartMemoryItem);
}

export function saveSmartMemory(item: SmartMemoryItem): SmartMemoryItem {
  const db = getDb();
  db.prepare(
    `INSERT INTO smart_memory (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(item.id, JSON.stringify(item), item.lastUsedAt || item.createdAt);
  return item;
}

export function deleteSmartMemory(id: string) {
  const db = getDb();
  db.prepare("DELETE FROM smart_memory WHERE id = ?").run(id);
}

export function saveOAuthToken(provider: string, data: Record<string, unknown>) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO oauth_tokens (provider, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(provider) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(provider, JSON.stringify(data), now);
}

export function getOAuthToken<T = Record<string, unknown>>(provider: string): T | null {
  const db = getDb();
  const row = db.prepare("SELECT data FROM oauth_tokens WHERE provider = ?").get(provider) as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as T) : null;
}

export function deleteOAuthToken(provider: string) {
  const db = getDb();
  db.prepare("DELETE FROM oauth_tokens WHERE provider = ?").run(provider);
}

export function logAgentStep(step: AgentTraceStep) {
  const db = getDb();
  db.prepare("INSERT INTO agent_logs (agent, action, detail, timestamp) VALUES (?, ?, ?, ?)").run(
    step.agent,
    step.action,
    step.detail,
    step.timestamp
  );
}

export function listAgentLogs(limit = 20): AgentTraceStep[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT agent, action, detail, timestamp FROM agent_logs ORDER BY id DESC LIMIT ?")
    .all(limit) as unknown as AgentTraceStep[];
  return rows;
}
