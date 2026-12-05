import { join } from 'node:path';
import type { AgentSessionEvent } from '../events.js';
import { addShas, commitShasIn, commitSubjectsIn } from '../sessionCredit.js';
import { changedSince, listFiles, num, obj, plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

/** Text the Codex app injects as "user" messages: instructions, skills, environment, not something you typed. */
const INJECTED = /^\s*(# AGENTS\.md instructions|<environment_context>|<user_instructions>|<skill>|<permissions|<turn_aborted>|<subagent)/i;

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
      const subjects = new Set<string>();
      const shas = new Set<string>();
      const r = await read(file, (row) => {
        const ts = str(row.timestamp);
        if (ts) last = ts;
        const payload = obj(row.payload);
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
        } else if (payload?.type === 'user_message') {
          prompts++;
          first ??= str(payload.message);
        } else if (row.type === 'response_item' && payload?.type === 'message' && payload.role === 'user') {
          const text = userText(payload);
          if (text && !INJECTED.test(text)) {
            typed++;
            firstTyped ??= text;
            if (typed === 1 && /^\s*Automation:/.test(text)) automated = true;
          }
        } else if (row.type === 'turn_context' && payload) {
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
        firstMessage: first ?? firstTyped,
        ...(automated ? { topLevel: false } : {}),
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
