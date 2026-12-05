import { createHash } from 'node:crypto';
import type { AttributedCommit } from './attribute.js';
import type { AgentSessionEvent } from './events.js';

/** A session open longer than this says nothing about who made a given commit. */
const MAX_SESSION_MS = 7 * 24 * 3600_000;

/**
 * A `git commit` command is evidence for a commit written within this long of the session that ran it.
 * Words alone repeat ("fix tests"), so the same subject months later proves nothing; a day covers a
 * session on another machine, a clock a few hours off, and a commit amended after the session closed.
 */
const SUBJECT_SLACK_MS = 24 * 3600_000;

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

/**
 * The commit line git prints after `git commit`: "[<branch> <sha>] <subject>". The branch part also takes
 * "main (root-commit)" for a repo's first commit and "detached HEAD". Only at the start of a line, or
 * right after an opening quote: some tool outputs are JSON with the output first ({"output":"[main …").
 */
const COMMIT_LINE = /(?:^|(?<="))\[[^\]\n"]+? ([0-9a-f]{7,40})\]/gm;
export const SHORT_SHA = /^[0-9a-f]{7,40}$/;
/** The most commit IDs kept per session: enough for any real session, bounded for a runaway one. */
export const MAX_SHAS_PER_SESSION = 5000;

/** The commit IDs git printed in one tool output (escaped as tool results are stored, or not). */
export function commitShasIn(output: string): string[] {
  if (!output.includes(']')) return [];
  return [...unescape(unescape(output)).matchAll(COMMIT_LINE)].map((m) => m[1]!);
}

/** Adds IDs to a session's set, up to the cap. */
export function addShas(into: Set<string>, shas: Iterable<string>): void {
  for (const sha of shas) {
    if (into.size >= MAX_SHAS_PER_SESSION) return;
    if (SHORT_SHA.test(sha)) into.add(sha);
  }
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

export type SessionCredit = {
  commits: AttributedCommit[]; bySha: number; byLink: number; byBranch: number; bySubject: number; alsoCredited: number; unclear: number;
};

/**
 * Credits your commits on evidence, not on who happened to be running. Codex, for one, often adds no
 * Co-authored-by line, and sometimes copies another agent's.
 *
 * - Unsigned, and exactly one agent's session printed this commit's ID (git's "[branch 1a2b3c4]" line):
 *   that agent. The strongest evidence, so it comes first; two agents claiming one ID count as none.
 * - Unsigned, and its message links a Claude cloud session (`claude.ai/code/session_…`): Claude.
 * - Unsigned, merged from an agent's cloud branch (e.g. "codex/…"): that agent.
 * - Unsigned, and exactly one agent ran `git commit` with this subject: that agent.
 * - Signed, but only another agent printed its ID or ran that exact commit: that agent is credited too
 *   (the signature may have been copied, but the signing agent may still have written the code).
 * - Unsigned with an agent session open in the repo but no evidence of which: "an agent", unnamed.
 * - Otherwise it stays solo.
 *
 * `subjectsBySession` holds commit subjects read per session (agentsview's archive, for the sessions
 * open at the time); sessions may also carry `commitSubjects` (or, from an export file, their hashes)
 * themselves. Either way a subject counts only for a commit written within a day of that session: the
 * same words repeat across a year. `shasBySession` holds the commit IDs read per session the same way
 * (agentsview's tool results); an ID names one commit, so sessions that carry `commitShas` count
 * whenever they ran.
 */
export function creditFromSessions(
  commits: AttributedCommit[],
  sessions: AgentSessionEvent[],
  subjectsBySession: Map<string, Set<string>>,
  branchAgent: Map<string, string> = new Map(),
  shasBySession: Map<string, Set<string>> = new Map(),
): SessionCredit {
  const openAt = sessionIndex(sessions);
  // Short commit IDs by their first 7 characters, each with the agents that printed it.
  const printed = new Map<string, Map<string, Set<string>>>();
  const saw = (sha: string, agent: string) => {
    if (!SHORT_SHA.test(sha)) return;
    const bucket = printed.get(sha.slice(0, 7)) ?? printed.set(sha.slice(0, 7), new Map()).get(sha.slice(0, 7))!;
    (bucket.get(sha) ?? bucket.set(sha, new Set()).get(sha)!).add(agent);
  };
  const agentOf = new Map(sessions.map((s) => [s.sessionId, s.agent]));
  for (const s of sessions) for (const sha of s.commitShas ?? []) saw(sha, s.agent);
  for (const [id, shas] of shasBySession) {
    const agent = agentOf.get(id);
    if (agent) for (const sha of shas) saw(sha, agent);
  }
  const printedBy = (sha: string): Set<string> => {
    const out = new Set<string>();
    for (const [short, agents] of printed.get(sha.slice(0, 7)) ?? []) if (sha.startsWith(short)) for (const a of agents) out.add(a);
    return out;
  };
  // Each subject hash with the sessions that ran it: carried by the session, or read from the archive.
  const ranIn = new Map<string, Set<string>>();
  const ran = (hash: string, id: string) => (ranIn.get(hash) ?? ranIn.set(hash, new Set()).get(hash)!).add(id);
  for (const s of sessions) {
    for (const k of s.commitSubjects ?? []) ran(subjectHash(k), s.sessionId);
    for (const h of s.commitSubjectHashes ?? []) ran(h, s.sessionId);
  }
  for (const [id, keys] of subjectsBySession) for (const k of keys) if (k.length >= 6) ran(subjectHash(k), id);
  const span = new Map(sessions.map((s) => [s.sessionId, [Date.parse(s.startedAt), Date.parse(s.endedAt ?? s.startedAt)] as const]));
  const near = (id: string, t: number): boolean => {
    const [start, end] = span.get(id) ?? [NaN, NaN];
    return t >= start - SUBJECT_SLACK_MS && t <= Math.max(start, end) + SUBJECT_SLACK_MS;
  };
  /** The agents that ran `git commit` with this subject within a day of the commit. */
  const ranBy = (c: AttributedCommit): Set<string> => {
    const t = Date.parse(c.authoredAt);
    const out = new Set<string>();
    for (const id of ranIn.get(subjectHash(subjectKey(c.subject))) ?? []) {
      const agent = agentOf.get(id);
      if (agent && near(id, t)) out.add(agent);
    }
    return out;
  };

  let bySha = 0;
  let byLink = 0;
  let byBranch = 0;
  let bySubject = 0;
  let alsoCredited = 0;
  let unclear = 0;
  const out = commits.map((c): AttributedCommit => {
    if (c.owner !== 'you' || c.mode === 'agent-authored') return c;
    const byId = printedBy(c.sha);
    const [idAgent] = byId.size === 1 ? byId : [];
    if (c.mode === 'with-agent' && idAgent) {
      if (c.agents.length === 0 || c.agents.includes(idAgent)) return c;
      alsoCredited++;
      return { ...c, agents: [...c.agents, idAgent] };
    }
    if (idAgent) {
      bySha++;
      return { ...c, mode: 'with-agent', agents: [idAgent] };
    }
    const open = openAt(c);
    const said = ranBy(c);
    if (c.mode === 'with-agent') {
      const [only] = said;
      if (said.size === 1 && c.agents.length > 0 && !c.agents.includes(only!)) {
        alsoCredited++;
        return { ...c, agents: [...c.agents, only!] };
      }
      return c;
    }
    if (c.claudeSessions?.length) {
      byLink++;
      return { ...c, mode: 'with-agent', agents: ['Claude'] };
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
  return { commits: out, bySha, byLink, byBranch, bySubject, alsoCredited, unclear };
}
