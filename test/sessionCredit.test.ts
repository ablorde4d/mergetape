import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import type { AgentSessionEvent } from '../src/events.js';
import { commitSubjectsIn, creditFromSessions, sessionsToSearch, subjectKey } from '../src/sessionCredit.js';

const commit = (over: Partial<AttributedCommit> = {}): AttributedCommit => ({
  kind: 'commit', repo: 'app', sha: 'a1', subject: 'fix: Handle the empty list', authorName: 'Ada', authorEmail: 'ada@example.com',
  authoredAt: '2026-05-01T12:00:00Z', isMerge: false, coAuthors: [], files: [],
  owner: 'you', mode: 'solo', agents: [], models: [], customModels: [], ...over,
});

const session = (id: string, agent: string, startedAt: string, endedAt: string | null, project: string | null = 'app'): AgentSessionEvent => ({
  kind: 'agent_session', source: 'agentsview', agent, sessionId: id, startedAt, endedAt, outputTokens: null, model: null, project,
});

const codex = session('cx', 'Codex', '2026-05-01T11:00:00Z', '2026-05-01T13:00:00Z');
const claude = session('cl', 'Claude', '2026-05-01T11:30:00Z', '2026-05-01T12:30:00Z');

describe('creditFromSessions', () => {
  const ran = (id: string, subject: string) => new Map([[id, new Set([subjectKey(subject)])]]);

  it('never credits on timing alone: one agent open with no evidence gives "an agent", unnamed', () => {
    const r = creditFromSessions([commit()], [claude], new Map());
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: [] });
    expect(r).toMatchObject({ unclear: 1, bySubject: 0, byBranch: 0 });
  });

  it('credits the agent whose session ran git commit with this subject', () => {
    const r = creditFromSessions([commit()], [codex, claude], ran('cx', 'Fix: handle the empty list!'));
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Codex'] });
    expect(r.bySubject).toBe(1);
  });

  it('credits a session from another machine by its own commit commands, even when the VM had another agent open', () => {
    const laptop = { ...session('mac', 'Codex', '2026-05-01T08:00:00Z', '2026-05-01T09:00:00Z', '/Users/ada/code/app'), commitSubjects: [subjectKey('fix: Handle the empty list')] };
    const r = creditFromSessions([commit()], [claude, laptop], new Map());
    expect(r.commits[0]).toMatchObject({ agents: ['Codex'] });
  });

  it('a commit command is evidence only near the commit: the same subject months later is not', () => {
    const march = (id: string, agent: string, day: string) => session(id, agent, `2026-03-${day}T10:00:00Z`, `2026-03-${day}T11:00:00Z`, 'other');
    const november = commit({ subject: 'Fix tests.', authoredAt: '2026-11-20T09:00:00Z' });
    // Carried by the session itself (Codex logs, export files), or read from the archive per session.
    const carried = { ...march('cx3', 'Codex', '01'), commitSubjects: [subjectKey('fix tests')] };
    expect(creditFromSessions([november], [carried], new Map()).commits[0]).toMatchObject({ mode: 'solo', agents: [] });
    expect(creditFromSessions([november], [march('cx3', 'Codex', '01')], ran('cx3', 'fix tests')).commits[0]).toMatchObject({ mode: 'solo', agents: [] });
    // Two agents ran it in spring: still nothing to say about a commit in November with no session open.
    const two = creditFromSessions([november], [carried, { ...march('cl3', 'Claude', '02'), commitSubjects: [subjectKey('fix: tests')] }], new Map());
    expect(two.commits[0]).toMatchObject({ mode: 'solo', agents: [] });
    expect(two.unclear).toBe(0);
    // A signed commit is not also credited to an agent that ran the same words months before.
    const signed = commit({ subject: 'Fix tests.', authoredAt: '2026-11-20T09:00:00Z', mode: 'with-agent', agents: ['Claude'] });
    expect(creditFromSessions([signed], [carried], new Map())).toMatchObject({ alsoCredited: 0 });
  });

  it('a commit command still counts within a day of its session: another machine, a clock a few hours off', () => {
    const ranIt = { ...session('cx4', 'Codex', '2026-05-01T08:00:00Z', '2026-05-01T09:00:00Z', 'elsewhere'), commitSubjects: [subjectKey('fix: Handle the empty list')] };
    const at = (authoredAt: string) => creditFromSessions([commit({ authoredAt })], [ranIt], new Map()).commits[0]!.agents;
    expect(at('2026-05-02T08:30:00Z')).toEqual(['Codex']);
    expect(at('2026-04-30T09:00:00Z')).toEqual(['Codex']);
    expect(at('2026-05-02T09:30:00Z')).toEqual([]);
    expect(at('2026-04-30T07:30:00Z')).toEqual([]);
  });

  it('leaves it unnamed when two agents ran the same commit subject', () => {
    const subjects = new Map([['cx', new Set([subjectKey('fix: Handle the empty list')])], ['cl', new Set([subjectKey('fix: Handle the empty list')])]]);
    expect(creditFromSessions([commit()], [codex, claude], subjects).commits[0]!.agents).toEqual([]);
  });

  it("credits an agent's cloud branch first", () => {
    const r = creditFromSessions([commit()], [claude], new Map(), new Map([['a1', 'Codex']]));
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Codex'] });
    expect(r.byBranch).toBe(1);
  });

  it('also credits the agent that ran a commit signed by another', () => {
    const signed = commit({ mode: 'with-agent', agents: ['Claude'] });
    const r = creditFromSessions([signed], [codex], ran('cx', 'fix: Handle the empty list'));
    expect(r.commits[0]!.agents).toEqual(['Claude', 'Codex']);
    expect(r.alsoCredited).toBe(1);
  });

  it('leaves a commit solo when no session was open, including just before one starts or after it ends', () => {
    const early = commit({ authoredAt: '2026-05-01T10:59:00Z' });
    const late = commit({ authoredAt: '2026-05-01T13:01:00Z' });
    const r = creditFromSessions([early, late], [codex], new Map());
    expect(r.commits.map((c) => c.mode)).toEqual(['solo', 'solo']);
  });

  it('compares times across UTC offsets', () => {
    const r = creditFromSessions([commit({ authoredAt: '2026-05-01T07:00:00-05:00' })], [codex], ran('cx', 'fix: Handle the empty list'));
    expect(r.commits[0]!.agents).toEqual(['Codex']);
  });

  it("matches the commit's repo by folder name in a session's path", () => {
    const elsewhere = session('ot', 'Claude', '2026-05-01T11:00:00Z', '2026-05-01T13:00:00Z', 'other-repo');
    const worktree = session('wt', 'Codex', '2026-05-01T11:00:00Z', '2026-05-01T13:00:00Z', '/home/me/worktrees/app/t3-1');
    expect(sessionsToSearch([commit()], [elsewhere, worktree])).toEqual(['wt']);
  });

  it('ignores sessions open for over a week', () => {
    const forever = session('fv', 'Codex', '2026-04-01T00:00:00Z', '2026-05-30T00:00:00Z');
    expect(creditFromSessions([commit()], [forever], new Map()).commits[0]!.mode).toBe('solo');
  });

  it("never touches agent-authored commits or other people's commits", () => {
    const authored = commit({ mode: 'agent-authored', agents: ['Claude'] });
    const theirs = commit({ owner: 'other' });
    const r = creditFromSessions([authored, theirs], [codex], ran('cx', 'fix: Handle the empty list'), new Map([['a1', 'Codex']]));
    expect(r.commits).toEqual([authored, theirs]);
  });

  it('searches only the sessions open during an unsigned commit of yours', () => {
    const idle = session('id', 'Codex', '2026-06-01T00:00:00Z', '2026-06-01T01:00:00Z');
    expect(sessionsToSearch([commit(), commit({ owner: 'other', authoredAt: '2026-06-01T00:30:00Z' })], [codex, idle]).sort()).toEqual(['cx']);
  });
});

describe('commitSubjectsIn', () => {
  it('reads -m subjects from shell commands, escaped once or twice', () => {
    expect(commitSubjectsIn(JSON.stringify({ command: "git add -A && git commit -m 'fix: Handle the empty list'" }))).toEqual([
      subjectKey('fix: Handle the empty list'),
    ]);
    const codexExec = 'text(await tools.exec_command({cmd:"git -C /w commit -m \\"feat: Add the export button\\""}))';
    expect(commitSubjectsIn(JSON.stringify(codexExec))).toEqual([subjectKey('feat: Add the export button')]);
  });

  it('reads the first line of a heredoc message', () => {
    const cmd = `git commit -m "$(cat <<'EOF'\ndocs: Explain the cache\n\nCo-Authored-By: Claude\nEOF\n)"`;
    expect(commitSubjectsIn(JSON.stringify({ command: cmd }))).toEqual([subjectKey('docs: Explain the cache')]);
  });

  it('ignores commands that only mention commit', () => {
    expect(commitSubjectsIn(JSON.stringify({ command: 'git log --format=%H commit' }))).toEqual([]);
  });
});

describe('creditFromSessions with session links', () => {
  it('a commit of yours linking a Claude session is with Claude', () => {
    const r = creditFromSessions([commit({ claudeSessions: ['session_X'] })], [], new Map());
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Claude'] });
    expect(r.byLink).toBe(1);
  });

  it('a signature outranks the link', () => {
    const r = creditFromSessions([commit({ claudeSessions: ['session_X'], mode: 'with-agent', agents: ['Codex'] })], [], new Map());
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Codex'] });
    expect(r.byLink).toBe(0);
  });

  it('commit-ID evidence outranks the link', () => {
    const r = creditFromSessions([commit({ sha: 'a1b2c3d4e5', claudeSessions: ['session_X'] })], [{ ...codex, commitShas: ['a1b2c3d'] }], new Map());
    expect(r.commits[0]).toMatchObject({ agents: ['Codex'] });
  });

  it('the link outranks a branch', () => {
    const r = creditFromSessions([commit({ claudeSessions: ['session_X'] })], [], new Map(), new Map([['a1', 'Codex']]));
    expect(r.commits[0]).toMatchObject({ agents: ['Claude'] });
  });
});
