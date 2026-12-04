import type { AttributedCommit } from './attribute.js';
import type { AgentSessionEvent } from './events.js';

/** A session open longer than this says nothing about who made a given commit. */
const MAX_SESSION_MS = 7 * 24 * 3600_000;

/** Commit subjects compared loosely: case, punctuation and anything past 50 characters don't count. */
export function subjectKey(subject: string): string {
  return subject.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 50);
}

type Window = { agent: string; id: string; project: string | null; start: number; end: number };

/**
 * Finds the agent sessions open while a commit was written. Sessions in the commit's own repo win;
 * other projects count only when none of the commit's repo was open.
 */
export function sessionIndex(sessions: AgentSessionEvent[]): (c: AttributedCommit) => Window[] {
  const windows: Window[] = [];
  for (const s of sessions) {
    const start = Date.parse(s.startedAt);
    const end = s.endedAt ? Date.parse(s.endedAt) : start;
    if (Number.isNaN(start) || Number.isNaN(end) || end < start || end - start > MAX_SESSION_MS) continue;
    windows.push({ agent: s.agent, id: s.sessionId, project: s.project, start, end });
  }
  windows.sort((a, b) => a.start - b.start);
  const longest = windows.reduce((m, w) => Math.max(m, w.end - w.start), 0);

  return (c) => {
    const t = Date.parse(c.authoredAt);
    if (Number.isNaN(t)) return [];
    let hi = windows.length;
    let lo = 0;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (windows[mid]!.start <= t) lo = mid + 1;
      else hi = mid;
    }
    const open: Window[] = [];
    for (let i = lo - 1; i >= 0 && windows[i]!.start >= t - longest; i--) if (windows[i]!.end >= t) open.push(windows[i]!);
    const sameRepo = open.filter((w) => w.project === c.repo);
    return sameRepo.length ? sameRepo : open;
  };
}

/** The sessions worth searching for commit commands: those open during an unsigned commit of yours. */
export function sessionsToSearch(commits: AttributedCommit[], sessions: AgentSessionEvent[]): string[] {
  const openAt = sessionIndex(sessions);
  const ids = new Set<string>();
  for (const c of commits) if (c.owner === 'you' && c.mode === 'solo') for (const w of openAt(c)) ids.add(w.id);
  return [...ids];
}

export type SessionCredit = { commits: AttributedCommit[]; bySubject: number; byTime: number; unclear: number };

/**
 * Credits your commits that carry no agent signature (Codex, for one, adds no Co-authored-by line).
 * In order: a session that ran `git commit` with this subject; else the one agent with sessions open
 * at the time; else, with several agents open, "an agent" without a name. With none open it stays solo.
 */
export function creditFromSessions(
  commits: AttributedCommit[],
  sessions: AgentSessionEvent[],
  subjectsBySession: Map<string, Set<string>>,
): SessionCredit {
  const openAt = sessionIndex(sessions);
  let bySubject = 0;
  let byTime = 0;
  let unclear = 0;
  const out = commits.map((c): AttributedCommit => {
    if (c.owner !== 'you' || c.mode !== 'solo') return c;
    const open = openAt(c);
    if (open.length === 0) return c;
    const key = subjectKey(c.subject);
    const said = new Set(open.filter((w) => key.length >= 6 && subjectsBySession.get(w.id)?.has(key)).map((w) => w.agent));
    if (said.size === 1) {
      bySubject++;
      return { ...c, mode: 'with-agent', agents: [...said] };
    }
    const agents = new Set(open.map((w) => w.agent));
    if (agents.size === 1) {
      byTime++;
      return { ...c, mode: 'with-agent', agents: [...agents] };
    }
    unclear++;
    return { ...c, mode: 'with-agent', agents: [] };
  });
  return { commits: out, bySubject, byTime, unclear };
}
