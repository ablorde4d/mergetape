import { describe, expect, it } from 'vitest';
import { ALL_KITS, kitFor } from '../src/render/coverArt/kit.js';
import { cycleDraws, cycleSeconds, loopCss, loopsIn, poseAt, transformOf } from '../src/render/coverArt/loops.js';
import { inMotion } from '../src/render/coverArt/motion.js';
import { coverArtCss } from '../src/render/coverArt/page.js';
import type { Scene } from '../src/render/coverArt/scenes.js';
import { renderHtml } from '../src/render/html.js';
import type { Loop, Node } from '../src/render/nodes.js';
import { COVER_FRAMES, DIVIDER_HOLD, HOLD_FRAMES, MOTION_FRAMES, planSeconds, planVideo, type Shot } from '../src/render/video.js';
import { deck, problemsIn, scenesOf, svgsOf, YEARS } from './fixtures/coverArt.js';

const LOOPS: Loop[] = ['spin', 'rewind', 'roll', 'reel', 'thump', 'step', 'shake', 'bob', 'float', 'drift', 'sway', 'tick', 'jitter', 'breathe', 'glow', 'shimmer', 'blink', 'xfade'];
const kits = ALL_KITS.map((k) => ['edition' in k ? `${k.genre}-${k.edition}` : k.genre, k] as const);
const year = (name: string) => { const y = YEARS[name]!; return deck(y.stats, y.name ?? 'Ada Example', y.artists ?? true, y.level ?? 'full'); };
const posed = (scene: Scene, cycles: number, beats: number): Scene => ({ ...scene, nodes: inMotion(scene.nodes, 1, { cycles, beats }) });

describe.each(kits)('%s keeps moving', (_genre, kit) => {
  const { beats } = kit.tempo;

  it.each(Object.keys(YEARS))('%s: every card, the cover and each divider has something that loops', (name) => {
    const still = scenesOf(kit, year(name), 'story', 'Ada Example').filter(([, scene]) => !loopsIn(scene.nodes).length).map(([id]) => id);
    expect(still).toEqual([]);
  });

  it.each(['usual', 'a wild year', 'round the clock'])('%s: no word runs into another or off the card at any point of the loop', async (name) => {
    const wrong: string[] = [];
    for (const [id, scene] of scenesOf(kit, year(name), 'story', 'Ada Example')) for (const at of [0.06, 0.25, 0.55, 0.8]) wrong.push(...(await problemsIn(`${id} at ${at}`, posed(scene, at, beats), 'story')));
    expect(wrong).toEqual([]);
  });

  it('leaves every chart as it was drawn: loops move or light whole pieces and never redraw one', () => {
    for (const [id, scene] of scenesOf(kit, year('usual'), 'story', 'Ada Example')) {
      const sizes = (nodes: Node[]): unknown[] => nodes.flatMap((x) => [[x.props.style?.width, x.props.style?.height, x.props.style?.left, x.props.style?.top], ...(Array.isArray(x.props.children) ? sizes(x.props.children as Node[]) : [])]);
      const then = posed(scene, 0.37, beats);
      expect(svgsOf(then.nodes), id).toEqual(svgsOf(scene.nodes));
      expect(sizes(then.nodes), id).toEqual(sizes(scene.nodes));
    }
  });

  it('a mark that stands for a number is only ever lit', () => {
    // Bars are tagged by how they arrive, drawn marks by the measure they carry.
    const marks = (nodes: Node[]): Node[] => nodes.flatMap((x) => [...(x.props.anim === 'grow' || x.props.anim === 'fill' || (x.props.src && / data-h=/.test(svgsOf([x])[0]!)) ? [x] : []), ...(Array.isArray(x.props.children) ? marks(x.props.children as Node[]) : [])]);
    for (const [id, scene] of scenesOf(kit, year('usual'), 'story', 'Ada Example')) for (const m of marks(scene.nodes)) expect([undefined, 'shimmer', 'glow'], id).toContain(m.props.loop);
  });

  it('never dims a box together with the words on it', () => {
    // The image engine fades a box and the words on it separately, the page together: the two would differ.
    const words = (x: Node): boolean => typeof x.props.children === 'string' || ((x.props.children ?? []) as Node[]).some(words);
    const mixed = (nodes: Node[]): Node[] => nodes.flatMap((x) => [...(x.props.loop && poseAt(x.props.loop, 0.3, 0, beats).light !== undefined && words(x) && x.props.style?.backgroundColor ? [x] : []), ...(Array.isArray(x.props.children) ? mixed(x.props.children as Node[]) : [])]);
    for (const [id, scene] of scenesOf(kit, year('usual'), 'story', 'Ada Example')) expect(mixed(scene.nodes), id).toEqual([]);
  });

  it('the page has keyframes for exactly the loops its cards use, and none of them for people who ask for less motion', () => {
    if (kitFor(kit.genre) !== kit) {
      const used = [...new Set(scenesOf(kit, year('usual'), 'story', 'Ada Example').flatMap(([, s]) => loopsIn(s.nodes)))].sort();
      const css = coverArtCss(kit, used);
      const named = [...css.matchAll(/@keyframes lp-(\w+)/g)].map((m) => m[1]!);
      expect(named).toEqual(used);
      const start = css.lastIndexOf('@media (prefers-reduced-motion: no-preference)', css.indexOf('@keyframes lp-'));
      const before = css.slice(start, css.indexOf('@keyframes lp-'));
      expect([...before].filter((c) => c === '{').length - [...before].filter((c) => c === '}').length).toBe(1);
      expect(css.match(/infinite/g)).toHaveLength(used.length);
      return;
    }
    const html = renderHtml(year('usual'), { displayName: 'Ada', year: 2026, genre: kit.genre });
    const used = [...new Set([...html.matchAll(/data-loop="(\w+)"/g)].map((m) => m[1]!))].sort();
    const named = [...html.matchAll(/@keyframes lp-(\w+)/g)].map((m) => m[1]!);
    expect(named).toEqual(used);
    const start = html.lastIndexOf('@media (prefers-reduced-motion: no-preference)', html.indexOf('@keyframes lp-'));
    const before = html.slice(start, html.indexOf('@keyframes lp-'));
    expect([...before].filter((c) => c === '{').length - [...before].filter((c) => c === '}').length).toBe(1);
    expect(html.match(/infinite/g)).toHaveLength(used.length);
  });

  it('the video repeats one turn of each loop, in step, and is as long as it was', () => {
    if (kitFor(kit.genre) !== kit) return;
    const cards = year('usual');
    const plan = planVideo(cards, kit.genre);
    const turn = cycleDraws(kit.tempo);
    const sides = new Set(cards.map((c) => c.side)).size;
    const frames = COVER_FRAMES + sides * (MOTION_FRAMES * 2 + DIVIDER_HOLD) + cards.length * (MOTION_FRAMES * 2 + HOLD_FRAMES);
    expect(planSeconds(plan)).toBeCloseTo(frames / 30, 5);
    const first = plan.filter((f) => f.shot.kind === 'card' && f.shot.card === cards[0]).map((f) => f.shot);
    expect(first).toHaveLength(MOTION_FRAMES + Math.ceil(HOLD_FRAMES / 2));
    first.forEach((shot, k) => {
      const behind = (shot.cycles! - k / turn) % 1;
      expect(Math.abs(behind - Math.round(behind)), `drawing ${k}`).toBeLessThan(1e-9);
    });
    const held = first.slice(MOTION_FRAMES - 1);
    expect(new Set<Shot>(held).size).toBe(Math.min(turn, held.length));
  });
});

describe('loops', () => {
  it.each(LOOPS)('%s comes back to where it began', (loop) => {
    for (const { tempo } of ALL_KITS) {
      const turned = (t: number) => { const { turn = 0, ...rest } = poseAt(loop, t, 0, tempo.beats); return { ...rest, turn: ((turn % 360) + 360) % 360 }; };
      for (const t of [0, 0.31, 0.77]) {
        const [a, b] = [turned(t), turned(t + 1)] as Record<string, number>[];
        for (const k of Object.keys(a!)) expect(b![k]).toBeCloseTo(a![k]!, 6);
      }
    }
  });

  it('gliding loops have no jump where a cycle meets the next', () => {
    for (const { tempo } of ALL_KITS) for (const loop of ['spin', 'rewind', 'step', 'bob', 'float', 'drift', 'sway', 'tick', 'breathe', 'glow', 'shimmer', 'xfade'] as const) {
      const [end, start] = [poseAt(loop, 0.9999, 0, tempo.beats), poseAt(loop, 0, 0, tempo.beats)] as Record<string, number>[];
      for (const k of Object.keys(start!)) { const gap = Math.abs(end![k]! - start![k]!); expect(k === 'turn' ? Math.min(gap % 360, 360 - (gap % 360)) : gap, `${loop} ${k}`).toBeLessThan(0.1); }
    }
  });

  it('words that loop never fade below what can be read', () => {
    for (let t = 0; t < 1; t += 0.02) expect(poseAt('glow', t, 0, 2).light).toBeGreaterThanOrEqual(0.82);
  });

  it("the page's keyframes are the video's poses", () => {
    for (const { tempo } of ALL_KITS) {
      for (const loop of ['bob', 'sway', 'shimmer', 'thump'] as const) {
        const css = loopCss(tempo, [loop]);
        expect(css).toContain(` ${Number(cycleSeconds(tempo).toFixed(3))}s linear`);
        const draws = cycleDraws(tempo);
        for (const k of [1, Math.floor(draws / 2)]) {
          const pose = poseAt(loop, k / draws, 0, tempo.beats);
          expect(css).toContain(`${Math.round((k / draws) * 10000) / 100}%{transform:${transformOf(pose, (v) => `calc(${v}*var(--u))`) || 'none'}`);
        }
      }
    }
  });

  it('a loop adds to the tilt a piece already has, and dims what was already faint', () => {
    const piece: Node = { type: 'div', props: { style: { transform: 'rotate(9deg)', opacity: 0.5 }, loop: 'breathe', children: [] } };
    const style = inMotion([piece], 1, { cycles: 0.25, beats: 2 })[0]!.props.style!;
    expect(style.transform).toBe('scale(1.02) rotate(9deg)');
    expect(style.opacity).toBe(0.43);
    expect(inMotion([piece], 1)[0]).toBe(piece);
  });
});
