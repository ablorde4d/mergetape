import type { AgentSessionEvent } from '../events.js';
import { plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

/**
 * Agent sessions from JSON-lines files you supply: work no local log holds, such as cloud sessions
 * (Claude Code on the web, Codex cloud) or sessions under other accounts. One object per line:
 *
 *   {"agent": "Claude", "startedAt": "2026-11-03T14:00:00Z", "endedAt": "2026-11-03T16:30:00Z", "id": "…", "project": "app"}
 *
 * `agent`, `startedAt` and `id` are required; `endedAt` and `project` are optional.
 */
export const makeSessionsFileConnector = (paths: string[], read: typeof readJsonl = readJsonl): Connector => ({
  id: 'sessions-file',
  async collect(ctx) {
    const out: AgentSessionEvent[] = [];
    const year = String(ctx.year);
    let invalid = 0;
    for (const path of paths) {
      const r = await read(path, (row) => {
        const agent = str(row.agent);
        const id = str(row.id);
        const startedAt = str(row.startedAt);
        const endedAt = str(row.endedAt);
        if (!agent || !id || !startedAt || Number.isNaN(Date.parse(startedAt)) || (endedAt && Number.isNaN(Date.parse(endedAt)))) {
          invalid++;
          return;
        }
        if (startedAt.slice(0, 4) !== year) return;
        out.push({
          kind: 'agent_session', source: 'file', agent, sessionId: id, startedAt, endedAt, outputTokens: null, model: null,
          project: str(row.project), topLevel: true,
        });
      });
      invalid += r.skipped;
    }
    if (invalid > 0) ctx.caveat(`Sessions file: skipped ${plural(invalid, 'line')} without an agent, id and valid start time`);
    return out;
  },
});
