import { readFileSync } from 'node:fs';
import satori from 'satori';
import { expect } from 'vitest';
import { buildCards, type Card } from '../../src/cards.js';
import type { Kit } from '../../src/render/coverArt/kit.js';
import { MIN_TEXT } from '../../src/render/coverArt/parts.js';
import { ARTBOARD, coverScene, dividerScene, sceneFor, scenesIn, type Format, type Scene } from '../../src/render/coverArt/scenes.js';
import { assetUrl, FAMILY, FONT_FILE, type FontRole } from '../../src/render/coverArt/type.js';
import type { Node } from '../../src/render/nodes.js';
import { filterStats } from '../../src/share.js';
import type { YearStats } from '../../src/stats.js';
import { sensitiveStats } from './stats.js';

/** What the Cover Art tests share, whichever kit they draw: the decks, the extreme years and the ink measuring. */
export const roles = Object.keys(FAMILY) as FontRole[];
const fonts = [
  ...roles.map((r) => ({ name: FAMILY[r], data: readFileSync(assetUrl(FONT_FILE[r])), weight: 400 as const, style: 'normal' as const })),
  { name: 'Inter', data: readFileSync(assetUrl('Inter-Regular.ttf')), weight: 400 as const, style: 'normal' as const },
];
export const toSvg = (node: Node, width: number, height: number) => satori(node as unknown as Parameters<typeof satori>[0], { width, height, fonts });
export const deck = (over: Partial<YearStats> = {}, name = 'Ada Example', artists = true, level: 'minimal' | 'standard' | 'full' = 'minimal') =>
  buildCards(filterStats({ ...sensitiveStats(), ...over }, level, { showSpend: true }), { displayName: name, drop: [], cards: 'all', genre: 'hiphop', artists });

/** Years at the edges: tiny, huge, no agents, long and non-Latin names. */
const s = sensitiveStats();
export const YEARS: Record<string, { stats?: Partial<YearStats>; name?: string; artists?: boolean; level?: 'standard' | 'full' }> = {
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
  // Every hour busy, midnight too, and one project outweighing the rest: the shapes a quiet year hides.
  'round the clock': {
    stats: {
      hourly: [80, 62, 40, 20, 8, 5, 4, 3, 12, 45, 70, 85, 100, 94, 96, 90, 95, 98, 99, 97, 96, 94, 92, 90], goldenHour: { hour: 12, commits: 100 }, nightOwl: { commits: 210, pct: 13 }, longestStreak: { days: 300, start: '2026-01-31', end: '2026-11-26' },
      biggestWeek: [12, 180, 590, 600, 175, 150, 170].map((commits, i) => ({ date: `2026-03-${String(7 + i).padStart(2, '0')}`, commits })), biggestDay: { date: '2026-03-10', commits: 600 },
      genre: [{ prefix: 'fix', pct: 44 }, { prefix: 'test', pct: 24 }, { prefix: 'feat', pct: 13 }, { prefix: 'docs', pct: 9 }], lines: { written: 900_000, deleted: 40_000 }, studioTime: { topHours: 30_000, allHours: 41_000 },
      agentSessions: { ...s.agentSessions!, hours: 6400 }, daysElapsed: 340, orchestra: { top: { peak: 34, date: '2026-10-14' }, all: { peak: 47, date: '2026-10-20' } }, bSides: 270,
      modelDebuts: Array.from({ length: 35 }, (_, i) => ({ model: ['Claude Opus', 'GPT-6', 'Gemini', 'Kimi K'][i % 4]! + ` ${i}`, date: '2026-09-28' })),
      bandRoles: ['Claude', 'Codex', 'Gemini', 'Cursor'].map((agent, i) => ({ ...s.bandRoles[0]!, agent, shares: { plan: i * 11, build: 15 + i, fix: 40 - i * 9, review: 61 - i * 20, test: i * 25 } })),
      magnumOpus: { ...s.magnumOpus!, weekly: [1, 0, 0, 4, 8, 9, 2, 2, 12, 18, 33, 32, 70, 78, 2], weeks: 15 },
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
type Ink = { text: string; color: string; role: string; size: number; parent: Node | null; turned: Box; flat: Box };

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
export async function inkOf(scene: Scene, format: Format): Promise<Ink[]> {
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
  return found.map(({ leaf, parent }, i) => ({ text: leaf.props.children as string, color: leaf.props.style!.color as string, role: leaf.props.style!.fontFamily as string, size: leaf.props.style!.fontSize as number, parent, turned: turned[i]!, flat: flat[i]! }));
}

/** The cards a kit has a scene for, in deck order. */
export const drawn = (kit: Kit, cards: Card[]) => cards.filter((c) => scenesIn(kit).includes(c.id));
export const scenesOf = (kit: Kit, cards: Card[], format: Format, name: string): [string, Scene][] => [
  ...drawn(kit, cards).map((c): [string, Scene] => [c.id, sceneFor(c, { format, kit, progress: 1 })]),
  ...(format === 'story' ? ([['cover', coverScene(cards, { displayName: name, year: 2026 }, { kit, progress: 1 })], ...(['A', 'B', 'bonus'] as const).map((side) => [`side ${side}`, dividerScene(side, cards, kit)])] as [string, Scene][]) : []),
];

/** What is wrong with a drawn scene: small, cut off or colliding text, and text across a frame or the wheel. */
export async function problemsIn(id: string, scene: Scene, format: Format): Promise<string[]> {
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

/** Every word a scene shows, in drawing order. */
export const wordsOf = (scene: Scene): string[] => {
  const walk = (x: Node): string[] => (x.props.label ? [x.props.label] : typeof x.props.children === 'string' ? (x.props.hidden ? [] : [x.props.children]) : ((x.props.children ?? []) as Node[]).flatMap(walk));
  return scene.nodes.flatMap(walk);
};
/** Every drawing in a scene, as SVG source. */
export const svgsOf = (nodes: Node[]): string[] => nodes.flatMap((x) => [...(x.props.src ? [Buffer.from(x.props.src.split(',')[1]!, 'base64').toString()] : []), ...(Array.isArray(x.props.children) ? svgsOf(x.props.children as Node[]) : [])]);

export const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
