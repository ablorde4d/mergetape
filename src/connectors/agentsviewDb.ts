import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { subjectKey } from '../sessionCredit.js';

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
 * Top-level sessions match what `agentsview export sessions` returns by default: no parent, not
 * automated, and more than one prompt from you (agentsview calls single-prompt sessions "one-shot"
 * and leaves them out). The others (subagents, automated and one-shot sessions) come back too,
 * marked, for the "including subagents" figures. Deleted sessions never do.
 */
export const SESSIONS_SQL = `
  SELECT id, agent, started_at, ended_at, total_output_tokens, project,
    parent_session_id, is_automated, user_message_count, first_message, git_branch,
    CASE WHEN parent_session_id IS NULL
          AND COALESCE(is_automated, 0) = 0
          AND COALESCE(user_message_count, 0) > 1 THEN 1 ELSE 0 END AS top_level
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
    return db.prepare(SESSIONS_SQL).all(`${year}-01-01`, `${year + 1}-01-01`) as AgentsviewDbRow[];
  } catch {
    return null;
  } finally {
    db.close();
  }
};

export type CommitMessageReader = (home: string, sessionIds: string[]) => Promise<Map<string, Set<string>> | null>;

/** Undoes the one or two layers of string escaping that tool inputs are stored under. */
function unescape(s: string): string {
  return s.replace(/\\\\/g, '\\').replace(/\\"/g, '"').replace(/\\n/g, '\n');
}

const COMMIT_MESSAGE = /commit\b[^\n]*?(?:-m|--message)[= ]\s*(?:"\$\(cat <<'?EOF'?\n)?["']?([^\n"']{6,200})/g;

/** The `git commit -m` subjects each session ran, as subject keys. Reads only the sessions asked about. */
export function commitSubjectsIn(inputJson: string): string[] {
  return [...unescape(unescape(inputJson)).matchAll(COMMIT_MESSAGE)].map((m) => subjectKey(m[1]!)).filter((k) => k.length >= 6);
}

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
