import type { AttributedCommit } from './attribute.js';
import type { AgentSessionEvent } from './events.js';

/**
 * Claude cloud sessions (Claude Code on the web) leave no local log, but each commit one makes links it
 * (`Claude-Session: https://claude.ai/code/session_<id>`). One Claude session per id linked from your
 * own commits: it runs from the earliest linked commit to the latest, in the first linked commit's repo.
 * Prompts and model are unknown. A teammate's commit says nothing about your sessions.
 */
export function sessionsFromCommitLinks(commits: AttributedCommit[]): AgentSessionEvent[] {
  const byId = new Map<string, { first: number; last: number; repo: string }>();
  for (const c of commits) {
    if (c.owner !== 'you' || !c.claudeSessions?.length) continue;
    const t = Date.parse(c.authoredAt);
    if (!Number.isFinite(t)) continue;
    for (const id of c.claudeSessions) {
      const seen = byId.get(id);
      if (!seen) byId.set(id, { first: t, last: t, repo: c.repoKey ?? c.repo });
      else {
        if (t < seen.first) Object.assign(seen, { first: t, repo: c.repoKey ?? c.repo });
        if (t > seen.last) seen.last = t;
      }
    }
  }
  return [...byId].map(([id, s]) => ({
    kind: 'agent_session',
    source: 'commit-link',
    agent: 'Claude',
    sessionId: id,
    startedAt: new Date(s.first).toISOString(),
    endedAt: new Date(s.last).toISOString(),
    outputTokens: null,
    model: null,
    project: s.repo,
    topLevel: true,
  }));
}
