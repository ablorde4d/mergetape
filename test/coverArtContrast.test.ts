import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { ALL_KITS } from '../src/render/coverArt/kit.js';
import { inMotion } from '../src/render/coverArt/motion.js';
import { ARTBOARD, artboard, type Format, type Scene } from '../src/render/coverArt/scenes.js';
import { FAMILY } from '../src/render/coverArt/type.js';
import type { Node } from '../src/render/nodes.js';
import { contrast, deck, inkOf, scenesOf, toSvg, YEARS } from './fixtures/coverArt.js';

// Rap's outlined titles and flat grounds are checked in coverArt.test.ts; these kits paint behind their words.
describe.each(ALL_KITS.filter((k) => k.genre !== 'hiphop').map((k) => ['edition' in k ? `${k.genre}-${k.edition}` : k.genre, k] as const))('%s: text reads on what is drawn behind it', (_genre, kit) => {
  /** The card without its words or a neon title's light, as pixels, so contrast is measured against what is really behind them. */
  const behind = async (scene: Scene, format: Format) => {
    const bare = (x: Node): Node[] => (typeof x.props.children === 'string' && (!x.props.hidden || x.props.style!.fontFamily === FAMILY.script) ? [] : [{ ...x, props: { ...x.props, ...(Array.isArray(x.props.children) ? { children: (x.props.children as Node[]).flatMap(bare) } : {}) } }]);
    const { width, height } = ARTBOARD[format];
    const image = new Resvg(await toSvg(artboard({ ...scene, nodes: scene.nodes.flatMap(bare) }, format), width, height)).render();
    const { pixels } = image;
    return (x: number, y: number) => { const i = (Math.round(y) * width + Math.round(x)) * 4; return `#${[0, 1, 2].map((k) => pixels[i + k]!.toString(16).padStart(2, '0')).join('')}`; };
  };

  for (const year of ['usual', 'a wild year', 'round the clock', 'missing pieces']) {
    // `moving` is the tall card partway round its loops, as the page and the video show it.
    for (const shown of ['story', 'square', 'moving'] as const) {
      const format = shown === 'square' ? 'square' : 'story';
      it(`${year}, ${shown}: at least 4.5:1, or 3:1 for headlines`, async () => {
        const { stats, level } = YEARS[year]!;
        const weak: string[] = [];
        for (const [id, finished] of scenesOf(kit, deck(stats, 'Ada Example', true, level ?? 'full'), format, 'Ada Example')) {
          const scene = shown === 'moving' ? { ...finished, nodes: inMotion(finished.nodes, 1, { cycles: 0.3, beats: kit.tempo.beats }) } : finished;
          const at = await behind(scene, format);
          for (const { text, color, size, turned: t } of await inkOf(scene, format)) {
            const seen: number[] = [];
            for (let y = t.y; y < t.bottom; y += 6) for (let x = t.x; x < t.right; x += 6) seen.push(contrast(color, at(x, y)));
            seen.sort((a, b) => a - b);
            // Nearly all of it has to pass: a stray star or a glint under one letter doesn't hide a word.
            const low = seen[Math.floor(seen.length * 0.04)]!;
            if (low < (size >= 48 ? 3 : 4.5)) weak.push(`${id}: "${text}" ${low.toFixed(1)}`);
          }
        }
        expect(weak).toEqual([]);
      });
    }
  }
});
