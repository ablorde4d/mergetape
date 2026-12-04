import { join } from 'node:path';
import type { AgentSessionEvent } from '../events.js';
import { changedSince, listFiles, num, obj, plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

/** Codex rollouts: ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl */
export const makeCodexConnector = (read: typeof readJsonl = readJsonl): Connector => ({
  id: 'codex',
  async collect(ctx) {
    const root = join(ctx.home, '.codex', 'sessions');
    const listed: string[] = [];
    // Folders are named by local date; read the neighbouring years too so sessions near midnight on 31 Dec aren't lost.
    for (const y of [ctx.year - 1, ctx.year, ctx.year + 1]) {
      listed.push(...(await listFiles(join(root, String(y)), (n) => n.startsWith('rollout-') && n.endsWith('.jsonl'))));
    }
    const { files } = await changedSince(listed, ctx.year);
    const year = String(ctx.year);
    const out: AgentSessionEvent[] = [];
    let skipped = 0;
    let unreadable = 0;
    for (const file of files) {
      let id: string | null = null;
      let start: string | null = null;
      let cwd: string | null = null;
      let model: string | null = null;
      let tokens: number | null = null;
      let last: string | null = null;
      let branch: string | null = null;
      let first: string | null = null;
      let prompts = 0;
      const r = await read(file, (row) => {
        const ts = str(row.timestamp);
        if (ts) last = ts;
        const payload = obj(row.payload);
        if (row.type === 'session_meta' && payload) {
          id = str(payload.id);
          start = str(payload.timestamp) ?? ts;
          cwd = str(payload.cwd);
          branch = str(obj(payload.git)?.branch);
        } else if (payload?.type === 'user_message') {
          prompts++;
          first ??= str(payload.message);
        } else if (row.type === 'turn_context' && payload) {
          model = str(payload.model) ?? model;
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
        project: cwd,
        prompts,
        firstMessage: first,
        gitBranch: branch,
      });
    }
    if (unreadable > 0) ctx.caveat(`Codex logs: ${plural(unreadable, 'file')} could not be read`);
    if (skipped > 0) ctx.caveat(`Codex logs: skipped ${plural(skipped, 'unreadable line')} (a session may still be running)`);
    return out.sort((x, y) => x.startedAt.localeCompare(y.startedAt));
  },
});

export const codexConnector = makeCodexConnector();
