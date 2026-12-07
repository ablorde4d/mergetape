import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCards, CARD_IDS, exactShare, type Card, type CardId } from '../src/cards.js';
import { filterStats } from '../src/share.js';
import { DEFAULT_GENRE, GENRES } from '../src/genres.js';
import { MUSICIANS } from '../src/musicians.js';
import { kitFor } from '../src/render/coverArt/kit.js';
import { inMotion } from '../src/render/coverArt/motion.js';
import { MIN_TEXT } from '../src/render/coverArt/parts.js';
import { ARTBOARD, artboard, coverScene, dividerScene, sceneFor, SCENES, type Format, type Scene } from '../src/render/coverArt/scenes.js';
import { steps16 } from '../src/render/coverArt/sideB.js';
import { assetUrl, cutType, FAMILY, FONT_FILE, inkSpan, textWidth, wrapType, type FontRole } from '../src/render/coverArt/type.js';
import { renderHtml } from '../src/render/html.js';
import { renderCoverPng, renderDividerPng, renderPng } from '../src/render/png.js';
import { planVideo } from '../src/render/video.js';
import type { Node } from '../src/render/nodes.js';
import type { YearStats } from '../src/stats.js';
import { CANARIES, sensitiveStats } from './fixtures/stats.js';

const kit = kitFor('hiphop')!;
const roles = Object.keys(FAMILY) as FontRole[];
const fonts = [
  ...roles.map((r) => ({ name: FAMILY[r], data: readFileSync(assetUrl(FONT_FILE[r])), weight: 400 as const, style: 'normal' as const })),
  { name: 'Inter', data: readFileSync(assetUrl('Inter-Regular.ttf')), weight: 400 as const, style: 'normal' as const },
];
const toSvg = (node: Node, width: number, height: number) => satori(node as unknown as Parameters<typeof satori>[0], { width, height, fonts });
const deck = (over: Partial<YearStats> = {}, name = 'Ada Example', artists = true, level: 'minimal' | 'standard' | 'full' = 'minimal') =>
  buildCards(filterStats({ ...sensitiveStats(), ...over }, level, { showSpend: true }), { displayName: name, drop: [], cards: 'all', genre: 'hiphop', artists });

/** Years at the edges: tiny, huge, no agents, long and non-Latin names. */
const s = sensitiveStats();
const YEARS: Record<string, { stats?: Partial<YearStats>; name?: string; artists?: boolean; level?: 'standard' | 'full' }> = {
  usual: {},
  'one commit': {
    stats: {
      commits: { ...s.commits, total: 1, solo: 1, withAgents: 0, agentAuthored: 0, unnamedAgent: 0 }, agentsCredited: [], agentCommits: [], minutesPerCommit: null,
      monthly: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], longestStreak: null, orchestra: null, studioTime: null, agentSessions: null, factory: null, tickets: null,
      biggestDay: { date: '2026-03-10', commits: 1 }, biggestWeek: [0, 0, 0, 1, 0, 0, 0].map((commits, i) => ({ date: `2026-03-${String(7 + i).padStart(2, '0')}`, commits })),
      goldenHour: { hour: 23, commits: 1 }, nightOwl: { commits: 1, pct: 100 }, hourly: Array.from({ length: 24 }, (_, i) => (i === 23 ? 1 : 0)), activeDays: 1,
      prompts: { total: 1, perDay: 0 }, modelDebuts: [{ model: 'Claude Opus 5.5', date: '2026-03-10' }], spend: { usd: 1, savedUsd: 0, unpricedModels: 0, priceDate: '2026-12-04' }, bandRoles: [], bandGuests: [],
      magnumOpus: { ...s.magnumOpus!, commits: 1, sessions: 1, weeks: 1, weekly: [1] },
      remixes: 1, bSides: 1, lines: { written: 1, deleted: 0 }, reviews: { given: 1, agentReviewedPrs: [] }, projects: { source: 'repos', total: 1, rows: s.projects!.rows.slice(0, 1) },
    },
  },
  'a wild year': {
    level: 'full',
    stats: {
      longestStreak: { days: 365, start: '2026-01-01', end: '2026-12-31' }, activeDays: 365, biggestWeek: s.biggestWeek.map((d, i) => ({ ...d, commits: i === 3 ? 5000 : i })),
      goldenHour: { hour: 11, commits: 123_456 }, nightOwl: { commits: 123_456, pct: 0 }, lines: { written: 98_765_432, deleted: 123_456_789 }, remixes: 12_345, bSides: 23_456,
      genre: [{ prefix: 'refactor', pct: 99 }, { prefix: 'perf', pct: 0.4 }], topLanguages: [{ language: 'Jupyter Notebook', commits: 9 }],
      reviews: { given: 45_678, agentReviewedPrs: [{ agent: 'Antigravity', prs: 12_345 }] },
      tickets: { ...s.tickets!, completed: 45_678, withAgents: 0, medianDays: 1234.5, bugs: 1, features: 45_677, projects: Array.from({ length: 6 }, (_, i) => ({ name: `A very long project name number ${i}, with commas`, tickets: 9999 })) },
      topAreas: [{ path: 'a-really-long-folder-name-that-goes-on-and-on-forever', commits: 5 }, ...Array.from({ length: 9 }, (_, i) => ({ path: `another-rather-long-folder-name-${i}-here`, commits: 4 }))],
      projects: { source: 'tickets', total: 345, rows: Array.from({ length: 5 }, (_, i) => ({ name: `Quarterly platform migration workstream ${i}`, public: false, commits: 15_400, agentShare: 100, firstMonth: 9, lastMonth: 12, leadAgent: 'Antigravity' })) },
      openingClosing: { opening: { date: '2026-01-01', time: '00:00', subject: 'fix: a subject line that is far too long to fit beside another one on a card' }, closing: { date: '2026-12-31', time: '23:59', subject: 'Supercalifragilisticexpialidocious-and-then-some-more' } },
      orchestra: { top: { peak: 412, date: '2026-12-31' }, all: { peak: 12_345, date: '2026-12-31' } }, studioTime: { topHours: 987_654, allHours: 1_987_654 },
      agentSessions: { count: 1_234_567, hours: 8784, byAgent: { Claude: 1_000_000, Codex: 200_000, Antigravity: 30_000, 'GitHub Copilot Workspace Preview Edition': 4000, Gemini: 500 }, outputTokens: 1 },
      factory: { you: { sessions: 1, hours: 0.4 }, agent: { sessions: 1, hours: 987_000 }, auto: { sessions: 1, hours: 300 }, unknown: { sessions: 1, hours: 1 }, typedPrompts: 1_234_567, agentPrompts: 98_765_432 },
      prompts: { total: 12_345_678, perDay: 33_824 }, spend: { usd: 12_345_678, savedUsd: 98_765_432, unpricedModels: 12, priceDate: '2026-12-04' },
      modelDebuts: Array.from({ length: 90 }, (_, i) => ({ model: ['Claude Opus 5', 'GPT-6', 'Gemini 4', 'Kimi K2', 'Canary Model Extra Long Preview Name'][i % 5]! + `.${i}`, date: '2026-09-28' })),
      bandRoles: ['Antigravity', 'GitHub Copilot Workspace Preview Edition', 'Claude', 'Codex', 'Gemini', 'Cursor'].map((agent) => ({ agent, sessions: 99, medianMinutes: 1234, medianPrompts: 1234, shares: { plan: 100, build: 100, fix: 100, review: 100, test: 100 }, role: 'session player' as const })),
      bandGuests: Array.from({ length: 5 }, (_, i) => ({ agent: `An agent with quite a long name ${i}`, sessions: 9999 })),
      magnumOpus: { ...s.magnumOpus!, title: 'Rebuild the whole checkout flow from the ground up without anybody ever noticing a thing, part two of seven', commits: 123_456, weeks: 52, weekly: Array.from({ length: 53 }, (_, i) => (i * 7919) % 400) },
      agentCommits: ['Antigravity', 'Claude', 'Codex', 'Copilot', 'Cursor', 'Devin'].map((agent, i) => ({ agent, commits: 9000 - i })), agentsCredited: ['Antigravity', 'Claude', 'Codex', 'Copilot', 'Cursor', 'Devin'],
    },
  },
  'missing pieces': {
    stats: {
      studioTime: { topHours: 0.4, allHours: null }, orchestra: { top: { peak: 1, date: '2026-03-01' }, all: null }, agentSessions: { count: 1, hours: 0.2, byAgent: { Claude: 1 }, outputTokens: null },
      factory: { you: { sessions: 1, hours: 3 }, agent: { sessions: 0, hours: 0 }, auto: { sessions: 0, hours: 0 }, unknown: { sessions: 0, hours: 0 }, typedPrompts: 1, agentPrompts: 0 },
      biggestWeek: [], hourly: [], weeklyGrid: [], monthly: [], longestStreak: { days: 1, start: '2026-03-01', end: '2026-03-01' }, lines: { written: 0, deleted: 40 }, topLanguages: [],
      tickets: { ...s.tickets!, completed: 1, withAgents: 1, medianDays: 0.2, timed: 1, fromCreated: 1, bugs: 3, features: 0 }, reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] },
    },
  },
  millions: { stats: { commits: { ...s.commits, total: 1_234_567, withAgents: 1_234_000, solo: 567 }, minutesPerCommit: 1, biggestDay: { date: '2026-11-28', commits: 98_765 } } },
  'many agents': { stats: { agentsCredited: ['Antigravity', 'Claude', 'Codex', 'Copilot', 'Cursor', 'Devin'] } },
  'a very long name': { name: 'Wolfeschlegelsteinhausenbergerdorff Featherstonehaugh-Cholmondeley III' },
  'an accented name': { name: 'Łukasz Ångström Çelebi-Ñandú' },
  'archetypes only': { artists: false },
  'a name in other letters': { name: 'Иван' },
  'a name no font has': { name: '李小龙' },
  // Custom agent names only show from standard.
  'a long custom agent': { level: 'standard', stats: { agentsCredited: ['Platform Team Autonomous Coding Assistant For Everyone'], agentCommits: [{ agent: 'Platform Team Autonomous Coding Assistant For Everyone', commits: 9000 }] } },
};

const overlap = (a: Box, b: Box) => Math.min(Math.min(a.right, b.right) - Math.max(a.x, b.x), Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
const boxOf = (node: Node): Box => {
  const st = node.props.style as { left: number; top: number; width: number; height: number };
  return { x: st.left, y: st.top, right: st.left + st.width, bottom: st.top + st.height };
};
type Box = { x: number; y: number; right: number; bottom: number };
/** `turned` is the box on the card; `flat` ignores the tilt of `parent`, for comparing words on the same tilted piece. */
type Ink = { text: string; role: string; size: number; parent: Node | null; turned: Box; flat: Box };

/** The bounds of an SVG path's ink: its points, and its curves sampled finely. */
function pathBox(d: string, m: number[]): Box {
  const out: Box = { x: Infinity, y: Infinity, right: -Infinity, bottom: -Infinity };
  const add = (x: number, y: number) => {
    const [X, Y] = [m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!];
    out.x = Math.min(out.x, X); out.right = Math.max(out.right, X); out.y = Math.min(out.y, Y); out.bottom = Math.max(out.bottom, Y);
  };
  let at = [0, 0];
  for (const [, cmd, args] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const v = (args!.match(/-?[\d.]+/g) ?? []).map(Number);
    if (cmd === 'Z' || v.length < 2) continue;
    const points = [at, ...Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2]!, v[i * 2 + 1]!])];
    for (const t of cmd === 'M' || cmd === 'L' ? [1] : [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]) {
      let p = points.slice(cmd === 'M' ? 1 : 0);
      while (p.length > 1) p = p.slice(1).map((q, i) => [p[i]![0]! + (q[0]! - p[i]![0]!) * t, p[i]![1]! + (q[1]! - p[i]![1]!) * t]);
      add(p[0]![0]!, p[0]![1]!);
    }
    at = points.at(-1)!;
  }
  return out;
}

/** Every piece of real text in a scene, with the box its ink covers when the image engine draws it. */
async function inkOf(scene: Scene, format: Format): Promise<Ink[]> {
  const { width, height } = ARTBOARD[format];
  const found: { leaf: Node; parent: Node | null }[] = [];
  // Only the text, in its place: parents position and turn it but draw nothing.
  const textOnly = (tilt: boolean) => {
    found.length = 0;
    const walk = (node: Node, parent: Node | null): Node[] => {
      const { backgroundColor: _b, border: _r, transform, opacity: _o, WebkitTextStroke: _s, ...style } = node.props.style ?? {};
      if (node.type === 'img' || node.props.hidden) return [];
      if (typeof node.props.children === 'string') {
        found.push({ leaf: node, parent });
        return [node];
      }
      const kids = ((node.props.children ?? []) as Node[]).flatMap((k) => walk(k, node));
      return kids.length ? [{ type: 'div', props: { style: { ...style, ...(tilt && transform ? { transform } : {}) }, children: kids } }] : [];
    };
    return scene.nodes.flatMap((x) => walk(x, null));
  };
  const boxes = async (tilt: boolean) => {
    const nodes = textOnly(tilt);
    const drawn = await toSvg({ type: 'div', props: { style: { display: 'flex', position: 'relative', width, height }, children: nodes } }, width, height);
    const paths = [...drawn.matchAll(/<path ([^>]*)\/>/g)].map(([, attrs]) => pathBox(/ d="([^"]*)"/.exec(` ${attrs}`)![1]!, /transform="matrix\(([^)]*)\)"/.exec(attrs!)?.[1]!.split(',').map(Number) ?? [1, 0, 0, 1, 0, 0]));
    // One path per piece of text, in order: if the engine ever changes that, say so instead of comparing the wrong boxes.
    expect(paths).toHaveLength(found.length);
    return paths;
  };
  const flat = await boxes(false);
  const turned = await boxes(true);
  // Drawing holds the thread; let the test runner breathe.
  await new Promise((r) => setImmediate(r));
  return found.map(({ leaf, parent }, i) => ({ text: leaf.props.children as string, role: leaf.props.style!.fontFamily as string, size: leaf.props.style!.fontSize as number, parent, turned: turned[i]!, flat: flat[i]! }));
}

const scenesOf = (cards: Card[], format: Format, name: string): [string, Scene][] => [
  ...cards.flatMap((c): [string, Scene][] => {
    const scene = sceneFor(c, { format, kit, progress: 1 });
    return scene ? [[c.id, scene]] : [];
  }),
  ...(format === 'story' ? ([['cover', coverScene(cards, { displayName: name, year: 2026 }, { kit, progress: 1 })], ...(['A', 'B', 'bonus'] as const).map((side) => [`side ${side}`, dividerScene(side, cards, kit)])] as [string, Scene][]) : []),
];

/** What is wrong with a drawn scene: small, cut off or colliding text, and text across a frame or the wheel. */
async function problemsIn(id: string, scene: Scene, format: Format): Promise<string[]> {
  const ink = await inkOf(scene, format);
  expect(ink.length).toBeGreaterThan(2);
  const { width, height } = ARTBOARD[format];
  const out: string[] = [];
  for (const { text, size, turned: t } of ink) {
    if (size < MIN_TEXT) out.push(`${id}: "${text}" is ${size}px`);
    if (t.x < 20 || t.y < 20 || t.right > width - 20 || t.bottom > height - 20) out.push(`${id}: "${text}" leaves the card (${[t.x, t.y, t.right, t.bottom].map(Math.round)})`);
  }
  ink.forEach((p, i) => ink.slice(i + 1).forEach((q) => {
    const over = p.parent && p.parent === q.parent ? overlap(p.flat, q.flat) : overlap(p.turned, q.turned);
    if (over > 1) out.push(`${id}: "${p.text}" and "${q.text}" overlap by ${Math.round(over)}px`);
  }));
  for (const frame of scene.nodes.filter((x) => x.props.style!.border && !x.props.style!.backgroundColor).map(boxOf)) {
    for (const { text, turned: t } of ink) {
      const inside = t.x > frame.x && t.right < frame.right && t.y > frame.y && t.bottom < frame.bottom;
      if (!inside && overlap(t, frame) > 0) out.push(`${id}: "${text}" crosses a frame`);
    }
  }
  for (const wheel of scene.nodes.filter((x) => x.props.anim === 'spin').map(boxOf)) {
    for (const { text, role, turned } of ink) if (role === FAMILY.mega && overlap(turned, wheel) > 0) out.push(`${id}: "${text}" runs into the wheel`);
  }
  return out;
}

describe('every scene, at both sizes, in ordinary and extreme years', () => {
  for (const [label, { stats, name, artists, level }] of Object.entries(YEARS)) {
    for (const format of ['story', 'square'] as const) {
      it(`${label}, ${format}: text stays on the card, is at least ${MIN_TEXT}px and never overlaps`, async () => {
        const cards = deck(stats, name, artists, level);
        const scenes = scenesOf(cards, format, name ?? 'Ada Example');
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
        problems.push(...(await problemsIn(id, sceneFor(card, { format, kit, progress: 1 })!, format)));
      }
      expect(problems).toEqual([]);
    });
  }
});

describe('the words are true', () => {
  const words = (scene: Scene): string[] => {
    const walk = (x: Node): string[] => (typeof x.props.children === 'string' ? (x.props.hidden ? [] : [x.props.children]) : ((x.props.children ?? []) as Node[]).flatMap(walk));
    return scene.nodes.flatMap(walk);
  };
  const cover = (cards: Card[]) => words(coverScene(cards, { displayName: 'Ada', year: 2026 }, { kit, progress: 1 })).join('\n');
  const scene = (cards: Card[], id: string) => words(sceneFor(cards.find((c) => c.id === id)!, { format: 'story', kit, progress: 1 })!).join(' ');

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
        for (const format of ['story', 'square'] as const) expect(words(sceneFor(cards.find((c) => c.id === id)!, { format, kit, progress: 1 })!).join(' '), `${id} ${format}`).toContain(key);
      }
    }
    expect(scene(deck({ magnumOpus: { ...s.magnumOpus!, sessions: null } }), 'magnum-opus')).toContain('COMMITS, WEEK BY WEEK');
  });

  it('a square reviews card says what a dot stands for', () => {
    const card = deck().find((c) => c.id === 'reviews')!;
    expect(words(sceneFor(card, { format: 'square', kit, progress: 1 })!).join(' ')).toContain('One dot for every 10.');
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
    expect(steps16([50, 25, 25])).toEqual([8, 4, 4]);
    expect(steps16([1, 1, 1])).toEqual([6, 5, 5]);
    expect(steps16([0, 0])).toEqual([0, 0]);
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
  it('every scene draws partway in, with no size below zero and nothing past its finished size', async () => {
    const sizes = (nodes: Node[]): number[] => nodes.flatMap((x) => [x.props.style?.width, x.props.style?.height, ...(Array.isArray(x.props.children) ? sizes(x.props.children as Node[]) : [])].filter((v): v is number => typeof v === 'number'));
    for (const year of [YEARS.usual!, YEARS['one commit']!, YEARS['a wild year']!, YEARS['missing pieces']!]) {
      for (const card of deck(year.stats, year.name, year.artists, year.level)) {
        for (const progress of [0, 0.01, 0.3, 0.6, 1]) {
          const scene = sceneFor(card, { format: 'story', kit, progress });
          if (!scene) continue;
          for (const v of sizes(scene.nodes)) expect(v >= 0 && v <= 1920, `${card.id} at ${progress}: ${v}`).toBe(true);
          expect(JSON.stringify(scene.nodes.map((x) => (x.props.src ? Buffer.from(x.props.src.split(',')[1]!, 'base64').toString() : ''))), card.id).not.toMatch(/NaN|Infinity|undefined|r="-|width="-|height="-/);
        }
      }
    }
    const hero = deck().find((c) => c.id === 'golden-hour')!;
    expect((await renderPng(hero, 'story', 0.3, 'hiphop')).equals(await renderPng(hero, 'story', 1, 'hiphop'))).toBe(false);
  });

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
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };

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
      for (const [id, scene] of scenesOf(deck({}, 'Ada Example', true, 'full'), format, 'Ada Example')) {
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

  it('rap is, and the other genres keep the original look', () => {
    for (const genre of GENRES) {
      const html = renderHtml(cards, { displayName: 'Ada Example', year: 2026, genre });
      expect(html.includes('class="card card-hero art"'), genre).toBe(genre === 'hiphop');
      expect(html.includes('MT Title'), genre).toBe(genre === 'hiphop');
      expect(kitFor(genre) !== null, genre).toBe(genre === 'hiphop');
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
    expect(planVideo(cards, 'jazz').some((f) => f.shot.kind === 'divider')).toBe(false);
  });
});

describe('the page', () => {
  const html = renderHtml(deck(), { displayName: '<b>Ada</b>', year: 2026, genre: 'hiphop' });

  it('makes no network requests and stays under 1 MB', () => {
    expect(html).not.toMatch(/(?:src|href)="(?!data:)/);
    expect(html).not.toMatch(/url\((?!data:)/);
    expect(html.length).toBeLessThan(1_000_000);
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

describe('sharing levels', () => {
  it('no private name reaches a scene at minimal', () => {
    for (const format of ['story', 'square'] as const) {
      for (const [id, scene] of scenesOf(deck(), format, 'Ada Example')) {
        const drawn = JSON.stringify(artboard(scene, format)).toLowerCase();
        for (const canary of CANARIES) expect(drawn, `${id} ${canary}`).not.toContain(canary.toLowerCase());
        // Words are never drawn inside an image, where a scan for private names would miss them.
        const images = (n: Node): string[] => [...(n.props.src ? [Buffer.from(n.props.src.split(',')[1]!, 'base64').toString()] : []), ...(Array.isArray(n.props.children) ? (n.props.children as Node[]).flatMap(images) : [])];
        for (const svg of scene.nodes.flatMap(images)) expect(svg).not.toMatch(/<text|<title|<desc/);
      }
    }
  });

  it('every card shows its fingerprint, at both sizes', () => {
    for (const card of deck({}, 'Ada Example', true, 'full')) {
      expect(card.hash).toMatch(/^[0-9a-f]{7}$/);
      for (const format of ['story', 'square'] as const) expect(JSON.stringify(sceneFor(card, { format, kit, progress: 1 }).nodes), `${card.id} ${format}`).toContain(`"#${card.hash}"`);
    }
  });

  it('every card has a scene, and the data it draws', () => {
    const cards = deck({}, 'Ada Example', true, 'full');
    expect(cards.map((c) => c.id)).toEqual([...CARD_IDS]);
    for (const card of cards) expect(sceneFor(card, { format: 'story', kit, progress: 1 }), card.id).not.toBeNull();
    expect(Object.keys(SCENES).sort()).toEqual([...CARD_IDS].sort());
  });
});
