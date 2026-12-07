import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { buildCards, CARD_IDS, exactShare, type Card } from '../src/cards.js';
import { DEFAULT_GENRE, GENRES } from '../src/genres.js';
import { MUSICIANS } from '../src/musicians.js';
import { ALL_KITS, kitFor, type RapKit } from '../src/render/coverArt/kit.js';
import { inMotion } from '../src/render/coverArt/motion.js';
import { MIN_TEXT } from '../src/render/coverArt/parts.js';
import { artboard, coverScene, sceneFor, scenesIn, type Format } from '../src/render/coverArt/scenes.js';
import { cutType, FAMILY, inkSpan, textWidth, wrapType } from '../src/render/coverArt/type.js';
import { shareOut } from '../src/render/coverArt/words.js';
import { renderHtml } from '../src/render/html.js';
import type { Node } from '../src/render/nodes.js';
import { drawScene, renderCoverPng, renderDividerPng, renderPng } from '../src/render/png.js';
import { planVideo } from '../src/render/video.js';
import { filterStats } from '../src/share.js';
import type { YearStats } from '../src/stats.js';
import { contrast, deck, drawn, problemsIn, roles, scenesOf, svgsOf, toSvg, wordsOf, YEARS } from './fixtures/coverArt.js';
import { CANARIES, sensitiveStats } from './fixtures/stats.js';

// The rap cards are checked here; what every kit must do runs over all of them.
const kit = kitFor('hiphop') as RapKit;
const s = sensitiveStats();

describe.each(ALL_KITS.map((k) => [k.genre, k] as const))('%s: every scene, at both sizes, in ordinary and extreme years', (_genre, kit) => {
  for (const [label, { stats, name, artists, level }] of Object.entries(YEARS)) {
    for (const format of ['story', 'square'] as const) {
      it(`${label}, ${format}: text stays on the card, is at least ${MIN_TEXT}px and never overlaps`, async () => {
        const cards = deck(stats, name, artists, level);
        const scenes = scenesOf(kit, cards, format, name ?? 'Ada Example');
        expect(scenes.length).toBeGreaterThanOrEqual(12);
        const problems: string[] = [];
        for (const [id, scene] of scenes) problems.push(...(await problemsIn(id, scene, format)));
        expect(problems).toEqual([]);
      });
    }
  }

  for (const format of ['story', 'square'] as const) {
    it(`every musician you can match fits its card, ${format}`, { timeout: 300_000 }, async () => {
      const all = MUSICIANS.map((m) => m.id);
      const problems: string[] = [];
      for (const [i, id] of all.entries()) {
        const scores = [0, 1, 2].map((k) => ({ id: all[(i + k) % all.length]!, score: 2 - k / 10 }));
        const card = deck({ musician: { id, runnerUp: 'conductor' }, musicianScores: scores }).find((c) => c.id === 'musician')!;
        const scene = sceneFor(card, { format, kit, progress: 1 });
        problems.push(...(await problemsIn(id, scene, format)));
        // The sentence about them is ours, so it always fits whole.
        const said = wordsOf(scene).join(' ');
        if (!said.includes(card.caption)) problems.push(`${id}: "${card.caption}" is cut short`);
      }
      expect(problems).toEqual([]);
    });
  }

  it('every scene draws partway in, with no size below zero and nothing past its finished size', () => {
    const sizes = (nodes: Node[]): number[] => nodes.flatMap((x) => [x.props.style?.width, x.props.style?.height, ...(Array.isArray(x.props.children) ? sizes(x.props.children as Node[]) : [])].filter((v): v is number => typeof v === 'number'));
    for (const year of [YEARS.usual!, YEARS['one commit']!, YEARS['a wild year']!, YEARS['round the clock']!, YEARS['missing pieces']!]) {
      for (const card of drawn(kit, deck(year.stats, year.name, year.artists, year.level))) {
        for (const progress of [0, 0.01, 0.3, 0.6, 1]) {
          const scene = sceneFor(card, { format: 'story', kit, progress });
          for (const v of sizes(scene.nodes)) expect(v >= 0 && v <= 1920, `${card.id} at ${progress}: ${v}`).toBe(true);
          expect(svgsOf(scene.nodes).join(''), card.id).not.toMatch(/NaN|Infinity|undefined|r="-|width="-|height="-/);
        }
      }
    }
  });
});

describe('the words are true', () => {
  const cover = (cards: Card[]) => wordsOf(coverScene(cards, { displayName: 'Ada', year: 2026 }, { kit, progress: 1 })).join('\n');
  const scene = (cards: Card[], id: string) => wordsOf(sceneFor(cards.find((c) => c.id === id)!, { format: 'story', kit, progress: 1 })!).join(' ');

  it('the cover says "no features" only when no commit had an agent, not when the credits card is missing', () => {
    const noCredits = deck().filter((c) => c.id !== 'credits');
    expect(cover(noCredits)).toContain('feat. your agents');
    expect(cover(noCredits.filter((c) => c.id !== 'hero'))).toContain('feat. your agents');
    expect(cover(deck({ commits: { ...s.commits, solo: s.commits.total, withAgents: 0, agentAuthored: 0, unnamedAgent: 0 }, agentsCredited: [], agentCommits: [] }))).toContain('No features. All you.');
  });

  it("The Single's caption fits one commit, no pace and a sliver of agent commits", () => {
    const one = { ...s.commits, total: 1, solo: 0, withAgents: 1, agentAuthored: 0 };
    expect(scene(deck({ commits: one }), 'hero')).toContain('One take, feat. your agents.');
    const sliver = { ...s.commits, total: 1000, solo: 999, withAgents: 1, agentAuthored: 0 };
    expect(scene(deck({ commits: sliver, minutesPerCommit: null }), 'hero')).toContain('Under 1% of them feat. your agents.');
  });

  it("side A's captions hold for edge cases", () => {
    const say = (id: string, over: Partial<YearStats>) => scene(deck(over), id);
    expect(say('golden-hour', { goldenHour: { hour: 23, commits: 1 } })).toContain('1 commit landed between 11 and midnight');
    expect(say('golden-hour', { goldenHour: { hour: 11, commits: 2 } })).toContain('between 11 and noon');
    expect(say('golden-hour', { goldenHour: { hour: 0, commits: 2 } })).toContain('between midnight and 1');
    expect(say('night-owl', { nightOwl: { commits: 3, pct: 0 } })).toContain('Under 1% of your year');
    expect(say('night-owl', { nightOwl: { commits: 15_390, pct: 100 } })).toContain('99.9% of your year');
    expect(say('genre', { genre: [{ prefix: 'fix', pct: 99.9 }, { prefix: 'feat', pct: 0.1 }] })).toContain('99.9% of your changes were fixes');
    expect(say('bug-feature', { tickets: { ...s.tickets!, bugs: 999, features: 1 } })).toContain('99.9% bugs.');
    expect(say('lines', { lines: { written: 812_345, deleted: 1 } })).toContain('812,345 lines written for every one');
    expect(say('lines', { lines: { written: 0, deleted: 0 } })).toContain('Nothing written, nothing cut.');
    expect(say('tickets', { tickets: { ...s.tickets!, completed: 1, withAgents: 1 } })).toContain('Shipped with your agents.');
    expect(say('cycle', { tickets: { ...s.tickets!, medianDays: 17.5 } })).toContain('FIRST 16 DAYS');
    expect(say('lines', { lines: { written: 5, deleted: 9 } })).toContain('You cut more than you wrote.');
    expect(say('lines', { lines: { written: 5, deleted: 0 } })).toContain('And not one of them cut.');
    expect(say('bug-feature', { tickets: { ...s.tickets!, bugs: 0, features: 4 } })).toContain('No bugs.');
    expect(say('tickets', { tickets: { ...s.tickets!, withAgents: 0 } })).toContain('None with an agent on record.');
    expect(say('reviews', { reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] } })).toContain('Copilot reviewed 4 of yours.');
  });

  it("side B's captions hold for edge cases", () => {
    const say = (id: string, over: Partial<YearStats>) => scene(deck(over), id);
    expect(say('studio-time', { studioTime: { topHours: 8766, allHours: 8766 } })).toContain('YEAR OF NONSTOP WORK');
    expect(say('studio-time', { studioTime: { topHours: 60, allHours: null } })).toContain('2.5 days of nonstop work.');
    expect(say('studio-time', { studioTime: { topHours: 3, allHours: null } })).toContain('Under a day of nonstop work.');
    const only = (you: number, agent: number) => ({ factory: { ...s.factory!, you: { sessions: 1, hours: you }, agent: { sessions: 1, hours: agent }, auto: { sessions: 0, hours: 0 }, unknown: { sessions: 0, hours: 0 } } });
    expect(say('studio-time', { studioTime: { topHours: 0.2, allHours: null } })).toContain('<1');
    expect(say('discography', { modelDebuts: [{ model: 'Claude Opus 5.5', date: '2026-03-10' }] })).toContain('Made its debut');
    expect(say('band-roles', { bandRoles: [{ ...s.bandRoles[0]!, role: 'session player' }], bandGuests: [] })).toContain('Claude, session player. A crew of one.');
    expect(say('band-roles', { bandRoles: [s.bandRoles[0]!] })).toContain('Claude on build. The only regular.');
    const none = { you: { sessions: 1, hours: 5 }, agent: { sessions: 0, hours: 0 }, auto: { sessions: 0, hours: 0 }, unknown: { sessions: 0, hours: 0 }, typedPrompts: 9, agentPrompts: 0 };
    expect(say('factory', { factory: none })).toContain('You started every one of them.');
    expect(say('factory', { factory: { ...none, agentPrompts: 40 } })).toContain('None on record as started without you.');
    expect(say('factory', { factory: { ...none, unknown: { sessions: 1, hours: 500 } } })).toContain('None on record as started without you.');
    expect(say('hours-with', { agentSessions: { ...s.agentSessions!, hours: 400 }, daysElapsed: 338 })).toContain('About 1 hour of every day.');
    expect(say('studio-time', { studioTime: { topHours: 0.2, allHours: 0.4 } })).not.toContain('subagents');
    for (const each of ALL_KITS) expect(wordsOf(sceneFor(deck({ studioTime: { topHours: 0.2, allHours: 1 } }).find((c) => c.id === 'studio-time')!, { format: 'story', kit: each, progress: 1 })).join(' '), each.genre).toContain('1 hour counting subagents.');
    expect(say('spend', { spend: { usd: 0.4, savedUsd: 0.3, unpricedModels: 0, priceDate: '2026-12-04' } })).not.toMatch(/\$0|CACHING/);
    expect(say('band-roles', { bandRoles: [{ ...s.bandRoles[0]!, role: 'build', shares: { plan: 0, build: 0, fix: 0, review: 0, test: 0 } }] })).toContain('BUILD <1%');
    expect(say('factory', only(1, 999))).toContain('99.9%');
    expect(say('prompts', { prompts: { total: 40, perDay: 0 } })).toContain('Less than a prompt a day.');
    expect(say('spend', { spend: { usd: 5, savedUsd: 0, unpricedModels: 0, priceDate: '2026-12-04' } })).not.toContain('CACHING');
    expect(say('spend', { spend: { usd: 1, savedUsd: 9999, unpricedModels: 0, priceDate: '2026-12-04' } })).toContain('99.9%');
    expect(say('orchestra', { orchestra: { top: { peak: 4, date: '2026-10-14' }, all: { peak: 4, date: '2026-10-14' } } })).not.toMatch(/subagents/i);
  });

  it('folders carry no share of commits, because they are counted on merged commits only', () => {
    const full = deck({ projects: { source: 'folders', total: 1, rows: [{ name: 'web', public: false, commits: 10, agentShare: 0, firstMonth: 1, lastMonth: 2, leadAgent: null }] } }, 'Ada Example', true, 'full');
    expect(scene(full, 'areas')).not.toContain('%');
    expect(scene(full, 'projects')).not.toContain('%');
    expect(scene(deck(), 'projects')).toContain('58%');
  });

  it("every key to side B's artwork is on both formats", () => {
    const keys = { orchestra: 'PEAK WITH SUBAGENTS', 'hours-with': 'ONE BOX = 1 HOUR', 'studio-time': 'ONE FULL RECORD = A YEAR OF HOURS', factory: 'EACH STEP IS 1/16', discography: 'Claude 2', 'band-roles': '% OF SESSIONS', 'magnum-opus': 'COMMITS + AGENT SESSIONS, WEEK BY WEEK' };
    for (const cards of [deck(), deck({}, 'Ada Example', true, 'full')]) {
      for (const [id, key] of Object.entries(keys)) {
        for (const format of ['story', 'square'] as const) expect(wordsOf(sceneFor(cards.find((c) => c.id === id)!, { format, kit, progress: 1 })!).join(' '), `${id} ${format}`).toContain(key);
      }
    }
    expect(scene(deck({ magnumOpus: { ...s.magnumOpus!, sessions: null } }), 'magnum-opus')).toContain('COMMITS, WEEK BY WEEK');
  });

  it('a square reviews card says what a dot stands for', () => {
    const card = deck().find((c) => c.id === 'reviews')!;
    expect(wordsOf(sceneFor(card, { format: 'square', kit, progress: 1 })!).join(' ')).toContain('One dot for every 10.');
  });

  it('Block Party leaves out what you dropped, and rounds nothing up to 100% or down to 0', () => {
    const tiles = (over: Partial<YearStats> = {}, drop: string[] = [], host = 'Ada') => {
      const cards = buildCards(filterStats({ ...sensitiveStats(), ...over }, 'minimal'), { displayName: host, drop, cards: 'all', genre: 'hiphop' });
      const d = cards.find((c) => c.id === 'liner-sheet')!.data;
      return d?.id === 'liner-sheet' ? d.tiles : [];
    };
    const labels = ['commits', 'day streak', 'agents at once', 'agent hours', 'feat. Claude', 'tickets shipped', 'hit single · 120', 'most like'];
    expect(tiles().map((t) => t.label)).toEqual(labels);
    ['hero', 'streak', 'orchestra', 'studio-time', 'credits', 'tickets', 'biggest-day', 'musician'].forEach((id, i) =>
      expect(tiles({}, [id]).map((t) => t.label)).toEqual(labels.filter((_, k) => k !== i)));
    expect(tiles({ commits: { ...s.commits, total: 1000 }, agentCommits: [{ agent: 'Claude', commits: 996 }] })[4]!.big).toBe('99.6%');
    expect(tiles({ studioTime: { topHours: 0.3, allHours: 0.3 } })[3]).toEqual({ big: '<1', label: 'agent hour' });
    const jr = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Sam Example Jr.', drop: [], cards: 'all', genre: 'hiphop' });
    expect(scene(jr, 'liner-sheet')).not.toContain('..');
  });
});

describe('marks come from numbers', () => {
  it('part of a day always shows, however thin the thing that stands for a day', async () => {
    // Only the drawings: the number itself differs anyway.
    const art = (kit: (typeof ALL_KITS)[number], medianDays: number, format: Format) => {
      const scene = sceneFor(deck({ tickets: { ...s.tickets!, medianDays } }).find((c) => c.id === 'cycle')!, { format, kit, progress: 1 });
      return drawScene({ ...scene, nodes: scene.nodes.filter((x) => x.type === 'img' || (x.props.style?.backgroundColor && (x.props.children as Node[]).length === 0)) }, kit, format, 1);
    };
    for (const each of ALL_KITS) for (const format of ['story', 'square'] as const) expect((await art(each, 3.1, format)).equals(await art(each, 3, format)), `${each.genre} ${format}`).toBe(false);
  });

  const bars = (monthly: number[]) => {
    const hero = deck({ monthly }).find((c) => c.id === 'hero')!;
    return sceneFor(hero, { format: 'story', kit, progress: 1 })!.nodes.filter((x) => x.props.anim === 'grow').map((x) => x.props.style!.height as number);
  };
  const speakers = (monthly: number[]) =>
    coverScene(deck({ monthly }), { displayName: 'Ada', year: 2026 }, { kit, progress: 1 }).nodes.filter((x) => x.props.anim === 'thump').map((x) => x.props.width!);

  it("The Single's bars are in proportion to the months, and an empty month has none", () => {
    const h = bars([100, 50, 25, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(h).toHaveLength(3);
    expect(h[1]! / h[0]!).toBeCloseTo(0.5, 2);
    expect(h[2]! / h[0]!).toBeCloseTo(0.25, 2);
    expect(bars(Array(12).fill(0))).toEqual([]);
  });

  it("the cover's speakers grow with their month, and a silent month has no cone", () => {
    const d = speakers([100, 25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(d).toHaveLength(3);
    expect((d[1]! / d[0]!) ** 2).toBeCloseTo(0.25, 2);
    expect(d[1]!).toBeGreaterThan(d[2]!);
  });

  it('says 100% only when it is all of them', () => {
    expect(exactShare(9_960, 10_000)).toBe('99.6%');
    expect(exactShare(10, 10)).toBe('100%');
    expect(exactShare(99_999, 100_000)).toBe('99.9%');
    expect(exactShare(3, 4)).toBe('75%');
    expect(exactShare(1, 1000)).toBe('under 1%');
    expect(exactShare(0, 10)).toBeNull();
  });
});

describe("side A's marks come from numbers", () => {
  const draw = (id: string, over: Partial<YearStats>, progress = 1) => sceneFor(deck(over).find((c) => c.id === id)!, { format: 'story', kit, progress })!.nodes;
  const heights = (nodes: Node[]) => nodes.filter((x) => x.props.anim === 'grow').map((x) => x.props.style!.height as number);
  const hourly = (at: Record<number, number>) => Array.from({ length: 24 }, (_, i) => at[i] ?? 0);

  it('hours: columns in proportion, none for an empty hour', () => {
    for (const id of ['golden-hour', 'night-owl']) {
      const h = heights(draw(id, { hourly: hourly({ 2: 50, 22: 100 }), goldenHour: { hour: 22, commits: 100 } }));
      expect(h, id).toHaveLength(2);
      expect(h[0]! / h[1]!, id).toBeCloseTo(0.5, 2);
    }
  });

  it('lines: the two meters share one scale', () => {
    const [w, del] = heights(draw('lines', { lines: { written: 1000, deleted: 250 } }));
    expect(del! / w!).toBeCloseTo(0.25, 2);
    expect(heights(draw('lines', { lines: { written: 1000, deleted: 0 } }))).toHaveLength(1);
  });

  it('days: each speaker covers an area in proportion to its day', () => {
    const week = [0, 0, 25, 100, 0, 0, 0].map((commits, i) => ({ date: `2026-03-${String(7 + i).padStart(2, '0')}`, commits }));
    const d = draw('biggest-day', { biggestWeek: week }).filter((x) => x.props.anim === 'thump').map((x) => x.props.width!);
    expect(d).toHaveLength(2);
    expect((d[0]! / d[1]!) ** 2).toBeCloseTo(0.25, 2);
  });

  it('kinds of commit: bars in proportion', () => {
    const w = draw('genre', { genre: [{ prefix: 'fix', pct: 60 }, { prefix: 'feat', pct: 30 }] }).filter((x) => x.props.anim === 'fill').map((x) => x.props.style!.width as number);
    expect(w[1]! / w[0]!).toBeCloseTo(0.5, 2);
  });

  it('days per ticket: one pad a day, and part of a pad for part of a day', () => {
    const pads = (medianDays: number) => {
      const w = draw('cycle', { tickets: { ...s.tickets!, medianDays } }).filter((x) => x.props.anim === 'fade').map((x) => x.props.style!.width as number);
      return w.reduce((a, b) => a + b, 0) / Math.max(...w);
    };
    expect(pads(3.5)).toBeCloseTo(3.5, 2);
    expect(pads(2)).toBeCloseTo(2, 2);
  });

  const svgs = (nodes: Node[]) => nodes.filter((x) => x.type === 'img').map((x) => Buffer.from(x.props.src!.split(',')[1]!, 'base64').toString());

  it('bugs and features: records whose areas are the counts, and none for zero', () => {
    const discs = (bugs: number, features: number) => draw('bug-feature', { tickets: { ...s.tickets!, bugs, features } }).filter((x) => x.type === 'img' && x.props.width === x.props.height).map((x) => x.props.width!);
    const [a, , b] = discs(25, 100);
    expect((a! / b!) ** 2).toBeCloseTo(0.25, 2);
    expect(discs(0, 10)).toHaveLength(2);
  });

  it('reviews: a dot each, or one for several with the number said', () => {
    const dots = (given: number) => Math.max(...svgs(draw('reviews', { reviews: { given, agentReviewedPrs: [] } })).map((x) => (x.match(/<circle/g) ?? []).length)) / 2;
    expect(dots(145)).toBe(145);
    expect(dots(1532)).toBe(154);
    const words = JSON.stringify(draw('reviews', { reviews: { given: 1532, agentReviewedPrs: [] } }));
    expect(words).toContain('one dot for every 10 reviews');
  });

  it('streak: a tile for every day of the grid, in its shade', () => {
    const grid = [[0, 1, 2, 3, 4, 0, 0], [4, 4, 4, 4, 4, 4, 4]];
    const tiles = svgs(draw('streak', { weeklyGrid: grid })).find((x) => x.includes('rx="3"'))!;
    expect(tiles.match(/<rect/g)).toHaveLength(14);
    expect(tiles.split(kit.inks.black)).toHaveLength(9);
  });
});

describe("side B's marks come from numbers", () => {
  const draw = (id: string, over: Partial<YearStats>, format: Format = 'story') => sceneFor(deck(over).find((c) => c.id === id)!, { format, kit, progress: 1 })!.nodes;
  const svg = (nodes: Node[]): string[] => nodes.flatMap((x) => [...(x.props.src ? [Buffer.from(x.props.src.split(',')[1]!, 'base64').toString()] : []), ...(Array.isArray(x.props.children) ? svg(x.props.children as Node[]) : [])]);
  const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

  it('agents at once: one lit channel each, one outlined channel per subagent, and the key says when a channel is several', () => {
    const faders = (over: Partial<YearStats>) => { const desk = svg(draw('orchestra', over)).find((x) => x.includes('rx="3"'))!; return [count(desk, new RegExp(`rx="3" fill="${kit.inks.paper}"`, 'g')), count(desk, new RegExp(`rx="3" fill="${kit.inks.pad}"`, 'g'))]; };
    expect(faders({ orchestra: { top: { peak: 9, date: '2026-10-14' }, all: { peak: 31, date: '2026-10-14' } } })).toEqual([9, 22]);
    const many = { orchestra: { top: { peak: 100, date: '2026-10-14' }, all: { peak: 160, date: '2026-10-14' } } };
    expect(faders(many)).toEqual([50, 30]);
    expect(JSON.stringify(draw('orchestra', many))).toContain('LIT = AGENTS · ALL = PEAK WITH SUBAGENTS · 1 CHANNEL = 2');
  });

  it('hours with agents: the boxes fill to the average day', () => {
    const strip = svg(draw('hours-with', { agentSessions: { ...s.agentSessions!, hours: 338 * 6.5 }, daysElapsed: 338 })).find((x) => count(x, /fill="none"/g) === 24)!;
    const widths = [...strip.matchAll(new RegExp(`width="([\\d.]+)" height="[\\d.]+" fill="${kit.inks.black}"`, 'g'))].map((m) => Number(m[1]));
    expect(widths).toHaveLength(7);
    expect(widths[6]! / widths[0]!).toBeCloseTo(0.5, 1);
  });

  it('total hours: a record a year, the last one part pressed', () => {
    const records = svg(draw('studio-time', { studioTime: { topHours: 8766 * 2.25, allHours: null } })).filter((x) => x.includes('scale('));
    expect(records).toHaveLength(3);
    expect(records[0]).toContain(`r="300" fill="none" stroke="${kit.inks.tile0}"`);
    expect(records[2]).toContain('M500 200A300 300 0 0 1 800 500');
  });

  it('the factory: sixteen steps shared out by hours, always sixteen', () => {
    expect(shareOut([50, 25, 25], 16)).toEqual([8, 4, 4]);
    expect(shareOut([1, 1, 1], 16)).toEqual([6, 5, 5]);
    expect(shareOut([0, 0], 16)).toEqual([0, 0]);
    const lit = (ink: string) => draw('factory', { factory: { ...s.factory!, you: { sessions: 1, hours: 50 }, agent: { sessions: 1, hours: 25 }, auto: { sessions: 1, hours: 25 }, unknown: { sessions: 0, hours: 0 } } }).filter((x) => x.props.anim === 'fade' && x.props.style!.backgroundColor === ink).length;
    expect([lit(kit.inks.paper), lit(kit.inks.red), lit(kit.inks.yellow)]).toEqual([8, 4, 4]);
  });

  it('models: one record each', () => {
    const discs = svg(draw('discography', {})).sort((a, b) => b.length - a.length);
    expect(Math.max(...discs.map((x) => count(x, /<circle/g) / 3).filter(Number.isInteger))).toBe(s.modelDebuts.length);
  });

  it('magnum opus: weeks in proportion', () => {
    const h = draw('magnum-opus', { magnumOpus: { ...s.magnumOpus!, weekly: [10, 5, 0, 20] } }).filter((x) => x.props.anim === 'grow').map((x) => x.props.style!.height as number);
    expect(h.map((v) => v / h[2]!).map((v) => Number(v.toFixed(2)))).toEqual([0.5, 0.25, 1]);
  });
});

describe('frames of the video', () => {
  it('the credits ring each name for its own share', () => {
    const rings = (share: number) => {
      const commits = Math.round(share * s.commits.total);
      const nodes = sceneFor(deck({ agentCommits: [{ agent: 'Claude', commits }] }).find((c) => c.id === 'credits')!, { format: 'story', kit, progress: 1 })!.nodes;
      const d = /<path d="M500 40A460 460 0 ([01]) 1 ([\d.]+) ([\d.]+)"/.exec(nodes.filter((x) => x.type === 'img').map((x) => Buffer.from(x.props.src!.split(',')[1]!, 'base64').toString()).join(''))!;
      const a = Math.atan2(Number(d[2]) - 500, 500 - Number(d[3])) / (2 * Math.PI);
      return a < 0 ? a + 1 : a;
    };
    for (const share of [0.25, 0.5, 0.66]) expect(rings(share)).toBeCloseTo(share, 2);
  });
});

describe('type is measured from the fonts', () => {
  it('matches the ink and width the image engine draws, in every face', async () => {
    for (const role of roles) {
      const value = '15,408 Hxg';
      const node: Node = { type: 'div', props: { style: { display: 'flex', position: 'absolute', left: 50, top: 50, height: 200, fontFamily: FAMILY[role], fontSize: 200, lineHeight: 1, whiteSpace: 'pre', color: '#000' }, children: value } };
      const b = new Resvg(await toSvg({ type: 'div', props: { style: { display: 'flex', width: 2400, height: 400, position: 'relative' }, children: [node] } }, 2400, 400)).getBBox()!;
      const ink = inkSpan(value, role, 200);
      expect(Math.abs(b.y - 50 - ink.top), `${role} top`).toBeLessThan(3);
      expect(Math.abs(b.y + b.height - 50 - ink.bottom), `${role} bottom`).toBeLessThan(3);
      expect(Math.abs(b.width - textWidth(value, role, 200)) / b.width, `${role} width`).toBeLessThan(0.06);
    }
  });

  it('cuts and wraps to the width it is given', () => {
    const lines = wrapType('one two three four five six seven', 'voice', 50, 200, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith('…')).toBe(true);
    for (const l of lines) expect(textWidth(l, 'voice', 50)).toBeLessThanOrEqual(200);
    expect(cutType('short', 'mono', 24, 500)).toBe('short');
  });
});

describe('colours', () => {
  const under = (before: Node[], node: Node): string | undefined => {
    const { left, top } = node.props.style as { left: number; top: number };
    const covers = (b: Node) => {
      const st = b.props.style as { left: number; top: number; width?: number; height?: number; backgroundColor?: string };
      return st.backgroundColor && left >= st.left && top + 12 >= st.top && left < st.left + (st.width ?? 0) && top < st.top + (st.height ?? 0);
    };
    return before.filter(covers).at(-1)?.props.style!.backgroundColor as string | undefined;
  };

  it('every ink comes from the kit, and all text but the outlined titles reads at 4.5:1 or better', () => {
    const inks = new Set(Object.values(kit.inks));
    const weak: string[] = [];
    for (const format of ['story', 'square'] as const) {
      for (const [id, scene] of scenesOf(kit, deck({}, 'Ada Example', true, 'full'), format, 'Ada Example')) {
        const walk = (node: Node, ground: string) => {
          const st = node.props.style ?? {};
          for (const c of [st.color, st.backgroundColor]) if (c !== undefined) expect(inks.has(c as string), `${id} ${String(c)}`).toBe(true);
          const back = (st.backgroundColor as string) ?? ground;
          const kids = node.props.children as Node[] | string | undefined;
          if (typeof kids === 'string') {
            if (!node.props.hidden && st.fontFamily !== FAMILY.title && contrast(st.color as string, back) < 4.5) weak.push(`${id}: ${kids}`);
          } else {
            // A sticker's words sit on its burst, the first child.
            const burst = kids?.[0] && kids[0].type === 'img' ? /fill="(#[0-9a-f]{6})"/.exec(Buffer.from(kids[0].props.src!.split(',')[1]!, 'base64').toString())?.[1] : undefined;
            // What is really behind a word is the last box drawn before it that covers where it starts.
            const list = kids ?? [];
            list.forEach((k, i) => walk(k, under(list.slice(0, i), k) ?? burst ?? back));
          }
        };
        scene.nodes.forEach((node, i) => walk(node, under(scene.nodes.slice(0, i), node) ?? scene.ground));
      }
    }
    expect(weak).toEqual([]);
  });
});

describe('which decks are album covers', () => {
  const cards = deck();

  it('genres with a kit are, each with only its own typefaces, and the other genres keep the original look', () => {
    for (const genre of GENRES) {
      const html = renderHtml(cards, { displayName: 'Ada Example', year: 2026, genre });
      const art = genre !== 'mixed' && ALL_KITS.some((k) => k.genre === genre);
      expect(html.includes('class="card card-hero art"'), genre).toBe(art);
      expect(kitFor(genre) !== null, genre).toBe(art);
      for (const role of roles) expect(html.includes(`font-family: "${FAMILY[role]}"; src`), `${genre} ${role}`).toBe(kitFor(genre)?.fonts.includes(role) ?? false);
    }
  });

  it('rap is the default genre', () => expect(DEFAULT_GENRE).toBe('hiphop'));

  it('a card built without its data is an error, not a half-drawn deck', async () => {
    const { data: _data, ...bare } = cards.find((c) => c.id === 'hero')!;
    await expect(renderPng(bare, 'square', 1, 'hiphop')).rejects.toThrow(/hero card was not built/);
  });

  it('there is no Block Party when every card it sums up was dropped', () => {
    const drop = ['hero', 'streak', 'orchestra', 'studio-time', 'credits', 'tickets', 'biggest-day', 'musician'];
    const ids = (genre: 'hiphop' | 'mixed') => buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Ada Example', drop, cards: 'all', genre }).map((c) => c.id);
    expect(ids('hiphop')).not.toContain('liner-sheet');
    expect(ids('mixed')).toContain('liner-sheet');
  });

  it("a card's fingerprint changes with anything it draws, and other genres' fingerprints don't", () => {
    const hash = (genre: 'hiphop' | 'mixed', over: Partial<YearStats> = {}, drop: string[] = []) =>
      buildCards(filterStats({ ...sensitiveStats(), ...over }, 'minimal'), { displayName: 'Ada Example', drop, cards: 'all', genre }).find((c) => c.id === 'liner-sheet')!.hash;
    const louder = { biggestDay: { date: '2026-03-10', commits: 999 } };
    expect(hash('hiphop', louder)).not.toBe(hash('hiphop'));
    expect(hash('hiphop', {}, ['streak'])).not.toBe(hash('hiphop'));
    expect(hash('mixed', louder)).toBe(hash('mixed'));
  });
});

describe('motion', () => {
  const at = (id: string, progress: number) => {
    const card = deck().find((c) => c.id === id)!;
    return artboard(sceneFor(card, { format: 'story', kit, progress }), 'story', progress);
  };
  const tagged = (node: Node, anim: string): Node[] => [...(node.props.anim === anim ? [node] : []), ...(Array.isArray(node.props.children) ? (node.props.children as Node[]).flatMap((k) => tagged(k, anim)) : [])];

  it('ends on the finished card, with nothing moved or faded', () => {
    const scene = sceneFor(deck().find((c) => c.id === 'musician')!, { format: 'story', kit, progress: 1 });
    expect(inMotion(scene.nodes, 1)).toBe(scene.nodes);
  });

  it('titles rise, records turn, speakers thump and pieces arrive one after another', () => {
    const title = (p: number) => tagged(at('remixes', p), 'rise')[0]!.props.style!;
    expect(title(0)).toMatchObject({ opacity: 0, transform: 'translateY(70px)' });
    expect(title(0.8).opacity).toBe(1);
    expect(tagged(at('remixes', 0.5), 'spin')[0]!.props.style!.transform).toBe('rotate(-75deg)');
    expect(tagged(at('biggest-day', 0), 'thump')[0]!.props.style!.transform).toBe('scale(1.1)');
    const tiles = tagged(at('liner-sheet', 0.4), 'fade').map((x) => x.props.style!.opacity as number);
    expect(tiles).toHaveLength(8);
    expect(tiles).toEqual([...tiles].sort((a, b) => b - a));
    expect(tiles[0]).toBeGreaterThan(tiles[7]!);
  });

  it('a tilted piece keeps its tilt while it arrives', () => {
    const strip = tagged(at('musician', 0.3), 'fade')[0]!;
    expect(strip.props.style!.transform).toContain('rotate(-1.5deg)');
  });

  it('every card, the cover and the dividers draw different pictures partway in', async () => {
    const cards = deck();
    const meta = { displayName: 'Ada Example', year: 2026, genre: 'hiphop' as const };
    for (const card of cards) expect((await renderPng(card, 'story', 0.2, 'hiphop')).equals(await renderPng(card, 'story', 1, 'hiphop')), card.id).toBe(false);
    expect((await renderCoverPng(cards, meta, 0.2)).equals(await renderCoverPng(cards, meta))).toBe(false);
    expect((await renderDividerPng('B', cards, kit, 0.2)).equals(await renderDividerPng('B', cards, kit))).toBe(false);
  });

  it('the video opens on a moving cover and gives each side its divider', () => {
    const cards = deck();
    const plan = planVideo(cards, 'hiphop');
    const order = plan.map((f) => f.shot).filter((s) => s.progress === 1).map((s) => (s.kind === 'card' ? s.card.id : s.kind === 'divider' ? `side ${s.side}` : 'cover'));
    expect(order.slice(0, 3)).toEqual(['cover', 'side A', 'hero']);
    expect(order.filter((x) => x.startsWith('side'))).toEqual(['side A', 'side B', 'side bonus']);
    expect(order).toHaveLength(1 + 3 + cards.length);
    // Apps use the first frame as the thumbnail: the title is already there.
    const first = plan[0]!.shot.progress!;
    const opening = artboard(coverScene(cards, { displayName: 'Ada', year: 2026 }, { kit, progress: first }), 'story', first);
    expect(tagged(opening, 'rise')[0]!.props.style!.opacity).toBe(1);
    expect(planVideo(cards, 'mixed').some((f) => f.shot.kind === 'divider')).toBe(false);
  });
});

describe('the page', () => {
  const html = renderHtml(deck(), { displayName: '<b>Ada</b>', year: 2026, genre: 'hiphop' });

  it.each(ALL_KITS.map((k) => k.genre))('%s makes no network requests and stays under 1 MB', (genre) => {
    // A heavy but real year: a commit every day, many models and agents.
    const heavy = deck({ longestStreak: { days: 365, start: '2026-01-01', end: '2026-12-31' }, modelDebuts: Array.from({ length: 40 }, (_, i) => ({ model: `Claude Opus ${i}`, date: '2026-09-28' })), bSides: 120, orchestra: { top: { peak: 40, date: '2026-10-14' }, all: { peak: 60, date: '2026-10-14' } } });
    const page = renderHtml(heavy, { displayName: 'Ada', year: 2026, genre });
    expect(page).not.toMatch(/(?:src|href)="(?!data:)/);
    expect(page).not.toMatch(/url\((?!data:)/);
    expect(page.length).toBeLessThan(1_000_000);
  });

  it('says each title once to a screen reader and escapes names', () => {
    const hero = /<section class="card card-hero art".*?<\/section>/s.exec(html)![0];
    const titles = [...hero.matchAll(/<div([^>]*)>The Single<\/div>/g)];
    expect(titles.length).toBeGreaterThan(3);
    expect(titles.filter((m) => !m[1]!.includes('aria-hidden'))).toHaveLength(1);
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('<B>');
  });

  it('the number that counts up is one element with its second ink as a shadow, so they move together', () => {
    const hero = /<section class="card card-hero art".*?<\/section>/s.exec(html)![0];
    const counting = [...hero.matchAll(/<div class="big" data-count([^>]*)>15,400<\/div>/g)];
    expect(counting).toHaveLength(1);
    expect(counting[0]![1]).toContain(`0 ${kit.inks.red}`);
  });

  it('sizes everything from the window in CSS, so it scales without JavaScript', () => {
    expect(html).toMatch(/section\.art \{ --u: min\(calc\(100vw \/ 1080\), calc\(100vh \/ 1920\)\);/);
    // Custom properties accept any value, so a newer unit has to sit behind @supports to have a fallback.
    expect(html).toMatch(/@supports \(height: 100dvh\) \{ section\.art \{ --u: [^}]*100dvh/);
    const hero = /<section class="card card-hero art".*?<\/section>/s.exec(html)![0].replace(/src="[^"]*"/g, '');
    expect(hero).not.toMatch(/\d px|\dpx/);
  });
});

describe.each(ALL_KITS.map((k) => [k.genre, k] as const))('%s: sharing levels', (_genre, kit) => {
  it('no private name reaches a scene at minimal', () => {
    for (const format of ['story', 'square'] as const) {
      for (const [id, scene] of scenesOf(kit, deck(), format, 'Ada Example')) {
        const drawn = JSON.stringify(artboard(scene, format)).toLowerCase();
        for (const canary of CANARIES) expect(drawn, `${id} ${canary}`).not.toContain(canary.toLowerCase());
        // Words are never drawn inside an image, where a scan for private names would miss them.
        for (const svg of svgsOf(scene.nodes)) expect(svg).not.toMatch(/<text|<title|<desc/);
      }
    }
  });

  it('every card shows its fingerprint, at both sizes', () => {
    for (const card of drawn(kit, deck({}, 'Ada Example', true, 'full'))) {
      expect(card.hash).toMatch(/^[0-9a-f]{7}$/);
      for (const format of ['story', 'square'] as const) expect(JSON.stringify(sceneFor(card, { format, kit, progress: 1 }).nodes), `${card.id} ${format}`).toContain(`"#${card.hash}"`);
    }
  });

});

it('every card has a scene in every kit that is switched on, and the data it draws', () => {
  const cards = deck({}, 'Ada Example', true, 'full');
  expect(cards.map((c) => c.id)).toEqual([...CARD_IDS]);
  for (const kit of GENRES.map(kitFor).filter((k) => k !== null)) {
    expect(scenesIn(kit).sort(), kit.genre).toEqual([...CARD_IDS].sort());
    for (const card of cards) expect(sceneFor(card, { format: 'story', kit, progress: 1 }).nodes.length, card.id).toBeGreaterThan(3);
  }
});
