import { ROLE_CLASSES, ticketKeys, type RoleClass } from '../deckStats.js';
import type { AgentSessionEvent } from '../events.js';
import { MAX_SHAS_PER_SESSION, SHORT_SHA } from '../sessionCredit.js';
import { num, obj, plural, readJsonl, str } from './jsonl.js';
import type { Connector } from './types.js';

const HASH = /^[0-9a-f]{16}$/;

/** A string list, or undefined when the field isn't a list (absent means unknown, not none). */
const list = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);

/** Role classes: a list from `mergetape export`, or one label written by hand ("other" means none). */
function roles(v: unknown): RoleClass[] | undefined {
  const raw = typeof v === 'string' ? (v === 'other' ? [] : [v]) : list(v);
  return raw?.filter((r): r is RoleClass => Object.hasOwn(ROLE_CLASSES, r));
}

/** Model uses from an export file: a model, a first date and a positive count each; others are dropped. */
function modelUses(v: unknown): { model: string; first: string; uses: number }[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.flatMap((u) => {
    const o = obj(u);
    const model = str(o?.model);
    const first = str(o?.first);
    const uses = num(o?.uses);
    return model && first && /^\d{4}-\d{2}-\d{2}/.test(first) && uses !== null && uses > 0 ? [{ model, first, uses }] : [];
  });
}

/**
 * Agent sessions from JSON-lines files you supply: work no local log holds, such as cloud sessions
 * (Claude Code on the web, Codex cloud), sessions under other accounts, or `mergetape export` files
 * from another machine. One object per line:
 *
 *   {"agent": "Claude", "startedAt": "2026-11-03T14:00:00Z", "endedAt": "2026-11-03T16:30:00Z", "id": "…", "project": "app"}
 *
 * `agent`, `startedAt` and `id` are required; `endedAt` and `project` are optional. Export files add
 * `topLevel`, `prompts`, `launchedBy` ("you", "agent" or "auto": who started the session), `model`, `modelUses`, `role`, `ticketKeys`, `commitSubjectHashes` and `commitShas`; values that don't
 * have the expected shape are dropped.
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
        const prompts = num(row.prompts);
        const role = roles(row.role);
        const tickets = list(row.ticketKeys);
        const hashes = list(row.commitSubjectHashes)?.filter((h) => HASH.test(h));
        const models = modelUses(row.modelUses);
        const launch = row.launchedBy === 'you' || row.launchedBy === 'agent' || row.launchedBy === 'auto' ? row.launchedBy : undefined;
        const shas = list(row.commitShas)?.filter((h) => SHORT_SHA.test(h)).slice(0, MAX_SHAS_PER_SESSION);
        out.push({
          kind: 'agent_session', source: 'file', agent, sessionId: id, startedAt, endedAt, outputTokens: null, model: str(row.model),
          project: str(row.project), topLevel: typeof row.topLevel === 'boolean' ? row.topLevel : true,
          ...(prompts === null ? {} : { prompts }),
          ...(launch ? { launch } : {}),
          ...(models?.length ? { modelUses: models } : {}),
          ...(role === undefined ? {} : { roleClasses: role }),
          ...(tickets === undefined ? {} : { branchTicketKeys: [...new Set(tickets.flatMap((k) => ticketKeys(k)))] }),
          ...(hashes?.length ? { commitSubjectHashes: hashes } : {}),
          ...(shas?.length ? { commitShas: [...new Set(shas)] } : {}),
        });
      });
      invalid += r.skipped;
    }
    if (invalid > 0) ctx.caveat(`Sessions file: skipped ${plural(invalid, 'line')} without an agent, id and valid start time`);
    return out;
  },
});
