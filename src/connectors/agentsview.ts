import { spawn } from 'node:child_process';
import { agentDisplayName } from '../agents.js';
import type { AgentSessionEvent } from '../events.js';
import { num, obj, plural, str } from './jsonl.js';
import type { Connector } from './types.js';

/** Runs the agentsview binary; null when it isn't installed or fails. */
export function runAgentsview(args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let child;
    try {
      child = spawn('agentsview', args, { stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      resolve(null);
      return;
    }
    child.stdout.on('data', (b: Buffer) => chunks.push(b));
    child.on('error', () => resolve(null));
    child.on('close', (code) => resolve(code === 0 ? Buffer.concat(chunks).toString('utf8') : null));
  });
}

const weight = (v: unknown): number => {
  const n = num(v);
  if (n !== null) return n;
  const o = obj(v);
  if (!o) return 0;
  const out = num(o.output_tokens) ?? num(o.total_output_tokens);
  if (out !== null) return out;
  return Object.values(o).reduce<number>((s, x) => s + (num(x) ?? 0), 0);
};

/** The model with the most usage in a `model_usage` value (object keyed by model, or array of rows). */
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
    if (o) for (const [m, v] of Object.entries(o)) pairs.push([m, weight(v)]);
  }
  pairs.sort((a, b) => b[1] - a[1]);
  return pairs[0]?.[0] ?? null;
}

/** agentsview's session archive: the breadth source for a full year and for agents without a direct connector. */
export function agentsviewConnector(run: (args: string[]) => Promise<string | null> = runAgentsview): Connector {
  return {
    id: 'agentsview',
    async collect(ctx) {
      const text = await run([
        'export', 'sessions',
        '--date-from', `${ctx.year}-01-01`,
        '--date-to', `${ctx.year}-12-31`,
        '--all', '--format', 'ndjson',
      ]);
      if (text === null) return [];
      const year = String(ctx.year);
      const out: AgentSessionEvent[] = [];
      let skipped = 0;
      for (const line of text.split('\n')) {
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
        // Subagent and automated sessions aren't time you spent with an agent.
        if (str(row.parent_session_id) || row.is_automated === true) continue;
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
        });
      }
      if (skipped > 0) ctx.caveat(`agentsview: skipped ${plural(skipped, 'unreadable line')}`);
      return out;
    },
  };
}
