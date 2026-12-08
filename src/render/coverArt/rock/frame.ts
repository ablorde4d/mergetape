import type { Card, CardId } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { ARTBOARD, COMMAND, MONTH_NAMES, SIDE_NAME, TRACK, type Area, type Format, type Scene } from '../frame.js';
import type { RockKit } from '../kit.js';
import { moving } from '../loops.js';
import { r1 } from '../marks.js';
import { box, drawing, MIN_TEXT, paragraph, text, withAnim, withLoop, type Placed, type TextOptions } from '../parts.js';
import { cutType, fitType, inkHeight, inkSpan, textWidth, wrapType, type FontRole } from '../type.js';

export { MONTH_NAMES, type Area, type Format, type Scene };
export type RockInput = { format: Format; kit: RockKit; progress: number };
export type RockScenes = Partial<Record<CardId, (card: Card, input: RockInput) => Scene>>;
export type Inks = RockKit['inks'];
export const PAD = 88;
export const WIDTH = 1080 - PAD * 2;

export const set = (value: string, role: FontRole, size: number, x: number, y: number, color: string, align?: TextOptions['align']) => text(value, role, size, x, y, { color, align });
/** A steady kind of random: the same paper tears the same way every time. */
export const odd = (i: number, k = 1) => (((i + 1) * 7919 * k) % 97) / 97 - 0.5;

/** A sheet of torn paper filling w×h, as an SVG path. `rip` is how ragged its edges are. */
export function torn(x: number, y: number, w: number, h: number, seed: number, rip = 9): string {
  const points: string[] = [];
  const edge = (from: [number, number], to: [number, number], k: number) => {
    const steps = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 42));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const off = Math.abs(odd(i + seed * 31, k)) * rip * 2;
      const [nx, ny] = [Math.sign(to[1] - from[1]), Math.sign(to[0] - from[0])];
      points.push(`${r1(from[0] + (to[0] - from[0]) * t - nx * off)} ${r1(from[1] + (to[1] - from[1]) * t + ny * off)}`);
    }
  };
  edge([x, y], [x + w, y], 3); edge([x + w, y], [x + w, y + h], 5); edge([x + w, y + h], [x, y + h], 7); edge([x, y + h], [x, y], 11);
  return `M${points.join('L')}Z`;
}

/** Photocopier dots, as a fill: `url(#halftone)`. */
export const halftone = (ink: string, step = 14, r = 4) => `<pattern id="halftone" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="${step / 2}" cy="${step / 2}" r="${r}" fill="${ink}"/></pattern>`;
export const tape = (x: number, y: number, w: number, turn: number, ink = '#d8d2b4') => `<rect x="${r1(x - w / 2)}" y="${r1(y - 19)}" width="${w}" height="38" fill="${ink}" fill-opacity=".82" transform="rotate(${turn} ${r1(x)} ${r1(y)})"/>`;

/** Words on a strip of black tape, a little crooked. Returns the upright box that holds it. */
export function strip(value: string, role: FontRole, size: number, x: number, y: number, ink: string, back: string, most = -1.5, anim = true): Placed {
  const ink0 = inkSpan(value, role, size);
  const [px, py] = [size * 0.28, size * 0.24];
  const w = textWidth(value, role, size) + px * 2;
  const h = ink0.bottom - ink0.top + py * 2;
  // The longer the strip, the less it leans, so its ends stay level enough to read.
  const turn = Math.sign(most) * Math.min(Math.abs(most), (Math.atan((py * 1.1) / w) * 180) / Math.PI);
  const lean = Math.abs(Math.sin((turn * Math.PI) / 180)) * w;
  const piece = box(x, y + lean / 2, w, h, { backgroundColor: back, transform: `rotate(${turn}deg)` }, set(value, role, size, px, py, ink).nodes);
  return { nodes: [anim ? withAnim(piece, 'slide') : piece], x, y, width: w, bottom: y + h + lean };
}

/** Cut-out letters, like a ransom note: each character on its own scrap. One label for screen readers. */
export function ransom(value: string, inks: Inks, width: number, height: number, x: number, y: number, align: 'left' | 'center' = 'left'): Placed {
  const looks: { back: string; ink: string; role: FontRole }[] = [
    { back: inks.black, ink: inks.white, role: 'poster' }, { back: inks.pink, ink: inks.black, role: 'marker' }, { back: inks.white, ink: inks.black, role: 'typed' }, { back: inks.yellow, ink: inks.black, role: 'poster' },
    { back: inks.white, ink: inks.black, role: 'poster' }, { back: inks.black, ink: inks.yellow, role: 'marker' }, { back: inks.yellow, ink: inks.black, role: 'typed' }, { back: inks.black, ink: inks.pink, role: 'poster' },
  ];
  const chars = [...value];
  const small = (c: string) => /[,.'\s]/.test(c);
  // Sized for a scrap 100 tall, then scaled to fit.
  const scraps = chars.map((c, i) => {
    const pick = looks[(i * 3 + chars.length) % looks.length]!;
    // A marker-pen 1 is a slash, and a comma or a full stop is only clear in the black face.
    const look = { ...pick, role: small(c) || (c === '1' && pick.role === 'marker') ? ('poster' as const) : pick.role };
    const size = 92;
    const w = c === ' ' ? 34 : Math.max(small(c) ? 34 : 56, textWidth(c, look.role, size) + (look.role === 'marker' ? 34 : 18));
    return { c, look, size, w };
  });
  const gap = 5;
  const total = scraps.reduce((s, q) => s + q.w + gap, -gap);
  const k = Math.min(height / 112, width / total);
  let at = align === 'center' ? x + (width - total * k) / 2 : x;
  const bits = scraps.flatMap((q, i) => {
    const left = at;
    at += (q.w + gap) * k;
    if (q.c === ' ') return [];
    const tall = (small(q.c) ? 62 : 100) * k;
    const w = q.w * k;
    const size = Math.max(1, Math.floor(q.size * k));
    const ink = inkSpan(q.c, q.look.role, size);
    const top = small(q.c) ? tall - (ink.bottom - ink.top) - 14 * k : (tall - (ink.bottom - ink.top)) / 2;
    const scrap = box(0, 0, w, tall, { backgroundColor: q.look.back, border: `${Math.max(2, Math.round(2.5 * k))}px solid ${inks.black}`, transform: `rotate(${r1(odd(i, 3) * 5)}deg)` }, set(q.c, q.look.role, size, (w - textWidth(q.c, q.look.role, size)) / 2 - Math.max(2, Math.round(2.5 * k)), top - Math.max(2, Math.round(2.5 * k)), q.look.ink).nodes);
    return [withLoop(withAnim(box(left, y + 6 * k + (100 * k - tall) + odd(i, 5) * 8 * k, w, tall, {}, [scrap]), 'fade'), 'jitter', (i * 3) / 8)];
  });
  const node: Node = { ...box(0, 0, 1080, 10, {}, bits), props: { ...box(0, 0, 1080, 10, {}, bits).props, label: value } };
  return { nodes: [node], x, y, width: total * k, bottom: y + 112 * k };
}

type Flyer = {
  paper: 'white' | 'pink' | 'yellow';
  title: string;
  /** The number, over the artwork or under it. */
  at?: 'above' | 'below';
  big: string | null;
  bigMax?: number;
  label?: string;
  said: string;
  note: string;
  /** What one mark stands for, under the artwork on both sizes. */
  key?: string | null;
  list?: { height: number; draw: (area: Area) => Node[] };
  art: (area: Area) => Node[];
};

/** Type that stands out on each paper. */
export const loud = (inks: Inks, paper: Flyer['paper']) => (paper === 'white' ? inks.hot : inks.black);

/** The wall and the sheet stuck on it, with the record, side, track and fingerprint typed along the top. */
export function sheet(card: Card, format: Format, inks: Inks, paper: Flyer['paper'], note: string) {
  const story = format === 'story';
  const { width, height } = ARTBOARD[format];
  const { no, year } = card.place!;
  const small = (y: number) => paragraph(note, 'mono', MIN_TEXT, 60, y, 960, 2, { color: inks.white, leading: 1.35 });
  const commandTop = story ? height - 56 - small(0).bottom - 54 : 1024;
  const page = { x: 34, y: story ? 50 : 24, width: 1012, height: commandTop - (story ? 46 : 24) - (story ? 50 : 24) };
  const top = page.y + (story ? 44 : 26);
  const wall = `<rect width="${width}" height="${height}" fill="${inks.black}"/>${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 397) % 1080}" cy="${(i * 211 + i * i * 17) % height}" r="${1 + (i % 3)}" fill="${inks.white}" fill-opacity=".14"/>`).join('')}<path d="${torn(page.x, page.y, page.width, page.height, no)}" fill="${inks[paper]}"/>${tape(page.x + 60, page.y + 8, 130, -32)}${tape(page.x + page.width - 60, page.y + 8, 130, 32)}`;
  return {
    page, top: top + 24, bottom: page.y + page.height - (story ? 46 : 26),
    under: [drawing({ x: 0, y: 0, width, height }, wall)],
    over: [
      ...text(`MERGETAPE '${String(year).slice(-2)} · ${SIDE_NAME[card.side]} · ${String(no).padStart(2, '0')}`, 'mono', MIN_TEXT, PAD + 26, top, { color: inks.black, tracking: TRACK }).nodes,
      ...text(`#${card.hash}`, 'mono', MIN_TEXT, 1080 - PAD - 26, top, { color: inks.black, tracking: TRACK, align: 'right' }).nodes,
      ...set(COMMAND, 'mono', story ? 30 : MIN_TEXT, 60, commandTop, inks.white).nodes, ...(story ? small(commandTop + 54).nodes : []),
    ],
  };
}

/** The shape the cards share: a gig flyer, photocopied and taped to a wall. The artwork takes the room the words leave. */
export function flyer(card: Card, { format, kit }: RockInput, p: Flyer): Scene {
  const { inks } = kit;
  const story = format === 'story';
  const page = sheet(card, format, inks, p.paper, p.note);
  const nodes: Node[] = [];
  const gap = story ? 40 : 16;
  const titleSize = fitType(p.title, 'poster', WIDTH - 50, story ? 104 : 62);
  const name = strip(p.title, 'poster', titleSize, PAD - 10, page.top + (story ? 22 : 10), p.paper === 'white' ? inks.white : inks[p.paper], inks.black);
  nodes.push(...name.nodes);

  const size = story ? 44 : 30;
  const caption = (y: number) => paragraph(p.said, 'typed', size, PAD, y, WIDTH, story ? 3 : 2, { color: inks.black, leading: 1.3 });
  let bottom = page.bottom - caption(0).bottom;
  nodes.push(...caption(bottom).nodes);
  if (p.list && p.list.height > 0) {
    bottom -= p.list.height + gap;
    nodes.push(...p.list.draw({ x: PAD, y: bottom, width: WIDTH, height: p.list.height }));
  }
  let top = name.bottom + (story ? 40 : 14);
  const below = p.at === 'below';
  bottom -= gap;
  if (p.big) {
    const tall = Math.min(p.bigMax ?? 400, story ? 270 : 150);
    const words = p.label ?? '';
    if (story) {
      const s = words ? Math.max(36, fitType(words.toUpperCase(), 'marker', WIDTH, 76)) : 0;
      const line = words ? cutType(words.toUpperCase(), 'marker', s, WIDTH) : '';
      const h = line ? inkHeight(line, 'marker', s) + 26 : 0;
      const at = (y: number) => ransom(p.big!, inks, WIDTH, tall, PAD, y);
      const y = below ? bottom - h - (at(0).bottom) : top;
      const big = at(y);
      nodes.push(...big.nodes, ...(line ? set(line, 'marker', s, PAD, big.bottom + 26, loud(inks, p.paper)).nodes : []));
      if (below) bottom = y - gap;
      else top = big.bottom + h + gap;
    } else {
      const at = (y: number) => ransom(p.big!, inks, words ? 560 : WIDTH, tall, PAD, y);
      const y = below ? bottom - at(0).bottom : top;
      const big = at(y);
      const left = PAD + big.width + 30;
      const room = 1080 - PAD - left;
      let s = 46;
      while (s > MIN_TEXT && wrapType(words.toUpperCase(), 'marker', s, room, 3).some((l) => l.endsWith('…'))) s--;
      const side = (top: number) => paragraph(words.toUpperCase(), 'marker', s, left, top, room, 3, { color: loud(inks, p.paper), leading: 1.1 });
      nodes.push(...big.nodes, ...(words ? side(y + (big.bottom - y - side(0).bottom) / 2).nodes : []));
      if (below) bottom = y - gap;
      else top = big.bottom + gap;
    }
  }
  if (p.key) {
    const s = story ? 30 : 26;
    const key = (y: number) => paragraph(p.key!, 'typed', s, PAD, y, WIDTH, 2, { color: inks.black, leading: 1.25 });
    bottom -= key(0).bottom;
    nodes.push(...key(bottom).nodes);
    bottom -= story ? 24 : 12;
  }
  return { ground: inks.black, nodes: [...page.under, ...p.art({ x: PAD, y: top, width: WIDTH, height: bottom - top }), ...page.over, ...nodes] };
}

export type Entry = { name: string; about?: string; share?: string };
export const LINE = 74;
/** A typed list with a marker-pen underline under each line. */
export function typedList(list: Entry[], area: Area, inks: Inks, line = LINE): Node[] {
  return list.flatMap((r, i) => {
    const y = area.y + i * line;
    const mid = (value: string, role: FontRole, size: number) => y + (line - 6 - inkHeight(value, role, size)) / 2;
    const share = r.share ? set(r.share, 'poster', 36, area.x + area.width, mid(r.share, 'poster', 36), inks.black, 'right') : null;
    const name = cutType(r.name, 'typed', 38, r.about ? 400 : area.width - (share?.width ?? 0) - 30);
    const about = r.about ? cutType(r.about, 'mono', MIN_TEXT, area.width - 420 - (share?.width ?? 0) - 24) : null;
    return [...set(name, 'typed', 38, area.x, mid(name, 'typed', 38), inks.black).nodes, ...(about ? set(about, 'mono', MIN_TEXT, area.x + 420, mid(about, 'mono', MIN_TEXT), inks.black).nodes : []), ...(share ? [moving(share, 'step', -i / list.length)] : []), box(area.x, y + line - 5, area.width, 4, { backgroundColor: inks.black })];
  });
}

/** One line beside a chart: typed, as large as fits. */
export function label(value: string, width: number, max: number, x: number, middle: number, color: string, align?: 'left' | 'right' | 'center'): Node[] {
  const size = Math.max(MIN_TEXT, fitType(value, 'typed', width, max));
  const line = cutType(value, 'typed', size, width);
  return set(line, 'typed', size, x, middle - inkHeight(line, 'typed', size) / 2, color, align).nodes;
}
