import type { Card, CardData } from '../../cards.js';
import type { Node } from '../nodes.js';
import type { RapKit } from './kit.js';
import { barcode, fitGraffiti, graffiti, MIN_TEXT, offsetText, paragraph, sticker, text, type Placed } from './parts.js';
import { cutType, fitType, inkHeight } from './type.js';

/**
 * Cover Art scenes: one drawing per card, on a 1080×1920 or 1080×1080 artboard, used as it is by the
 * PNGs, the video and the page. Every mark that looks like a chart is drawn from a number in the card.
 */
export type Format = 'story' | 'square';
export const ARTBOARD: Record<Format, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
};
export type Scene = { ground: string; nodes: Node[] };
export type SceneInput = { format: Format; kit: RapKit; progress: number };

/** How people make their own, as it runs today. */
export const COMMAND = 'npx github:ablorde4d/mergetape';
export const PAD = 72;
export const WIDTH = 1080 - PAD * 2;
export const TRACK = 1.5;
export const SIDE_NAME: Record<Card['side'], string> = { A: 'SIDE A', B: 'SIDE B', bonus: 'BONUS' };
export const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const n = (v: number) => v.toLocaleString('en-US');

/** The line across the top: the record, the side and the track, and the card's fingerprint. */
export function header(card: Card, format: Format, color: string): Placed {
  const { no, year } = card.place!;
  const y = format === 'story' ? 92 : 52;
  const yy = String(year).slice(-2);
  const left = text(`MERGETAPE '${yy} · ${SIDE_NAME[card.side]} · ${String(no).padStart(2, '0')}`, 'mono', MIN_TEXT, PAD, y, { color, tracking: TRACK });
  const right = text(`#${card.hash}`, 'mono', MIN_TEXT, 1080 - PAD, y, { color, tracking: TRACK, align: 'right' });
  return { ...left, nodes: [...left.nodes, ...right.nodes] };
}

/** The foot of a card: how to make your own, a barcode, and how the number was counted. Returns where it starts. */
export function footer(card: Card, format: Format, color: string, note: string): { nodes: Node[]; top: number } {
  if (format === 'square') {
    const y = 1004;
    return { nodes: [...text(COMMAND, 'mono', MIN_TEXT, PAD, y, { color }).nodes, barcode(card.hash, 848, y - 8, 160, 36, color)], top: y - 8 };
  }
  const small = paragraph(note, 'mono', MIN_TEXT, PAD, 0, WIDTH, 2, { color, leading: 1.35 });
  const noteTop = 1920 - 72 - small.bottom;
  const command = noteTop - 62;
  return {
    nodes: [
      ...text('MAKE YOUR OWN', 'mono', MIN_TEXT, PAD, command - 42, { color, tracking: TRACK }).nodes,
      ...text(COMMAND, 'mono', 30, PAD, command, { color }).nodes,
      barcode(card.hash, 798, command - 42, 210, 66, color),
      ...paragraph(note, 'mono', MIN_TEXT, PAD, noteTop, WIDTH, 2, { color, leading: 1.35 }).nodes,
    ],
    top: command - 42,
  };
}

export type DataOf<K extends CardData['id']> = Extract<CardData, { id: K }>;
export const dataOf = <K extends CardData['id']>(card: Card, id: K): DataOf<K> => {
  if (card.data?.id !== id) throw new Error(`The ${id} card has no scene data`);
  return card.data as DataOf<K>;
};

export type Area = { x: number; y: number; width: number; height: number };
type Poster = {
  ground: string;
  color: string;
  title: string;
  titleInks: { fill: string; block: string };
  /** The headline, and whether it counts up. Null leaves its place to the artwork. */
  big: { value: string; under: string; count?: boolean; max?: number } | null;
  label?: string;
  said: string;
  note: string;
  badge?: { text: string; role: 'mono' | 'wide' | 'mega'; max: number }[];
  /** A block between the label and the caption, of a fixed height. */
  list?: { height: number; draw: (area: Area) => Node[] };
  art: (area: Area) => Node[];
};

/**
 * The shape most cards share, set from the bottom up: foot, caption, label, number. The artwork gets all
 * the room between them and the title, so a card has no dead space whatever its words.
 */
export function poster(card: Card, { format, kit, progress }: SceneInput, p: Poster): Scene {
  const story = format === 'story';
  const head = header(card, format, p.color);
  const foot = footer(card, format, p.color, p.note);
  const badgeSize = story ? 250 : 200;
  const titleRoom = p.badge ? WIDTH - badgeSize + 10 : WIDTH + 20;
  const title = graffiti(p.title, fitGraffiti(p.title, titleRoom, story ? 132 : 92), PAD - 14, head.bottom + 22, { ...p.titleInks, outline: kit.inks.black });
  const badge = p.badge ? sticker(p.badge, badgeSize, 1080 - badgeSize - 44, head.bottom + (story ? 26 : 10), { fill: kit.inks.yellow, color: kit.inks.black, turn: 9, progress }) : null;

  const nodes: Node[] = [...head.nodes, ...title.nodes];
  const capSize = story ? 60 : 42;
  const capLines = story ? 3 : 2;
  const capHeight = paragraph(p.said, 'voice', capSize, PAD, 0, WIDTH, capLines, { color: p.color }).bottom;
  let y = foot.top - (story ? 70 : 28) - capHeight;
  nodes.push(...paragraph(p.said, 'voice', capSize, PAD, y, WIDTH, capLines, { color: p.color }).nodes);
  if (p.list && p.list.height > 0) {
    y -= p.list.height + (story ? 56 : 24);
    nodes.push(...p.list.draw({ x: PAD, y, width: WIDTH, height: p.list.height }));
  }
  if (p.label) {
    const size = Math.max(30, fitType(p.label, 'wide', WIDTH, story ? 56 : 38));
    const label = cutType(p.label, 'wide', size, WIDTH);
    y -= inkHeight(label, 'wide', size) + (story ? 40 : 22);
    nodes.push(...text(label, 'wide', size, PAD, y, { color: p.color }).nodes);
  }
  if (p.big) {
    const size = fitType(p.big.value, 'mega', WIDTH - 14, story ? (p.big.max ?? 400) : Math.min(p.big.max ?? 400, 250));
    const set = (top: number) => offsetText(p.big!.value, size, PAD - 6, top, { color: p.color, under: p.big!.under, count: p.big!.count, progress });
    y -= set(0).bottom + (story ? 34 : 20);
    nodes.push(...set(y).nodes);
  }
  const top = Math.max(title.bottom, badge?.bottom ?? 0) + (story ? 34 : 14);
  nodes.push(...p.art({ x: PAD, y: top, width: WIDTH, height: y - (story ? 52 : 22) - top }), ...(badge?.nodes ?? []), ...foot.nodes);
  return { ground: p.ground, nodes };
}
