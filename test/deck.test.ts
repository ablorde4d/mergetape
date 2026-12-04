import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import { bandRoles, classify, magnumOpus, ticketKeys } from '../src/deckStats.js';
import type { AgentSessionEvent } from '../src/events.js';
import { MUSICIANS, matchMusician, musicianScores, type MusicianInput } from '../src/musicians.js';
import { computeStats } from '../src/stats.js';

let n = 0;
function s(agent: string, minutes: number, over: Partial<AgentSessionEvent> = {}): AgentSessionEvent {
  n++;
  const start = Date.UTC(2026, 2, 1, 0, n);
  return {
    kind: 'agent_session', source: 'agentsview', agent, sessionId: `s${n}`, startedAt: new Date(start).toISOString(),
    endedAt: new Date(start + minutes * 60_000).toISOString(), outputTokens: null, model: null, project: null, ...over,
  };
}
function ac(authoredAt: string, subject: string): AttributedCommit {
  n++;
  return {
    kind: 'commit', repo: 'example-app', sha: `c${n}`, subject, authorName: 'Ada Example', authorEmail: 'ada@example.com',
    authoredAt, isMerge: false, coAuthors: [], files: [], owner: 'you', mode: 'solo', agents: [], models: [], customModels: [],
  };
}

describe('classify (first prompt → keyword classes)', () => {
  it.each([
    ['Plan the settings redesign', ['plan']],
    ['implement the export button', ['build']],
    ['Fix the crash on login', ['fix']],
    ['review PR 42 please', ['review']],
    ['write e2e tests for checkout', ['build', 'test']],
    ['hello', []],
    ['prefix fixture prefetch', []],
  ])('%s', (text, classes) => {
    expect(classify(text)).toEqual(classes);
  });
});

describe('bandRoles', () => {
  it('only agents with at least 10 sessions; medians, shares and a role from the biggest class', () => {
    const sessions = [
      ...Array.from({ length: 10 }, (_, i) => s('Claude', 10 + i, { prompts: i, firstMessage: i < 6 ? 'fix the bug' : 'plan it' })),
      ...Array.from({ length: 12 }, () => s('Codex', 60, { prompts: 3, firstMessage: 'hello there' })),
      ...Array.from({ length: 9 }, () => s('Gemini', 5, { firstMessage: 'review this' })),
    ];
    const roles = bandRoles(sessions);
    expect(roles.map((r) => r.agent)).toEqual(['Codex', 'Claude']);
    expect(roles[1]).toEqual({
      agent: 'Claude', sessions: 10, medianMinutes: 14.5, medianPrompts: 4.5,
      shares: { plan: 40, build: 0, fix: 60, review: 0, test: 0 }, role: 'fix',
    });
    // No class matched: the agent with the longest median session leads.
    expect(roles[0]).toMatchObject({ agent: 'Codex', role: 'lead', medianMinutes: 60 });
  });

  it('leaves out sessions whose source could not say what the first prompt was', () => {
    const unknown = Array.from({ length: 12 }, () => {
      const x = s('Claude', 30);
      delete x.firstMessage;
      return x;
    });
    expect(bandRoles(unknown)).toEqual([]);
  });

  it('an unmatched agent that is not the longest-running one is a session player', () => {
    const sessions = [
      ...Array.from({ length: 10 }, () => s('Claude', 90, { firstMessage: 'hello' })),
      ...Array.from({ length: 10 }, () => s('Codex', 10, { firstMessage: 'hello' })),
    ];
    expect(bandRoles(sessions).map((r) => [r.agent, r.role])).toEqual([['Claude', 'lead'], ['Codex', 'session player']]);
  });
});

describe('magnumOpus', () => {
  it('finds uppercase ticket keys in subjects, any case in branches, skipping look-alikes such as UTF-8', () => {
    expect(ticketKeys('feat: EX-12 add UTF-8 export (EX-13)')).toEqual(['EX-12', 'EX-13']);
    expect(ticketKeys('chore: remove stale http-proxy-3 patch')).toEqual([]);
    expect(ticketKeys('ada/ex-7-settings', { anyCase: true })).toEqual(['EX-7']);
    expect(ticketKeys('bump gpt-5 and sha-256', { anyCase: true })).toEqual([]);
  });

  it('accepts digit-led project keys with at least one letter', () => {
    expect(ticketKeys('fix: 9X-1234 crash on save (EX-5)')).toEqual(['9X-1234', 'EX-5']);
    expect(ticketKeys('ada/9x-77-settings', { anyCase: true })).toEqual(['9X-77']);
    expect(ticketKeys('chore: bump 2026-12 notes')).toEqual([]);
  });

  it('counts a branch key only when a commit subject names the same ticket', () => {
    const junk = ['ada/fix-login-2', 'issue-123', 'release-2026', 'v2-3', 'lodash-4'];
    const sessions = junk.flatMap((b) => Array.from({ length: 5 }, () => s('Claude', 30, { gitBranch: b })));
    expect(magnumOpus([ac('2026-03-02T10:00:00Z', 'feat: something')], sessions)).toBeNull();

    const commits = [ac('2026-03-02T10:00:00Z', 'feat: 9X-4 a')];
    const more = [s('Claude', 30, { gitBranch: 'ada/9x-4-thing' }), s('Claude', 30, { gitBranch: 'ada/fix-login-2' })];
    expect(magnumOpus(commits, more)).toMatchObject({ key: '9X-4', commits: 1, sessions: 1 });
  });

  it('scores commits + 10 × sessions, with dates and weeks', () => {
    const commits = [ac('2026-03-02T10:00:00Z', 'feat: EX-1 a'), ac('2026-03-20T10:00:00Z', 'fix: EX-1 b'), ...Array.from({ length: 15 }, () => ac('2026-05-01T10:00:00Z', 'feat: EX-2'))];
    const sessions = [s('Claude', 30, { gitBranch: 'ada/ex-1-thing', startedAt: '2026-02-27T10:00:00Z' }), s('Claude', 30, { gitBranch: 'ada/EX-1-more' }), s('Claude', 30, { gitBranch: 'main' })];
    expect(magnumOpus(commits, sessions)).toMatchObject({ key: 'EX-1', commits: 2, sessions: 2, first: '2026-02-27', last: '2026-03-20', weeks: 4 });
    // Commits and sessions per week from the first day: 27 Feb + 1 Mar sessions and the 2 Mar commit, then the 20 Mar commit.
    expect(magnumOpus(commits, sessions)!.weekly).toEqual([3, 0, 0, 1]);
    expect(magnumOpus([], [])).toBeNull();
  });

  it('has no session count when no session says what branch it was on', () => {
    const commits = [ac('2026-03-02T10:00:00Z', 'feat: EX-1 a')];
    expect(magnumOpus(commits, [s('Claude', 30)])).toMatchObject({ key: 'EX-1', commits: 1, sessions: null });
    expect(magnumOpus(commits, [])).toMatchObject({ sessions: null });
    expect(magnumOpus(commits, [s('Claude', 30, { gitBranch: null })])).toMatchObject({ sessions: 0 });
  });
});

const base: MusicianInput = { agentShare: 0, peakAgents: 0, soloShare: 0, commits: 100, reworkShare: 0, nightShare: 0, activeShare: 0 };

describe('musicians', () => {
  it('has the rules in order, ending with the fallback', () => {
    expect(MUSICIANS.map((m) => m.id)).toEqual(['duo', 'conductor', 'prolific', 'rework', 'night', 'steady', 'fallback']);
  });

  it.each([
    ['duo', { agentShare: 0.6 }, true],
    ['duo', { agentShare: 0.59 }, false],
    ['conductor', { peakAgents: 10 }, true],
    ['conductor', { peakAgents: 9 }, false],
    ['prolific', { soloShare: 0.7, commits: 2000 }, true],
    ['prolific', { soloShare: 0.9, commits: 1999 }, false],
    ['rework', { reworkShare: 0.5 }, true],
    ['rework', { reworkShare: 0.49 }, false],
    ['night', { nightShare: 0.25 }, true],
    ['night', { nightShare: 0.2 }, false],
    ['steady', { activeShare: 0.8 }, true],
    ['steady', { activeShare: 0.79 }, false],
  ] as const)('%s fires: %j → %s', (id, over, fires) => {
    const rule = MUSICIANS.find((m) => m.id === id)!;
    expect(rule.test({ ...base, ...over }) > 0).toBe(fires);
  });

  it('scores every rule that fired, best first, for the card', () => {
    expect(musicianScores({ ...base, agentShare: 0.9, nightShare: 0.3, activeShare: 0.88 })).toEqual([
      { id: 'duo', score: 1.5 }, { id: 'night', score: 1.2 }, { id: 'steady', score: 1.1 },
    ]);
    expect(musicianScores(base)).toEqual([]);
  });

  it('the furthest past its threshold wins; a second rule that fired is the runner-up', () => {
    // duo: 0.9/0.6 = 1.5; night: 0.3/0.25 = 1.2.
    expect(matchMusician({ ...base, agentShare: 0.9, nightShare: 0.3 })).toEqual({ id: 'duo', runnerUp: 'night' });
  });

  it('ties go to the earlier rule; nothing fired means the session musician, alone', () => {
    expect(matchMusician({ ...base, agentShare: 0.6, peakAgents: 10 })).toEqual({ id: 'duo', runnerUp: 'conductor' });
    expect(matchMusician(base)).toEqual({ id: 'fallback', runnerUp: null });
  });
});

describe('computeStats wiring', () => {
  it('adds band roles, magnum opus and the musician', () => {
    const commits = Array.from({ length: 4 }, (_, i) => ac(`2026-01-0${i + 1}T10:00:00Z`, i < 3 ? 'fix: EX-9' : 'feat: x'));
    const st = computeStats({ year: 2026, commits, sessions: [], caveats: [], now: new Date('2026-01-05T00:00:00Z') });
    expect(st.magnumOpus).toMatchObject({ key: 'EX-9', commits: 3 });
    expect(st.bandRoles).toEqual([]);
    // rework: 75% fixes / 50% = 1.5; steady: 4 active days of 4 elapsed / 80% = 1.25.
    expect(st.musician).toEqual({ id: 'rework', runnerUp: 'steady' });
  });
});
