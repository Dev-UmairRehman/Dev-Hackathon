import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";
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

let sqliteInstance: DatabaseSync | null = null;
let pgPool: Pool | null = null;
let pgInitPromise: Promise<void> | null = null;

export function getDatabaseBackend(): "supabase-postgres" | "sqlite" {
  return process.env.DATABASE_URL ? "supabase-postgres" : "sqlite";
}

function getPgPool(): Pool {
  if (pgPool) return pgPool;
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 5,
  });
  return pgPool;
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
      country: "",
      nationality: "",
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
    languages: [],
    preferences: {
      opportunityTypes: ["job", "scholarship", "internship", "fellowship"],
      domains: [],
      workModes: ["remote"],
      targetCountries: [],
      minimumSalaryUsd: 0,
      minimumMatchScore: 70,
      dailyTargetCount: 10,
      preferredWebsites: [],
    },
    citations: [],
    missingInfoWarnings: [],
    updatedAt: new Date().toISOString(),
  };
}

async function ensurePgReady(): Promise<Pool> {
  const pool = getPgPool();
  if (!pgInitPromise) {
    pgInitPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS profiles (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS opportunities (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS applications (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS smart_memory (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS oauth_tokens (
          provider TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS agent_logs (
          id BIGSERIAL PRIMARY KEY,
          agent TEXT NOT NULL,
          action TEXT NOT NULL,
          detail TEXT NOT NULL,
          timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      const res = await pool.query("SELECT COUNT(*)::int AS count FROM profiles");
      if ((res.rows[0]?.count ?? 0) === 0) {
        const empty = createEmptyProfile();
        await pool.query("INSERT INTO profiles (id, data, updated_at) VALUES ($1, $2::jsonb, $3)", [
          "default",
          JSON.stringify(empty),
          empty.updatedAt,
        ]);
      }
    })();
  }
  await pgInitPromise;
  return pool;
}

function getSqliteDb(): DatabaseSync {
  if (sqliteInstance) return sqliteInstance;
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
  sqliteInstance = db;
  const row = db.prepare("SELECT COUNT(*) as count FROM profiles").get() as { count: number };
  if (row.count === 0) {
    const empty = createEmptyProfile();
    db.prepare("INSERT INTO profiles (id, data, updated_at) VALUES (?, ?, ?)").run(
      "default",
      JSON.stringify(empty),
      empty.updatedAt
    );
  }
  return db;
}

export async function clearWorkspace(): Promise<UserProfile> {
  const empty = createEmptyProfile();
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      "TRUNCATE profiles, documents, opportunities, applications, smart_memory, agent_logs RESTART IDENTITY"
    );
    await pool.query("INSERT INTO profiles (id, data, updated_at) VALUES ($1, $2::jsonb, $3)", [
      "default",
      JSON.stringify(empty),
      empty.updatedAt,
    ]);
    return empty;
  }
  const db = getSqliteDb();
  db.exec(
    "DELETE FROM profiles; DELETE FROM documents; DELETE FROM opportunities; DELETE FROM applications; DELETE FROM smart_memory; DELETE FROM agent_logs;"
  );
  db.prepare("INSERT INTO profiles (id, data, updated_at) VALUES (?, ?, ?)").run(
    "default",
    JSON.stringify(empty),
    empty.updatedAt
  );
  return empty;
}

export async function getProfile(): Promise<UserProfile> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM profiles WHERE id = 'default'");
    if (!res.rows[0]) return createEmptyProfile();
    return res.rows[0].data as UserProfile;
  }
  const db = getSqliteDb();
  const row = db.prepare("SELECT data FROM profiles WHERE id = 'default'").get() as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as UserProfile) : createEmptyProfile();
}

export async function saveProfile(profile: UserProfile): Promise<UserProfile> {
  const updated = { ...profile, id: "default", updatedAt: new Date().toISOString() };
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO profiles (id, data, updated_at) VALUES ('default', $1::jsonb, $2)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [JSON.stringify(updated), updated.updatedAt]
    );
    return updated;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO profiles (id, data, updated_at) VALUES ('default', ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(JSON.stringify(updated), updated.updatedAt);
  return updated;
}

export async function listDocuments(): Promise<VaultDocument[]> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT * FROM documents ORDER BY created_at DESC");
    return res.rows.map((r) => ({
      id: r.id as string,
      name: r.name as string,
      mimeType: r.mime_type as string,
      sizeBytes: Number(r.size_bytes),
      source: r.source as VaultDocument["source"],
      driveFileId: (r.drive_file_id as string | null) ?? undefined,
      category: r.category as VaultDocument["category"],
      extractedText: r.extracted_text as string,
      rawBase64: (r.raw_base64 as string | null) ?? undefined,
      status: r.status as VaultDocument["status"],
      createdAt: new Date(r.created_at as string).toISOString(),
    }));
  }
  const db = getSqliteDb();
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

export async function saveDocument(doc: VaultDocument): Promise<VaultDocument> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO documents (id, name, mime_type, size_bytes, source, drive_file_id, category, extracted_text, raw_base64, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         extracted_text = EXCLUDED.extracted_text,
         raw_base64 = EXCLUDED.raw_base64,
         status = EXCLUDED.status`,
      [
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
        doc.createdAt,
      ]
    );
    return doc;
  }
  const db = getSqliteDb();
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

export async function deleteDocument(id: string): Promise<void> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM documents WHERE id = $1", [id]);
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM documents WHERE id = ?").run(id);
}

export async function listOpportunities(): Promise<Opportunity[]> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM opportunities ORDER BY created_at DESC");
    return res.rows.map((r) => r.data as Opportunity);
  }
  const db = getSqliteDb();
  const rows = db.prepare("SELECT data FROM opportunities ORDER BY created_at DESC").all() as Array<{
    data: string;
  }>;
  return rows.map((r) => JSON.parse(r.data) as Opportunity);
}

export async function saveOpportunity(opp: Opportunity): Promise<Opportunity> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO opportunities (id, data, created_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
      [opp.id, JSON.stringify(opp), opp.createdAt]
    );
    return opp;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO opportunities (id, data, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data`
  ).run(opp.id, JSON.stringify(opp), opp.createdAt);
  return opp;
}

export async function listApplications(): Promise<ApplicationRecord[]> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM applications ORDER BY updated_at DESC");
    return res.rows.map((r) => r.data as ApplicationRecord);
  }
  const db = getSqliteDb();
  const rows = db.prepare("SELECT data FROM applications ORDER BY updated_at DESC").all() as Array<{
    data: string;
  }>;
  return rows.map((r) => JSON.parse(r.data) as ApplicationRecord);
}

export async function getApplication(id: string): Promise<ApplicationRecord | null> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM applications WHERE id = $1", [id]);
    return res.rows[0] ? (res.rows[0].data as ApplicationRecord) : null;
  }
  const db = getSqliteDb();
  const row = db.prepare("SELECT data FROM applications WHERE id = ?").get(id) as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as ApplicationRecord) : null;
}

export async function saveApplication(app: ApplicationRecord): Promise<ApplicationRecord> {
  const updated = { ...app, updatedAt: new Date().toISOString() };
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO applications (id, data, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [updated.id, JSON.stringify(updated), updated.updatedAt]
    );
    return updated;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO applications (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(updated.id, JSON.stringify(updated), updated.updatedAt);
  return updated;
}

export async function deleteApplication(id: string): Promise<void> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM applications WHERE id = $1", [id]);
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM applications WHERE id = ?").run(id);
}

export async function listSmartMemory(): Promise<SmartMemoryItem[]> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM smart_memory ORDER BY updated_at DESC");
    return res.rows.map((r) => r.data as SmartMemoryItem);
  }
  const db = getSqliteDb();
  const rows = db.prepare("SELECT data FROM smart_memory ORDER BY updated_at DESC").all() as Array<{
    data: string;
  }>;
  return rows.map((r) => JSON.parse(r.data) as SmartMemoryItem);
}

export async function saveSmartMemory(item: SmartMemoryItem): Promise<SmartMemoryItem> {
  const ts = item.lastUsedAt || item.createdAt;
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO smart_memory (id, data, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [item.id, JSON.stringify(item), ts]
    );
    return item;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO smart_memory (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(item.id, JSON.stringify(item), ts);
  return item;
}

export async function deleteSmartMemory(id: string): Promise<void> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM smart_memory WHERE id = $1", [id]);
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM smart_memory WHERE id = ?").run(id);
}

export async function saveOAuthToken(
  provider: string,
  data: Record<string, unknown>
): Promise<void> {
  const now = new Date().toISOString();
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO oauth_tokens (provider, data, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (provider) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [provider, JSON.stringify(data), now]
    );
    return;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO oauth_tokens (provider, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(provider) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(provider, JSON.stringify(data), now);
}

export async function getOAuthToken<T = Record<string, unknown>>(
  provider: string
): Promise<T | null> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM oauth_tokens WHERE provider = $1", [provider]);
    return res.rows[0] ? (res.rows[0].data as T) : null;
  }
  const db = getSqliteDb();
  const row = db.prepare("SELECT data FROM oauth_tokens WHERE provider = ?").get(provider) as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as T) : null;
}

export async function deleteOAuthToken(provider: string): Promise<void> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM oauth_tokens WHERE provider = $1", [provider]);
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM oauth_tokens WHERE provider = ?").run(provider);
}

export async function logAgentStep(step: AgentTraceStep): Promise<void> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      "INSERT INTO agent_logs (agent, action, detail, timestamp) VALUES ($1, $2, $3, $4)",
      [step.agent, step.action, step.detail, step.timestamp]
    );
    return;
  }
  const db = getSqliteDb();
  db.prepare(
    "INSERT INTO agent_logs (agent, action, detail, timestamp) VALUES (?, ?, ?, ?)"
  ).run(step.agent, step.action, step.detail, step.timestamp);
}

export async function listAgentLogs(limit = 20): Promise<AgentTraceStep[]> {
  if (getDatabaseBackend() === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query(
      "SELECT agent, action, detail, timestamp FROM agent_logs ORDER BY id DESC LIMIT $1",
      [limit]
    );
    return res.rows.map((r) => ({
      agent: r.agent as string,
      action: r.action as string,
      detail: r.detail as string,
      timestamp: new Date(r.timestamp as string).toISOString(),
    }));
  }
  const db = getSqliteDb();
  const rows = db
    .prepare("SELECT agent, action, detail, timestamp FROM agent_logs ORDER BY id DESC LIMIT ?")
    .all(limit) as unknown as AgentTraceStep[];
  return rows;
}
