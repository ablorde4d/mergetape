import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import { bandGuests, bandRoles, classify, magnumOpus, ticketKeys } from '../src/deckStats.js';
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

  it('leaves out sessions with no first prompt (null), as it does sessions whose prompt is unknown', () => {
    const sessions = [
      ...Array.from({ length: 10 }, () => s('Claude', 30, { firstMessage: 'fix it' })),
      ...Array.from({ length: 12 }, () => s('Codex', 30, { firstMessage: null })),
      ...Array.from({ length: 4 }, () => s('Claude', 30, { firstMessage: null })),
    ];
    const roles = bandRoles(sessions);
    expect(roles.map((r) => [r.agent, r.sessions, r.shares.fix])).toEqual([['Claude', 10, 100]]);
  });

  it('agents without a row are guests, with their top-level session count; subagents do not count', () => {
    const sessions = [
      ...Array.from({ length: 10 }, () => s('Claude', 30, { firstMessage: 'fix it' })),
      ...Array.from({ length: 8 }, () => s('Antigravity', 20, { firstMessage: 'plan it' })),
      ...Array.from({ length: 3 }, () => s('Antigravity', 20, { topLevel: false })),
      ...Array.from({ length: 12 }, () => {
        const x = s('Codex', 30);
        delete x.firstMessage;
        return x;
      }),
    ];
    const roles = bandRoles(sessions);
    expect(roles.map((r) => r.agent)).toEqual(['Claude']);
    expect(bandGuests(sessions, roles)).toEqual([{ agent: 'Codex', sessions: 12 }, { agent: 'Antigravity', sessions: 8 }]);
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

  it('leaves one-prompt sessions out, so a branch full of one-shot runs does not outrank sustained work', () => {
    const commits = [...Array.from({ length: 30 }, () => ac('2026-04-01T10:00:00Z', 'feat: EX-1 real work')), ac('2026-05-01T10:00:00Z', 'chore: EX-2 bot')];
    const oneShots = Array.from({ length: 20 }, () => s('Claude', 2, { gitBranch: 'ada/ex-2-bot', prompts: 1 }));
    const real = [s('Claude', 60, { gitBranch: 'ada/ex-1-work', prompts: 6 }), s('Claude', 60, { gitBranch: 'ada/ex-1-work' })];
    expect(magnumOpus(commits, [...oneShots, ...real])).toMatchObject({ key: 'EX-1', commits: 30, sessions: 2 });
  });

  it('has no session count when no session says what branch it was on', () => {
    const commits = [ac('2026-03-02T10:00:00Z', 'feat: EX-1 a')];
    expect(magnumOpus(commits, [s('Claude', 30)])).toMatchObject({ key: 'EX-1', commits: 1, sessions: null });
    expect(magnumOpus(commits, [])).toMatchObject({ sessions: null });
    expect(magnumOpus(commits, [s('Claude', 30, { gitBranch: null })])).toMatchObject({ sessions: 0 });
  });
});

const base: MusicianInput = {
  agentShare: 0, peakAgents: 0, soloShare: 0, commits: 100, reworkShare: 0, nightShare: 0, activeShare: 0,
  surpriseRatio: 0, medianSessionMinutes: null, medianPrompts: null, recognisedModels: 0, bandAgents: 0,
  testShare: 0, docsShare: 0, commitsPerActiveDay: 0, weekendShare: 0,
};

describe('musicians', () => {
  it('defines 32 rules rarest/most specific first, ending with the fallback, each with a cue', () => {
    expect(MUSICIANS).toHaveLength(33);
    expect(MUSICIANS.at(-1)!.id).toBe('fallback');
    for (const m of MUSICIANS) expect(m.cue.length).toBeGreaterThan(5);
    expect(MUSICIANS.find((m) => m.id === 'surprise')).toMatchObject({ artist: 'Beyoncé', archetype: 'The Surprise Drop', why: 'No warning. One day, the whole album.' });
    expect(MUSICIANS.find((m) => m.id === 'weekend')).toMatchObject({ artist: 'Bruce Springsteen', archetype: 'The Weekend Warrior' });
    expect(MUSICIANS.find((m) => m.id === 'factory')).toMatchObject({ artist: 'Max Martin', archetype: 'The Hit Factory' });
  });

  it.each([
    ['duo', { agentShare: 0.6 }, { agentShare: 0.59 }],
    ['conductor', { peakAgents: 10 }, { peakAgents: 9 }],
    ['prolific', { soloShare: 0.7, commits: 2000 }, { soloShare: 0.69, commits: 2000 }],
    ['rework', { reworkShare: 0.5 }, { reworkShare: 0.49 }],
    ['night', { nightShare: 0.25 }, { nightShare: 0.24 }],
    ['steady', { activeShare: 0.8 }, { activeShare: 0.79 }],
    ['surprise', { surpriseRatio: 10 }, { surpriseRatio: 9.9 }],
    ['ambient', { medianSessionMinutes: 180, medianPrompts: 6 }, { medianSessionMinutes: 179, medianPrompts: 6 }],
    ['ambient', { medianSessionMinutes: 180, medianPrompts: 6 }, { medianSessionMinutes: 180, medianPrompts: 6.5 }],
    ['chameleon', { recognisedModels: 8 }, { recognisedModels: 7 }],
    ['chameleon', { bandAgents: 3 }, { bandAgents: 2 }],
    ['perfectionist', { testShare: 0.25 }, { testShare: 0.24 }],
    ['punk', { commitsPerActiveDay: 40 }, { commitsPerActiveDay: 39.9 }],
    ['looper', { medianPrompts: 15 }, { medianPrompts: 14.5 }],
    ['songwriter', { docsShare: 0.15 }, { docsShare: 0.14 }],
    ['weekend', { weekendShare: 0.35 }, { weekendShare: 0.34 }],
    // New 18 archetypes
    ['factory', { factoryKnownHours: 20, factoryAutoShare: 0.3 }, { factoryKnownHours: 20, factoryAutoShare: 0.29 }],
    ['freestyle', { sessionCount: 50, medianSessionMinutes: 15, medianPrompts: 3 }, { sessionCount: 50, medianSessionMinutes: 16, medianPrompts: 3 }],
    ['arranger', { classifiedSessions: 20, planRoleShare: 0.3 }, { classifiedSessions: 20, planRoleShare: 0.29 }],
    ['loyal', { commits: 100, agentShare: 0.7, topAgentShare: 0.9 }, { commits: 100, agentShare: 0.7, topAgentShare: 0.89 }],
    ['earlybird', { morningShare: 0.25 }, { morningShare: 0.24 }],
    ['marathon', { longestStreak: 90 }, { longestStreak: 89 }],
    ['encore', { commits: 50, daysElapsed: 270, q4Share: 0.55 }, { commits: 50, daysElapsed: 270, q4Share: 0.54 }],
    ['minimalist', { linesTouched: 10_000, deleteRatio: 0.6 }, { linesTouched: 10_000, deleteRatio: 0.59 }],
    ['hitmaker', { prefixedCommits: 20, featShare: 0.55 }, { prefixedCommits: 20, featShare: 0.54 }],
    ['houseband', { prefixedCommits: 20, infraShare: 0.3 }, { prefixedCommits: 20, infraShare: 0.29 }],
    ['virtuoso', { prefixedCommits: 20, perfShare: 0.08 }, { prefixedCommits: 20, perfShare: 0.07 }],
    ['remixer', { reverts: 15 }, { reverts: 14 }],
    ['remixer', { commits: 200, reverts: 4 }, { commits: 200, reverts: 3 }],
    ['polyglot', { commits: 50, meaningfulLanguages: 5 }, { commits: 50, meaningfulLanguages: 4 }],
    ['touring', { repoCount: 8, topRepoShare: 0.49 }, { repoCount: 8, topRepoShare: 0.5 }],
    ['concept', { opusCommits: 50, opusWeeks: 12, opusShare: 0.1 }, { opusCommits: 50, opusWeeks: 11, opusShare: 0.1 }],
    ['mastering', { reviewsGiven: 100 }, { reviewsGiven: 99 }],
    ['vault', { bSides: 30 }, { bSides: 29 }],
    ['mixtape', { ticketsShipped: 50, ticketMedianDays: 1 }, { ticketsShipped: 50, ticketMedianDays: 1.5 }],
  ] as const)('%s fires at %j and not at %j', (id, at, below) => {
    const rule = MUSICIANS.find((m) => m.id === id)!;
    expect(rule.test({ ...base, ...at })).toBeGreaterThanOrEqual(1);
    expect(rule.test({ ...base, ...below })).toBe(0);
  });

  it('enforces sample-size gates so tiny datasets do not falsely trigger archetypes', () => {
    expect(MUSICIANS.find((m) => m.id === 'prolific')!.test({ ...base, soloShare: 0.9, commits: 1999 })).toBe(0);
    expect(MUSICIANS.find((m) => m.id === 'ambient')!.test({ ...base, medianSessionMinutes: 600, medianPrompts: null })).toBe(0);
    expect(MUSICIANS.find((m) => m.id === 'factory')!.test({ ...base, factoryKnownHours: 19, factoryAutoShare: 0.9 })).toBe(0);
    expect(MUSICIANS.find((m) => m.id === 'encore')!.test({ ...base, commits: 100, daysElapsed: 200, q4Share: 0.9 })).toBe(0);
    expect(MUSICIANS.find((m) => m.id === 'minimalist')!.test({ ...base, linesTouched: 9999, deleteRatio: 0.9 })).toBe(0);
  });

  it('uses a smooth log2 scale up to 4 (8× threshold), separating heavy outliers instead of tying at 2', () => {
    const conductor = MUSICIANS.find((m) => m.id === 'conductor')!;
    const punk = MUSICIANS.find((m) => m.id === 'punk')!;
    // 33 agents (3.3×) beats 80 commits/day (2×), rather than both tying at a flat 2.00 cap.
    expect(conductor.test({ ...base, peakAgents: 33 })).toBeGreaterThan(punk.test({ ...base, commitsPerActiveDay: 80 }));
    expect(matchMusician({ ...base, peakAgents: 33, commitsPerActiveDay: 80 })).toEqual({ id: 'conductor', runnerUp: 'punk' });
    // Still caps at 4 (8× threshold) so an extreme count cannot blow past everything else.
    expect(conductor.test({ ...base, peakAgents: 200 })).toBe(4);
  });

  it('an exact capped tie goes to the earlier (rarer) rule in the table', () => {
    expect(matchMusician({ ...base, weekendShare: 1, surpriseRatio: 100 })).toEqual({ id: 'surprise', runnerUp: 'weekend' });
    expect(matchMusician({ ...base, peakAgents: 100, surpriseRatio: 100 })).toEqual({ id: 'surprise', runnerUp: 'conductor' });
  });

  it('scores every rule that fired, best first, for the card', () => {
    expect(musicianScores({ ...base, agentShare: 0.9, nightShare: 0.3, activeShare: 0.88 })).toEqual([
      { id: 'duo', score: 1.58 }, { id: 'night', score: 1.26 }, { id: 'steady', score: 1.14 },
    ]);
    expect(musicianScores(base)).toEqual([]);
  });

  it('the furthest past its threshold wins; a second rule that fired is the runner-up', () => {
    // duo: 1 + log2(0.9/0.6) = 1.58; night: 1 + log2(0.3/0.25) = 1.26.
    expect(matchMusician({ ...base, agentShare: 0.9, nightShare: 0.3 })).toEqual({ id: 'duo', runnerUp: 'night' });
  });

  it('nothing fired means the session musician, alone', () => {
    expect(matchMusician(base)).toEqual({ id: 'fallback', runnerUp: null });
  });
});

describe('computeStats wiring', () => {
  it('feeds the new rules from counts only: tests, docs, weekends, the surprise drop, sessions', () => {
    const day = (d: string, subject: string) => ac(`2026-03-${d}T10:00:00Z`, subject);
    // Wed 4 March: 30 test commits; one docs commit on each of 9 other weekdays.
    const commits = [
      ...Array.from({ length: 30 }, () => day('04', 'test: x')),
      ...['02', '03', '05', '06', '09', '10', '11', '12', '13'].map((d) => day(d, 'docs: y')),
    ];
    const sessions = Array.from({ length: 30 }, (_, i) => s(['Claude', 'Codex', 'Gemini'][i % 3]!, 200, { prompts: 4, firstMessage: 'x' }));
    const st = computeStats({ year: 2026, commits, sessions, caveats: [], now: new Date('2026-12-31T00:00:00Z') });
    const ids = st.musicianScores.map((x) => x.id);
    // perfectionist: 30/39 tests; songwriter: 9/39 docs; ambient: 200-minute sessions, 4 prompts;
    // chameleon: three agents with 10 sessions each; surprise: 30 on one day vs 3.9 a day (7.7×, not yet 10).
    expect(ids).toEqual(expect.arrayContaining(['perfectionist', 'songwriter', 'ambient', 'chameleon']));
    expect(ids).not.toContain('surprise');
    expect(ids).not.toContain('weekend');
  });

  it('adds band roles, magnum opus and the musician', () => {
    const commits = Array.from({ length: 4 }, (_, i) => ac(`2026-01-0${i + 1}T10:00:00Z`, i < 3 ? 'fix: EX-9' : 'feat: x'));
    const st = computeStats({ year: 2026, commits, sessions: [], caveats: [], now: new Date('2026-01-05T00:00:00Z') });
    expect(st.magnumOpus).toMatchObject({ key: 'EX-9', commits: 3 });
    expect(st.bandRoles).toEqual([]);
    // rework: 75% fixes / 50% = 1.5; weekend: 2 of 4 commits on Sat 3 and Sun 4 Jan / 35% = 1.43.
    expect(st.musician).toEqual({ id: 'rework', runnerUp: 'weekend' });
  });
});
