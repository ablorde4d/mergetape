import { join } from 'node:path';
import type { AgentSessionEvent } from '../events.js';
import { launchField, launchOf } from '../launch.js';
import { addShas, commitShasIn, commitSubjectsIn } from '../sessionCredit.js';
import { changedSince, listFiles, num, obj, plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

/** Text the Codex app injects as "user" messages: instructions, skills, environment, not something you typed. */
const INJECTED = /^\s*(# AGENTS\.md instructions|<environment_context>|<user_instructions>|<skill>|<permissions|<turn_aborted>|<subagent)/i;

const OPEN_TAG = /<([A-Za-z_][\w.-]*)\b[^>]*>/y;

/**
 * The tag names of a message made only of `<tag ...>…</tag>` blocks (whitespace aside), as the Codex
 * app writes them (`<heartbeat>`, `<codex_delegation>`, `<recommended_plugins>`…); null for anything else.
 * A plain scan, not one big regex, so long pasted markup can't make it backtrack.
 */
function tagBlocks(text: string): { names: string[]; inner: string[] } | null {
  const names: string[] = [];
  const inner: string[] = [];
  let pos = 0;
  for (;;) {
    while (pos < text.length && /\s/.test(text[pos]!)) pos++;
    if (pos >= text.length) break;
    OPEN_TAG.lastIndex = pos;
    const open = OPEN_TAG.exec(text);
    if (!open) return null;
    const close = text.indexOf(`</${open[1]}>`, OPEN_TAG.lastIndex);
    if (close < 0) return null;
    names.push(open[1]!.toLowerCase());
    inner.push(text.slice(OPEN_TAG.lastIndex, close));
    pos = close + open[1]!.length + 3;
  }
  return names.length ? { names, inner } : null;
}

/** What a Codex session records about who started it; the log reader and the agentsview recount fill what they can. */
export type CodexLaunchSignals = {
  /** A `<codex_delegation>` handoff from another session. */
  delegated: boolean;
  parentThread?: boolean;
  /** The session meta's `source` is an object: the Codex app's subagents (and its reviewer). */
  objectSource?: boolean;
  /** `source === 'exec'`: a scripted `codex exec` run. */
  exec?: boolean;
  /** The first prompt typed in the session, if any. */
  firstPrompt: string | null;
  /** User-role messages, and how many of them were typed. */
  userRows: number;
  typed: number;
};

/**
 * Who started a Codex session, the same way for both readers: another agent (a handoff, a parent thread
 * or a subagent source) before anything else, then nobody (a first prompt starting `Automation:`, a
 * `codex exec` run with no parent, or only app-written messages such as heartbeats); undefined otherwise.
 */
export function codexLaunchSignal(s: CodexLaunchSignals): 'agent' | 'auto' | undefined {
  if (s.delegated || s.parentThread || s.objectSource) return 'agent';
  if ((s.firstPrompt !== null && /^\s*Automation:/.test(s.firstPrompt)) || s.exec || (s.userRows > 0 && s.typed === 0)) return 'auto';
  return undefined;
}

export type CodexUserMessage = { kind: 'typed'; text: string } | { kind: 'injected' } | { kind: 'delegated' };

/**
 * What a Codex user-role message is: a prompt you typed (or spoke: a voice-mode `<realtime_delegation>`
 * hands your words over), a handoff from another session that spawned this one, or text the app injected.
 * Shared with the agentsview reader, which sees the same messages in its archive.
 */
export function classifyUser(text: string): CodexUserMessage {
  if (INJECTED.test(text)) return { kind: 'injected' };
  const blocks = tagBlocks(text);
  if (!blocks) return { kind: 'typed', text };
  const voice = blocks.names.indexOf('realtime_delegation');
  if (voice >= 0) return { kind: 'typed', text: blocks.inner[voice]!.trim() || text };
  return blocks.names.includes('codex_delegation') ? { kind: 'delegated' } : { kind: 'injected' };
}

const userText = (payload: Record<string, unknown>): string | null => {
  const content = payload.content;
  if (!Array.isArray(content)) return null;
  return content.map((c) => str(obj(c)?.text) ?? '').join('') || null;
};

/** A tool output's text: a string, or a list of text parts (custom tool calls). */
const outputText = (v: unknown): string =>
  typeof v === 'string' ? v : Array.isArray(v) ? v.map((p) => (typeof p === 'string' ? p : str(obj(p)?.text) ?? '')).join('\n') : '';

const isRollout = (n: string) => n.startsWith('rollout-') && (n.endsWith('.jsonl') || n.endsWith('.jsonl.zst'));

/**
 * The rollout files that can hold a session from the year, plain or zstd-compressed (`readJsonl`
 * decompresses them): ~/.codex/sessions/YYYY/MM/DD/, or every rollout under `dirs`.
 */
export async function listCodexRollouts(home: string, year: number, dirs: string[] | null = null): Promise<string[]> {
  const listed: string[] = [];
  if (dirs) {
    for (const d of dirs) listed.push(...(await listFiles(d, isRollout)));
  } else {
    const root = join(home, '.codex', 'sessions');
    // Folders are named by local date; read the neighbouring years too so sessions near midnight on 31 Dec aren't lost.
    for (const y of [year - 1, year, year + 1]) listed.push(...(await listFiles(join(root, String(y)), isRollout)));
  }
  return (await changedSince(listed, year)).files;
}

/**
 * Codex rollouts: ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl, or, with `dirs`, every rollout under
 * those folders (logs copied from another machine, e.g. the Codex app on a laptop).
 */
export const makeCodexConnector = (read: typeof readJsonl = readJsonl, dirs: string[] | null = null): Connector => ({
  id: dirs ? 'codex-logs' : 'codex',
  async collect(ctx) {
    const files = await listCodexRollouts(ctx.home, ctx.year, dirs);
    const year = String(ctx.year);
    const nextYear = String(ctx.year + 1);
    const out: AgentSessionEvent[] = [];
    let skipped = 0;
    let unreadable = 0;
    for (const file of files) {
      let id: string | null = null;
      let start: string | null = null;
      let cwd: string | null = null;
      let model: string | null = null;
      const models = new Map<string, { uses: number; first: string }>();
      let tokens: number | null = null;
      let last: string | null = null;
      let branch: string | null = null;
      let first: string | null = null;
      let prompts = 0;
      let typed = 0;
      let firstTyped: string | null = null;
      let automated = false;
      let spawned = false;
      let userRows = 0;
      const meta = { parentThread: false, objectSource: false, exec: false };
      const subjects = new Set<string>();
      const shas = new Set<string>();
      const r = await read(file, (row) => {
        const ts = str(row.timestamp);
        if (ts) last = ts;
        const payload = obj(row.payload);
        // A session still open at New Year: what happens after midnight belongs to the next year.
        const later = ts !== null && ts >= nextYear;
        if (row.type === 'session_meta' && payload) {
          // A subagent's log repeats its parent's session meta after its own: the first one is this session.
          const firstMeta = id === null;
          id ??= str(payload.id);
          if (firstMeta) {
            start = str(payload.timestamp) ?? ts;
            cwd = str(payload.cwd);
            branch = str(obj(payload.git)?.branch);
          }
          // The Codex app marks its subagents, and its "guardian" reviewer, with an object source; `codex exec` runs are scripted.
          const source = payload.source;
          if ((source && typeof source === 'object') || source === 'exec' || str(payload.parent_thread_id)) automated = true;
          if (source && typeof source === 'object') meta.objectSource = true;
          if (source === 'exec') meta.exec = true;
          if (str(payload.parent_thread_id)) meta.parentThread = true;
        } else if (payload?.type === 'user_message' || (row.type === 'response_item' && payload?.type === 'message' && payload.role === 'user')) {
          // The same prompt can be logged twice, as an event and as a message: each is counted on its own and the larger count kept.
          const event = payload.type === 'user_message';
          const text = event ? str(payload.message) : userText(payload);
          if (!text || later) return;
          const m = classifyUser(text);
          userRows++;
          if (m.kind === 'delegated') spawned = true;
          if (m.kind !== 'typed') return;
          const n = event ? ++prompts : ++typed;
          if (event) first ??= m.text;
          else firstTyped ??= m.text;
          if (n === 1 && /^\s*Automation:/.test(m.text)) automated = true;
        } else if (row.type === 'turn_context' && payload && !later) {
          model = str(payload.model) ?? model;
          const m = str(payload.model);
          if (m && ts) {
            const seen = models.get(m);
            if (!seen) models.set(m, { uses: 1, first: ts });
            else seen.uses++;
          }
        } else if (payload?.type === 'item_completed' && obj(payload.item)?.type === 'CommandExecution') {
          // The app's (and newer CLI's) record of a finished command, with everything it printed.
          addShas(shas, commitShasIn(str(obj(payload.item)?.aggregated_output) ?? ''));
        } else if (payload?.type === 'function_call_output' || payload?.type === 'custom_tool_call_output') {
          addShas(shas, commitShasIn(outputText(payload.output)));
        } else if (/call$/.test(str(payload?.type) ?? '')) {
          const call = JSON.stringify(payload);
          if (call.includes('commit')) for (const k of commitSubjectsIn(call)) subjects.add(k);
        } else if (payload?.type === 'token_count') {
          const total = obj(obj(payload.info)?.total_token_usage);
          tokens = num(total?.output_tokens) ?? tokens;
        }
      }).catch(() => {
        unreadable++;
        return null;
      });
      if (!r) continue;
      skipped += r.skipped;
      const startedAt = start as string | null;
      if (!id || !startedAt || startedAt.slice(0, 4) !== year) continue;
      // Spawned by another session, or only app-written messages (an automation's heartbeats): not a session you started.
      if (spawned || (userRows > 0 && prompts + typed === 0)) automated = true;
      const firstMessage = first ?? firstTyped;
      const signal = codexLaunchSignal({ ...meta, delegated: spawned, firstPrompt: firstMessage, userRows, typed: prompts + typed });
      out.push({
        kind: 'agent_session',
        source: 'codex',
        agent: 'Codex',
        sessionId: id,
        startedAt,
        endedAt: last,
        outputTokens: tokens,
        model,
        ...(models.size ? { modelUses: [...models].map(([m, u]) => ({ model: m, first: u.first, uses: u.uses })) } : {}),
        project: cwd,
        prompts: prompts || typed,
        firstMessage,
        ...(automated ? { topLevel: false } : {}),
        ...launchField(launchOf(signal, !automated, firstMessage)),
        gitBranch: branch,
        ...(subjects.size ? { commitSubjects: [...subjects] } : {}),
        ...(shas.size ? { commitShas: [...shas] } : {}),
      });
    }
    if (unreadable > 0) ctx.caveat(`Codex logs: ${plural(unreadable, 'file')} could not be read`);
    if (skipped > 0) ctx.caveat(`Codex logs: skipped ${plural(skipped, 'unreadable line')} (a session may still be running)`);
    return out.sort((x, y) => x.startedAt.localeCompare(y.startedAt));
  },
});

export const codexConnector = makeCodexConnector();
