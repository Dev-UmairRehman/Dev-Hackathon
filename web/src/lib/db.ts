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
import { getActiveWorkspaceId } from "./workspace";

export type DatabaseBackend = "supabase-postgres" | "supabase-rest" | "sqlite";

const DB_PATH =
  process.env.AUTOAPPLY_DB_PATH || path.join(process.cwd(), "data", "autoapply.db");

let sqliteInstance: DatabaseSync | null = null;
let pgPool: Pool | null = null;
let pgInitPromise: Promise<void> | null = null;
let pgDisabled = false;

function hasSupabaseRest(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getDatabaseBackend(): DatabaseBackend {
  if (process.env.DATABASE_URL?.trim() && !pgDisabled) {
    return "supabase-postgres";
  }
  if (hasSupabaseRest()) {
    return "supabase-rest";
  }
  return "sqlite";
}

function getPgPool(): Pool {
  if (pgPool) return pgPool;
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 5,
    connectionTimeoutMillis: 4000,
  });
  return pgPool;
}

function scopeKey(ws: string, rawId: string): string {
  return `${ws}::${rawId}`;
}

function unscopeKey(ws: string, scopedId: string): string {
  const prefix = `${ws}::`;
  return scopedId.startsWith(prefix) ? scopedId.slice(prefix.length) : scopedId;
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

async function resolveBackend(): Promise<DatabaseBackend> {
  const candidate = getDatabaseBackend();
  if (candidate !== "supabase-postgres") return candidate;

  try {
    await ensurePgReady();
    return "supabase-postgres";
  } catch (err) {
    if (hasSupabaseRest()) {
      console.warn(
        "Direct PostgreSQL connection failed; falling back to Supabase REST API:",
        err instanceof Error ? err.message : String(err)
      );
      pgDisabled = true;
      pgInitPromise = null;
      if (pgPool) {
        pgPool.end().catch(() => {});
        pgPool = null;
      }
      return "supabase-rest";
    }
    throw err;
  }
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
    })();
  }
  await pgInitPromise;
  return pool;
}

async function restRequest<T = unknown>(
  pathWithQuery: string,
  options: {
    method?: "GET" | "POST" | "DELETE";
    body?: unknown;
    prefer?: string;
  } = {}
): Promise<T> {
  const baseUrl = process.env.SUPABASE_URL!.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const res = await fetch(`${baseUrl}/rest/v1/${pathWithQuery}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase REST error (${res.status}): ${errText}`);
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

function getSqliteDb(): DatabaseSync {
  if (sqliteInstance) return sqliteInstance;

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec(`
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
  return db;
}

export async function clearWorkspace(explicitWs?: string): Promise<UserProfile> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const empty = createEmptyProfile();
  const backend = await resolveBackend();
  const likePattern = `${ws}::%`;

  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await Promise.all([
      pool.query("DELETE FROM documents WHERE id LIKE $1", [likePattern]),
      pool.query("DELETE FROM opportunities WHERE id LIKE $1", [likePattern]),
      pool.query("DELETE FROM applications WHERE id LIKE $1", [likePattern]),
      pool.query("DELETE FROM smart_memory WHERE id LIKE $1", [likePattern]),
      pool.query("DELETE FROM agent_logs WHERE agent LIKE $1", [likePattern]),
      pool.query(
        `INSERT INTO profiles (id, data, updated_at) VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
        [ws, JSON.stringify(empty), empty.updatedAt]
      ),
    ]);
    return empty;
  }

  if (backend === "supabase-rest") {
    const restLike = encodeURIComponent(`${ws}::*`);
    await Promise.all([
      restRequest(`documents?id=like.${restLike}`, { method: "DELETE", prefer: "return=minimal" }),
      restRequest(`opportunities?id=like.${restLike}`, { method: "DELETE", prefer: "return=minimal" }),
      restRequest(`applications?id=like.${restLike}`, { method: "DELETE", prefer: "return=minimal" }),
      restRequest(`smart_memory?id=like.${restLike}`, { method: "DELETE", prefer: "return=minimal" }),
      restRequest(`agent_logs?agent=like.${restLike}`, { method: "DELETE", prefer: "return=minimal" }),
    ]);
    await restRequest("profiles?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { id: ws, data: empty, updated_at: empty.updatedAt },
    });
    return empty;
  }

  const db = getSqliteDb();
  db.prepare("DELETE FROM documents WHERE id LIKE ?").run(likePattern);
  db.prepare("DELETE FROM opportunities WHERE id LIKE ?").run(likePattern);
  db.prepare("DELETE FROM applications WHERE id LIKE ?").run(likePattern);
  db.prepare("DELETE FROM smart_memory WHERE id LIKE ?").run(likePattern);
  db.prepare("DELETE FROM agent_logs WHERE agent LIKE ?").run(likePattern);
  db.prepare(
    `INSERT INTO profiles (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(ws, JSON.stringify(empty), empty.updatedAt);
  return empty;
}

export async function getProfile(explicitWs?: string): Promise<UserProfile> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM profiles WHERE id = $1", [ws]);
    return res.rows[0] ? (res.rows[0].data as UserProfile) : createEmptyProfile();
  }
  if (backend === "supabase-rest") {
    const rows = await restRequest<Array<{ data: UserProfile }>>(
      `profiles?id=eq.${encodeURIComponent(ws)}&select=data`
    );
    return rows[0]?.data || createEmptyProfile();
  }
  const db = getSqliteDb();
  const row = db.prepare("SELECT data FROM profiles WHERE id = ?").get(ws) as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as UserProfile) : createEmptyProfile();
}

export async function saveProfile(
  profile: UserProfile,
  explicitWs?: string
): Promise<UserProfile> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const updated = { ...profile, id: "default", updatedAt: new Date().toISOString() };
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO profiles (id, data, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [ws, JSON.stringify(updated), updated.updatedAt]
    );
    return updated;
  }
  if (backend === "supabase-rest") {
    await restRequest("profiles?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { id: ws, data: updated, updated_at: updated.updatedAt },
    });
    return updated;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO profiles (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(ws, JSON.stringify(updated), updated.updatedAt);
  return updated;
}

export async function listDocuments(explicitWs?: string): Promise<VaultDocument[]> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres" || backend === "supabase-rest") {
    const rows =
      backend === "supabase-postgres"
        ? (
            await (
              await ensurePgReady()
            ).query("SELECT * FROM documents WHERE id LIKE $1 ORDER BY created_at DESC", [
              `${ws}::%`,
            ])
          ).rows
        : await restRequest<Array<Record<string, unknown>>>(
            `documents?id=like.${encodeURIComponent(`${ws}::*`)}&select=*&order=created_at.desc`
          );

    return rows.map((r) => ({
      id: unscopeKey(ws, r.id as string),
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
  const rows = db
    .prepare("SELECT * FROM documents WHERE id LIKE ? ORDER BY created_at DESC")
    .all(`${ws}::%`) as Array<{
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
    id: unscopeKey(ws, r.id),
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

export async function saveDocument(
  doc: VaultDocument,
  explicitWs?: string
): Promise<VaultDocument> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, doc.id);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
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
        scopedId,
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
  if (backend === "supabase-rest") {
    await restRequest("documents?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: {
        id: scopedId,
        name: doc.name,
        mime_type: doc.mimeType,
        size_bytes: doc.sizeBytes,
        source: doc.source,
        drive_file_id: doc.driveFileId ?? null,
        category: doc.category,
        extracted_text: doc.extractedText,
        raw_base64: doc.rawBase64 ?? null,
        status: doc.status,
        created_at: doc.createdAt,
      },
    });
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
    scopedId,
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

export async function deleteDocument(id: string, explicitWs?: string): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, id);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM documents WHERE id = $1", [scopedId]);
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest(`documents?id=eq.${encodeURIComponent(scopedId)}`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM documents WHERE id = ?").run(scopedId);
}

export async function listOpportunities(explicitWs?: string): Promise<Opportunity[]> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query(
      "SELECT data FROM opportunities WHERE id LIKE $1 ORDER BY created_at DESC",
      [`${ws}::%`]
    );
    return res.rows.map((r) => r.data as Opportunity);
  }
  if (backend === "supabase-rest") {
    const rows = await restRequest<Array<{ data: Opportunity }>>(
      `opportunities?id=like.${encodeURIComponent(`${ws}::*`)}&select=data&order=created_at.desc`
    );
    return rows.map((r) => r.data);
  }
  const db = getSqliteDb();
  const rows = db
    .prepare("SELECT data FROM opportunities WHERE id LIKE ? ORDER BY created_at DESC")
    .all(`${ws}::%`) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as Opportunity);
}

export async function saveOpportunity(
  opp: Opportunity,
  explicitWs?: string
): Promise<Opportunity> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, opp.id);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO opportunities (id, data, created_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
      [scopedId, JSON.stringify(opp), opp.createdAt]
    );
    return opp;
  }
  if (backend === "supabase-rest") {
    await restRequest("opportunities?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { id: scopedId, data: opp, created_at: opp.createdAt },
    });
    return opp;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO opportunities (id, data, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data`
  ).run(scopedId, JSON.stringify(opp), opp.createdAt);
  return opp;
}

export async function deleteOpportunity(id: string, explicitWs?: string): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, id);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM opportunities WHERE id = $1", [scopedId]);
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest(`opportunities?id=eq.${encodeURIComponent(scopedId)}`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM opportunities WHERE id = ?").run(scopedId);
}

export async function clearOpportunities(explicitWs?: string): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM opportunities WHERE id LIKE $1", [`${ws}::%`]);
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest(`opportunities?id=like.${encodeURIComponent(`${ws}::*`)}`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM opportunities WHERE id LIKE ?").run(`${ws}::%`);
}

export async function listApplications(explicitWs?: string): Promise<ApplicationRecord[]> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query(
      "SELECT data FROM applications WHERE id LIKE $1 ORDER BY updated_at DESC",
      [`${ws}::%`]
    );
    return res.rows.map((r) => r.data as ApplicationRecord);
  }
  if (backend === "supabase-rest") {
    const rows = await restRequest<Array<{ data: ApplicationRecord }>>(
      `applications?id=like.${encodeURIComponent(`${ws}::*`)}&select=data&order=updated_at.desc`
    );
    return rows.map((r) => r.data);
  }
  const db = getSqliteDb();
  const rows = db
    .prepare("SELECT data FROM applications WHERE id LIKE ? ORDER BY updated_at DESC")
    .all(`${ws}::%`) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as ApplicationRecord);
}

export async function getApplication(
  id: string,
  explicitWs?: string
): Promise<ApplicationRecord | null> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, id);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM applications WHERE id = $1", [scopedId]);
    return res.rows[0] ? (res.rows[0].data as ApplicationRecord) : null;
  }
  if (backend === "supabase-rest") {
    const rows = await restRequest<Array<{ data: ApplicationRecord }>>(
      `applications?id=eq.${encodeURIComponent(scopedId)}&select=data`
    );
    return rows[0]?.data || null;
  }
  const db = getSqliteDb();
  const row = db.prepare("SELECT data FROM applications WHERE id = ?").get(scopedId) as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as ApplicationRecord) : null;
}

export async function saveApplication(
  app: ApplicationRecord,
  explicitWs?: string
): Promise<ApplicationRecord> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, app.id);
  const updated = { ...app, updatedAt: new Date().toISOString() };
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO applications (id, data, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [scopedId, JSON.stringify(updated), updated.updatedAt]
    );
    return updated;
  }
  if (backend === "supabase-rest") {
    await restRequest("applications?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { id: scopedId, data: updated, updated_at: updated.updatedAt },
    });
    return updated;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO applications (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(scopedId, JSON.stringify(updated), updated.updatedAt);
  return updated;
}

export async function deleteApplication(id: string, explicitWs?: string): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, id);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM applications WHERE id = $1", [scopedId]);
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest(`applications?id=eq.${encodeURIComponent(scopedId)}`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM applications WHERE id = ?").run(scopedId);
}

export async function listSmartMemory(explicitWs?: string): Promise<SmartMemoryItem[]> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query(
      "SELECT data FROM smart_memory WHERE id LIKE $1 ORDER BY updated_at DESC",
      [`${ws}::%`]
    );
    return res.rows.map((r) => r.data as SmartMemoryItem);
  }
  if (backend === "supabase-rest") {
    const rows = await restRequest<Array<{ data: SmartMemoryItem }>>(
      `smart_memory?id=like.${encodeURIComponent(`${ws}::*`)}&select=data&order=updated_at.desc`
    );
    return rows.map((r) => r.data);
  }
  const db = getSqliteDb();
  const rows = db
    .prepare("SELECT data FROM smart_memory WHERE id LIKE ? ORDER BY updated_at DESC")
    .all(`${ws}::%`) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as SmartMemoryItem);
}

export async function saveSmartMemory(
  item: SmartMemoryItem,
  explicitWs?: string
): Promise<SmartMemoryItem> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, item.id);
  const ts = item.lastUsedAt || item.createdAt;
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO smart_memory (id, data, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [scopedId, JSON.stringify(item), ts]
    );
    return item;
  }
  if (backend === "supabase-rest") {
    await restRequest("smart_memory?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { id: scopedId, data: item, updated_at: ts },
    });
    return item;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO smart_memory (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(scopedId, JSON.stringify(item), ts);
  return item;
}

export async function deleteSmartMemory(id: string, explicitWs?: string): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedId = scopeKey(ws, id);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM smart_memory WHERE id = $1", [scopedId]);
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest(`smart_memory?id=eq.${encodeURIComponent(scopedId)}`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM smart_memory WHERE id = ?").run(scopedId);
}

export async function saveOAuthToken(
  provider: string,
  data: Record<string, unknown>,
  explicitWs?: string
): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedProvider = scopeKey(ws, provider);
  const now = new Date().toISOString();
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO oauth_tokens (provider, data, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (provider) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [scopedProvider, JSON.stringify(data), now]
    );
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest("oauth_tokens?on_conflict=provider", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { provider: scopedProvider, data, updated_at: now },
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO oauth_tokens (provider, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(provider) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(scopedProvider, JSON.stringify(data), now);
}

export async function getOAuthToken<T = Record<string, unknown>>(
  provider: string,
  explicitWs?: string
): Promise<T | null> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedProvider = scopeKey(ws, provider);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query("SELECT data FROM oauth_tokens WHERE provider = $1", [
      scopedProvider,
    ]);
    return res.rows[0] ? (res.rows[0].data as T) : null;
  }
  if (backend === "supabase-rest") {
    const rows = await restRequest<Array<{ data: T }>>(
      `oauth_tokens?provider=eq.${encodeURIComponent(scopedProvider)}&select=data`
    );
    return rows[0]?.data || null;
  }
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT data FROM oauth_tokens WHERE provider = ?")
    .get(scopedProvider) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as T) : null;
}

export async function deleteOAuthToken(
  provider: string,
  explicitWs?: string
): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedProvider = scopeKey(ws, provider);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query("DELETE FROM oauth_tokens WHERE provider = $1", [scopedProvider]);
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest(`oauth_tokens?provider=eq.${encodeURIComponent(scopedProvider)}`, {
      method: "DELETE",
      prefer: "return=minimal",
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare("DELETE FROM oauth_tokens WHERE provider = ?").run(scopedProvider);
}

export async function logAgentStep(step: AgentTraceStep, explicitWs?: string): Promise<void> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const scopedAgent = scopeKey(ws, step.agent);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    await pool.query(
      "INSERT INTO agent_logs (agent, action, detail, timestamp) VALUES ($1, $2, $3, $4)",
      [scopedAgent, step.action, step.detail, step.timestamp]
    );
    return;
  }
  if (backend === "supabase-rest") {
    await restRequest("agent_logs", {
      method: "POST",
      prefer: "return=minimal",
      body: {
        agent: scopedAgent,
        action: step.action,
        detail: step.detail,
        timestamp: step.timestamp,
      },
    });
    return;
  }
  const db = getSqliteDb();
  db.prepare(
    "INSERT INTO agent_logs (agent, action, detail, timestamp) VALUES (?, ?, ?, ?)"
  ).run(scopedAgent, step.action, step.detail, step.timestamp);
}

export async function listAgentLogs(
  limit = 20,
  explicitWs?: string
): Promise<AgentTraceStep[]> {
  const ws = await getActiveWorkspaceId(explicitWs);
  const backend = await resolveBackend();
  if (backend === "supabase-postgres") {
    const pool = await ensurePgReady();
    const res = await pool.query(
      "SELECT agent, action, detail, timestamp FROM agent_logs WHERE agent LIKE $1 ORDER BY id DESC LIMIT $2",
      [`${ws}::%`, limit]
    );
    return res.rows.map((r) => ({
      agent: unscopeKey(ws, r.agent as string),
      action: r.action as string,
      detail: r.detail as string,
      timestamp: new Date(r.timestamp as string).toISOString(),
    }));
  }
  if (backend === "supabase-rest") {
    const rows = await restRequest<Array<Record<string, unknown>>>(
      `agent_logs?agent=like.${encodeURIComponent(`${ws}::*`)}&select=agent,action,detail,timestamp&order=id.desc&limit=${Math.max(1, limit)}`
    );
    return rows.map((r) => ({
      agent: unscopeKey(ws, r.agent as string),
      action: r.action as string,
      detail: r.detail as string,
      timestamp: new Date(r.timestamp as string).toISOString(),
    }));
  }
  const db = getSqliteDb();
  const rows = db
    .prepare(
      "SELECT agent, action, detail, timestamp FROM agent_logs WHERE agent LIKE ? ORDER BY id DESC LIMIT ?"
    )
    .all(`${ws}::%`, limit) as unknown as AgentTraceStep[];
  return rows.map((r) => ({ ...r, agent: unscopeKey(ws, r.agent) }));
}
