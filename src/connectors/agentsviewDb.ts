import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { addShas, commitShasIn, commitSubjectsIn } from '../sessionCredit.js';
import { classifyUser, codexLaunchSignal } from './codex.js';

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
  /**
   * Codex sessions only: 'messages' when prompts, first message and top-level were recounted from the
   * stored messages, 'stored' when the archive had no readable messages and agentsview's counts stand.
   */
  prompt_source?: 'messages' | 'stored';
  /** agentsview's own relationship label ('subagent', …), when the archive has that column. */
  relationship_type?: string | null;
  /** How the session was started ('cli', 'sdk-cli', 'claude-desktop', …), when the archive has that column. */
  entrypoint?: string | null;
  /** Codex sessions recounted from messages: who started it by the Codex reader's rule (codexLaunchSignal), if it says. */
  codex_launch?: 'agent' | 'auto';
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
 * (`relationship_type`, read when the archive has that column), and not a one-prompt run started programmatically
 * (`entrypoint` 'sdk-cli', when the archive has that column: see isScriptedOneShot). Other one-prompt sessions are yours too, as in
 * every other reader. The others (subagents and automated sessions) come back too, marked, for the
 * "including subagents" figures. Deleted sessions never do.
 */
export const sessionsSql = (relationship: boolean, entrypoint = false) => `
  SELECT id, agent, started_at, ended_at, total_output_tokens, project,
    parent_session_id, is_automated, user_message_count, first_message, git_branch,${relationship ? ' relationship_type,' : ''}${entrypoint ? ' entrypoint,' : ''}
    CASE WHEN parent_session_id IS NULL
          AND COALESCE(is_automated, 0) = 0${relationship ? `
          AND COALESCE(relationship_type, '') <> 'subagent'` : ''}${entrypoint ? `
          AND NOT (COALESCE(entrypoint, '') = 'sdk-cli' AND COALESCE(user_message_count, 0) <= 1)` : ''} THEN 1 ELSE 0 END AS top_level
  FROM sessions
  WHERE started_at >= ? AND started_at < ?
    AND deleted_at IS NULL`;

/** The messages columns the Codex recount reads; without them Codex keeps agentsview's own counts. */
export const MESSAGE_COLUMNS = ['session_id', 'ordinal', 'role', 'content'] as const;

/** Longest typed text kept per message: enough for the first prompt's role classes. */
const TYPED_TEXT = 1000;
const LEADING = `ltrim(m.content, ' ' || char(9, 10, 11, 12, 13))`;

/**
 * Every user message of the year's Codex sessions, in order. Only text that starts with `<` or `#` (or
 * anything outside ASCII, where JavaScript's whitespace is wider than SQLite's) can be app-written, so
 * only that comes back whole; the rest is cut to what the first prompt's classification needs.
 * Driven from the year's sessions into agentsview's (session_id, …) indexes, never a scan of messages.
 * Tool results agentsview files under the user role (subagent notifications) are left out, as its own
 * count leaves them out, when the archive marks them (`source_subtype`).
 */
export const codexUserMessagesSql = (subtype: boolean) => `
  SELECT m.session_id AS session_id,
    CASE WHEN substr(${LEADING}, 1, 1) IN ('<', '#') OR unicode(${LEADING}) > 127
      THEN m.content ELSE substr(m.content, 1, ${TYPED_TEXT}) END AS content
  FROM sessions s CROSS JOIN messages m ON m.session_id = s.id
  WHERE lower(s.agent) = 'codex' AND s.started_at >= ? AND s.started_at < ? AND s.deleted_at IS NULL
    AND m.role = 'user' AND m.content <> ''${subtype ? `
    AND COALESCE(m.source_subtype, '') <> 'tool_result'` : ''}
  ORDER BY m.session_id, m.ordinal`;

type CodexCount = { rows: number; prompts: number; first: string | null; spawned: boolean };

/** Per Codex session: user messages, typed prompts, the first typed text, and whether another session handed it off. */
function countCodexPrompts(messages: { session_id: string; content: string }[]): Map<string, CodexCount> {
  const out = new Map<string, CodexCount>();
  for (const m of messages) {
    let c = out.get(m.session_id);
    if (!c) out.set(m.session_id, (c = { rows: 0, prompts: 0, first: null, spawned: false }));
    const kind = classifyUser(m.content);
    c.rows++;
    if (kind.kind === 'delegated') c.spawned = true;
    if (kind.kind !== 'typed') continue;
    c.prompts++;
    c.first ??= kind.text;
  }
  return out;
}

type Db = InstanceType<SqliteModule['DatabaseSync']>;

/**
 * agentsview counts every user-role message, including the ones the Codex app writes itself (heartbeats,
 * delegation handoffs, injected instructions). Recount Codex sessions with the Codex reader's rule, in
 * place: prompts are typed messages, the first message is the first typed one, and a session handed off
 * by another one, or with only app-written messages, is not one you started.
 */
function recountCodex(db: Db, rows: AgentsviewDbRow[], year: number): void {
  const codex = rows.filter((r) => r.agent.toLowerCase() === 'codex');
  if (codex.length === 0) return;
  let counts: Map<string, CodexCount> | null = null;
  try {
    const cols = new Set((db.prepare('PRAGMA table_info(messages)').all() as { name: string }[]).map((c) => c.name));
    if (MESSAGE_COLUMNS.every((c) => cols.has(c))) {
      counts = countCodexPrompts(db.prepare(codexUserMessagesSql(cols.has('source_subtype'))).all(`${year}-01-01`, `${year + 1}-01-01`) as { session_id: string; content: string }[]);
    }
  } catch {
    counts = null;
  }
  for (const r of codex) {
    if (!counts) {
      r.prompt_source = 'stored';
      continue;
    }
    const c = counts.get(r.id) ?? { rows: 0, prompts: 0, first: null, spawned: false };
    r.prompt_source = 'messages';
    r.user_message_count = c.prompts;
    r.first_message = c.first;
    if (c.spawned || (c.rows > 0 && c.prompts === 0)) r.top_level = 0;
    const launch = codexLaunchSignal({ delegated: c.spawned, firstPrompt: c.first, userRows: c.rows, typed: c.prompts });
    if (launch) r.codex_launch = launch;
  }
}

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
    const rows = db.prepare(sessionsSql(cols.has('relationship_type'), cols.has('entrypoint'))).all(`${year}-01-01`, `${year + 1}-01-01`) as AgentsviewDbRow[];
    recountCodex(db, rows, year);
    return rows;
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
