import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const file = process.env.DB_FILE ?? resolve('data/tutor.db')
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })

export const db = new DatabaseSync(file)
db.exec(`
  PRAGMA journal_mode = WAL;

  -- Shared by everyone: the roadmaps, and teaching material written so far.
  CREATE TABLE IF NOT EXISTS roadmaps (slug TEXT PRIMARY KEY, raw TEXT NOT NULL, fetched_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS material (
    kind TEXT NOT NULL, key TEXT NOT NULL, level TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL,
    PRIMARY KEY (kind, key, level)
  );

  -- Everything below belongs to one learner, so accounts can be added without a migration.
  CREATE TABLE IF NOT EXISTS settings (user_id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS enrollments (
    user_id TEXT NOT NULL, slug TEXT NOT NULL, level TEXT, placement_done INTEGER NOT NULL DEFAULT 0,
    last_opened INTEGER NOT NULL, PRIMARY KEY (user_id, slug)
  );
  CREATE TABLE IF NOT EXISTS stop_progress (
    user_id TEXT NOT NULL, slug TEXT NOT NULL, stop_id TEXT NOT NULL, status TEXT NOT NULL,
    PRIMARY KEY (user_id, slug, stop_id)
  );
  CREATE TABLE IF NOT EXISTS concept_state (
    user_id TEXT NOT NULL, key TEXT NOT NULL, title TEXT NOT NULL, context TEXT NOT NULL,
    mastery REAL NOT NULL, box INTEGER NOT NULL, due_at INTEGER, missed TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (user_id, key)
  );
  CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, slug TEXT, stop_id TEXT,
    data TEXT NOT NULL, finished INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS assessments_lookup ON assessments (user_id, kind, slug, stop_id, created_at);
  CREATE TABLE IF NOT EXISTS projects (
    user_id TEXT NOT NULL, slug TEXT NOT NULL, slot TEXT NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (user_id, slug, slot)
  );
  -- From the tutor chat, since removed. Kept so a reset still clears old conversations.
  CREATE TABLE IF NOT EXISTS chats (
    user_id TEXT NOT NULL, thread TEXT NOT NULL, messages TEXT NOT NULL, PRIMARY KEY (user_id, thread)
  );
`)

type Param = string | number | null
export const get = <T>(sql: string, ...p: Param[]) => db.prepare(sql).get(...p) as T | undefined
export const all = <T>(sql: string, ...p: Param[]) => db.prepare(sql).all(...p) as T[]
export const run = (sql: string, ...p: Param[]) => void db.prepare(sql).run(...p)

export function readMaterial<T>(kind: string, key: string, level: string): T | null {
  const row = get<{ content: string }>('SELECT content FROM material WHERE kind=? AND key=? AND level=?', kind, key, level)
  return row ? (JSON.parse(row.content) as T) : null
}
export function saveMaterial(kind: string, key: string, level: string, content: unknown) {
  run('INSERT OR REPLACE INTO material VALUES (?,?,?,?,?)', kind, key, level, JSON.stringify(content), Date.now())
}
