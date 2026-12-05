import { readFile } from 'node:fs/promises';
import { basename, dirname, join, sep } from 'node:path';
import type { AgentSessionEvent } from '../events.js';
import { launchField, launchOf } from '../launch.js';
import { commitSubjectsIn } from '../sessionCredit.js';
import { changedSince, listFiles, num, obj, plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

/**
 * Gemini CLI chat sessions: ~/.gemini/tmp/<project>/chats/session-<time>-<id>.jsonl, subagents in
 * chats/<parent session id>/<id>.jsonl, and older single-object session-*.json files.
 * Line 1 is the session's metadata; later lines are messages or `$set`/`$patch`/`$rewindTo` updates.
 * Format per gemini-cli's chatRecordingTypes.ts (2026); not yet checked against a heavy user's files.
 */
type Session = {
  id: string | null;
  start: string | null;
  last: string | null;
  kind: string | null;
  model: string | null;
  /** Per model: message ids (rows can be rewritten by $patch) and the first timestamp. */
  models: Map<string, { ids: Set<string>; first: string | null }>;
  prompts: Set<string>;
  output: Map<string, number>;
  subjects: Set<string>;
  first: string | null;
  directory: string | null;
};

const textOf = (content: unknown): string | null => {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((p) => str(obj(p)?.text) ?? '').join('') || null;
  return str(obj(content)?.text);
};

function absorb(s: Session, row: Record<string, unknown>) {
  const set = obj(row.$set);
  const meta = set ?? row;
  if (str(meta.sessionId)) s.id ??= str(meta.sessionId);
  s.start ??= str(meta.startTime);
  s.kind = str(meta.kind) ?? s.kind;
  const lastUpdated = str(meta.lastUpdated);
  if (lastUpdated && (!s.last || lastUpdated > s.last)) s.last = lastUpdated;
  const dirs = meta.directories;
  if (Array.isArray(dirs) && typeof dirs[0] === 'string') s.directory ??= dirs[0];

  const messages = Array.isArray(row.messages) ? row.messages : row.type !== undefined ? [row] : [];
  const patch = obj(row.$patch);
  for (const m of [...messages, ...(patch ? [patch] : [])]) {
    const msg = obj(m);
    if (!msg) continue;
    const ts = str(msg.timestamp);
    if (ts && (!s.last || ts > s.last)) s.last = ts;
    const id = str(msg.id) ?? `${s.prompts.size}:${ts}`;
    if (msg.type === 'user') {
      s.prompts.add(id);
      s.first ??= textOf(msg.content);
    }
    if (msg.type === 'gemini') {
      s.model = str(msg.model) ?? s.model;
      const model = str(msg.model);
      if (model) {
        const m = s.models.get(model) ?? s.models.set(model, { ids: new Set(), first: null }).get(model)!;
        m.ids.add(id);
        if (ts && (!m.first || ts < m.first)) m.first = ts;
      }
      const out = num(obj(msg.tokens)?.output);
      if (out !== null) s.output.set(id, out);
    }
    if (Array.isArray(msg.toolCalls)) {
      for (const call of msg.toolCalls) {
        const args = JSON.stringify(obj(call)?.args ?? {});
        if (args.includes('commit')) for (const k of commitSubjectsIn(args)) s.subjects.add(k);
      }
    }
  }
}

export const makeGeminiConnector = (read: typeof readJsonl = readJsonl): Connector => ({
  id: 'gemini',
  async collect(ctx) {
    const root = join(ctx.home, '.gemini', 'tmp');
    const listed = (await listFiles(root, (n) => n.endsWith('.jsonl') || (n.startsWith('session-') && n.endsWith('.json'))))
      .filter((f) => f.split(sep).includes('chats'));
    const { files } = await changedSince(listed, ctx.year);
    const out: AgentSessionEvent[] = [];
    let unreadable = 0;
    for (const file of files) {
      const s: Session = {
        id: null, start: null, last: null, kind: null, model: null, models: new Map(), prompts: new Set(), output: new Map(), subjects: new Set(), first: null, directory: null,
      };
      try {
        if (file.endsWith('.json')) absorb(s, JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>);
        else await read(file, (row) => absorb(s, row));
      } catch {
        unreadable++;
        continue;
      }
      const startedAt = s.start ?? s.last;
      if (!s.id || !startedAt || startedAt.slice(0, 4) !== String(ctx.year)) continue;
      const chats = file.slice(0, file.lastIndexOf(`${sep}chats${sep}`));
      const subagent = s.kind === 'subagent' || basename(dirname(file)) !== 'chats';
      out.push({
        kind: 'agent_session', source: 'gemini', agent: 'Gemini', sessionId: s.id, startedAt, endedAt: s.last,
        outputTokens: s.output.size ? [...s.output.values()].reduce((a, b) => a + b, 0) : null,
        model: s.model,
        ...(s.models.size
          ? { modelUses: [...s.models].map(([model, m]) => ({ model, first: m.first ?? startedAt, uses: m.ids.size })) }
          : {}),
        project: s.directory ?? basename(chats), topLevel: !subagent, prompts: s.prompts.size, firstMessage: s.first,
        ...launchField(launchOf(undefined, !subagent, s.first)),
        ...(s.subjects.size ? { commitSubjects: [...s.subjects] } : {}),
      });
    }
    if (unreadable > 0) ctx.caveat(`Gemini CLI logs: ${plural(unreadable, 'file')} could not be read`);
    return out.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  },
});

export const geminiConnector = makeGeminiConnector();
