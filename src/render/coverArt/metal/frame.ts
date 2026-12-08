import type { Card, CardId } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { ARTBOARD, COMMAND, MONTH_NAMES, SIDE_NAME, type Area, type Format, type Scene } from '../frame.js';
import type { MetalKit } from '../kit.js';
import { moving } from '../loops.js';
import { r1 } from '../marks.js';
import { box, drawing, MIN_TEXT, offsetText, paragraph, text, withAnim, withLoop, type TextOptions } from '../parts.js';
import { cutType, fitType, inkHeight, inkSpan, wrapType, type FontRole } from '../type.js';

export { MONTH_NAMES, type Area, type Format, type Scene };
export type MetalInput = { format: Format; kit: MetalKit; progress: number };
export type MetalScenes = Partial<Record<CardId, (card: Card, input: MetalInput) => Scene>>;
export type Inks = MetalKit['inks'];
export type Ground = 'black' | 'bone' | 'blood' | 'steel';

export const set = (value: string, role: FontRole, size: number, x: number, y: number, color: string, align?: TextOptions['align']) => text(value, role, size, x, y, { color, align });
/** Type and mark inks for each ground. `loud` reads as type; `hot` is the brightest mark. */
export const on = (inks: Inks, ground: Ground) => ({
  black: { ink: inks.bone, loud: inks.red, hot: inks.red, dim: '#2e2b29', under: inks.blood, back: inks.bone, name: inks.bone },
  bone: { ink: inks.black, loud: inks.gore, hot: inks.blood, dim: '#c9c2b2', under: inks.red, back: inks.black, name: inks.black },
  blood: { ink: inks.bone, loud: inks.bone, hot: inks.black, dim: '#7d0d14', under: inks.black, back: inks.bone, name: inks.bone },
  steel: { ink: inks.black, loud: inks.gore, hot: inks.blood, dim: '#6f737a', under: inks.bone, back: inks.black, name: inks.black },
})[ground];
export type Tone = ReturnType<typeof on>;

/** Parallel lines as a fill, `url(#id)`, so marks can be told apart without colour. */
export const ruled = (id: string, ink: string, step = 12, w = 5, turn = 45) => `<pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(${turn})"><rect width="${w}" height="${step}" fill="${ink}"/></pattern>`;
/** Nails in the corners, the way a flyer gets hammered to a club wall. */
export const crosses = (area: Area, ink: string) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => `<path d="M${r1(area.x + a! * area.width)} ${r1(area.y + b! * area.height - 14)}L${r1(area.x + a! * area.width + 7)} ${r1(area.y + b! * area.height)}L${r1(area.x + a! * area.width)} ${r1(area.y + b! * area.height + 14)}L${r1(area.x + a! * area.width - 7)} ${r1(area.y + b! * area.height)}Z" fill="${ink}"/>`).join('');

/** A band of thorns under a logo: spikes that grow toward the middle, mirrored, so the title reads as a logo. */
export function thorns(width: number, height: number, ink: string): string {
  const half = width / 2;
  const n = Math.max(6, Math.round(half / 26));
  const step = half / n;
  const spikes: string[] = [];
  for (let i = 0; i < n; i++) {
    const h = height * (0.3 + (0.7 * (i + 1)) / n);
    for (const side of [-1, 1]) {
      const x0 = half + side * (half - i * step);
      const x1 = half + side * (half - (i + 1) * step);
      spikes.push(`M${r1(x0)} 0L${r1((x0 + x1) / 2)} ${r1(h)}L${r1(x1)} 0`);
    }
  }
  return `<rect x="0" y="0" width="${r1(width)}" height="4" fill="${ink}"/><path d="${spikes.join('')}Z" fill="${ink}"/>`;
}

/** A blackletter line as big as fits, centred over thorns. */
export function logo(value: string, width: number, max: number, x: number, y: number, ink: string, spike: string, thorn = 34) {
  const size = fitType(value, 'blackletter', width, max);
  const line = set(value, 'blackletter', size, x + width / 2, y, ink, 'center');
  const ink0 = inkSpan(value, 'blackletter', size);
  const under = y + ink0.bottom + 10;
  return { nodes: [...line.nodes.map((q) => withAnim(q, 'flicker')), withLoop(withAnim(drawing({ x, y: under, width, height: thorn }, thorns(width, thorn, spike)), 'fade'), 'glow')], bottom: under + thorn };
}

type Panel = {
  ground: Ground;
  title: string;
  at?: 'above' | 'below';
  big: { value: string; count?: boolean; max?: number } | null;
  label?: string;
  said: string;
  note: string;
  /** What one mark stands for, over the caption on both sizes. */
  key?: string | null;
  list?: { height: number; draw: (area: Area, tone: Tone) => Node[] };
  art: (area: Area, tone: Tone) => Node[];
};

/** The ground, the logo over its thorns, the line along the top and the foot. */
export function poster(card: Card, format: Format, inks: Inks, ground: Ground, title: string, note: string) {
  const story = format === 'story';
  const tone = on(inks, ground);
  const { height } = ARTBOARD[format];
  const { no, year } = card.place!;
  const x = 60;
  const w = 960;
  const top = story ? 92 : 40;
  const small = (y: number) => paragraph(note, 'mono', MIN_TEXT, x, y, w, 2, { color: tone.ink, leading: 1.35 });
  const command = story ? height - 64 - small(0).bottom - 50 : height - 52;
  const head = logo(title, w, story ? 150 : 92, x, top + (story ? 58 : 36), tone.name, tone.hot, story ? 40 : 24);
  return {
    tone, x, width: w, top: head.bottom + (story ? 54 : 22), bottom: command - (story ? 44 : 20),
    nodes: [
      drawing({ x: 0, y: 0, ...ARTBOARD[format] }, `<rect x="22" y="22" width="${1080 - 44}" height="${height - 44}" fill="none" stroke="${tone.ink}" stroke-width="3"/>${crosses({ x: 22, y: 22, width: 1036, height: height - 44 }, tone.ink)}`),
      ...set(`MT-${String(year).slice(-2)} / ${SIDE_NAME[card.side]} / ${String(no).padStart(2, '0')}`, 'mono', MIN_TEXT, x, top, tone.ink).nodes, ...set(`#${card.hash}`, 'mono', MIN_TEXT, x + w, top, tone.ink, 'right').nodes,
      ...head.nodes,
      ...set(COMMAND, 'mono', story ? 30 : MIN_TEXT, x, command, tone.ink).nodes, ...(story ? small(command + 50).nodes : []),
    ],
  };
}

/** The shape the cards share: a logo along the top, and under it the marks, the number and what it says. */
export function panel(card: Card, { format, kit, progress }: MetalInput, p: Panel): Scene {
  const story = format === 'story';
  const sheet = poster(card, format, kit.inks, p.ground, p.title, p.note);
  const { tone, x, width } = sheet;
  const gap = story ? 46 : 18;
  const nodes: Node[] = [];
  const size = story ? 44 : 29;
  const caption = (y: number) => paragraph(p.said, 'typed', size, x, y, width, story ? 3 : 2, { color: tone.ink, leading: 1.2 });
  let bottom = sheet.bottom - caption(0).bottom;
  nodes.push(...caption(bottom).nodes);
  if (p.list && p.list.height > 0) {
    bottom -= p.list.height + gap * 0.8;
    nodes.push(...p.list.draw({ x, y: bottom, width, height: p.list.height }, tone));
  }
  let top = sheet.top;
  bottom -= gap;
  if (p.big) {
    const words = p.label ?? '';
    const type = fitType(p.big.value, 'mega', width - 12, Math.min(p.big.max ?? 330, story ? 330 : 150));
    const at = (y: number) => offsetText(p.big!.value, type, x - 4, y, { color: tone.ink, under: tone.under, count: p.big!.count, progress, role: 'mega' });
    let s = story ? 60 : 38;
    while (s > MIN_TEXT && wrapType(words, 'typed', s, width, 1).some((l) => l.endsWith('…'))) s--;
    const under = words ? inkHeight(words, 'typed', s) + (story ? 28 : 14) : 0;
    const y = p.at === 'above' ? top : bottom - under - at(0).bottom;
    const big = at(y);
    nodes.push(...big.nodes, ...(words ? set(cutType(words, 'typed', s, width), 'typed', s, x, big.bottom + (story ? 28 : 14), tone.loud).nodes : []));
    if (p.at === 'above') top = big.bottom + under + gap;
    else bottom = y - gap;
  }
  if (p.key) {
    const key = (y: number) => paragraph(p.key!, 'mono', MIN_TEXT, x, y, width, 2, { color: tone.ink, leading: 1.3 });
    bottom -= key(0).bottom;
    nodes.push(...key(bottom).nodes);
    bottom -= story ? 26 : 14;
  }
  return { ground: kit.inks[p.ground], nodes: [...p.art({ x, y: top, width, height: bottom - top }, tone), ...sheet.nodes, ...nodes] };
}

export type Entry = { name: string; about?: string; share?: string };
export const LINE = 70;
/** A setlist: a rule under each line, what it is on the left and how much on the right. */
export function readout(list: Entry[], area: Area, tone: Tone, line = LINE): Node[] {
  return list.flatMap((r, i) => {
    const y = area.y + i * line;
    const mid = (value: string, role: FontRole, size: number) => y + (line - 4 - inkHeight(value, role, size)) / 2;
    const share = r.share ? set(r.share, 'typed', 38, area.x + area.width, mid(r.share, 'typed', 38), tone.loud, 'right') : null;
    const name = cutType(r.name, 'typed', 34, r.about ? 350 : area.width - (share?.width ?? 0) - 30);
    const about = r.about ? cutType(r.about, 'mono', MIN_TEXT, area.width - 370 - (share?.width ?? 0) - 20) : null;
    return [...set(name, 'typed', 34, area.x, mid(name, 'typed', 34), tone.ink).nodes, ...(about ? set(about, 'mono', MIN_TEXT, area.x + 370, mid(about, 'mono', MIN_TEXT), tone.ink).nodes : []), ...(share ? [moving(share, 'step', -i / list.length)] : []), box(area.x, y + line - 4, area.width, 3, { backgroundColor: tone.dim })];
  });
}

/** One line beside a chart, as large as fits. */
export function label(value: string, width: number, max: number, x: number, middle: number, color: string, align?: TextOptions['align']): Node[] {
  const size = Math.max(MIN_TEXT, fitType(value, 'typed', width, max));
  const line = cutType(value, 'typed', size, width);
  return set(line, 'typed', size, x, middle - inkHeight(line, 'typed', size) / 2, color, align).nodes;
}
export const grid = (area: { width: number; height: number }, ink: string, cols: number, rows: number) => `<path d="${Array.from({ length: cols + 1 }, (_, i) => `M${r1((area.width * i) / cols)} 0V${r1(area.height)}`).join('')}${Array.from({ length: rows + 1 }, (_, i) => `M0 ${r1((area.height * i) / rows)}H${r1(area.width)}`).join('')}" stroke="${ink}" stroke-width="2" fill="none"/>`;
export const page = (format: Format, body: string) => drawing({ x: 0, y: 0, ...ARTBOARD[format] }, body);
