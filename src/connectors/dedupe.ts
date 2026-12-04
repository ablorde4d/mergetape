import type { AgentSessionEvent } from '../events.js';

/** One event per session id: the agentsview copy when there is one, otherwise the first seen. */
export function dedupeSessions(events: AgentSessionEvent[]): AgentSessionEvent[] {
  const byId = new Map<string, AgentSessionEvent>();
  for (const e of events) {
    const seen = byId.get(e.sessionId);
    if (!seen || (seen.source !== 'agentsview' && e.source === 'agentsview')) byId.set(e.sessionId, e);
  }
  return [...byId.values()];
}
