import type { AgentSessionEvent } from '../events.js';

/** agentsview prefixes some ids with the agent ("codex:<uuid>"); the connectors read bare ids. */
const sessionKey = (id: string) => id.replace(/^[a-z][a-z0-9_-]*:/i, '');

/** One event per session id: the agentsview copy when there is one, otherwise the first seen. */
export function dedupeSessions(events: AgentSessionEvent[]): AgentSessionEvent[] {
  const byId = new Map<string, AgentSessionEvent>();
  for (const e of events) {
    const key = sessionKey(e.sessionId);
    const seen = byId.get(key);
    if (!seen || (seen.source !== 'agentsview' && e.source === 'agentsview')) byId.set(key, e);
  }
  return [...byId.values()];
}
