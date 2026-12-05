import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import {
  biggestDay, genreOf, goldenHour, isRevert, minutesPerCommit, monthly, nightOwl, openingClosing, prefixOf, trailerSightings, weeklyGrid,
} from '../src/commitStats.js';
import { readCommits } from '../src/connectors/git.js';
import { computeStats } from '../src/stats.js';
import { makeRepo } from './helpers/fixtureRepo.js';
import { useTimeZone } from './helpers/timeZone.js';

let n = 0;
function ac(authoredAt: string, over: Partial<AttributedCommit> = {}): AttributedCommit {
  n++;
  return {
    kind: 'commit', repo: 'example-app', sha: `sha${n}`, subject: 'feat: x', authorName: 'Ada Example', authorEmail: 'ada@example.com',
    authoredAt, isMerge: false, coAuthors: [], files: [], owner: 'you', mode: 'solo', agents: [], models: [], customModels: [], ...over,
  };
}
const agentAuthored = { mode: 'agent-authored' as const, agents: ['Claude'], authorName: 'Claude', authorEmail: 'noreply@anthropic.com' };

describe('prefixOf / isRevert', () => {
  it.each([
    ['feat: add', 'feat'],
    ['fix(api): crash', 'fix'],
    ['FEAT!: breaking', 'feat'],
    ['refactor(web)!: move', 'refactor'],
    ['revert: undo', 'revert'],
    ['Revert "feat: add"', 'other'],
    ['feature: nope', 'other'],
    ['wip', 'other'],
    ['chore:no space still counts', 'chore'],
    ['', 'other'],
  ])('%s → %s', (subject, prefix) => {
    expect(prefixOf(subject)).toBe(prefix);
  });

  it('treats "Revert " and "revert:" as remixes, nothing else', () => {
    expect(isRevert('Revert "feat: add"')).toBe(true);
    expect(isRevert('revert: undo EX-12')).toBe(true);
    expect(isRevert('reverted the thing')).toBe(false);
    expect(isRevert('fix: Revert later')).toBe(false);
  });
});

describe('commit-level stats', () => {
  // Days and hours are the machine's own (America/Chicago here: -06:00, -05:00 from 8 March), whatever offset a commit was stamped with.
  useTimeZone('America/Chicago');
  const commits = [
    ac('2026-01-01T00:30:00-06:00', { subject: 'chore: first' }),
    ac('2026-03-10T15:00:00+00:00', { subject: 'fix: a' }),
    ac('2026-03-10T15:20:00+00:00', { subject: 'fix: b', ...agentAuthored }),
    ac('2026-03-12T03:00:00+00:00', { subject: 'Revert "fix: a"' }),
    ac('2026-03-11T03:00:00-05:00', { subject: 'feat: night', models: ['Claude Opus 5.5'], mode: 'with-agent', agents: ['Claude'] }),
    ac('2026-04-01T07:00:00+00:00', { subject: 'revert: oops', ...agentAuthored }),
    ac('2026-12-31T23:59:00-06:00', { subject: 'docs: last', models: ['Claude Opus 5'], mode: 'with-agent', agents: ['Claude'] }),
  ];

  it('biggest day by local date, ties to the earliest', () => {
    expect(biggestDay(commits)).toEqual({ date: '2026-03-10', commits: 2 });
    expect(biggestDay([ac('2026-05-02T10:00:00-05:00'), ac('2026-05-01T10:00:00-05:00')])).toEqual({ date: '2026-05-01', commits: 1 });
    expect(biggestDay([])).toBeNull();
  });

  it('puts a UTC-stamped commit from the early UTC hours on the previous local day', () => {
    // 03:30 and 04:00 UTC on 3 March are 21:30 and 22:00 on 2 March in Chicago.
    const day = [
      ac('2026-03-03T03:30:00+00:00', agentAuthored),
      ac('2026-03-03T04:00:00+00:00', agentAuthored),
      ac('2026-03-03T10:00:00-06:00'),
    ];
    expect(biggestDay(day)).toEqual({ date: '2026-03-02', commits: 2 });
    // 1 April 02:00 UTC is 31 March local: a March commit.
    expect(monthly([ac('2026-04-01T02:00:00+00:00', agentAuthored)])[2]).toBe(1);
    expect(trailerSightings([ac('2026-03-03T03:30:00+00:00', { models: ['Claude Opus 5'] })])[0]!.first).toBe('2026-03-02');
  });

  it('golden hour counts own-authored commits only, by the local hour, ties to the earliest hour', () => {
    expect(goldenHour(commits)).toEqual({ hour: 0, commits: 1 });
    // 15:00 UTC is 10:00 in Chicago in May, the same hour as the commit stamped 10:30 -05:00.
    expect(goldenHour([ac('2026-05-01T15:00:00Z'), ac('2026-05-01T10:30:00-05:00'), ac('2026-05-01T14:00:00Z'), ac('2026-05-02T16:00:00Z', agentAuthored)])).toEqual({ hour: 10, commits: 2 });
    expect(goldenHour([ac('2026-05-01T10:00:00Z', agentAuthored)])).toBeNull();
  });

  it('night owl: own-authored commits at local hours 0–4, share of all counted commits', () => {
    // 00:30 and 03:00 (local) count; the agent-authored 02:00 does not; the Revert at 03:00 UTC is 22:00 local.
    expect(nightOwl(commits)).toEqual({ commits: 2, pct: 29 });
    // 07:30 UTC is 02:30 in Chicago.
    expect(nightOwl([ac('2026-05-02T07:30:00Z')])).toEqual({ commits: 1, pct: 100 });
    expect(nightOwl([])).toBeNull();
  });

  it('first and last by instant, shown in local date and time', () => {
    const oc = openingClosing(commits)!;
    expect(oc.opening).toEqual({ date: '2026-01-01', time: '00:30', subject: 'chore: first' });
    expect(oc.closing).toEqual({ date: '2026-12-31', time: '23:59', subject: 'docs: last' });
    const utc = openingClosing([ac('2026-06-01T12:00:00-05:00'), ac('2027-01-01T03:00:00+00:00', { subject: 'chore: nye' })])!;
    expect(utc.closing).toEqual({ date: '2026-12-31', time: '21:00', subject: 'chore: nye' });
    expect(openingClosing([])).toBeNull();
  });

  it('genre shares over the fixed prefix list, with revert counted as revert and "Revert " as other', () => {
    const g = genreOf(commits);
    expect(g).toEqual([
      { prefix: 'fix', pct: 28.6 },
      { prefix: 'chore', pct: 14.3 },
      { prefix: 'docs', pct: 14.3 },
      { prefix: 'feat', pct: 14.3 },
      { prefix: 'other', pct: 14.3 },
      { prefix: 'revert', pct: 14.3 },
    ]);
  });

  it('trailer sightings: each built-in model label a commit carried, on its local date, as signed', () => {
    expect(trailerSightings(commits).filter((x) => x.model === 'Claude Opus 5')).toEqual([{ model: 'Claude Opus 5', first: '2026-12-31', uses: 1, signed: true }]);
    const many = Array.from({ length: 15 }, (_, i) => ac(`2026-02-${String(i + 1).padStart(2, '0')}T10:00:00Z`, { models: [`Model ${i}`], customModels: ['Custom 1'] }));
    const d = trailerSightings(many);
    expect(d).toHaveLength(15);
    expect(d.map((x) => x.model)).not.toContain('Custom 1');
  });

  it('minutes per commit over the year so far', () => {
    // 2026 is not a leap year: 525,600 minutes.
    expect(minutesPerCommit(2026, 525_600, new Date('2027-03-01T00:00:00Z'))).toBe(1);
    // On Jan 2 00:00 UTC one day (1,440 minutes) has elapsed.
    expect(minutesPerCommit(2026, 10, new Date('2026-01-02T00:00:00Z'))).toBe(144);
    expect(minutesPerCommit(2026, 0, new Date('2026-06-01T00:00:00Z'))).toBeNull();
  });
});

describe('weeklyGrid', () => {
  it('lays a year out as Sunday-first weeks of 7 with shade 0–4', () => {
    // 2026-01-01 is a Thursday, so it sits in row 4 of week 0.
    const counts = new Map([['2026-01-01', 1], ['2026-01-04', 8], ['2026-12-31', 4]]);
    const g = weeklyGrid(2026, counts);
    expect(g).toHaveLength(53);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g[0]![4]).toBe(1);
    expect(g[1]![0]).toBe(4);
    expect(g[52]![4]).toBe(2);
    expect(g.flat().filter((x) => x > 0)).toHaveLength(3);
  });

  it('caps at 53 columns, folding a 54th partial week into the 53rd', () => {
    // 2028 starts on a Saturday and has 366 days: 31 Dec falls in a 54th column.
    const g = weeklyGrid(2028, new Map([['2028-12-31', 4], ['2028-12-24', 1], ['2028-12-30', 2]]));
    expect(g).toHaveLength(53);
    expect(g[52]![0]).toBe(4);
    expect(g[52]![6]).toBe(2);
  });

  it('is empty when there are no commits', () => {
    expect(weeklyGrid(2026, new Map())).toEqual([]);
  });
});

describe('computeStats wiring and git subjects', () => {
  useTimeZone('America/Chicago');

  it('reads commit subjects from git, keeping year edges by the local date', async () => {
    const repo = await makeRepo([
      // 03:00 UTC on 1 January is 21:00 on 31 December in Chicago: last year.
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-01-01T03:00:00+00:00', message: 'fix: before the year locally\n\nbody', files: { a: '1' } },
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-01-01T00:10:00-06:00', message: 'feat: EX-1 opening', files: { b: '1' } },
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-12-31T23:50:00-06:00', message: 'Revert "feat: EX-1 opening"', files: { c: '1' } },
      // Stamped 2027 in UTC, still New Year's Eve locally.
      { author: 'Ada Example', email: 'ada@example.com', date: '2027-01-01T03:00:00+00:00', message: 'chore: nye in UTC terms', files: { d: '1' } },
      { author: 'Ada Example', email: 'ada@example.com', date: '2027-01-01T06:30:00+00:00', message: 'docs: next year', files: { e: '1' } },
    ]);
    const events = await readCommits(repo, 2026, () => {});
    expect(events.map((e) => e.subject).sort()).toEqual(['Revert "feat: EX-1 opening"', 'chore: nye in UTC terms', 'feat: EX-1 opening']);
  });

  it('computeStats exposes the new fields', () => {
    const s = computeStats({
      year: 2026,
      now: new Date('2027-01-05T00:00:00Z'),
      commits: [ac('2026-03-10T01:00:00-05:00', { subject: 'revert: x' }), ac('2026-03-10T11:00:00-05:00', { subject: 'fix: y' })],
      sessions: [],
      caveats: [],
    });
    expect(s.minutesPerCommit).toBe(262_800);
    expect(s.biggestDay).toEqual({ date: '2026-03-10', commits: 2 });
    expect(s.remixes).toBe(1);
    expect(s.nightOwl).toEqual({ commits: 1, pct: 50 });
    expect(s.goldenHour).toEqual({ hour: 1, commits: 1 });
    expect(s.weeklyGrid).toHaveLength(53);
    expect(s.genre.map((g) => g.prefix)).toEqual(['fix', 'revert']);
    expect(s.openingClosing!.opening.time).toBe('01:00');
  });

  it('computeStats exposes chart data for the card visuals', () => {
    const claude = { mode: 'with-agent' as const, agents: ['Claude'] };
    const s = computeStats({
      year: 2026,
      now: new Date('2027-01-05T00:00:00Z'),
      commits: [
        ac('2026-01-01T03:00:00-06:00'),
        ac('2026-03-08T23:00:00-05:00', claude),
        // UTC stamps: 01:00 and 11:00 on 10 March in Chicago.
        ac('2026-03-10T06:00:00Z', claude),
        ac('2026-03-10T16:00:00Z', { mode: 'with-agent', agents: ['Claude', 'Codex'] }),
        ac('2026-03-12T11:00:00-05:00'),
        // 21:00 on 31 March locally: a March commit at hour 21.
        ac('2026-04-01T02:00:00Z'),
        ac('2026-12-31T22:00:00-06:00', { mode: 'agent-authored', agents: ['Codex'] }),
      ],
      sessions: [],
      caveats: [],
    });
    expect(s.monthly).toEqual([1, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    // Own-authored commits by local hour; the agent-authored one doesn't count.
    expect(s.hourly).toHaveLength(24);
    expect([s.hourly[1], s.hourly[3], s.hourly[11], s.hourly[21], s.hourly[23], s.hourly[22]]).toEqual([1, 1, 2, 1, 1, 0]);
    expect(s.biggestWeek).toEqual([
      { date: '2026-03-07', commits: 0 }, { date: '2026-03-08', commits: 1 }, { date: '2026-03-09', commits: 0 },
      { date: '2026-03-10', commits: 2 }, { date: '2026-03-11', commits: 0 }, { date: '2026-03-12', commits: 1 }, { date: '2026-03-13', commits: 0 },
    ]);
    expect(s.agentCommits).toEqual([{ agent: 'Claude', commits: 3 }, { agent: 'Codex', commits: 2 }]);
  });
});
