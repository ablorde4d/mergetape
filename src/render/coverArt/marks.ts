import type { Loop, Node } from '../nodes.js';
import type { Area } from './frame.js';
import { drawing, withAnim, withLoop } from './parts.js';

/** Counting things with drawn marks, in any genre: how many each mark stands for, where it goes and how it arrives. */
export const r1 = (v: number) => Math.round(v * 10) / 10;

const TOGETHER = new Set<Loop>(['thump', 'shake', 'bob', 'spin', 'rewind', 'sway']);
/**
 * Marks that come on in turn, like windows at dusk: shared between a few layers that fade in one after another.
 * `mix` scatters them between the layers; without it the first layer is the first marks. Then each layer keeps up its
 * `loop` a little behind the one before, or all together if the loop is on the beat: by default light passes over them,
 * which leaves a chart true. A single piece, which may be paper with words on it, only glows.
 */
export function comeOn(area: Area, marks: string[], o: { mix?: boolean; layers?: number; defs?: string; loop?: Loop } = {}): Node[] {
  const layers = Math.min(o.layers ?? 3, marks.length);
  return Array.from({ length: layers }, (_, k) => {
    const loop = o.loop ?? (layers > 1 ? 'shimmer' : 'glow');
    const mine = marks.filter((_, i) => (o.mix ? (i * 7 + (i >> 2)) % layers : Math.floor((i * layers) / marks.length)) === k).join('');
    return withLoop(withAnim(drawing(area, `${o.defs ? `<defs>${o.defs}</defs>` : ''}${mine}`), 'fade'), loop, TOGETHER.has(loop) ? 0 : -k / layers);
  });
}

/**
 * Names a mark for the tests and says how long it was drawn. Kits that share facts.ts use the same names, so one set of
 * tests holds them all to true scales.
 */
export const mark = (kind: string, size?: number) => `class="${kind}"${size === undefined ? '' : ` data-h="${r1(size)}"`}`;
/** A bar's length on a true scale. Anything above zero is at least a hairline. */
export const scaled = (value: number, peak: number, room: number, progress = 1) => (value > 0 && peak > 0 ? Math.max(2, (room * value * Math.min(1, progress)) / peak) : 0);

/** Lays `count` things of `w`×`h` proportions out as large as fits, rows centred. Returns each one's centre. */
export function pack(count: number, area: { width: number; height: number }, tall: number, max: number) {
  const cell = (c: number) => Math.min(area.width / c, area.height / Math.ceil(count / c) / tall, max);
  let cols = 1;
  for (let c = 2; c <= count; c++) if (cell(c) > cell(cols)) cols = c;
  const size = cell(cols);
  const rows = Math.ceil(count / cols);
  const top = (area.height - rows * size * tall) / 2;
  return {
    size,
    at: (i: number) => {
      const row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? count - cols * (rows - 1) : cols;
      return { x: (area.width - inRow * size) / 2 + ((i % cols) + 0.5) * size, y: top + (row + 0.5) * size * tall };
    },
  };
}

/** The first `share` of a mark, from its left: the last of a run of marks that each stand for several. */
export function partOf(share: number, box: Area, mark: string): string {
  if (share >= 0.999) return mark;
  const id = `part${Math.round(box.x * 10)}-${Math.round(box.y * 10)}-${Math.round(share * 1000)}`;
  return `<clipPath id="${id}"><rect class="part" x="${r1(box.x)}" y="${r1(box.y)}" width="${r1(box.width * Math.max(0, share))}" height="${r1(box.height)}"/></clipPath><g clip-path="url(#${id})">${mark}</g>`;
}

/** How many each mark stands for, so no more than `most` are drawn: 1, 2, 5, 10, 20, 50… */
export function eachOf(count: number, most: number): number {
  for (let ten = 1; ; ten *= 10) for (const k of [1, 2, 5]) if (count / (k * ten) <= most) return k * ten;
}
