import type { Card, CardId } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { ARTBOARD, COMMAND, MONTH_NAMES, SIDE_NAME, TRACK, type Area, type Format, type Scene } from '../frame.js';
import type { ClassicalKit } from '../kit.js';
import { moving } from '../loops.js';
import { r1 } from '../marks.js';
import { box, drawing, MIN_TEXT, offsetText, paragraph, text, withAnim, withLoop, type Placed, type TextOptions } from '../parts.js';
import { cutType, fitType, inkHeight, type FontRole } from '../type.js';

export { MONTH_NAMES, type Area, type Format, type Scene };
export type ClassicalInput = { format: Format; kit: ClassicalKit; progress: number };
export type ClassicalScenes = Partial<Record<CardId, (card: Card, input: ClassicalInput) => Scene>>;
export type Inks = ClassicalKit['inks'];
export type Ground = 'ivory' | 'burgundy' | 'navy' | 'green';
export const PAD = 108;
export const WIDTH = 1080 - PAD * 2;

export const set = (value: string, role: FontRole, size: number, x: number, y: number, color: string, align?: TextOptions['align']) => text(value, role, size, x, y, { color, align });
/** Type and line inks for each paper: plain, for what matters, and the number's engraved shadow. */
export const on = (inks: Inks, ground: Ground) => (ground === 'ivory' ? { ink: inks.ink, loud: inks.burgundy, line: inks.bronze, under: inks.gilt } : { ink: inks.ivory, loud: inks.gilt, line: inks.gilt, under: inks.ink });

/** Fine parallel lines, the engraver's grey: `url(#hatch)`. */
export const hatch = (ink: string, step = 8, w = 2.4, turn = 45, id = 'hatch') => `<pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(${turn})"><rect width="${w}" height="${step}" fill="${ink}"/></pattern>`;
/** A laurel leaf, 100 long, from its stalk at 0,0 pointing up. */
export const LEAF = 'M0 0C-26 -22 -30 -62 0 -100C30 -62 26 -22 0 0Z';
/** A flourish either side of a lozenge, centred on x, y. */
export const flourish = (x: number, y: number, w: number, ink: string) => `<path d="M${r1(x - w / 2)} ${y}C${r1(x - w * 0.36)} ${y - 13} ${r1(x - w * 0.2)} ${y + 13} ${r1(x - 18)} ${y}M${r1(x + w / 2)} ${y}C${r1(x + w * 0.36)} ${y - 13} ${r1(x + w * 0.2)} ${y + 13} ${r1(x + 18)} ${y}" fill="none" stroke="${ink}" stroke-width="3"/><path d="M${x} ${y - 11}L${x + 11} ${y}L${x} ${y + 11}L${x - 11} ${y}Z" fill="${ink}"/>`;

/** The engraved border: three rules and a scroll in each corner. */
export function border(format: Format, line: string): string {
  const { width: w, height: h } = ARTBOARD[format];
  const m = format === 'story' ? 34 : 22;
  const corner = (x: number, y: number, sx: number, sy: number) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" fill="none" stroke="${line}" stroke-width="3"><path d="M0 74C30 74 44 58 44 40C44 24 24 22 22 36C21 46 34 48 36 40M74 0C74 30 58 44 40 44C24 44 22 24 36 22C46 21 48 34 40 36"/><circle cx="12" cy="12" r="6" fill="${line}"/></g>`;
  const i = m + 22;
  return `<rect x="${m}" y="${m}" width="${w - m * 2}" height="${h - m * 2}" fill="none" stroke="${line}" stroke-width="7"/><rect x="${m + 12}" y="${m + 12}" width="${w - m * 2 - 24}" height="${h - m * 2 - 24}" fill="none" stroke="${line}" stroke-width="2"/>${corner(i, i, 1, 1)}${corner(w - i, i, -1, 1)}${corner(i, h - i, 1, -1)}${corner(w - i, h - i, -1, -1)}`;
}

/** Paper, border, the line that says which piece this is, and the foot. */
export function page(card: Card, format: Format, inks: Inks, ground: Ground, note: string) {
  const story = format === 'story';
  const tone = on(inks, ground);
  const { no, year } = card.place!;
  const top = story ? 104 : 62;
  const small = (y: number) => paragraph(note, 'mono', MIN_TEXT, 540, y, WIDTH - 40, 2, { color: tone.ink, align: 'center', leading: 1.35 });
  const { width, height } = ARTBOARD[format];
  const command = story ? height - 104 - small(0).bottom - 50 : height - 78;
  return {
    tone, top: top + 24, bottom: command - (story ? 48 : 20),
    under: [drawing({ x: 0, y: 0, width, height }, `<rect width="${width}" height="${height}" fill="${inks[ground]}"/>${border(format, tone.line)}`)],
    over: [
      ...text(`MERGETAPE '${String(year).slice(-2)} · ${SIDE_NAME[card.side]} · NO. ${no}`, 'mono', MIN_TEXT, PAD + (story ? 10 : 20), top, { color: tone.ink, tracking: TRACK }).nodes, ...text(`#${card.hash}`, 'mono', MIN_TEXT, 1080 - PAD - (story ? 10 : 20), top, { color: tone.ink, tracking: TRACK, align: 'right' }).nodes,
      ...set(COMMAND, 'mono', story ? 30 : MIN_TEXT, 540, command, tone.ink, 'center').nodes, ...(story ? small(command + 50).nodes : []),
    ],
  };
}

/** A title in Roman capitals with a flourish under it. */
export function heading(value: string, format: Format, y: number, color: string, line: string): Placed {
  const story = format === 'story';
  const t = set(value, 'capitals', fitType(value, 'capitals', WIDTH, story ? 96 : 58), 540, y, color, 'center');
  const at = t.bottom + (story ? 34 : 20);
  return { ...t, nodes: [...t.nodes, withLoop(withAnim(drawing({ x: 540 - 220, y: at - 16, width: 440, height: 32 }, flourish(220, 16, story ? 420 : 320, line)), 'fade'), 'breathe')], bottom: at + (story ? 14 : 12) };
}

type Program = {
  ground: Ground;
  title: string;
  at?: 'above' | 'below';
  big: { value: string; count?: boolean; max?: number } | null;
  label?: string;
  said: string;
  note: string;
  /** What one mark stands for, under the artwork on both sizes. */
  key?: string | null;
  list?: { height: number; draw: (area: Area) => Node[] };
  art: (area: Area) => Node[];
};

/** The shape the cards share: a page of a concert program, everything on the centre line. The artwork takes the room the words leave. */
export function program(card: Card, { format, kit, progress }: ClassicalInput, p: Program): Scene {
  const story = format === 'story';
  const sheet = page(card, format, kit.inks, p.ground, p.note);
  const { tone } = sheet;
  const gap = story ? 44 : 16;
  const nodes: Node[] = [];
  const name = heading(p.title, format, sheet.top + (story ? 50 : 20), tone.ink, tone.line);
  nodes.push(...name.nodes);
  const size = story ? 56 : 36;
  const caption = (y: number) => paragraph(p.said, 'garamond', size, 540, y, WIDTH, story ? 3 : 2, { color: tone.ink, align: 'center', leading: 1.1 });
  let bottom = sheet.bottom - caption(0).bottom;
  nodes.push(...caption(bottom).nodes);
  if (p.list && p.list.height > 0) {
    bottom -= p.list.height + gap * 0.8;
    nodes.push(...p.list.draw({ x: PAD, y: bottom, width: WIDTH, height: p.list.height }));
  }
  let top = name.bottom + (story ? 44 : 16);
  bottom -= gap;
  if (p.big) {
    const type = fitType(p.big.value, 'figures', WIDTH - 10, Math.min(p.big.max ?? 300, story ? 300 : 150));
    const words = (p.label ?? '').toUpperCase();
    const s = words ? Math.max(28, fitType(words, 'capitals', WIDTH, story ? 50 : 34)) : 0;
    const line = words ? cutType(words, 'capitals', s, WIDTH) : '';
    const under = line ? inkHeight(line, 'capitals', s) + (story ? 30 : 16) : 0;
    const at = (y: number) => offsetText(p.big!.value, type, 540, y, { color: tone.ink, under: tone.under, count: p.big!.count, progress, role: 'figures', align: 'center' });
    const y = p.at === 'below' ? bottom - under - at(0).bottom : top;
    const big = at(y);
    nodes.push(...big.nodes, ...(line ? set(line, 'capitals', s, 540, big.bottom + (story ? 30 : 16), tone.loud, 'center').nodes : []));
    if (p.at === 'below') bottom = y - gap;
    else top = big.bottom + under + gap;
  }
  if (p.key) {
    const k = story ? 38 : 30;
    const key = (y: number) => paragraph(p.key!, 'garamond', k, 540, y, WIDTH, 2, { color: tone.loud, align: 'center', leading: 1.1 });
    bottom -= key(0).bottom;
    nodes.push(...key(bottom).nodes);
    bottom -= story ? 28 : 12;
  }
  return { ground: kit.inks[p.ground], nodes: [...sheet.under, ...p.art({ x: PAD, y: top, width: WIDTH, height: bottom - top }), ...sheet.over, ...nodes] };
}

export type Entry = { name: string; about?: string; share?: string };
export const LINE = 74;
/** A program listing: the name, a dotted line and what it comes to. */
export function listing(list: Entry[], area: Area, tone: { ink: string; loud: string; line: string }, line = LINE): Node[] {
  return list.flatMap((r, i) => {
    const y = area.y + i * line;
    const mid = (value: string, role: FontRole, size: number) => y + (line - inkHeight(value, role, size)) / 2;
    const share = r.share ? set(r.share, 'figures', 36, area.x + area.width, mid(r.share, 'figures', 36), tone.loud, 'right') : null;
    const name = set(cutType(r.name, 'garamond', 46, r.about ? 390 : area.width - (share?.width ?? 0) - 70), 'garamond', 46, area.x, 0, tone.ink);
    const nameY = mid(r.name, 'garamond', 46);
    const about = r.about ? set(cutType(r.about, 'mono', MIN_TEXT, area.width - 410 - (share?.width ?? 0) - 24), 'mono', MIN_TEXT, area.x + 410, mid(r.about, 'mono', MIN_TEXT), tone.ink) : null;
    const from = area.x + (about ? 410 + about.width : name.width) + 16;
    const to = area.x + area.width - (share?.width ?? 0) - 16;
    return [...set(cutType(r.name, 'garamond', 46, r.about ? 390 : area.width - (share?.width ?? 0) - 70), 'garamond', 46, area.x, nameY, tone.ink).nodes, ...(about?.nodes ?? []), ...(share ? [moving(share, 'step', -i / list.length)] : []), ...(to - from > 30 ? [drawing({ x: from, y: y + line * 0.66, width: to - from, height: 6 }, Array.from({ length: Math.floor((to - from) / 14) }, (_, k) => `<circle cx="${k * 14 + 5}" cy="3" r="2" fill="${tone.line}"/>`).join(''))] : [])];
  });
}

/** One line beside a chart, as large as fits. */
export function label(value: string, width: number, max: number, x: number, middle: number, color: string, align?: TextOptions['align']): Node[] {
  const size = Math.max(MIN_TEXT, fitType(value, 'garamond', width, max));
  const line = cutType(value, 'garamond', size, width);
  return set(line, 'garamond', size, x, middle - inkHeight(line, 'garamond', size) / 2, color, align).nodes;
}
export const swatch = (x: number, y: number, size: number, fill: string, line: string) => box(x, y, size, size, { backgroundColor: fill, border: `2px solid ${line}` });
