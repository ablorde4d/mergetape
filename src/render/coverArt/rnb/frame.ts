import type { Card, CardId } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { ARTBOARD, COMMAND, header, MONTH_NAMES, PAD, WIDTH, type Area, type Format, type Scene } from '../frame.js';
import type { RnbKit } from '../kit.js';
import { moving } from '../loops.js';
import { barcode, box, drawing, MIN_TEXT, offsetText, paragraph, text, withAnim, withLoop, type Placed, type TextOptions } from '../parts.js';
import { cutType, fitType, inkHeight, type FontRole } from '../type.js';

export { MONTH_NAMES, PAD, WIDTH, type Area, type Format, type Scene };
export type RnbInput = { format: Format; kit: RnbKit; progress: number };
export type RnbScenes = Partial<Record<CardId, (card: Card, input: RnbInput) => Scene>>;

export const set = (value: string, role: FontRole, size: number, x: number, y: number, color: string, align?: TextOptions['align']) => text(value, role, size, x, y, { color, align });
/** A full-bleed painting, in the artboard's own pixels. */
export const backdrop = (format: Format, body: string): Node => drawing({ x: 0, y: 0, ...ARTBOARD[format] }, body);

/**
 * A handwritten title lit like a amber sign. The light is wide see-through outlines behind the word, not a blur:
 * a blur costs the image engine as much as the rest of the card. Browsers blur for free, so the page leaves the
 * copies out (`hidden` with `count`) and uses `shadow`.
 */
export function neon(value: string, size: number, x: number, y: number, color: string, align?: TextOptions['align']): Placed {
  const t = text(value, 'script', size, x, y, { color, align });
  const word = t.nodes[0]!;
  // Twelve thin layers, wide to narrow, so the light falls away without visible rings.
  const light = Array.from({ length: 12 }, (_, i): Node => {
    const ink = `${color}${Math.round(3 + i * 0.75).toString(16).padStart(2, '0')}`;
    return { ...word, props: { ...word.props, hidden: true, count: true, style: { ...word.props.style, color: ink, WebkitTextStroke: `${Math.round(size * 0.36 * (1 - i / 12))}px ${ink}` } } };
  });
  return { ...t, nodes: [withLoop(withAnim(box(0, 0, 1080, Math.ceil(t.bottom), {}, [...light, { ...word, props: { ...word.props, shadow: `0 0 ${Math.round(size * 0.06)}px ${color}, 0 0 ${Math.round(size * 0.22)}px ${color}99` } }]), 'flicker'), 'glow')] };
}

/** The foot: how to make your own, a barcode and, on the tall card, how the number was counted. Returns where it starts. */
export function foot(card: Card, format: Format, color: string, note: string): { nodes: Node[]; top: number } {
  if (format === 'square') return { nodes: [...set(COMMAND, 'mono', MIN_TEXT, PAD, 1004, color).nodes, barcode(card.hash, 848, 996, 160, 36, color)], top: 996 };
  const small = (y: number) => paragraph(note, 'mono', MIN_TEXT, PAD, y, WIDTH, 2, { color, leading: 1.35 });
  const noteTop = 1920 - 72 - small(0).bottom;
  const command = noteTop - 62;
  return { nodes: [...set(COMMAND, 'mono', 30, PAD, command, color).nodes, barcode(card.hash, 798, command - 24, 210, 50, color), ...small(noteTop).nodes], top: command - 24 };
}

export type Big = { value: string; under: string; count?: boolean; max?: number; width?: number };
/** Where things ended up, for a painting that has to meet them. */
export type Stage = { height: number; titleBottom: number; big: Placed | null; captionTop: number };

type Still = {
  ground: string;
  /** Text on the ground, and the title's light. */
  color: string;
  titleColor: string;
  title: string;
  /** The number: above the artwork, below it, or below it with its label alongside. */
  at?: 'above' | 'below' | 'beside' | 'left';
  big: Big | null;
  label?: string;
  accent: string;
  /** What one mark of the artwork stands for. Drawn at both sizes; the note is on the tall card only. */
  key?: string | null;
  said: string;
  note: string;
  list?: { height: number; draw: (area: Area) => Node[] };
  paint: (area: Area, stage: Stage) => string;
  art: (area: Area, stage: Stage) => Node[];
};

/**
 * The shape most R&B cards share: a film still with its subtitle. Centred, unlike rap's poster, and the number
 * sits above, below or beside the artwork, so cards next to each other don't repeat.
 */
export function still(card: Card, { format, progress }: RnbInput, p: Still): Scene {
  const story = format === 'story';
  const { height } = ARTBOARD[format];
  const head = header(card, format, p.color);
  const end = foot(card, format, p.color, p.note);
  const title = neon(p.title, fitType(p.title, 'script', WIDTH - 10, story ? 176 : 112), PAD - 4, head.bottom + (story ? 36 : 24), p.titleColor);
  const at = p.at ?? 'above';
  const nodes: Node[] = [];

  const capSize = story ? 50 : 36;
  const caption = (y: number) => paragraph(p.said, 'didoneText', capSize, 540, y, WIDTH, story ? 3 : 2, { color: p.color, align: 'center', leading: 1.25 });
  const captionTop = end.top - (story ? 56 : 24) - caption(0).bottom;
  nodes.push(...caption(captionTop).nodes);

  let top = title.bottom + (story ? 60 : 24);
  let bottom = captionTop - (story ? 52 : 22);
  if (p.list && p.list.height > 0) {
    bottom -= p.list.height;
    nodes.push(...p.list.draw({ x: PAD, y: bottom, width: WIDTH, height: p.list.height }));
    bottom -= story ? 40 : 18;
  }

  let big: Placed | null = null;
  if (p.big) {
    const { value, under, count } = p.big;
    const tall = p.big.max ?? (story ? 330 : 190);
    const size = fitType(value, 'didone', p.big.width ?? (at === 'beside' ? 560 : WIDTH - 20), story ? tall : Math.min(190, tall));
    const x = at === 'above' || at === 'below' ? 540 : PAD - 6;
    const number = (y: number) => offsetText(value, size, x, y, { color: p.color, under, count, progress, role: 'didone', align: at === 'above' || at === 'below' ? 'center' : 'left' });
    const labelSize = p.label ? Math.max(30, fitType(p.label, 'didoneText', WIDTH, story ? 60 : 38)) : 0;
    const label = p.label ? cutType(p.label, 'didoneText', labelSize, WIDTH) : '';
    const gap = story ? 30 : 16;
    const words = label ? inkHeight(label, 'didoneText', labelSize) : 0;
    if (at === 'above' || at === 'left') {
      big = number(top);
      top = big.bottom;
      if (label) {
        const placed = set(label, 'didoneText', labelSize, at === 'left' ? PAD : 540, top + gap, p.accent, at === 'left' ? 'left' : 'center');
        nodes.push(...placed.nodes);
        top = placed.bottom;
      }
      top += story ? 46 : 20;
    } else if (at === 'below') {
      if (label) nodes.push(...set(label, 'didoneText', labelSize, 540, bottom - words, p.accent, 'center').nodes);
      const under = bottom - (label ? words + gap : 0);
      big = number(under - number(0).bottom);
      bottom = big.y - (story ? 46 : 20);
    } else {
      big = number(bottom - number(0).bottom);
      const left = PAD + big.width + (story ? 44 : 34);
      const sideSize = story ? 78 : 50;
      const beside = (y: number) => paragraph(p.label ?? '', 'didoneText', sideSize, left, y, 1080 - PAD - left, 3, { color: p.accent, leading: 1.1 });
      nodes.push(...beside(big.y + (big.bottom - big.y - beside(0).bottom) / 2).nodes);
      bottom = big.y - (story ? 46 : 20);
    }
    nodes.push(...big.nodes);
  }
  if (p.key) {
    const line = (y: number) => paragraph(p.key!, 'mono', MIN_TEXT, 540, y, WIDTH, 2, { color: p.accent, align: 'center', leading: 1.35 });
    bottom -= line(0).bottom;
    nodes.push(...line(bottom).nodes);
    bottom -= story ? 34 : 16;
  }
  const area = { x: PAD, y: top, width: WIDTH, height: bottom - top };
  const stage = { height, titleBottom: title.bottom, big, captionTop };
  return { ground: p.ground, nodes: [backdrop(format, p.paint(area, stage)), ...p.art(area, stage), ...head.nodes, ...title.nodes, ...nodes, ...end.nodes] };
}

export const LINE = 78;
export type Entry = { name: string; about?: string; share?: string };
/** A list in the reading face: a hairline above each entry, its name, a word about it and its number. */
export function entries(list: Entry[], area: Area, color: string, accent: string, rule: string): Node[] {
  return list.flatMap((r, i) => {
    const y = area.y + i * LINE;
    const mid = (value: string, role: FontRole, size: number) => y + 2 + (LINE - inkHeight(value, role, size)) / 2;
    const share = r.share ? set(r.share, 'didoneText', 44, area.x + area.width, mid(r.share, 'didoneText', 44), accent, 'right') : null;
    const name = cutType(r.name, 'didoneText', 40, r.about ? 400 : area.width - (share?.width ?? 0) - 30);
    const about = r.about ? cutType(r.about, 'mono', MIN_TEXT, area.width - 430 - (share?.width ?? 0) - 24) : null;
    return [
      box(area.x, y, area.width, 2, { backgroundColor: rule }), ...set(name, 'didoneText', 40, area.x, mid(name, 'didoneText', 40), color).nodes,
      ...(about ? set(about, 'mono', MIN_TEXT, area.x + 430, mid(about, 'mono', MIN_TEXT), color).nodes : []), ...(share ? [moving(share, 'step', -i / list.length)] : []),
    ];
  });
}
