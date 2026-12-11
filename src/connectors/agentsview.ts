import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { agentDisplayName } from '../agents.js';
import type { AgentSessionEvent } from '../events.js';
import { isScriptedOneShot, launchField, launchOf } from '../launch.js';
import { num, obj, plural, str } from './jsonl.js';
import { readAgentsviewDb, type AgentsviewDbReader } from './agentsviewDb.js';
import type { Connector } from './types.js';

/** agentsview's output: a whole string (tests) or a stream of lines; null when it isn't installed. */
export type AgentsviewOutput = string | AsyncIterable<string> | null;
export type AgentsviewRunner = (args: string[]) => Promise<AgentsviewOutput>;

/**
 * Runs the agentsview binary and streams its stdout line by line, so a year of sessions is never
 * held in memory as one string. Null when it isn't installed; a non-zero exit throws after the lines.
 */
export async function runAgentsview(args: string[]): Promise<AgentsviewOutput> {
  let child;
  try {
    child = spawn('agentsview', args, { stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
  const started = await new Promise<boolean>((resolve) => {
    child.once('spawn', () => resolve(true));
    child.once('error', () => resolve(false));
  });
  if (!started) return null;
  const exit = new Promise<number | null>((resolve) => child.once('close', (code) => resolve(code)));
  const stdout = child.stdout;
  return (async function* () {
    for await (const line of createInterface({ input: stdout, crlfDelay: Infinity })) yield line;
    const code = await exit;
    if (code !== 0) throw new Error(`agentsview exited with code ${code}`);
  })();
}

async function* linesOf(out: string | AsyncIterable<string>): AsyncIterable<string> {
  if (typeof out === 'string') yield* out.split('\n');
  else yield* out;
}

/** Usage fields that are money, not tokens: never a model, never a weight. */
const isCost = (key: string) => /cost|usd|price/i.test(key);

const weight = (v: unknown): number => {
  const n = num(v);
  if (n !== null) return n;
  const o = obj(v);
  if (!o) return 0;
  const out = num(o.output_tokens) ?? num(o.total_output_tokens);
  if (out !== null) return out;
  return Object.entries(o).reduce<number>((s, [k, x]) => s + (isCost(k) ? 0 : num(x) ?? 0), 0);
};

/**
 * The model with the most usage in a `model_usage` value (object keyed by model, or array of rows). In the
 * object form a `cost` (or other money field) beside the models is not one.
 */
function topModel(usage: unknown): string | null {
  const pairs: [string, number][] = [];
  if (Array.isArray(usage)) {
    for (const u of usage) {
      const o = obj(u);
      const m = str(o?.model);
      if (m) pairs.push([m, weight(o)]);
    }
  } else {
    const o = obj(usage);
    if (o) for (const [m, v] of Object.entries(o)) if ((obj(v) || num(v) !== null) && !isCost(m)) pairs.push([m, weight(v)]);
  }
  pairs.sort((a, b) => b[1] - a[1]);
  return pairs[0]?.[0] ?? null;
}

/**
 * Who started an agentsview session, from what its archive records: a parent or a subagent label
 * (or a Codex handoff) means another agent; `is_automated` (or a Codex automation) means nobody.
 */
function archiveSignal(parent: boolean, subagent: boolean, automated: boolean, codex?: 'agent' | 'auto'): 'agent' | 'auto' | undefined {
  if (parent || subagent || codex === 'agent') return 'agent';
  return automated ? 'auto' : codex;
}

/** agentsview's session archive: the breadth source for a full year and for agents without a direct connector. */
export function agentsviewConnector(
  run: AgentsviewRunner = runAgentsview,
  readDb: AgentsviewDbReader = readAgentsviewDb,
): Connector {
  const self: Connector = {
    id: 'agentsview',
    async collect(ctx) {
      const rows = await readDb(ctx.home, ctx.year);
      if (rows !== null) {
        if (rows.some((r) => r.prompt_source === 'messages')) self.note = 'Codex prompts recounted from messages';
        if (rows.some((r) => r.prompt_source === 'stored')) ctx.caveat('Codex prompts from agentsview may include app-written messages');
        return rows.map((r) => ({
          kind: 'agent_session' as const,
          source: 'agentsview' as const,
          agent: agentDisplayName(r.agent),
          sessionId: r.id,
          startedAt: r.started_at,
          endedAt: r.ended_at,
          outputTokens: r.total_output_tokens,
          model: null,
          project: r.project,
          topLevel: r.top_level === 1,
          prompts: r.user_message_count,
          firstMessage: r.first_message,
          gitBranch: r.git_branch,
          ...launchField(launchOf(
            archiveSignal(!!r.parent_session_id, r.relationship_type === 'subagent', r.is_automated === 1 || isScriptedOneShot(r.entrypoint, r.user_message_count), r.codex_launch),
            r.top_level === 1,
            // A Codex first message agentsview didn't let us recount may be app-written, not typed.
            r.prompt_source === 'stored' ? null : r.first_message,
          )),
        }));
      }
      const text = await run([
        'export', 'sessions',
        '--date-from', `${ctx.year}-01-01`,
        '--date-to', `${ctx.year}-12-31`,
        '--all', '--include-children', '--include-automated', '--include-one-shot', '--format', 'ndjson',
      ]);
      if (text === null) return [];
      const year = String(ctx.year);
      const out: AgentSessionEvent[] = [];
      let skipped = 0;
      let unknownFields = false;
      for await (const line of linesOf(text)) {
        if (!line.trim()) continue;
        let row: Record<string, unknown> | null;
        try {
          row = obj(JSON.parse(line));
        } catch {
          row = null;
        }
        if (!row) {
          skipped++;
          continue;
        }
        if (row.type === 'meta') continue;
        const id = str(row.id);
        const agent = str(row.agent);
        const startedAt = str(row.started_at);
        if (!id || !agent || !startedAt) {
          skipped++;
          continue;
        }
        if (startedAt.slice(0, 4) !== year) continue;
        // The database path's rule (sessionsSql): subagent and automated sessions aren't sessions you
        // started; they count only toward the "including subagents" figures.
        const prompts = num(row.user_message_count);
        const automated = row.is_automated === true || num(row.is_automated) === 1 || isScriptedOneShot(row.entrypoint, prompts);
        const topLevel = !str(row.parent_session_id) && !automated && row.relationship_type !== 'subagent';
        const signal = archiveSignal(!!str(row.parent_session_id), row.relationship_type === 'subagent', automated);
        // Rows without these fields leave them unknown (absent), so band roles and the magnum opus
        // skip them rather than read every session as having no prompt and no branch.
        const known = 'first_message' in row && 'git_branch' in row;
        if (!known) unknownFields = true;
        out.push({
          kind: 'agent_session',
          source: 'agentsview',
          agent: agentDisplayName(agent),
          sessionId: id,
          startedAt,
          endedAt: str(row.ended_at),
          outputTokens: num(row.total_output_tokens),
          model: topModel(row.model_usage),
          project: str(row.project),
          topLevel,
          prompts,
          ...(known ? { firstMessage: str(row.first_message), gitBranch: str(row.git_branch) } : {}),
          ...launchField(launchOf(signal, topLevel, known && agent.toLowerCase() !== 'codex' ? str(row.first_message) : undefined)),
        });
      }
      if (skipped > 0) ctx.caveat(`agentsview: skipped ${plural(skipped, 'unreadable line')}`);
      if (unknownFields) {
        ctx.caveat('agentsview export has no first prompts or branches: band roles and the magnum opus session count are left out');
      }
      return out;
    },
  };
  return self;
}
