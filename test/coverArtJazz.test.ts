import { describe, expect, it } from 'vitest';
import { ALL_KITS, type JazzKit } from '../src/render/coverArt/kit.js';
import { inMotion } from '../src/render/coverArt/motion.js';
import { coverScene, dividerScene, sceneFor, type Format, type Scene } from '../src/render/coverArt/scenes.js';
import type { Node } from '../src/render/nodes.js';
import { drawScene } from '../src/render/png.js';
import type { YearStats } from '../src/stats.js';
import { deck, drawn, problemsIn, scenesOf, svgsOf, wordsOf, YEARS } from './fixtures/coverArt.js';
import { sensitiveStats } from './fixtures/stats.js';

const kit = ALL_KITS.find((k): k is JazzKit => k.genre === 'jazz')!;
const s = sensitiveStats();
const draw = (id: string, over: Partial<YearStats> = {}, format: Format = 'story', progress = 1) => sceneFor(deck(over, 'Ada Example', true, 'full').find((c) => c.id === id)!, { format, kit, progress });
const say = (id: string, over: Partial<YearStats> = {}, format: Format = 'story') => wordsOf(draw(id, over, format)).join(' ');
/** The numbers one attribute takes on every mark of a class, over all the card's drawings. */
const marks = (scene: Scene, kind: string, attr: string) =>
  [...svgsOf(scene.nodes).join('').matchAll(new RegExp(`class="${kind}"[^>]*`, 'g'))].map(([tag]) => Number(new RegExp(` ${attr}="([\\d.]+)"`).exec(tag)?.[1]));
const count = (scene: Scene, kind: string) => (svgsOf(scene.nodes).join('').match(new RegExp(`class="${kind}"`, 'g')) ?? []).length;
const ratio = (v: number[]) => v.map((x) => Number((x / Math.max(...v)).toFixed(2)));
const cover = (over: Partial<YearStats> = {}, without: string[] = []) => coverScene(deck(over).filter((c) => !without.includes(c.id)), { displayName: 'Ada', year: 2026 }, { kit, progress: 1 });

describe('jazz words are true', () => {
  it('the cover lists who played, and calls it a solo only when no commit had an agent', () => {
    const solo = { commits: { ...s.commits, solo: s.commits.total, withAgents: 0, agentAuthored: 0, unnamedAgent: 0 }, agentsCredited: [], agentCommits: [] };
    expect(wordsOf(cover())).toEqual(expect.arrayContaining(['ada', 'leader', 'claude', 'in the band']));
    expect(wordsOf(cover(solo))).toEqual(expect.arrayContaining(['nobody else', 'solo']));
    expect(wordsOf(cover({}, ['credits']))).toEqual(expect.arrayContaining(['your agents', 'in the band']));
    expect(wordsOf(cover({ agentsCredited: ['Antigravity', 'Claude', 'Codex', 'Copilot', 'Cursor', 'Devin'] }))).toContain('and 4 more');
    expect(wordsOf(cover({ monthly: [] })).join(' ')).not.toContain('bar');
  });

  it('captions hold for edge cases', () => {
    const t = s.tickets!;
    const f = { you: { sessions: 1, hours: 5 }, agent: { sessions: 0, hours: 0 }, auto: { sessions: 0, hours: 0 }, unknown: { sessions: 0, hours: 0 }, typedPrompts: 9, agentPrompts: 0 };
    const cases: [string, Partial<YearStats>, string][] = [
      ['hero', { minutesPerCommit: 1 }, 'One every minute'], ['golden-hour', { goldenHour: { hour: 11, commits: 1 } }, '1 commit landed between 11 and noon.'], ['night-owl', { nightOwl: { commits: 3, pct: 0 } }, 'Under 1% of your year'],
      ['biggest-day', { biggestDay: { date: '2026-03-10', commits: 1 } }, 'commit in one day'], ['lines', { lines: { written: 0, deleted: 0 } }, 'Nothing written, nothing cut.'], ['lines', { lines: { written: 5, deleted: 9 } }, 'You cut more than you wrote.'],
      ['lines', { lines: { written: 5, deleted: 0 } }, 'And not one of them cut.'], ['b-sides', { bSides: 1 }, 'pull request never merged'], ['cycle', { tickets: { ...t, medianDays: 40 } }, 'the first 28 days'],
      ['bug-feature', { tickets: { ...t, bugs: 0, features: 4 } }, 'No bugs. All new tunes.'], ['bug-feature', { tickets: { ...t, bugs: 999, features: 1 } }, '99.9% bugs.'], ['reviews', { reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] } }, 'Copilot reviewed 4 of yours.'],
      ['reviews', { reviews: { given: 1, agentReviewedPrs: [] } }, "someone else's session."], ['orchestra', { orchestra: { top: { peak: 1, date: '2026-10-14' }, all: null } }, 'a circle an agent'],
      ['studio-time', { studioTime: { topHours: 8766, allHours: 8766 } }, 'year of nonstop work'], ['studio-time', { studioTime: { topHours: 0.2, allHours: null } }, '<1'], ['factory', { factory: f }, 'You started every one of them.'],
      ['factory', { factory: { ...f, agentPrompts: 40 } }, 'None on record as started without you.'], ['prompts', { prompts: { total: 1, perDay: 0 } }, 'Less than a prompt a day.'], ['discography', { modelDebuts: [{ model: 'Claude Opus 5.5', date: '2026-03-10' }] }, 'Made its debut'],
      ['band-roles', { bandRoles: [s.bandRoles[0]!], bandGuests: [] }, 'A band of one.'], ['magnum-opus', { magnumOpus: { ...s.magnumOpus!, sessions: null } }, 'commits, week by week'],
    ];
    for (const [id, over, words] of cases) expect(say(id, over), `${id}: ${words}`).toContain(words);
    expect(say('orchestra', { orchestra: { top: { peak: 4, date: '2026-10-14' }, all: { peak: 4, date: '2026-10-14' } } })).not.toMatch(/subagents/i);
    expect(say('spend', { spend: { usd: 5, savedUsd: 0, unpricedModels: 0, priceDate: '2026-12-04' } })).not.toContain('Caching');
    expect(say('areas')).not.toContain('%');
  });

  it('every key to the artwork is on both formats, whole', () => {
    const keys: Record<string, string> = {
      hero: 'a note a month', credits: 'would be every commit', 'biggest-day': 'a spike a day', 'golden-hour': 'a ray an hour', 'night-owl': 'yellow is midnight to 5 AM', streak: 'a tile a day', genre: 'the whole record is all your changes', projects: 'a stripe a project',
      lines: 'on one scale', 'b-sides': 'a cross a pull request', cycle: 'a block a day, out of 28', 'bug-feature': 'as big as its count', reviews: 'a chair for every 20 pull requests', orchestra: 'the peak with', 'hours-with': 'a ring an hour',
      'studio-time': 'a stripe right across = a year of hours', factory: 'the wider the block, the more hours', discography: 'Claude 2', 'band-roles': '% of sessions', 'magnum-opus': 'commits + agent sessions, week by week',
    };
    for (const [id, key] of Object.entries(keys)) for (const format of ['story', 'square'] as const) expect(say(id, {}, format), `${id} ${format}`).toContain(key);
    // A key cut short explains nothing, however big the year.
    const wild = drawn(kit, deck({ ...YEARS['a wild year']!.stats, orchestra: { top: { peak: 123_456, date: '2026-12-31' }, all: { peak: 123_456_789, date: '2026-12-31' } } }, 'Ada Example', true, 'full'));
    for (const card of wild) for (const line of wordsOf(sceneFor(card, { format: 'square', kit, progress: 1 }))) if (/^(a |filled|the |both |each |%|commits)/.test(line)) expect(line, card.id).not.toMatch(/…$/);
    const square = (id: string) => wordsOf(sceneFor(wild.find((c) => c.id === id)!, { format: 'square', kit, progress: 1 })).join(' ');
    for (const [id, label] of [['b-sides', 'pull requests never merged'], ['bug-feature', 'bugs fixed : features shipped'], ['reviews', 'pull requests reviewed'], ['factory', 'your agents 987,000 h'], ['genre', 'refactor 99%']] as const) expect(square(id), id).toContain(label);
  });
});

it('long names stay apart and absurd counts stay readable', async () => {
  const names = Array.from({ length: 6 }, (_, i) => `An Extremely Long Coding Assistant Name ${i}`);
  const over = { agentsCredited: names, agentCommits: names.map((agent, i) => ({ agent, commits: 1000 - i })), lines: { written: 1_234_567_890_123, deleted: 1_000_000_000_000 }, tickets: { ...s.tickets!, completed: 1_234_567_890_123 } };
  for (const format of ['story', 'square'] as const) {
    for (const i of [0, 1, 2, 3, 4]) expect(say('credits', over, format)).toContain(names[i]!.toLowerCase());
    for (const id of ['credits', 'lines', 'tickets']) expect(await problemsIn(id, draw(id, over, format), format)).toEqual([]);
  }
});

describe('jazz marks come from numbers', () => {
  it('lengths and heights are in proportion, and nothing is drawn for zero', () => {
    const monthly = [100, 50, 25, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(ratio(marks(draw('hero', { monthly }), 'note', 'height'))).toEqual([1, 0.5, 0.25]);
    expect(ratio(marks(cover({ monthly }), 'month', 'height'))).toEqual([1, 0.5, 0.25]);
    const week = [0, 0, 25, 100, 50, 0, 0].map((commits, i) => ({ date: `2026-03-${String(7 + i).padStart(2, '0')}`, commits }));
    expect(ratio(marks(draw('biggest-day', { biggestWeek: week }), 'spike', 'data-h'))).toEqual([0.25, 1, 0.5]);
    const hourly = Array.from({ length: 24 }, (_, i) => ({ 2: 50, 22: 100 })[i] ?? 0);
    expect(ratio(marks(draw('golden-hour', { hourly, goldenHour: { hour: 22, commits: 100 } }), 'ray', 'height'))).toEqual([0.5, 1]);
    const late = draw('night-owl', { hourly });
    expect([...marks(late, 'late', 'height'), ...marks(late, 'pipe', 'height')].map((v, _, all) => Math.round((v / Math.max(...all)) * 100))).toEqual([50, 100]);
    expect(ratio(marks(draw('lines', { lines: { written: 1000, deleted: 250 } }), 'column', 'height'))).toEqual([1, 0.25]);
    expect(count(draw('lines', { lines: { written: 1000, deleted: 0 } }), 'column')).toBe(1);
    expect(ratio(marks(draw('magnum-opus', { magnumOpus: { ...s.magnumOpus!, weekly: [10, 5, 0, 20] } }), 'week', 'height'))).toEqual([0.5, 0.25, 1]);
    expect(marks(draw('genre', { genre: [{ prefix: 'fix', pct: 60 }, { prefix: 'feat', pct: 30 }] }), 'wedge', 'data-share')).toEqual([0.6, 0.3]);
    const bars = draw('credits', { agentCommits: [{ agent: 'Claude', commits: s.commits.total / 2 }, { agent: 'Codex', commits: s.commits.total / 4 }] }).nodes.filter((x) => x.props.anim === 'fill').map((x) => x.props.style!.width as number);
    expect(bars.slice(0, 2)).toEqual([540, 270]);
    const roles = draw('band-roles', { bandRoles: [{ ...s.bandRoles[0]!, shares: { plan: 0, build: 80, fix: 40, review: 0, test: 20 } }] }).nodes.filter((x) => x.props.anim === 'grow').map((x) => x.props.style!.height as number);
    expect(ratio(roles)).toEqual([1, 0.5, 0.25]);
  });

  it('no mark is cut off by the edge of its own drawing, even in a year where every hour is as busy as the next', () => {
    const over = { hourly: Array<number>(24).fill(500), goldenHour: { hour: 12, commits: 500 }, nightOwl: { commits: 2500, pct: 21 } };
    for (const format of ['story', 'square'] as const) {
      const svg = svgsOf(draw('golden-hour', over, format).nodes).find((x) => x.includes('class="ray"'))!;
      const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg)!.map(Number);
      const tops = marks(draw('golden-hour', over, format), 'ray', 'y');
      expect(tops).toHaveLength(24);
      // Each ray is drawn upright and turned about the middle, so its reach has to fit both ways.
      for (const y of tops) expect(h! / 2 - y, format).toBeLessThanOrEqual(Math.min(w!, h!) / 2 + 1);
      const late = draw('night-owl', over, format);
      const moon = [...svgsOf(late.nodes).join('').matchAll(/<circle cx="[\d.]+" cy="([\d.]+)" r="([\d.]+)"/g)][0]!;
      expect(Math.min(...marks(late, 'late', 'y')), format).toBeGreaterThan(Number(moon[1]) + Number(moon[2]));
    }
  });

  it('areas are in proportion to bugs and features', () => {
    const scene = draw('bug-feature', { tickets: { ...s.tickets!, bugs: 25, features: 100 } });
    expect((marks(scene, 'bugs', 'data-r')[0]! / marks(scene, 'features', 'data-r')[0]!) ** 2).toBeCloseTo(0.25, 2);
    expect(count(draw('bug-feature', { tickets: { ...s.tickets!, bugs: 0, features: 10 } }), 'bugs')).toBe(0);
  });

  it('counts are counts, or one mark for several with the last cut to its part', () => {
    expect(count(draw('streak', { longestStreak: { days: 200, start: '2026-01-01', end: '2026-07-19' } }), 'tile')).toBe(200);
    expect(count(draw('projects', { projects: { ...s.projects!, total: 18 } }), 'stripe')).toBe(18);
    const days = marks(draw('cycle', { tickets: { ...s.tickets!, medianDays: 3.5 } }), 'day', 'width');
    expect(days.reduce((a, b) => a + b, 0) / Math.max(...days)).toBeCloseTo(3.5, 1);
    const chairs = draw('reviews', { reviews: { given: 1532, agentReviewedPrs: [] } });
    expect([count(chairs, 'chair'), count(chairs, 'part')]).toEqual([77, 1]);
    expect(count(draw('reviews', { reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] } }), 'chair')).toBe(0);
    const crosses = draw('b-sides', { bSides: 121 });
    expect([count(crosses, 'cross'), count(crosses, 'part')]).toEqual([61, 1]);
    const band = draw('orchestra', { orchestra: { top: { peak: 9, date: '2026-10-14' }, all: { peak: 31, date: '2026-10-14' } } });
    expect([count(band, 'filled'), count(band, 'open')]).toEqual([9, 22]);
    expect(count(draw('discography'), 'model')).toBe(s.modelDebuts.length);
  });

  it('hours: a ring an hour, a stripe a year and a wall divided by who started the work', () => {
    expect(marks(draw('hours-with', { agentSessions: { ...s.agentSessions!, hours: 338 * 6.5 }, daysElapsed: 338 }), 'ring', 'data-share')).toEqual([1, 1, 1, 1, 1, 1, 0.5]);
    expect(marks(draw('studio-time', { studioTime: { topHours: 8766 * 2.25, allHours: null } }), 'year', 'width')).toEqual([1080, 1080, 270]);
    const wall = draw('factory', { factory: { ...s.factory!, you: { sessions: 1, hours: 1 }, agent: { sessions: 1, hours: 74 }, auto: { sessions: 1, hours: 25 }, unknown: { sessions: 0, hours: 0 } } });
    expect([0, 1, 2].map((i) => marks(wall, `who-${i}`, 'width')[0])).toEqual([10.8, 799.2, 270]);
  });
});

describe('jazz in motion', () => {
  const cards = deck({}, 'Ada Example', true, 'full');
  const all: [string, (p: number) => Scene][] = [
    ...drawn(kit, cards).map((c): [string, (p: number) => Scene] => [c.id, (progress) => sceneFor(c, { format: 'story', kit, progress })]),
    ['cover', (progress) => coverScene(cards, { displayName: 'Ada', year: 2026 }, { kit, progress })], ['side B', () => dividerScene('B', cards, kit)],
  ];

  it('titles come in from the side, so nothing crosses the line below, and are there from the first frame', () => {
    for (const [id, at] of all) {
      for (const p of [0, 0.05, 0.4]) {
        const titles = inMotion(at(p).nodes, p).filter((x) => x.props.anim === 'slide');
        expect(titles.length, id).toBeGreaterThan(0);
        for (const t of titles) { expect(t.props.style!.transform, id).toMatch(/^translateX\(-[\d.]+px\)$/); expect(t.props.style!.opacity, id).toBeUndefined(); }
      }
    }
  });

  it('every card, the cover and the dividers draw different pictures partway in', async () => {
    for (const [id, at] of all) expect((await drawScene(at(0.2), kit, 'story', 0.2)).equals(await drawScene(at(1), kit, 'story', 1)), id).toBe(false);
  });

  it('every ink of type comes from the kit', () => {
    const inks = new Set<unknown>(Object.values(kit.inks));
    const walk = (id: string) => (x: Node): void => { for (const c of [x.props.style?.color, x.props.style?.backgroundColor]) if (c !== undefined) expect(inks.has(c), `${id} ${String(c)}`).toBe(true); if (Array.isArray(x.props.children)) (x.props.children as Node[]).forEach(walk(id)); };
    for (const format of ['story', 'square'] as const) for (const [id, scene] of scenesOf(kit, cards, format, 'Ada Example')) scene.nodes.forEach(walk(id));
  });
});
