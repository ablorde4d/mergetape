import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { addShas, commitShasIn, commitSubjectsIn } from '../sessionCredit.js';

/** One session row as read from agentsview's archive. */
export type AgentsviewDbRow = {
  id: string;
  agent: string;
  started_at: string;
  ended_at: string | null;
  total_output_tokens: number | null;
  project: string | null;
  parent_session_id: string | null;
  is_automated: number | null;
  user_message_count: number | null;
  first_message: string | null;
  git_branch: string | null;
  /** 1 for the sessions `agentsview export sessions` returns by default, 0 for the rest. */
  top_level: 0 | 1;
};

/** Reads a year of sessions; null means "can't read the archive directly, use the export command". */
export type AgentsviewDbReader = (home: string, year: number) => Promise<AgentsviewDbRow[] | null>;

/**
 * The columns this reader depends on. agentsview's storage is internal to it and can change between
 * versions, so the reader checks for every one of them first and falls back to the slow but stable
 * `agentsview export` command when any is missing.
 */
export const REQUIRED_COLUMNS = [
  'id',
  'agent',
  'started_at',
  'ended_at',
  'total_output_tokens',
  'project',
  'parent_session_id',
  'is_automated',
  'user_message_count',
  'deleted_at',
  'first_message',
  'git_branch',
] as const;

/**
 * Top-level sessions are your own: no parent, not automated, and not one agentsview marks as a subagent
 * (`relationship_type`, read when the archive has that column). One-prompt sessions are yours too, as in
 * every other reader. The others (subagents and automated sessions) come back too, marked, for the
 * "including subagents" figures. Deleted sessions never do.
 */
export const sessionsSql = (relationship: boolean) => `
  SELECT id, agent, started_at, ended_at, total_output_tokens, project,
    parent_session_id, is_automated, user_message_count, first_message, git_branch,
    CASE WHEN parent_session_id IS NULL
          AND COALESCE(is_automated, 0) = 0${relationship ? `
          AND COALESCE(relationship_type, '') <> 'subagent'` : ''} THEN 1 ELSE 0 END AS top_level
  FROM sessions
  WHERE started_at >= ? AND started_at < ?
    AND deleted_at IS NULL`;

type SqliteModule = {
  DatabaseSync: new (path: string, opts?: { readOnly?: boolean }) => {
    prepare(sql: string): { all(...params: unknown[]): unknown[] };
    close(): void;
  };
};

/** node:sqlite exists from Node 22.5; on older Node it doesn't, and some versions warn on import. */
export async function loadSqlite(): Promise<SqliteModule | null> {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const text = typeof warning === 'string' ? warning : warning.message;
    if (/sqlite/i.test(text)) return;
    (emit as (...a: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    return (await import('node:sqlite' as string)) as SqliteModule;
  } catch {
    return null;
  } finally {
    process.emitWarning = emit;
  }
}

export const readAgentsviewDb: AgentsviewDbReader = async (home, year) => {
  const path = join(home, '.agentsview', 'sessions.db');
  if (!existsSync(path)) return null;
  const sqlite = await loadSqlite();
  if (!sqlite) return null;
  let db;
  try {
    db = new sqlite.DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
  try {
    const cols = new Set(
      (db.prepare('PRAGMA table_info(sessions)').all() as { name: string }[]).map((c) => c.name),
    );
    if (!REQUIRED_COLUMNS.every((c) => cols.has(c))) return null;
    return db.prepare(sessionsSql(cols.has('relationship_type'))).all(`${year}-01-01`, `${year + 1}-01-01`) as AgentsviewDbRow[];
  } catch {
    return null;
  } finally {
    db.close();
  }
};

export type CommitMessageReader = (home: string, sessionIds: string[]) => Promise<Map<string, Set<string>> | null>;

export const readCommitMessages: CommitMessageReader = async (home, sessionIds) => {
  const path = join(home, '.agentsview', 'sessions.db');
  if (sessionIds.length === 0 || !existsSync(path)) return null;
  const sqlite = await loadSqlite();
  if (!sqlite) return null;
  let db;
  try {
    db = new sqlite.DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
  try {
    const out = new Map<string, Set<string>>();
    for (let i = 0; i < sessionIds.length; i += 500) {
      const chunk = sessionIds.slice(i, i + 500);
      const rows = db
        .prepare(`SELECT session_id, input_json FROM tool_calls WHERE session_id IN (${chunk.map(() => '?').join(',')}) AND input_json LIKE '%commit%'`)
        .all(...chunk) as { session_id: string; input_json: string | null }[];
      for (const r of rows) {
        for (const k of commitSubjectsIn(r.input_json ?? '')) (out.get(r.session_id) ?? out.set(r.session_id, new Set()).get(r.session_id)!).add(k);
      }
    }
    return out;
  } catch {
    return null;
  } finally {
    db.close();
  }
};

/** Reads, per session, the short commit IDs git printed in its tool results; null when it can't. */
export type CommitShaReader = (home: string, sessionIds: string[]) => Promise<Map<string, Set<string>> | null>;

/**
 * One grouped read of the commit lines in the given sessions' tool results. Only results of tool calls
 * that mention a commit are scanned; a version of agentsview without stored results fails the query and
 * reads as null.
 */
export const readCommitShas: CommitShaReader = async (home, sessionIds) => {
  const path = join(home, '.agentsview', 'sessions.db');
  if (sessionIds.length === 0 || !existsSync(path)) return null;
  const sqlite = await loadSqlite();
  if (!sqlite) return null;
  let db;
  try {
    db = new sqlite.DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
  try {
    const out = new Map<string, Set<string>>();
    for (let i = 0; i < sessionIds.length; i += 500) {
      const chunk = sessionIds.slice(i, i + 500);
      const rows = db
        .prepare(
          `SELECT session_id, result_content FROM tool_calls WHERE session_id IN (${chunk.map(() => '?').join(',')}) AND input_json LIKE '%commit%' AND result_content LIKE '%]%'`,
        )
        .all(...chunk) as { session_id: string; result_content: string | null }[];
      for (const r of rows) {
        const found = commitShasIn(r.result_content ?? '');
        if (found.length) addShas(out.get(r.session_id) ?? out.set(r.session_id, new Set()).get(r.session_id)!, found);
      }
    }
    return out;
  } catch {
    return null;
  } finally {
    db.close();
  }
};

/**
 * Each model's first message of the year and how many messages it wrote, straight from the
 * messages table. One grouped scan with no join (a join to sessions takes minutes on a large
 * archive), so messages of sessions deleted in agentsview still count here.
 */
export const MODEL_USES_SQL = `
  SELECT model, MIN(timestamp) AS first, COUNT(*) AS uses
  FROM messages
  WHERE model IS NOT NULL AND model <> '' AND timestamp >= ? AND timestamp < ?
  GROUP BY model`;

export type ModelUse = { model: string; first: string; uses: number };
/** Reads a year of per-model message counts; null when the archive can't be read directly. */
export type ModelUsesReader = (home: string, year: number) => Promise<ModelUse[] | null>;

export const readModelUses: ModelUsesReader = async (home, year) => {
  const path = join(home, '.agentsview', 'sessions.db');
  if (!existsSync(path)) return null;
  const sqlite = await loadSqlite();
  if (!sqlite) return null;
  let db;
  try {
    db = new sqlite.DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
  try {
    const cols = new Set((db.prepare('PRAGMA table_info(messages)').all() as { name: string }[]).map((c) => c.name));
    if (!['model', 'timestamp'].every((c) => cols.has(c))) return null;
    return db.prepare(MODEL_USES_SQL).all(`${year}-01-01`, `${year + 1}-01-01`) as ModelUse[];
  } catch {
    return null;
  } finally {
    db.close();
  }
};

/** Reads, per session, each model's first message and message count; null when it can't. */
export type SessionModelUsesReader = (home: string, sessionIds: string[]) => Promise<Map<string, ModelUse[]> | null>;

/**
 * Each given session's models, from the messages table, for `mergetape export`: the archive's sessions
 * carry no model of their own, and the export file must still say which models debuted when.
 */
export const readSessionModelUses: SessionModelUsesReader = async (home, sessionIds) => {
  const path = join(home, '.agentsview', 'sessions.db');
  if (sessionIds.length === 0 || !existsSync(path)) return null;
  const sqlite = await loadSqlite();
  if (!sqlite) return null;
  let db;
  try {
    db = new sqlite.DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
  try {
    const out = new Map<string, ModelUse[]>();
    for (let i = 0; i < sessionIds.length; i += 500) {
      const chunk = sessionIds.slice(i, i + 500);
      const rows = db
        .prepare(
          `SELECT session_id, model, MIN(timestamp) AS first, COUNT(*) AS uses FROM messages WHERE session_id IN (${chunk.map(() => '?').join(',')}) AND model IS NOT NULL AND model <> '' GROUP BY session_id, model`,
        )
        .all(...chunk) as { session_id: string; model: string; first: string; uses: number }[];
      for (const r of rows) (out.get(r.session_id) ?? out.set(r.session_id, []).get(r.session_id)!).push({ model: r.model, first: r.first, uses: r.uses });
    }
    return out;
  } catch {
    return null;
  } finally {
    db.close();
  }
};
