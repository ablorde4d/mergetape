import { basename, join } from 'node:path';
import type { AgentSessionEvent } from '../events.js';
import { isScriptedOneShot, launchField, launchOf } from '../launch.js';
import { addShas, commitShasIn } from '../sessionCredit.js';
import { changedSince, listFiles, num, obj, plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

type Acc = {
  start: string;
  end: string;
  tokens: number;
  sawTokens: boolean;
  models: Map<string, { uses: number; first: string }>;
  cwd: string | null;
  /** Output tokens per message id: one reply is logged as several rows, each repeating its usage. */
  byMessage: Map<string, number>;
};
type Prompts = { count: number; first: string | null; firstAt: string; branch: string | null };

/** The text of a prompt you typed; null for tool results, injected meta rows and command output. */
function promptText(row: Record<string, unknown>): string | null {
  if (row.isMeta === true || row.isSidechain === true) return null;
  const content = obj(row.message)?.content;
  let text: string | null = null;
  if (typeof content === 'string') text = content;
  else if (Array.isArray(content)) {
    if (content.some((c) => obj(c)?.type === 'tool_result')) return null;
    text = content.map((c) => str(obj(c)?.text) ?? '').join('');
  }
  const t = text?.trim() ?? '';
  return t && !t.startsWith('<') ? t : null;
}

/** A tool result's text, for the commit line git printed. */
function toolResultText(row: Record<string, unknown>): string {
  const content = obj(row.message)?.content;
  if (!Array.isArray(content)) return '';
  return content
    .map((c) => obj(c))
    .filter((c) => c?.type === 'tool_result')
    .map((c) => (typeof c!.content === 'string' ? c!.content : Array.isArray(c!.content) ? c!.content.map((p) => str(obj(p)?.text) ?? '').join('\n') : ''))
    .join('\n');
}

/** A raw line that may hold a git commit line or Claude Code's own record of a commit: the only tool results parsed. */
const MAY_HOLD_COMMIT = /\[[^\]"\\]+ [0-9a-f]{7,40}\]|"gitOperation"/;

/** Claude Code transcripts: ~/.claude/projects/<project>/<sessionId>.jsonl */
export const makeClaudeCodeConnector = (read: typeof readJsonl = readJsonl): Connector => ({
  id: 'claude-code',
  async collect(ctx) {
    const root = join(ctx.home, '.claude', 'projects');
    const listed = await listFiles(root, (n) => n.endsWith('.jsonl'), 1);
    if (listed.length === 0) return [];
    const { files, old } = await changedSince(listed, ctx.year);

    const acc = new Map<string, Acc>();
    const prompts = new Map<string, Prompts>();
    const shas = new Map<string, Set<string>>();
    const sidechains = new Set<string>();
    const firsts = new Map<string, string>();
    const entrypoints = new Map<string, string>();
    const nextYear = String(ctx.year + 1);
    let skipped = 0;
    let unreadable = 0;
    for (const file of files) {
      const r = await read(
        file,
        (row) => {
          const ts = str(row.timestamp);
          // A subagent's sidechain carries its parent's session id: it is a session of its own, a subagent's.
          const side = row.isSidechain === true;
          const id = side ? `agent-${str(row.agentId) ?? basename(file, '.jsonl').replace(/^agent-/, '')}` : (str(row.sessionId) ?? basename(file, '.jsonl'));
          if (side) sidechains.add(id);
          if (!ts) return;
          // The session opens at its first row (usually your prompt), not at the first reply.
          const first = firsts.get(id);
          if (!first || ts < first) firsts.set(id, ts);
          if (row.type === 'user') {
            const entry = str(row.entrypoint);
            if (entry && !entrypoints.has(id)) entrypoints.set(id, entry);
            const commit = obj(obj(obj(row.toolUseResult)?.gitOperation)?.commit);
            const found = [...commitShasIn(toolResultText(row)), ...(str(commit?.sha) ? [str(commit?.sha)!] : [])];
            if (found.length) addShas(shas.get(id) ?? shas.set(id, new Set()).get(id)!, found);
            const text = promptText(row);
            // A session still open at New Year: prompts after midnight belong to the next year.
            if (!text || ts >= nextYear) return;
            const p = prompts.get(id) ?? { count: 0, first: null, firstAt: ts, branch: null };
            p.count++;
            if (p.first === null || ts < p.firstAt) {
              p.first = text;
              p.firstAt = ts;
            }
            p.branch ??= str(row.gitBranch);
            prompts.set(id, p);
            return;
          }
          if (row.type !== 'assistant') return;
          const msg = obj(row.message);
          const usage = obj(msg?.usage);
          const out = num(usage?.output_tokens);
          const model = str(msg?.model);
          let a = acc.get(id);
          if (!a) {
            a = { start: ts, end: ts, tokens: 0, sawTokens: false, models: new Map(), cwd: null, byMessage: new Map() };
            acc.set(id, a);
          }
          if (ts < a.start) a.start = ts;
          if (ts > a.end) a.end = ts;
          const msgId = str(msg?.id);
          const repeat = msgId !== null && a.byMessage.has(msgId);
          if (out !== null) {
            a.sawTokens = true;
            if (msgId === null) a.tokens += out;
            else a.byMessage.set(msgId, Math.max(out, a.byMessage.get(msgId) ?? 0));
          } else if (msgId !== null && !repeat) a.byMessage.set(msgId, 0);
          if (model && !model.startsWith('<') && !repeat && ts < nextYear) {
            const m = a.models.get(model);
            if (!m) a.models.set(model, { uses: 1, first: ts });
            else {
              m.uses++;
              if (ts < m.first) m.first = ts;
            }
          }
          a.cwd ??= str(row.cwd);
        },
        // Tool results are user rows too, and the bulkiest: skip them unparsed unless they may hold a commit.
        (line) =>
          line.includes('"assistant"') || (line.includes('"user"') && (!line.includes('"tool_result"') || MAY_HOLD_COMMIT.test(line))),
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
      const f = firsts.get(id);
      if (f && f < a.start) a.start = f;
      for (const n of a.byMessage.values()) a.tokens += n;
      if (oldest === null || a.start < oldest) oldest = a.start;
      if (a.start.slice(0, 4) !== year) continue;
      const model = [...a.models].sort((x, y) => y[1].uses - x[1].uses)[0]?.[0] ?? null;
      const scripted = !sidechains.has(id) && isScriptedOneShot(entrypoints.get(id), prompts.get(id)?.count ?? 0);
      out.push({
        kind: 'agent_session',
        source: 'claude-code',
        agent: 'Claude',
        sessionId: id,
        startedAt: a.start,
        endedAt: a.end,
        outputTokens: a.sawTokens ? a.tokens : null,
        model,
        ...(a.models.size ? { modelUses: [...a.models].map(([m, u]) => ({ model: m, first: u.first, uses: u.uses })) } : {}),
        project: a.cwd,
        prompts: prompts.get(id)?.count ?? 0,
        firstMessage: prompts.get(id)?.first ?? null,
        gitBranch: prompts.get(id)?.branch ?? null,
        ...(sidechains.has(id) || scripted ? { topLevel: false } : {}),
        ...launchField(launchOf(sidechains.has(id) ? 'agent' : scripted ? 'auto' : undefined, !sidechains.has(id) && !scripted, prompts.get(id)?.first)),
        ...(shas.get(id)?.size ? { commitShas: [...shas.get(id)!] } : {}),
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
