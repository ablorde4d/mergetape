import { basename, join } from 'node:path';
import type { AgentSessionEvent } from '../events.js';
import { changedSince, listFiles, num, obj, plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

type Acc = { start: string; end: string; tokens: number; sawTokens: boolean; models: Map<string, number>; cwd: string | null };

/** Claude Code transcripts: ~/.claude/projects/<project>/<sessionId>.jsonl */
export const makeClaudeCodeConnector = (read: typeof readJsonl = readJsonl): Connector => ({
  id: 'claude-code',
  async collect(ctx) {
    const root = join(ctx.home, '.claude', 'projects');
    const listed = await listFiles(root, (n) => n.endsWith('.jsonl'), 1);
    if (listed.length === 0) return [];
    const { files, old } = await changedSince(listed, ctx.year);

    const acc = new Map<string, Acc>();
    let skipped = 0;
    let unreadable = 0;
    for (const file of files) {
      const r = await read(
        file,
        (row) => {
          if (row.type !== 'assistant') return;
          const ts = str(row.timestamp);
          const id = str(row.sessionId) ?? basename(file, '.jsonl');
          if (!ts) return;
          const msg = obj(row.message);
          const usage = obj(msg?.usage);
          const out = num(usage?.output_tokens);
          const model = str(msg?.model);
          let a = acc.get(id);
          if (!a) {
            a = { start: ts, end: ts, tokens: 0, sawTokens: false, models: new Map(), cwd: null };
            acc.set(id, a);
          }
          if (ts < a.start) a.start = ts;
          if (ts > a.end) a.end = ts;
          if (out !== null) {
            a.tokens += out;
            a.sawTokens = true;
          }
          if (model && !model.startsWith('<')) a.models.set(model, (a.models.get(model) ?? 0) + 1);
          a.cwd ??= str(row.cwd);
        },
        (line) => line.includes('"assistant"'),
      ).catch(() => {
        unreadable++;
        return { skipped: 0 };
      });
      skipped += r.skipped;
    }

    const year = String(ctx.year);
    const out: AgentSessionEvent[] = [];
    let oldest: string | null = null;
    for (const [id, a] of acc) {
      if (oldest === null || a.start < oldest) oldest = a.start;
      if (a.start.slice(0, 4) !== year) continue;
      const model = [...a.models].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
      out.push({
        kind: 'agent_session',
        source: 'claude-code',
        agent: 'Claude',
        sessionId: id,
        startedAt: a.start,
        endedAt: a.end,
        outputTokens: a.sawTokens ? a.tokens : null,
        model,
        project: a.cwd,
      });
    }
    if (unreadable > 0) ctx.caveat(`Claude Code logs: ${plural(unreadable, 'file')} could not be read`);
    if (skipped > 0) ctx.caveat(`Claude Code logs: skipped ${plural(skipped, 'unreadable line')} (a session may still be running)`);
    // Files older than the year mean the logs do reach back before it: no retention gap.
    if (old === 0 && oldest !== null && oldest.slice(0, 10) > `${ctx.year}-02-01`) {
      ctx.caveat(
        `Claude Code logs only from ${oldest.slice(0, 10)}; older sessions were removed by Claude Code's log retention (raise cleanupPeriodDays in Claude Code's settings to keep more)`,
      );
    }
    return out.sort((x, y) => x.startedAt.localeCompare(y.startedAt));
  },
});

export const claudeCodeConnector = makeClaudeCodeConnector();
