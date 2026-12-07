import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCards, exactShare, type Card, type CardData } from '../src/cards.js';
import { filterStats } from '../src/share.js';
import { GENRES } from '../src/genres.js';
import { MUSICIANS } from '../src/musicians.js';
import { kitFor } from '../src/render/coverArt/kit.js';
import { MIN_TEXT } from '../src/render/coverArt/parts.js';
import { ARTBOARD, artboard, coverScene, sceneFor, SCENES, type Format, type Scene } from '../src/render/coverArt/scenes.js';
import { assetUrl, cutType, FAMILY, FONT_FILE, inkSpan, textWidth, wrapType, type FontRole } from '../src/render/coverArt/type.js';
import { renderHtml } from '../src/render/html.js';
import { renderCoverPng, renderPng } from '../src/render/png.js';
import type { Node } from '../src/render/nodes.js';
import type { YearStats } from '../src/stats.js';
import { CANARIES, sensitiveStats } from './fixtures/stats.js';

const kit = kitFor('hiphop', 'cover-art')!;
const roles = Object.keys(FAMILY) as FontRole[];
const fonts = [
  ...roles.map((r) => ({ name: FAMILY[r], data: readFileSync(assetUrl(FONT_FILE[r])), weight: 400 as const, style: 'normal' as const })),
  { name: 'Inter', data: readFileSync(assetUrl('Inter-Regular.ttf')), weight: 400 as const, style: 'normal' as const },
];
const toSvg = (node: Node, width: number, height: number) => satori(node as unknown as Parameters<typeof satori>[0], { width, height, fonts });
const deck = (over: Partial<YearStats> = {}, name = 'Ada Example', artists = true, level: 'minimal' | 'standard' = 'minimal') =>
  buildCards(filterStats({ ...sensitiveStats(), ...over }, level), { displayName: name, drop: [], cards: 'all', genre: 'hiphop', artists });

/** Years at the edges: tiny, huge, no agents, long and non-Latin names. */
const s = sensitiveStats();
const YEARS: Record<string, { stats?: Partial<YearStats>; name?: string; artists?: boolean }> = {
  usual: {},
  'one commit': {
    stats: {
      commits: { ...s.commits, total: 1, solo: 1, withAgents: 0, agentAuthored: 0, unnamedAgent: 0 }, agentsCredited: [], agentCommits: [], minutesPerCommit: null,
      monthly: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], longestStreak: null, orchestra: null, studioTime: null, agentSessions: null, factory: null, tickets: null,
      biggestDay: { date: '2026-03-10', commits: 1 },
    },
  },
  millions: { stats: { commits: { ...s.commits, total: 1_234_567, withAgents: 1_234_000, solo: 567 }, minutesPerCommit: 1, biggestDay: { date: '2026-11-28', commits: 98_765 } } },
  'many agents': { stats: { agentsCredited: ['Antigravity', 'Claude', 'Codex', 'Copilot', 'Cursor', 'Devin'] } },
  'a very long name': { name: 'Wolfeschlegelsteinhausenbergerdorff Featherstonehaugh-Cholmondeley III' },
  'an accented name': { name: 'Łukasz Ångström Çelebi-Ñandú' },
  'archetypes only': { artists: false },
  'a name in other letters': { name: 'Иван' },
  'a name no font has': { name: '李小龙' },
  'a long custom agent': { stats: { agentsCredited: ['Platform Team Autonomous Coding Assistant For Everyone'] } },
};

const overlap = (a: Box, b: Box) => Math.min(Math.min(a.right, b.right) - Math.max(a.x, b.x), Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
const boxOf = (node: Node): Box => {
  const st = node.props.style as { left: number; top: number; width: number; height: number };
  return { x: st.left, y: st.top, right: st.left + st.width, bottom: st.top + st.height };
};
type Box = { x: number; y: number; right: number; bottom: number };
/** `turned` is the box on the card; `flat` ignores the tilt of `parent`, for comparing words on the same tilted piece. */
type Ink = { text: string; role: string; size: number; parent: Node | null; turned: Box; flat: Box };

/** Every piece of real text in a scene, with the box its ink really covers when the image engine draws it alone. */
async function inkOf(scene: Scene, format: Format): Promise<Ink[]> {
  const { width, height } = ARTBOARD[format];
  const found: { path: Node[]; leaf: Node }[] = [];
  const walk = (node: Node, path: Node[]) => {
    if (typeof node.props.children === 'string') {
      if (!node.props.hidden) found.push({ path, leaf: node });
      return;
    }
    for (const k of (node.props.children ?? []) as Node[]) walk(k, [...path, node]);
  };
  for (const node of scene.nodes) walk(node, []);
  const out: Ink[] = [];
  for (const { path, leaf } of found) {
    // Drawing holds the thread; let the test runner breathe between pieces.
    await new Promise((r) => setImmediate(r));
    // The text alone on a larger, empty sheet, so ink past the card's edge is seen too; parents only place and turn it.
    const measure = async (tilt: boolean): Promise<Box> => {
      const alone = path.reduceRight<Node>((child, parent) => {
        const { backgroundColor: _b, transform, ...style } = parent.props.style!;
        return { type: 'div', props: { style: { ...style, ...(tilt && transform ? { transform } : {}) }, children: [child] } };
      }, leaf);
      const M = 600;
      const sheet: Node = { type: 'div', props: { style: { display: 'flex', position: 'relative', width: width + M * 2, height: height + M * 2 }, children: [{ type: 'div', props: { style: { display: 'flex', position: 'absolute', left: M, top: M, width, height }, children: [alone] } }] } };
      const b = new Resvg(await toSvg(sheet, width + M * 2, height + M * 2)).getBBox()!;
      return { x: b.x - M, y: b.y - M, right: b.x - M + b.width, bottom: b.y - M + b.height };
    };
    const tilted = path.some((p) => p.props.style!.transform);
    const turned = await measure(true);
    out.push({ text: leaf.props.children as string, role: leaf.props.style!.fontFamily as string, size: leaf.props.style!.fontSize as number, parent: path.at(-1) ?? null, turned, flat: tilted ? await measure(false) : turned });
  }
  return out;
}

const scenesOf = (cards: Card[], format: Format, name: string): [string, Scene][] => [
  ...cards.flatMap((c): [string, Scene][] => {
    const scene = sceneFor(c, { format, kit, progress: 1 });
    return scene ? [[c.id, scene]] : [];
  }),
  ...(format === 'story' ? [['cover', coverScene(cards, { displayName: name, year: 2026 }, { kit, progress: 1 })] as [string, Scene]] : []),
];

/** What is wrong with a drawn scene: small, cut off or colliding text, and text across a frame or the wheel. */
async function problemsIn(id: string, scene: Scene, format: Format): Promise<string[]> {
  const ink = await inkOf(scene, format);
  expect(ink.length).toBeGreaterThan(4);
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
  for (const [label, { stats, name, artists }] of Object.entries(YEARS)) {
    for (const format of ['story', 'square'] as const) {
      it(`${label}, ${format}: text stays on the card, is at least ${MIN_TEXT}px and never overlaps`, async () => {
        // Custom agent names only show from standard.
        const cards = deck(stats, name, artists, label.includes('custom') ? 'standard' : 'minimal');
        const scenes = scenesOf(cards, format, name ?? 'Ada Example');
        expect(scenes.length).toBeGreaterThanOrEqual(format === 'story' ? 4 : 3);
        expect((await Promise.all(scenes.map(([id, scene]) => problemsIn(id, scene, format)))).flat()).toEqual([]);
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

  it('every ink comes from the kit, and all text but the outlined titles reads at 4.5:1 or better', () => {
    const inks = new Set(Object.values(kit.inks));
    const weak: string[] = [];
    for (const format of ['story', 'square'] as const) {
      for (const [id, scene] of scenesOf(deck(), format, 'Ada Example')) {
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
            for (const k of kids ?? []) walk(k, burst ?? back);
          }
        };
        for (const node of scene.nodes) walk(node, scene.ground);
      }
    }
    expect(weak).toEqual([]);
  });
});

describe('the look is off unless asked for', () => {
  const cards = deck();
  const hero = cards.find((c) => c.id === 'hero')!;

  it('changes nothing without the flag, or for a genre with no kit', async () => {
    const bare = (c: Card): Card => { const { data: _d, place: _p, ...rest } = c; return rest; };
    for (const genre of GENRES) {
      const meta = { displayName: 'Ada Example', year: 2026, genre };
      const before = renderHtml(cards.map(bare), meta);
      expect(renderHtml(cards, meta)).toBe(before);
      if (genre !== 'hiphop') expect(renderHtml(cards, { ...meta, look: 'cover-art' })).toBe(before);
    }
    expect((await renderPng(hero, 'square', 1, 'hiphop')).equals(await renderPng(bare(hero), 'square', 1, 'hiphop'))).toBe(true);
    expect((await renderPng(hero, 'square', 1, 'jazz', 'cover-art')).equals(await renderPng(hero, 'square', 1, 'jazz'))).toBe(true);
  });

  it('draws the cover, the page and the PNGs when it is on; a card without a scene keeps its drawing', async () => {
    const meta = { displayName: 'Ada Example', year: 2026, genre: 'hiphop' as const };
    expect((await renderPng(hero, 'story', 1, 'hiphop', 'cover-art')).equals(await renderPng(hero, 'story', 1, 'hiphop'))).toBe(false);
    expect((await renderCoverPng(cards, { ...meta, look: 'cover-art' })).equals(await renderCoverPng(cards, meta))).toBe(false);
    const streak = cards.find((c) => c.id === 'streak')!;
    expect((await renderPng(streak, 'square', 1, 'hiphop', 'cover-art')).equals(await renderPng(streak, 'square', 1, 'hiphop'))).toBe(true);
  });
});

describe('the page', () => {
  const html = renderHtml(deck(), { displayName: '<b>Ada</b>', year: 2026, genre: 'hiphop', look: 'cover-art' });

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
      }
    }
  });

  it('every scene has the data it draws', () => {
    const ids = new Set(deck().flatMap((c) => (c.data ? [c.data.id] : [])));
    for (const id of Object.keys(SCENES)) expect(ids.has(id as CardData['id']), id).toBe(true);
  });
});
