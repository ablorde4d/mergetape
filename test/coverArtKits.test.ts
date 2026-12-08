import { describe, expect, it } from 'vitest';
import { ALL_KITS, kitFor, MIXED, MIXED_BLACK, type Kit } from '../src/render/coverArt/kit.js';
import { inMotion } from '../src/render/coverArt/motion.js';
import { coverScene, dividerScene, sceneFor, scenesIn, type Format, type Scene } from '../src/render/coverArt/scenes.js';
import type { Node } from '../src/render/nodes.js';
import { drawScene } from '../src/render/png.js';
import type { YearStats } from '../src/stats.js';
import { deck, drawn, problemsIn, scenesOf, svgsOf, wordsOf, YEARS } from './fixtures/coverArt.js';
import { sensitiveStats } from './fixtures/stats.js';

/**
 * The kits that take their words from facts.ts and name their marks the same way (marks.ts), held to one set of rules.
 * Each says here what its keys are: the line that tells you what a mark stands for.
 */
const KEYS: Partial<Record<Kit['genre'], Record<string, string>>> = {
  metal: {
    hero: 'a spire a month', credits: 'would be every commit', 'biggest-day': 'a fang a day', 'golden-hour': 'a scar an hour', 'night-owl': 'red is midnight to 5 AM', streak: 'a candle a day', genre: 'would be all your changes', projects: 'a box a project', lines: 'on one scale',
    'b-sides': 'a grave a pull request', cycle: 'a notch a day', 'bug-feature': 'as big as its count', reviews: 'an eye for every 20 pull requests', orchestra: 'the peak with subagents', 'hours-with': 'a segment an hour', 'studio-time': 'one full battery = a year of hours',
    factory: 'the wider the band', discography: 'Claude 2', 'band-roles': '% of sessions', 'magnum-opus': 'commits + agent sessions, week by week',
  },
  electronic: {
    hero: 'a meter a month', credits: 'would be every commit', 'biggest-day': 'a beam a day', 'golden-hour': 'a trace an hour', 'night-owl': 'lime is midnight to 5 AM', streak: 'a light a day', genre: 'would be all your changes', projects: 'a box a project', lines: 'on one scale',
    'b-sides': 'a packet a pull request', cycle: 'a step a day', 'bug-feature': 'as big as its count', reviews: 'a target for every 20 pull requests', orchestra: 'the peak with subagents', 'hours-with': 'a segment an hour', 'studio-time': 'one full battery = a year of hours',
    factory: 'the wider the band', discography: 'Claude 2', 'band-roles': '% of sessions', 'magnum-opus': 'commits + agent sessions, week by week',
  },
  classical: {
    hero: 'a pipe a month', credits: 'would be every commit', 'biggest-day': 'a column a day', 'golden-hour': 'a string an hour', 'night-owl': 'gold is midnight to 5 AM', streak: 'a note a day', genre: 'the whole fan is all your changes', projects: 'a leaf a project', lines: 'on one scale',
    'b-sides': 'a page a pull request', cycle: 'a measure a day', 'bug-feature': 'as big as its count', reviews: 'a pair of opera glasses for every 20 pull requests', orchestra: 'the peak with subagents', 'hours-with': 'a window an hour', 'studio-time': 'one whole violin = a year of hours',
    factory: 'the whole ring is all the hours', discography: 'Claude 2', 'band-roles': '% of sessions', 'magnum-opus': 'commits + agent sessions, week by week',
  },
  rock: {
    hero: 'a peak a month', credits: 'would be every commit', 'biggest-day': 'a stack a day', 'golden-hour': 'a stroke an hour', 'night-owl': 'pink is midnight to 5 AM', streak: 'a stroke a day', genre: 'as big as its share', projects: 'a record a project', lines: 'on one scale',
    'b-sides': 'a ball of paper a pull request', cycle: 'out of 28', 'bug-feature': 'as big as its count', reviews: 'a guitar pick for every 20 pull requests', orchestra: 'the peak with subagents', 'hours-with': 'the hours of your average day', 'studio-time': 'tape right across = a year of hours',
    factory: 'the taller the poster', discography: 'Claude 2', 'band-roles': '% of sessions', 'magnum-opus': 'commits + agent sessions, week by week',
  },
  mixed: {
    hero: 'a bar a month', credits: 'would be every commit', 'biggest-day': 'a bar a day', 'golden-hour': 'a bar an hour', 'night-owl': 'red is midnight to 5 AM', streak: 'a punch a day', genre: 'all your changes', projects: 'a sleeve a project', lines: 'on one scale',
    'b-sides': 'a label a pull request', cycle: 'a square a day', 'bug-feature': 'as big as its count', reviews: 'a check for every 20 pull requests', orchestra: 'the peak with subagents', 'hours-with': 'a slot an hour', 'studio-time': 'one full reel box = a year of hours',
    factory: 'the wider the band', discography: 'Claude 2', 'band-roles': '% of sessions', 'magnum-opus': 'commits + agent sessions, week by week',
  },
};
const s = sensitiveStats();
const t = s.tickets!;
const ratio = (v: number[]) => v.map((x) => Number((x / Math.max(...v)).toFixed(2)));
const kitName = (k: Kit) => ('edition' in k ? `${k.genre}-${k.edition}` : k.genre);

describe.each(ALL_KITS.filter((k) => KEYS[k.genre]).map((k) => [kitName(k), k] as const))('%s', (_name, kit) => {
  const { genre } = kit;
  const draw = (id: string, over: Partial<YearStats> = {}, format: Format = 'story', progress = 1) => sceneFor(deck(over, 'Ada Example', true, 'full').find((c) => c.id === id)!, { format, kit, progress });
  const say = (id: string, over: Partial<YearStats> = {}, format: Format = 'story') => wordsOf(draw(id, over, format)).join(' ').toLowerCase();
  const cover = (over: Partial<YearStats> = {}, without: string[] = [], progress = 1) => coverScene(deck(over).filter((c) => !without.includes(c.id)), { displayName: 'Ada', year: 2026 }, { kit, progress });
  /** How long each mark of a kind was drawn, in drawing order. */
  const sizes = (scene: Scene, kind: string) => [...svgsOf(scene.nodes).join('').matchAll(new RegExp(`class="${kind}" data-h="([\\d.]+)"`, 'g'))].map((m) => Number(m[1]));
  const count = (scene: Scene, kind: string) => (svgsOf(scene.nodes).join('').match(new RegExp(`class="${kind}"`, 'g')) ?? []).length;

  it('captions hold for edge cases', () => {
    const f = { you: { sessions: 1, hours: 5 }, agent: { sessions: 0, hours: 0 }, auto: { sessions: 0, hours: 0 }, unknown: { sessions: 0, hours: 0 }, typedPrompts: 9, agentPrompts: 0 };
    const cases: [string, Partial<YearStats>, string][] = [
      ['hero', { minutesPerCommit: 1 }, 'One every minute'], ['golden-hour', { goldenHour: { hour: 23, commits: 1 } }, '1 commit landed between 11 and midnight.'], ['night-owl', { nightOwl: { commits: 3, pct: 0 } }, 'Under 1% of your year'], ['night-owl', { nightOwl: { commits: 1, pct: 0 } }, 'commit after midnight'],
      ['biggest-day', { biggestDay: { date: '2026-03-10', commits: 1 } }, 'commit in one day'], ['streak', { longestStreak: { days: 1, start: '2026-03-01', end: '2026-03-01' } }, 'day in a row'], ['lines', { lines: { written: 0, deleted: 0 } }, 'Nothing written, nothing cut.'],
      ['lines', { lines: { written: 5, deleted: 9 } }, 'You cut more than you wrote.'], ['lines', { lines: { written: 5, deleted: 0 } }, 'And not one of them cut.'], ['b-sides', { bSides: 1 }, 'pull request never merged'], ['cycle', { tickets: { ...t, medianDays: 40 } }, 'the first 28 days'],
      ['tickets', { tickets: { ...t, completed: 1, withAgents: 1 } }, 'Shipped with your agents.'], ['tickets', { tickets: { ...t, withAgents: 0 } }, 'None with an agent on record.'], ['bug-feature', { tickets: { ...t, bugs: 999, features: 1 } }, '99.9%'], ['bug-feature', { tickets: { ...t, bugs: 0, features: 4 } }, 'no '],
      ['genre', { genre: [{ prefix: 'fix', pct: 99.9 }, { prefix: 'feat', pct: 0.1 }] }, '99.9% of your changes were fixes'], ['reviews', { reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] } }, 'Copilot reviewed 4 of yours.'], ['reviews', { reviews: { given: 1, agentReviewedPrs: [] } }, "someone else's"],
      ['studio-time', { studioTime: { topHours: 8766, allHours: 8766 } }, 'year of nonstop work'], ['studio-time', { studioTime: { topHours: 0.2, allHours: null } }, '<1'], ['studio-time', { studioTime: { topHours: 60, allHours: null } }, '2.5 days of nonstop work.'], ['factory', { factory: f }, 'You started every one of them.'],
      ['factory', { factory: { ...f, agentPrompts: 40 } }, 'None on record as started without you.'], ['prompts', { prompts: { total: 1, perDay: 0 } }, 'Less than a prompt a day.'], ['discography', { modelDebuts: [{ model: 'Claude Opus 5.5', date: '2026-03-10' }] }, 'Made its debut'],
      ['band-roles', { bandRoles: [s.bandRoles[0]!], bandGuests: [] }, ' of one.'], ['magnum-opus', { magnumOpus: { ...s.magnumOpus!, sessions: null } }, 'commits, week by week'],
    ];
    for (const [id, over, words] of cases) expect(say(id, over), `${id}: ${words}`).toContain(words.toLowerCase());
    expect(say('orchestra', { orchestra: { top: { peak: 4, date: '2026-10-14' }, all: { peak: 4, date: '2026-10-14' } } })).not.toContain('subagents');
    expect(say('spend', { spend: { usd: 5, savedUsd: 0, unpricedModels: 0, priceDate: '2026-12-04' } })).not.toContain('caching');
    expect(say('areas')).not.toContain('%');
    expect(say('projects', { projects: { source: 'folders', total: 1, rows: [{ name: 'web', public: false, commits: 10, agentShare: 0, firstMonth: 1, lastMonth: 2, leadAgent: null }] } })).not.toContain('%');
  });

  it('the cover names who was on the record, and says "no features" only when no commit had an agent', () => {
    const solo = { commits: { ...s.commits, solo: s.commits.total, withAgents: 0, agentAuthored: 0, unnamedAgent: 0 }, agentsCredited: [], agentCommits: [] };
    expect(wordsOf(cover()).join(' ')).toContain('feat. Claude');
    expect(wordsOf(cover(solo)).join(' ')).toContain('No features. All you.');
    expect(wordsOf(cover({}, ['credits'])).join(' ')).toContain('feat. your agents');
    expect(wordsOf(cover({}, ['credits', 'hero'])).join(' ')).toContain('feat. your agents');
  });

  it('every key to the artwork is on both formats, and words that matter are never cut', () => {
    for (const [id, key] of Object.entries(KEYS[genre]!)) for (const format of ['story', 'square'] as const) expect(say(id, {}, format), `${id} ${format}`).toContain(key.toLowerCase());
    const wild = drawn(kit, deck({ ...YEARS['a wild year']!.stats, orchestra: { top: { peak: 123_456, date: '2026-12-31' }, all: { peak: 123_456_789, date: '2026-12-31' } } }, 'Ada Example', true, 'full'));
    const square = (id: string) => wordsOf(sceneFor(wild.find((c) => c.id === id)!, { format: 'square', kit, progress: 1 })).join(' ').toLowerCase();
    for (const [id, label] of [['orchestra', 'the peak with subagents'], ['b-sides', 'pull requests never merged'], ['bug-feature', 'bugs fixed : features shipped'], ['reviews', 'pull requests reviewed'], ['factory', 'your agents 987,000 h'], ['genre', 'refactor 99%']] as const) expect(square(id), id).toContain(label);
  });

  it('long names stay apart and absurd counts stay readable', async () => {
    const names = Array.from({ length: 6 }, (_, i) => `An Extremely Long Coding Assistant ${i}`);
    const over = { agentsCredited: names, agentCommits: names.map((agent, i) => ({ agent, commits: 1000 - i })), lines: { written: 1_234_567_890_123, deleted: 1_000_000_000_000 }, tickets: { ...t, completed: 1_234_567_890_123 } };
    for (const format of ['story', 'square'] as const) {
      for (const i of [0, 1, 2, 3, 4]) expect(say('credits', over, format)).toContain(names[i]!.toLowerCase());
      for (const id of ['credits', 'lines', 'tickets']) expect(await problemsIn(id, draw(id, over, format), format)).toEqual([]);
    }
  });

  it('lengths are in proportion, and nothing is drawn for zero', () => {
    const monthly = [100, 50, 25, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const week = [0, 0, 25, 100, 50, 0, 0].map((commits, i) => ({ date: `2026-03-${String(7 + i).padStart(2, '0')}`, commits }));
    const hourly = Array.from({ length: 24 }, (_, i) => ({ 2: 50, 22: 100 })[i] ?? 0);
    const one = { you: { sessions: 1, hours: 1 }, agent: { sessions: 1, hours: 74 }, auto: { sessions: 1, hours: 25 }, unknown: { sessions: 0, hours: 0 }, typedPrompts: 9, agentPrompts: 9 };
    for (const format of ['story', 'square'] as const) {
      expect(ratio(sizes(draw('hero', { monthly }, format), 'month')), format).toEqual([1, 0.5, 0.25]);
      expect(ratio(sizes(draw('biggest-day', { biggestWeek: week }, format), 'day'))).toEqual([0.25, 1, 0.5]);
      expect(ratio(sizes(draw('golden-hour', { hourly, goldenHour: { hour: 22, commits: 100 } }, format), 'hour'))).toEqual([0.5, 1]);
      const late = draw('night-owl', { hourly }, format);
      expect(sizes(late, 'late')[0]! / sizes(late, 'hour')[0]!).toBeCloseTo(0.5, 1);
      expect(ratio(sizes(draw('lines', { lines: { written: 1000, deleted: 250 } }, format), 'line'))).toEqual([1, 0.25]);
      expect(sizes(draw('lines', { lines: { written: 1000, deleted: 0 } }, format), 'line')).toHaveLength(1);
      expect(ratio(sizes(draw('magnum-opus', { magnumOpus: { ...s.magnumOpus!, weekly: [10, 5, 0, 20] } }, format), 'week'))).toEqual([0.5, 0.25, 1]);
      expect(ratio(sizes(draw('credits', { agentCommits: [{ agent: 'Claude', commits: s.commits.total / 2 }, { agent: 'Codex', commits: s.commits.total / 4 }] }, format), 'share')).slice(0, 2)).toEqual([1, 0.5]);
      expect(ratio(sizes(draw('band-roles', { bandRoles: [{ ...s.bandRoles[0]!, shares: { plan: 0, build: 80, fix: 40, review: 0, test: 20 } }] }, format), 'role'))).toEqual([1, 0.5, 0.25]);
      expect(ratio(sizes(draw('studio-time', { studioTime: { topHours: 8766 * 2.25, allHours: null } }, format), 'year'))).toEqual([1, 1, 0.25]);
      expect(ratio(sizes(draw('factory', { factory: one }, format), 'who'))).toEqual([0.01, 1, 0.34]);
      expect(sizes(draw('hours-with', { agentSessions: { ...s.agentSessions!, hours: 338 * 6.5 }, daysElapsed: 338 }, format), 'open').reduce((a, b) => a + b, 0)).toBeCloseTo(6.5, 1);
      expect(sizes(draw('cycle', { tickets: { ...t, medianDays: 3.5 } }, format), 'workday').reduce((a, b) => a + b, 0)).toBeCloseTo(3.5, 1);
      // Badges are as big as their share by area; a fan's blades by angle.
      const kinds = sizes(draw('genre', { genre: [{ prefix: 'fix', pct: 60 }, { prefix: 'feat', pct: 15 }] }, format), 'kind');
      expect((kinds[1]! / kinds[0]!) ** (genre === 'rock' ? 2 : 1)).toBeCloseTo(0.25, 2);
      // These are drawn as big as their number by area, so their reach goes with the square root.
      const versus = draw('bug-feature', { tickets: { ...t, bugs: 25, features: 100 } }, format);
      expect((sizes(versus, 'bugs')[0]! / sizes(versus, 'features')[0]!) ** 2).toBeCloseTo(0.25, 2);
      // Equal counts cover equal areas: whole discs, or the same outline.
      const even = svgsOf(draw('bug-feature', { tickets: { ...t, bugs: 9, features: 9 } }, format).nodes).join('');
      const outline = (kind: string) => new RegExp(`class="${kind}" data-h="([\\d.]+)"(?:><circle cx="[\\d.]+" cy="[\\d.]+" r="\\1"| d="M([^"]*)")`).exec(even)!;
      expect(outline('bugs')[1]).toBe(outline('features')[1]);
      expect(outline('bugs')[2]?.split('L').length).toBe(outline('features')[2]?.split('L').length);
      expect(count(draw('bug-feature', { tickets: { ...t, bugs: 0, features: 10 } }, format), 'bugs')).toBe(0);
    }
    expect(ratio(sizes(cover({ monthly }), 'month'))).toEqual([1, 0.5, 0.25]);
  });

  it('counts are counts, or one mark for several with the last cut to its part', () => {
    expect(count(draw('streak', { longestStreak: { days: 203, start: '2026-01-01', end: '2026-07-22' } }), 'streak')).toBe(203);
    expect(count(draw('projects', { projects: { ...s.projects!, total: 18 } }), 'project')).toBe(18);
    const many = draw('reviews', { reviews: { given: 1532, agentReviewedPrs: [] } });
    expect([count(many, 'review'), count(many, 'part')]).toEqual([77, 1]);
    expect(count(draw('reviews', { reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] } }), 'review')).toBe(0);
    for (const days of [1, 2, 5, 47, 366]) expect(count(draw('streak', { longestStreak: { days, start: '2026-01-01', end: '2026-12-31' } }, 'square'), 'streak')).toBe(days);
    for (const peak of [1, 2, 3, 12, 60]) expect(count(draw('orchestra', { orchestra: { top: { peak, date: '2026-10-14' }, all: null } }, 'square'), 'lit')).toBe(peak);
    const closed = draw('b-sides', { bSides: 23 });
    expect([count(closed, 'closed'), count(closed, 'part')]).toEqual([23, 0]);
    const band = draw('orchestra', { orchestra: { top: { peak: 9, date: '2026-10-14' }, all: { peak: 31, date: '2026-10-14' } } });
    expect([count(band, 'lit'), count(band, 'dim')]).toEqual([9, 22]);
    expect(count(draw('discography'), 'model')).toBe(s.modelDebuts.length);
  });

  it('nothing is drawn past the edge of its own drawing, however busy the year', () => {
    const out: string[] = [];
    for (const year of ['round the clock', 'a wild year', 'one commit']) {
      const { stats, level } = YEARS[year]!;
      for (const format of ['story', 'square'] as const) {
        for (const card of drawn(kit, deck(stats, 'Ada Example', true, level ?? 'full'))) {
          for (const svg of svgsOf(sceneFor(card, { format, kit, progress: 1 }).nodes)) {
            const [, w, h] = /width="([\d.]+)" height="([\d.]+)"/.exec(svg)!.map(Number) as [number, number, number];
            for (const [, x, y, rw, rh] of svg.matchAll(/<rect (?:class="[^"]*" (?:data-h="[^"]*" )?)?x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"(?![^>]*transform)/g)) {
              if (svg.includes('translate(') || svg.includes('rotate(')) continue;
              if (Number(x) < -2 || Number(y) < -2 || Number(x) + Number(rw) > w + 2 || Number(y) + Number(rh) > h + 2) out.push(`${year} ${card.id} ${format}: ${x},${y} ${rw}x${rh} in ${w}x${h}`);
            }
          }
        }
      }
    }
    expect(out.slice(0, 8)).toEqual([]);
  });

  it('titles never move up or down, and every card, the cover and a divider draw different pictures partway in', async () => {
    const cards = deck({}, 'Ada Example', true, 'full');
    const all: [string, (p: number) => Scene][] = [...drawn(kit, cards).map((c): [string, (p: number) => Scene] => [c.id, (progress) => sceneFor(c, { format: 'story', kit, progress })]), ['cover', (p) => cover({}, [], p)], ['side B', () => dividerScene('B', cards, kit)]];
    for (const [id, at] of all) {
      expect(JSON.stringify(inMotion(at(0.05).nodes, 0.05)), id).not.toContain('translateY');
      expect((await drawScene(at(0.2), kit, 'story', 0.2)).equals(await drawScene(at(1), kit, 'story', 1)), id).toBe(false);
    }
  });

  it('every ink of type comes from the kit', () => {
    const inks = new Set<unknown>(Object.values(kit.inks));
    const walk = (id: string) => (x: Node): void => { if (x.props.style?.color !== undefined && !x.props.hidden) expect(inks.has(x.props.style.color), `${id} ${String(x.props.style.color)}`).toBe(true); if (Array.isArray(x.props.children)) (x.props.children as Node[]).forEach(walk(id)); };
    for (const format of ['story', 'square'] as const) for (const [id, scene] of scenesOf(kit, deck({}, 'Ada Example', true, 'full'), format, 'Ada Example')) scene.nodes.forEach(walk(id));
  });
});

describe('mixed edition checks', () => {
  it('draws every card id electronic draws, uses real commit-kind shares on the cover, and enables black label for --genre mixed', () => {
    const electronic = ALL_KITS.find((k) => k.genre === 'electronic')!;
    expect(kitFor('mixed')).toBe(MIXED_BLACK);
    for (const kit of [MIXED, MIXED_BLACK]) {
      expect([...scenesIn(kit)].sort()).toEqual([...scenesIn(electronic)].sort());
      const withGenre = wordsOf(coverScene(deck({}, 'Ada Example', true, 'full'), { displayName: 'Ada Example', year: 2026 }, { kit, progress: 1 })).join(' ');
      expect(withGenre).toContain('COMMIT MIX');
      expect(withGenre).toContain('OTHER');
      const withoutGenre = wordsOf(coverScene(deck({}, 'Ada Example', true, 'full').filter((c) => c.id !== 'genre'), { displayName: 'Ada Example', year: 2026 }, { kit, progress: 1 })).join(' ');
      expect(withoutGenre).not.toContain('COMMIT MIX');
    }
  });
});
