import type { Card, CardId } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { ARTBOARD, COMMAND, MONTH_NAMES, PAD, WIDTH, type Area, type Format, type Scene } from '../frame.js';
import type { JazzKit } from '../kit.js';
import { moving } from '../loops.js';
import { box, MIN_TEXT, offsetText, paragraph, text, withAnim, withLoop, type Placed, type TextOptions } from '../parts.js';
import { cutType, fitType, inkHeight, inkSpan, textWidth, wrapType, type FontRole } from '../type.js';

export { MONTH_NAMES, PAD, WIDTH, type Area, type Format, type Scene };
export type JazzInput = { format: Format; kit: JazzKit; progress: number };
export type JazzScenes = Partial<Record<CardId, (card: Card, input: JazzInput) => Scene>>;
type Inks = JazzKit['inks'];

export const set = (value: string, role: FontRole, size: number, x: number, y: number, color: string, align?: TextOptions['align']) => text(value, role, size, x, y, { color, align });
export const block = (x: number, y: number, w: number, h: number, color: string) => box(x, y, w, h, { backgroundColor: color });

/** The band across the top of every sleeve: the label, the catalogue number (side and track), the fingerprint and STEREO. */
export function band(no: string, hash: string | null, format: Format, inks: Inks): Placed {
  const story = format === 'story';
  const h = story ? 152 : 76;
  // On the tall card the words sit low in the band: phones lay the page's progress bar and counter over its top.
  const mid = story ? 108 : h / 2;
  const size = story ? 44 : 32;
  const name = set('mergetape', 'lower', size, PAD, mid - inkHeight('mergetape', 'lower', size) / 2, inks.cream);
  const tag = story ? 30 : 24;
  const w = textWidth('STEREO', 'slab', tag) + (story ? 28 : 20);
  const right = 1080 - PAD - w;
  const line = mid - inkHeight('MT', 'mono', MIN_TEXT) / 2;
  const code = hash ? set(`#${hash}`, 'mono', MIN_TEXT, right - 26, line, inks.cream, 'right') : null;
  return {
    x: 0, y: 0, width: 1080, bottom: h,
    nodes: [
      block(0, 0, 1080, h, inks.black), ...name.nodes, ...set(no, 'mono', MIN_TEXT, (code ? code.x : right) - 26, line, inks.cream, 'right').nodes, ...(code?.nodes ?? []),
      block(right, mid - (story ? 24 : 20), w, story ? 48 : 40, inks.mustard), ...set('STEREO', 'slab', tag, right + w / 2, mid - inkHeight('STEREO', 'slab', tag) / 2, inks.black, 'center').nodes,
    ],
  };
}

/** A title in two voices: slab, then an italic aside. Two lines on the tall card, one on the square. */
export function title([a, b]: [string, string], format: Format, y: number, ink: string, aside: string, max = 140): Placed {
  if (format === 'story') {
    const first = set(a, 'slab', fitType(a, 'slab', WIDTH, max), PAD - 4, y, ink);
    const size = Math.max(54, fitType(b, 'voice', WIDTH, Math.round(max * 0.9)));
    const second = set(cutType(b, 'voice', size, WIDTH), 'voice', size, PAD, first.bottom + 20, aside);
    // The aside keeps time.
    return { ...second, y, nodes: [...first.nodes, ...second.nodes.map((x) => withLoop(x, 'bob'))].map((x) => withAnim(x, 'slide')) };
  }
  const gap = 24;
  const unit = textWidth(a, 'slab', 1) + textWidth(b, 'voice', 1);
  const size = Math.min(82, Math.floor((WIDTH - gap) / unit));
  const h = Math.max(inkHeight(a, 'slab', size), inkHeight(b, 'voice', size));
  const first = set(a, 'slab', size, PAD - 2, y + (h - inkHeight(a, 'slab', size)) / 2, ink);
  const second = set(b, 'voice', size, PAD + first.width + gap, y + (h - inkHeight(b, 'voice', size)) / 2, aside);
  return { ...second, y, bottom: y + h, nodes: [...first.nodes, ...second.nodes].map((x) => withAnim(x, 'slide')) };
}

/** The foot: how to make your own and, on the tall card, how the number was counted. Returns where it starts. */
export function foot(format: Format, color: string, note: string): { nodes: Node[]; top: number } {
  if (format === 'square') return { nodes: set(COMMAND, 'mono', MIN_TEXT, PAD, 1012, color).nodes, top: 1012 };
  const small = (y: number) => paragraph(note, 'mono', MIN_TEXT, PAD, y, WIDTH, 2, { color, leading: 1.35 });
  const noteTop = 1920 - 64 - small(0).bottom;
  return { nodes: [...set(COMMAND, 'mono', 30, PAD, noteTop - 52, color).nodes, ...small(noteTop).nodes], top: noteTop - 52 };
}

/** The largest size up to `max` at which words wrap into three lines whole. */
function fitLines(words: string, width: number, max: number): number {
  for (let s = max; s > MIN_TEXT; s--) if (!wrapType(words, 'lower', s, width, 3).some((l) => l.endsWith('…'))) return s;
  return MIN_TEXT;
}

/** One line of a chart's legend or a name beside its bar: in the wide lower case if it fits, otherwise in the narrower mono. */
export function legend(label: string, width: number, max: number, x: number, middle: number, color: string): Node[] {
  const size = fitType(label, 'lower', width, max);
  const [role, s]: [FontRole, number] = size >= MIN_TEXT ? ['lower', size] : ['mono', MIN_TEXT];
  const line = cutType(label, role, s, width);
  return set(line, role, s, x, middle - inkHeight(line, role, s) / 2, color).nodes;
}

export type Big = { value: string; count?: boolean; max?: number };
type Sleeve = {
  /** `middle`: title, artwork, number. `top`: artwork, title, number. `side`: artwork with the number beside it, then the title. */
  plan: 'middle' | 'top' | 'side';
  ground: keyof Inks;
  title: [string, string];
  big: Big | null;
  label?: string;
  said: string;
  note: string;
  /** What one mark of the artwork stands for, at the foot of the artwork on both sizes. */
  key?: string | null;
  panel: keyof Inks;
  /** `side` only: the block behind the number. */
  beside?: keyof Inks;
  list?: { height: number; draw: (area: Area) => Node[] };
  /** `area` is inside the margins and above the key; `panel` is the whole block, edge to edge. */
  art: (area: Area, panel: Area) => Node[];
};

/** Type that reads on each block: plain, for an aside or a big number, and for the number's second ink. */
export const on = (inks: Inks, ground: keyof Inks) => {
  const light = ground === 'cream' || ground === 'mustard' || ground === 'orange';
  return {
    ink: light ? inks.black : inks.cream,
    loud: ground === 'cream' ? inks.rust : light ? inks.black : inks.mustard,
    under: ground === 'cream' || ground === 'mustard' ? inks.orange : ground === 'teal' ? inks.black : ground === 'orange' ? inks.cream : inks.rust,
  };
};

/**
 * The shape the cards share: flat blocks edge to edge, with three ways to arrange them so neighbours don't repeat.
 * Everything but the artwork is set from its words, and the artwork takes the room that's left.
 */
export function sleeve(card: Card, { format, kit, progress }: JazzInput, p: Sleeve): Scene {
  const { inks } = kit;
  const story = format === 'story';
  const { no, year } = card.place!;
  const top = band(`MT ${String(year).slice(-2)} · ${{ A: 'A', B: 'B', bonus: 'X' }[card.side]}${String(no).padStart(2, '0')}`, card.hash, format, inks);
  const tone = on(inks, p.ground);
  const end = foot(format, tone.ink, p.note);
  const nodes: Node[] = [];
  const gap = story ? 44 : 20;

  const size = story ? 58 : 38;
  const caption = (y: number) => paragraph(p.said, 'voice', size, PAD, y, WIDTH, story ? 3 : 2, { color: tone.ink, leading: 1.12 });
  let bottom = end.top - (story ? 50 : 22) - caption(0).bottom;
  nodes.push(...caption(bottom).nodes);
  if (p.list && p.list.height > 0) {
    bottom -= p.list.height + (story ? 40 : 18);
    nodes.push(...p.list.draw({ x: PAD, y: bottom, width: WIDTH, height: p.list.height }));
  }

  let panel: Area;
  /** The number with its label: under it on the tall card, beside it on the square. Ends at `bottom`. */
  const number = () => {
    if (!p.big) return;
    const { value, count, max = 300 } = p.big;
    const words = p.label ?? '';
    const type = fitType(value, 'slab', story ? WIDTH - 12 : words ? 600 : WIDTH - 12, story ? max : Math.min(max, 150));
    const at = (y: number) => offsetText(value, type, PAD - 6, y, { color: tone.ink, under: tone.under, count, progress, role: 'slab' });
    if (story) {
      if (words) {
        const s = Math.max(34, fitType(words, 'lower', WIDTH, 62));
        const line = cutType(words, 'lower', s, WIDTH);
        bottom -= inkHeight(line, 'lower', s) + 36;
        nodes.push(...set(line, 'lower', s, PAD, bottom, tone.loud).nodes);
      }
      bottom -= at(0).bottom + (words ? 28 : 36);
      nodes.push(...at(bottom).nodes);
    } else {
      bottom -= at(0).bottom + 22;
      const big = at(bottom);
      nodes.push(...big.nodes);
      const left = PAD + big.width + 30;
      // The label is never cut: it gets smaller until it fits in three lines.
      const s = fitLines(words, 1080 - PAD - left, 38);
      const side = (y: number) => paragraph(words, 'lower', s, left, y, 1080 - PAD - left, 3, { color: tone.loud, leading: 1.15 });
      nodes.push(...side(big.y + (big.bottom - big.y - side(0).bottom) / 2).nodes);
    }
    bottom -= gap;
  };
  const named = (y: number) => title(p.title, format, y, tone.ink, tone.loud, p.plan === 'middle' ? 140 : 124);

  if (p.plan === 'middle') {
    const name = named(top.bottom + (story ? 50 : 24));
    nodes.push(...name.nodes);
    number();
    if (!p.big) bottom -= gap;
    panel = { x: 0, y: name.bottom + gap, width: 1080, height: bottom - name.bottom - gap };
  } else {
    if (p.plan === 'top') number();
    else bottom -= story ? 6 : 4;
    const h = named(0).bottom;
    bottom -= h + (p.plan === 'top' && p.big ? 0 : story ? 40 : 16);
    nodes.push(...named(bottom).nodes);
    panel = { x: 0, y: top.bottom, width: p.plan === 'side' ? 620 : 1080, height: bottom - gap - top.bottom };
  }

  const below: Node[] = [block(panel.x, panel.y, panel.width, panel.height, inks[p.panel])];
  if (p.plan === 'side' && p.big) {
    const x = panel.width;
    const w = 1080 - x;
    const face = on(inks, p.beside ?? 'mustard');
    const s = fitType(p.big.value, 'slab', w - 76, story ? (p.big.max ?? 340) : 200);
    const edge = story ? 64 : 34;
    const big = offsetText(p.big.value, s, x + 34, panel.y + edge, { color: face.ink, under: face.under, count: p.big.count, progress, role: 'slab' });
    const split = Math.max(big.bottom + edge, panel.y + panel.height * 0.36);
    const words = (p.label ?? '').split(' ');
    const ws = Math.min(story ? 84 : 52, ...words.map((l) => fitType(l, 'lower', w - 80, 84)));
    below.push(block(x, panel.y, w, split - panel.y, inks[p.beside ?? 'mustard']), block(x, split, w, panel.y + panel.height - split, inks.black), ...big.nodes, ...words.flatMap((l, i) => set(l, 'lower', ws, x + 38, split + edge * 0.8 + i * ws * 1.15 + inkSpan(l, 'lower', ws).top - inkSpan('d', 'lower', ws).top, inks.cream).nodes));
  }
  const margin = p.plan === 'side' ? 44 : PAD;
  const pad = story ? 46 : 24;
  const inner = { x: panel.x + margin, y: panel.y + pad, width: panel.width - margin * 2, height: panel.height - pad * 2 };
  if (p.key) {
    const lines = wrapType(p.key, 'mono', MIN_TEXT, inner.width, 2);
    const key = (y: number) => paragraph(p.key!, 'mono', MIN_TEXT, inner.x, y, inner.width, lines.length, { color: on(inks, p.panel).ink, leading: 1.35 });
    const h = key(0).bottom;
    below.push(...key(panel.y + panel.height - pad * 0.7 - h).nodes);
    inner.height = panel.height - pad * 1.7 - h - (story ? 24 : 14);
  }
  return { ground: inks[p.ground], nodes: [...below, ...p.art(inner, panel), ...top.nodes, ...nodes, ...end.nodes] };
}

export type Entry = { name: string; about?: string; share?: string };
export const LINE = 76;
/** A personnel list: a rule above each line, the name in lower case, and what it has to its credit in italics. */
export function personnel(list: Entry[], area: Area, ink: string, loud: string, line = LINE): Node[] {
  return list.flatMap((r, i) => {
    const y = area.y + i * line;
    const mid = (value: string, role: FontRole, size: number) => y + 3 + (line - inkHeight(value, role, size)) / 2;
    const share = r.share ? set(r.share, 'voice', 50, area.x + area.width, mid(r.share, 'voice', 50), loud, 'right') : null;
    const name = cutType(r.name.toLowerCase(), 'lower', 32, r.about ? 400 : area.width - (share?.width ?? 0) - 30);
    const about = r.about ? cutType(r.about, 'mono', MIN_TEXT, area.width - 430 - (share?.width ?? 0) - 24) : null;
    return [
      block(area.x, y, area.width, 3, ink), ...set(name, 'lower', 32, area.x, mid(name, 'lower', 32), ink).nodes,
      ...(about ? set(about, 'mono', MIN_TEXT, area.x + 430, mid(about, 'mono', MIN_TEXT), ink).nodes : []), ...(share ? [moving(share, 'step', -i / list.length)] : []),
    ];
  });
}
