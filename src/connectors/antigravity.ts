import { existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { AgentSessionEvent } from '../events.js';
import { launchField, launchOf } from '../launch.js';
import { loadSqlite } from './agentsviewDb.js';
import { plural } from './jsonl.js';
import type { Connector, ConnectorContext } from './types.js';

/**
 * Antigravity (Google's agent; Gemini models) keeps an index of its conversations in a
 * conversation_summaries.db next to a brain/<conversation id>/ folder per conversation.
 * The standalone CLI and app keep theirs under ~/.gemini; apps that host Antigravity (T3 Code)
 * give it a data folder of its own.
 */
export async function antigravityDbPaths(home: string): Promise<string[]> {
  const out = [join(home, '.gemini', 'antigravity-cli'), join(home, '.gemini', 'antigravity')].map((d) => join(d, 'conversation_summaries.db'));
  const hosted = join(home, '.t3', 'userdata', 'providers', 'antigravity');
  for (const d of await readdir(hosted).catch(() => [] as string[])) out.push(join(hosted, d, 'antigravity-acp', 'conversation_summaries.db'));
  return out.filter((p) => existsSync(p));
}

type Row = {
  id: string; steps: number | null; modified: string | null; workspaces: string | null; parent: string | null;
  title?: string | null; preview?: string | null;
};

/**
 * The conversation's title and preview, where the index has them, stand in for its first prompt:
 * Antigravity's transcripts are binary. Like every first prompt, the text stays in the stats module.
 */
const sqlFor = (cols: Set<string>) => `SELECT conversation_id AS id, step_count AS steps, last_modified_time AS modified,
  workspace_uris AS workspaces, parent_conversation_id AS parent${cols.has('title') ? ', title' : ''}${cols.has('preview') ? ', preview' : ''}
  FROM conversation_summaries`;

/** Title and preview as one text; undefined (unknown) when the index has neither. */
function firstPromptOf(r: Row): string | undefined {
  const text = [r.title, r.preview].map((t) => (typeof t === 'string' ? t.trim() : '')).filter(Boolean).join(' ');
  return text || undefined;
}

/** "2026-12-04 05:06:13.408901483+00:00" → ISO, or null for Go's zero time and anything unparseable. */
function isoOf(t: string | null): string | null {
  if (!t || t.startsWith('0001-')) return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.exec(t.trim());
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}${(m[3] ?? '').slice(0, 4)}${m[4] ?? 'Z'}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A conversation starts when Antigravity creates its brain folder. */
async function startOf(brain: string): Promise<string | null> {
  const s = await stat(brain).catch(() => null);
  if (!s) return null;
  const t = s.birthtimeMs > 0 ? s.birthtimeMs : s.mtimeMs;
  return new Date(t).toISOString();
}

export const makeAntigravityConnector = (paths: (ctx: ConnectorContext) => Promise<string[]> = (ctx) => antigravityDbPaths(ctx.home)): Connector => ({
  id: 'antigravity',
  async collect(ctx) {
    const sqlite = await loadSqlite();
    const files = await paths(ctx);
    if (!sqlite || files.length === 0) return [];
    const out: AgentSessionEvent[] = [];
    let unreadable = 0;
    for (const file of files) {
      let rows: Row[];
      try {
        const db = new sqlite.DatabaseSync(file, { readOnly: true });
        try {
          const cols = new Set((db.prepare('PRAGMA table_info(conversation_summaries)').all() as { name: string }[]).map((c) => c.name));
          rows = db.prepare(sqlFor(cols)).all() as Row[];
        } finally {
          db.close();
        }
      } catch {
        unreadable++;
        continue;
      }
      for (const r of rows) {
        const endedAt = isoOf(r.modified);
        if (!r.id || !r.steps || !endedAt) continue;
        const startedAt = (await startOf(join(dirname(file), 'brain', r.id))) ?? endedAt;
        if (startedAt.slice(0, 4) !== String(ctx.year)) continue;
        let project: string | null = null;
        try {
          project = (JSON.parse(r.workspaces ?? '[]') as string[])[0]?.replace(/^file:\/\//, '') ?? null;
        } catch {
          project = null;
        }
        const first = firstPromptOf(r);
        out.push({
          kind: 'agent_session', source: 'antigravity', agent: 'Antigravity', sessionId: r.id,
          startedAt: startedAt <= endedAt ? startedAt : endedAt, endedAt, outputTokens: null, model: null, project,
          topLevel: !r.parent,
          ...(first === undefined ? {} : { firstMessage: first }),
          ...launchField(launchOf(undefined, !r.parent, first)),
        });
      }
    }
    if (unreadable > 0) ctx.caveat(`Antigravity: ${plural(unreadable, 'conversation index')} could not be read`);
    return out.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  },
});

export const antigravityConnector = makeAntigravityConnector();
