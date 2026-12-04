export type ConfidenceLevel = "verified" | "inferred" | "missing";

export interface EvidenceCitation {
  field: string;
  value: string;
  sourceDocId: string;
  sourceDocName: string;
  excerpt: string;
  confidence: ConfidenceLevel;
}

export interface EducationEntry {
  degree: string;
  field: string;
  institution: string;
  location: string;
  startYear: string;
  endYear: string;
  cgpaOrGrade: string;
  honors?: string;
}

export interface ExperienceEntry {
  role: string;
  organization: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  highlights: string[];
}

export interface ProjectEntry {
  name: string;
  role: string;
  techStack: string[];
  summary: string;
  impact: string;
  url?: string;
}

export interface UserProfile {
  id: string;
  personal: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    city: string;
    country: string;
    nationality: string;
    linkedinUrl: string;
    githubUrl: string;
    portfolioUrl: string;
    summary: string;
  };
  education: EducationEntry[];
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  skills: string[];
  certifications: string[];
  languages: string[];
  preferences: {
    opportunityTypes: ("job" | "scholarship" | "internship" | "grant" | "fellowship" | "admission")[];
    domains: string[];
    workModes: ("remote" | "hybrid" | "onsite")[];
    targetCountries: string[];
    minimumSalaryUsd: number;
    minimumMatchScore: number;
    dailyTargetCount: number;
    preferredWebsites: string[];
  };
  citations: EvidenceCitation[];
  missingInfoWarnings: string[];
  updatedAt: string;
}

export interface VaultDocument {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  source: "upload" | "google_drive" | "voice_intake";
  driveFileId?: string;
  category:
    | "resume"
    | "photo"
    | "transcript"
    | "certificate"
    | "experience_letter"
    | "portfolio"
    | "identity"
    | "other";
  extractedText: string;
  rawBase64?: string;
  status: "indexed" | "pending" | "error";
  createdAt: string;
}

export interface RequirementCheck {
  requirement: string;
  category: "education" | "skill" | "experience" | "location" | "document" | "other";
  status: "matched" | "partial" | "unverified" | "missing";
  evidence: string;
  sourceDocName?: string;
}

export interface Opportunity {
  id: string;
  title: string;
  organization: string;
  type: "job" | "scholarship" | "internship" | "grant" | "fellowship" | "admission";
  location: string;
  workMode: "remote" | "hybrid" | "onsite";
  compensationOrFunding: string;
  deadline: string;
  url: string;
  domain: string;
  description: string;
  matchScore: number;
  matchSummary: string;
  recommendation: "apply_now" | "verify_gaps" | "low_fit";
  requirements: RequirementCheck[];
  requiredDocuments: string[];
  missingRequiredUploads?: string[];
  detectedQuestions: string[];
  capabilityMode: "autofill_supported" | "human_assisted" | "copilot_only";
  capabilityNote: string;
  createdAt: string;
}

export interface PreparedFieldAnswer {
  question: string;
  answer: string;
  source: "verified_profile" | "smart_memory" | "ai_generated" | "needs_user_input";
  confidence: number;
  evidenceNote: string;
}

export interface ApplicationRecord {
  id: string;
  opportunityId?: string;
  title: string;
  organization: string;
  type: Opportunity["type"];
  url: string;
  status: "draft" | "ready_for_review" | "approved" | "submitted" | "under_review" | "rejected";
  matchScore: number;
  fieldsTotal: number;
  fieldsCompleted: number;
  unverifiedCount: number;
  attachedDocuments: string[];
  missingRequiredUploads?: string[];
  coverLetter: string;
  tailoredCv?: string;
  answers: PreparedFieldAnswer[];
  notes: string;
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SmartMemoryItem {
  id: string;
  questionPattern: string;
  canonicalQuestion: string;
  approvedAnswer: string;
  category: "personal" | "motivation" | "experience" | "scholarship" | "eligibility" | "other";
  usageCount: number;
  lastUsedAt: string;
  createdAt: string;
}

export interface FormFieldInput {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  type: string;
  required: boolean;
  options?: string[];
  helperText?: string;
  currentValue?: string;
  selectorHint: string;
}

export interface MappedFormField {
  id: string;
  label: string;
  value: string;
  source: "verified_profile" | "smart_memory" | "ai_generated" | "needs_user_input";
  confidence: number;
  evidenceNote: string;
  action: "fill" | "select" | "check" | "manual_upload" | "ask_user";
  vaultDocId?: string;
  vaultDocName?: string;
}

export interface AgentTraceStep {
  agent: string;
  action: string;
  detail: string;
  timestamp: string;
}
