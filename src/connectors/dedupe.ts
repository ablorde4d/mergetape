import type { AgentSessionEvent } from '../events.js';

/** agentsview prefixes some ids with the agent ("codex:<uuid>"); the connectors read bare ids. */
const sessionKey = (id: string) => id.replace(/^[a-z][a-z0-9_-]*:/i, '');

/** Positive when `a` is the more complete snapshot of a session: it ends later, then it has more prompts. */
function completeness(a: AgentSessionEvent, b: AgentSessionEvent): number {
  const end = (s: AgentSessionEvent) => (s.endedAt ? Date.parse(s.endedAt) || 0 : -Infinity);
  if (end(a) !== end(b)) return end(a) > end(b) ? 1 : -1;
  return (a.prompts ?? -1) - (b.prompts ?? -1);
}

/**
 * One event per session of an agent (the same id under two agents is two sessions). Of two copies, the
 * most complete one is kept (latest end, then most prompts); on a tie, agentsview's, else the first seen.
 * A kept copy takes agentsview's id when agentsview had the session, so lookups in its archive still find it.
 */
export function dedupeSessions(events: AgentSessionEvent[]): AgentSessionEvent[] {
  const byKey = new Map<string, AgentSessionEvent>();
  for (const e of events) {
    const key = `${e.agent}\u0000${sessionKey(e.sessionId)}`;
    const seen = byKey.get(key);
    if (!seen) {
      byKey.set(key, e);
      continue;
    }
    const diff = completeness(e, seen);
    const winner = diff > 0 || (diff === 0 && seen.source !== 'agentsview' && e.source === 'agentsview') ? e : seen;
    const avId = [seen, e].find((s) => s.source === 'agentsview')?.sessionId;
    byKey.set(key, avId && winner.sessionId !== avId ? { ...winner, sessionId: avId } : winner);
  }
  return [...byKey.values()];
}
