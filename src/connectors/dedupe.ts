import type { AgentSessionEvent } from '../events.js';

/**
 * agentsview prefixes some ids with the agent ("codex:<uuid>"); the connectors read bare ids. A Claude
 * cloud session is `session_<id>` in its link and may be `cse_<id>` elsewhere: the part after it is the id.
 */
const sessionKey = (id: string) => id.replace(/^[a-z][a-z0-9_-]*:/i, '').replace(/^(?:session|cse)_/i, '');

/** Positive when `a` is the more complete snapshot of a session: it ends later, then it has more prompts. */
function completeness(a: AgentSessionEvent, b: AgentSessionEvent): number {
  const end = (s: AgentSessionEvent) => (s.endedAt ? Date.parse(s.endedAt) || 0 : -Infinity);
  if (end(a) !== end(b)) return end(a) > end(b) ? 1 : -1;
  return (a.prompts ?? -1) - (b.prompts ?? -1);
}

/** The launch two copies of a session agree on: a known one beats unknown, and `agent` or `auto` beats `you`. */
function mergedLaunch(kept: AgentSessionEvent, other: AgentSessionEvent): AgentSessionEvent['launch'] {
  if (!kept.launch || (kept.launch === 'you' && other.launch && other.launch !== 'you')) return other.launch;
  return kept.launch;
}

/**
 * One event per session of an agent (the same id under two agents is two sessions). Of two copies, the
 * most complete one is kept (latest end, then most prompts); on a tie, agentsview's, else the first seen.
 * When agentsview had the session, the kept copy takes agentsview's id, so lookups in its archive still
 * find it, and drops its own per-model counts, which agentsview's message scan already holds. A session
 * either copy marks as not top-level (a subagent, spawned or automated) stays so. Who started it follows the
 * same direction: a known launch beats unknown, `agent` or `auto` beats `you`. A session found only from a commit link (source `commit-link`) knows nothing a real record lacks: any other copy is kept as it is.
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
    if (e.source === 'commit-link') continue;
    if (seen.source === 'commit-link') {
      byKey.set(key, e);
      continue;
    }
    const diff = completeness(e, seen);
    const winner = diff > 0 || (diff === 0 && seen.source !== 'agentsview' && e.source === 'agentsview') ? e : seen;
    const avId = [seen, e].find((s) => s.source === 'agentsview')?.sessionId;
    const merged: AgentSessionEvent = { ...winner };
    if (avId && winner.source !== 'agentsview') {
      merged.sessionId = avId;
      delete merged.modelUses;
    }
    if (seen.topLevel === false || e.topLevel === false) merged.topLevel = false;
    const launch = mergedLaunch(winner, winner === e ? seen : e);
    if (launch) merged.launch = launch;
    byKey.set(key, merged);
  }
  return [...byKey.values()];
}

/** How close two start times must be for two copies of an agent's session with different ids to be the same session. */
const SAME_START_MS = 60_000;

/**
 * Which of a direct reader's sessions an archive (agentsview) already holds: the same agent and id, or,
 * when the ids differ, the same agent and a start within a minute of an archive session no other local
 * session matched (each archive session covers at most one). Coverage is decided per session, so
 * sessions the archive doesn't hold are still counted. Returns the sessions to keep (those held by id stay,
 * for dedupeSessions to keep the more complete copy) and how many the archive held.
 */
export function notInArchive(local: AgentSessionEvent[], archive: AgentSessionEvent[]): { keep: AgentSessionEvent[]; held: number } {
  const key = (s: AgentSessionEvent) => `${s.agent}\u0000${sessionKey(s.sessionId)}`;
  const localIds = new Set(local.map(key));
  const archiveIds = new Set(archive.map(key));
  // Archive sessions not matched by id, by agent: candidates for a match by start time, each used once.
  const free = new Map<string, number[]>();
  for (const s of archive) {
    const t = Date.parse(s.startedAt);
    if (Number.isFinite(t) && !localIds.has(key(s))) (free.get(s.agent) ?? free.set(s.agent, []).get(s.agent)!).push(t);
  }
  const keep: AgentSessionEvent[] = [];
  let held = 0;
  for (const s of local) {
    if (archiveIds.has(key(s))) {
      held++;
      keep.push(s);
      continue;
    }
    const t = Date.parse(s.startedAt);
    const starts = free.get(s.agent) ?? [];
    const i = starts.findIndex((a) => Math.abs(a - t) <= SAME_START_MS);
    if (i >= 0) {
      starts.splice(i, 1);
      held++;
    } else keep.push(s);
  }
  return { keep, held };
}
