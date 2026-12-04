import { createHash } from 'node:crypto';
import type { AttributedCommit } from './attribute.js';
import type { AgentSessionEvent } from './events.js';

/** A session open longer than this says nothing about who made a given commit. */
const MAX_SESSION_MS = 7 * 24 * 3600_000;

/** Commit subjects compared loosely: case, punctuation and anything past 50 characters don't count. */
export function subjectKey(subject: string): string {
  return subject.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 50);
}

/**
 * A commit subject key as it may leave the machine (export files): the first 16 hex characters of its
 * SHA-256. Crediting compares these hashes everywhere, so exported sessions match like local ones.
 */
export function subjectHash(key: string): string {
  return createHash('sha256').update(key).digest('hex').slice(0, 16);
}

/** Undoes the one or two layers of string escaping that tool inputs are stored under. */
function unescape(s: string): string {
  return s.replace(/\\\\/g, '\\').replace(/\\"/g, '"').replace(/\\n/g, '\n');
}

const COMMIT_MESSAGE = /commit\b[^\n]*?(?:-m|--message)[= ]\s*(?:"\$\(cat <<'?EOF'?\n)?["']?([^\n"']{6,200})/g;

/** The `git commit -m` subjects in one tool call's input, as subject keys. */
export function commitSubjectsIn(inputJson: string): string[] {
  return [...unescape(unescape(inputJson)).matchAll(COMMIT_MESSAGE)].map((m) => subjectKey(m[1]!)).filter((k) => k.length >= 6);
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
    const sameRepo = open.filter((w) => w.project !== null && (w.project === c.repo || w.project.split(/[\\/]/).includes(c.repo)));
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

export type SessionCredit = { commits: AttributedCommit[]; byBranch: number; bySubject: number; alsoCredited: number; unclear: number };

/**
 * Credits your commits on evidence, not on who happened to be running. Codex, for one, often adds no
 * Co-authored-by line, and sometimes copies another agent's.
 *
 * - Unsigned, merged from an agent's cloud branch (e.g. "codex/…"): that agent.
 * - Unsigned, and exactly one agent ran `git commit` with this subject: that agent.
 * - Signed, but only another agent ran that exact commit: that agent is credited too (the signature
 *   may have been copied, but the signing agent may still have written the code).
 * - Unsigned with an agent session open in the repo but no evidence of which: "an agent", unnamed.
 * - Otherwise it stays solo.
 *
 * `subjectsBySession` holds commit subjects read per session (agentsview's archive, for the sessions
 * open at the time); sessions that carry `commitSubjects` (or, from an export file, their hashes)
 * themselves count whenever they ran.
 */
export function creditFromSessions(
  commits: AttributedCommit[],
  sessions: AgentSessionEvent[],
  subjectsBySession: Map<string, Set<string>>,
  branchAgent: Map<string, string> = new Map(),
): SessionCredit {
  const openAt = sessionIndex(sessions);
  const ranAnywhere = new Map<string, Set<string>>();
  const ran = (hash: string, agent: string) => (ranAnywhere.get(hash) ?? ranAnywhere.set(hash, new Set()).get(hash)!).add(agent);
  for (const s of sessions) {
    for (const k of s.commitSubjects ?? []) ran(subjectHash(k), s.agent);
    for (const h of s.commitSubjectHashes ?? []) ran(h, s.agent);
  }
  const hashedBySession = new Map([...subjectsBySession].map(([id, keys]) => [id, new Set([...keys].map(subjectHash))]));
  const agentOfSession = new Map(sessions.map((s) => [s.sessionId, s.agent]));
  const ranBy = (key: string, open: Window[]): Set<string> => {
    const hash = subjectHash(key);
    const out = new Set(ranAnywhere.get(hash) ?? []);
    if (key.length < 6) return out;
    for (const w of open) if (hashedBySession.get(w.id)?.has(hash)) out.add(w.agent);
    for (const [id, hashes] of hashedBySession) if (hashes.has(hash) && !open.some((w) => w.id === id)) out.add(agentOfSession.get(id) ?? '');
    out.delete('');
    return out;
  };

  let byBranch = 0;
  let bySubject = 0;
  let alsoCredited = 0;
  let unclear = 0;
  const out = commits.map((c): AttributedCommit => {
    if (c.owner !== 'you' || c.mode === 'agent-authored') return c;
    const open = openAt(c);
    const said = ranBy(subjectKey(c.subject), open);
    if (c.mode === 'with-agent') {
      const [only] = said;
      if (said.size === 1 && c.agents.length > 0 && !c.agents.includes(only!)) {
        alsoCredited++;
        return { ...c, agents: [...c.agents, only!] };
      }
      return c;
    }
    const branch = branchAgent.get(c.sha);
    if (branch) {
      byBranch++;
      return { ...c, mode: 'with-agent', agents: [branch] };
    }
    if (said.size === 1) {
      bySubject++;
      return { ...c, mode: 'with-agent', agents: [...said] };
    }
    if (open.length === 0 && said.size === 0) return c;
    unclear++;
    return { ...c, mode: 'with-agent', agents: [] };
  });
  return { commits: out, byBranch, bySubject, alsoCredited, unclear };
}
