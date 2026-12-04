import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import { commitSubjectsIn } from '../src/connectors/agentsviewDb.js';
import type { AgentSessionEvent } from '../src/events.js';
import { creditFromSessions, sessionsToSearch, subjectKey } from '../src/sessionCredit.js';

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
  it('credits the one agent whose session was open when the commit was written', () => {
    const r = creditFromSessions([commit()], [codex], new Map());
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Codex'] });
    expect(r).toMatchObject({ byTime: 1, bySubject: 0, unclear: 0 });
  });

  it('with several agents open, credits the one that ran git commit with this subject', () => {
    const subjects = new Map([['cx', new Set([subjectKey('Fix: handle the empty list!')])]]);
    const r = creditFromSessions([commit()], [codex, claude], subjects);
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Codex'] });
    expect(r.bySubject).toBe(1);
  });

  it('with several agents open and no matching command, credits an unnamed agent', () => {
    const r = creditFromSessions([commit()], [codex, claude], new Map());
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: [] });
    expect(r.unclear).toBe(1);
  });

  it('leaves a commit solo when no session was open, including just before one starts or after it ends', () => {
    const early = commit({ authoredAt: '2026-05-01T10:59:00Z' });
    const late = commit({ authoredAt: '2026-05-01T13:01:00Z' });
    const r = creditFromSessions([early, late], [codex], new Map());
    expect(r.commits.map((c) => c.mode)).toEqual(['solo', 'solo']);
  });

  it('compares times across UTC offsets', () => {
    const r = creditFromSessions([commit({ authoredAt: '2026-05-01T07:00:00-05:00' })], [codex], new Map());
    expect(r.commits[0]!.agents).toEqual(['Codex']);
  });

  it("prefers sessions in the commit's own repo over other projects", () => {
    const elsewhere = session('ot', 'Claude', '2026-05-01T11:00:00Z', '2026-05-01T13:00:00Z', 'other-repo');
    const r = creditFromSessions([commit()], [codex, elsewhere], new Map());
    expect(r.commits[0]).toMatchObject({ agents: ['Codex'] });
    expect(r.byTime).toBe(1);
  });

  it('ignores sessions open for over a week', () => {
    const forever = session('fv', 'Codex', '2026-04-01T00:00:00Z', '2026-05-30T00:00:00Z');
    expect(creditFromSessions([commit()], [forever], new Map()).commits[0]!.mode).toBe('solo');
  });

  it("never touches signed commits or other people's commits", () => {
    const signed = commit({ mode: 'with-agent', agents: ['Claude'] });
    const theirs = commit({ owner: 'other' });
    const r = creditFromSessions([signed, theirs], [codex], new Map());
    expect(r.commits).toEqual([signed, theirs]);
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
