import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { REQUIRED_COLUMNS } from '../../src/connectors/agentsviewDb.js';

/** A session with its user-role messages, in order (assistant messages are added between them). */
/** A user entry `{ toolResult }` is a tool result agentsview files under the user role (`source_subtype` 'tool_result'). */
export type Fixture = { id: string; agent?: string; started_at?: string; parent_session_id?: string | null; user_message_count?: number; first_message?: string; users: (string | { toolResult: string })[] };

export const AGENTS_MD = '# AGENTS.md instructions for /w\n\nUse pnpm.';
export const HEARTBEAT = '<heartbeat>tick</heartbeat>';
export const DELEGATION = '<codex_delegation>\nRefactor the parser\n</codex_delegation>';
export const PLUGINS = '<recommended_plugins>\n  <plugin name="lint" />\n</recommended_plugins>';
export const VOICE = '<realtime_delegation>Rename the button to Save</realtime_delegation>';

/** An agentsview archive with agentsview's own messages schema and indexes; `messages: false` leaves the table out. */
export function archive(sessions: Fixture[], { messages = true, home = mkdtempSync(join(tmpdir(), 'mergetape-av-codex-')) }: { messages?: boolean; home?: string } = {}): string {
  mkdirSync(join(home, '.agentsview'), { recursive: true });
  const db = new DatabaseSync(join(home, '.agentsview', 'sessions.db'));
  db.exec(`CREATE TABLE sessions (${REQUIRED_COLUMNS.map((c) => `${c} ${c.endsWith('_count') || c.startsWith('total') || c === 'is_automated' ? 'INTEGER' : 'TEXT'}`).join(', ')})`);
  if (messages) {
    db.exec(`CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, ordinal INTEGER NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, source_subtype TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', timestamp TEXT);
      CREATE INDEX idx_messages_session_ordinal ON messages(session_id, ordinal);
      CREATE INDEX idx_messages_session_role ON messages(session_id, role);`);
  }
  const insert = db.prepare(`INSERT INTO sessions (${REQUIRED_COLUMNS.join(', ')}) VALUES (${REQUIRED_COLUMNS.map(() => '?').join(', ')})`);
  const message = messages ? db.prepare('INSERT INTO messages (session_id, ordinal, role, content, source_subtype) VALUES (?, ?, ?, ?, ?)') : null;
  for (const s of sessions) {
    const full: Record<string, unknown> = {
      agent: 'codex', started_at: '2026-08-01T10:00:00Z', ended_at: '2026-08-01T11:00:00Z', total_output_tokens: 10, project: '/w',
      parent_session_id: null, is_automated: 0, user_message_count: s.users.length, deleted_at: null,
      first_message: s.users.find((u) => typeof u === 'string') ?? null, git_branch: 'main', ...s,
    };
    insert.run(...REQUIRED_COLUMNS.map((c) => (full[c] ?? null) as string | number | null));
    let ordinal = 0;
    for (const u of s.users) {
      message?.run(s.id, ordinal++, 'user', typeof u === 'string' ? u : u.toolResult, typeof u === 'string' ? '' : 'tool_result');
      message?.run(s.id, ordinal++, 'assistant', 'Done: <b>ok</b>', '');
    }
  }
  db.close();
  return home;
}
