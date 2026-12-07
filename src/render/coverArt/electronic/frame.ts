import type { Card, CardId } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { ARTBOARD, COMMAND, MONTH_NAMES, SIDE_NAME, type Area, type Format, type Scene } from '../frame.js';
import type { ElectronicKit } from '../kit.js';
import { moving } from '../loops.js';
import { r1 } from '../marks.js';
import { box, drawing, MIN_TEXT, offsetText, paragraph, text, withAnim, withLoop, type TextOptions } from '../parts.js';
import { cutType, fitType, inkHeight, wrapType, type FontRole } from '../type.js';

export { MONTH_NAMES, type Area, type Format, type Scene };
export type ElectronicInput = { format: Format; kit: ElectronicKit; progress: number };
export type ElectronicScenes = Partial<Record<CardId, (card: Card, input: ElectronicInput) => Scene>>;
export type Inks = ElectronicKit['inks'];
export type Ground = 'black' | 'lime' | 'blue' | 'silver';

export const set = (value: string, role: FontRole, size: number, x: number, y: number, color: string, align?: TextOptions['align']) => text(value, role, size, x, y, { color, align });
/** Type and signal inks for each ground. `loud` reads as type; `hot` is the brightest mark. */
export const on = (inks: Inks, ground: Ground) => ({
  black: { ink: inks.white, loud: inks.lime, hot: inks.lime, dim: '#3a3b46', under: inks.blue, back: inks.lime, name: inks.black }, lime: { ink: inks.black, loud: inks.black, hot: inks.blue, dim: '#93b80f', under: inks.white, back: inks.black, name: inks.lime },
  blue: { ink: inks.white, loud: inks.lime, hot: inks.lime, dim: '#5f61ff', under: inks.black, back: inks.white, name: inks.blue }, silver: { ink: inks.black, loud: inks.blue, hot: inks.blue, dim: '#a3a8b3', under: inks.white, back: inks.blue, name: inks.white },
})[ground];
export type Tone = ReturnType<typeof on>;

/** Parallel lines as a fill, `url(#id)`, so marks can be told apart without colour. */
export const ruled = (id: string, ink: string, step = 12, w = 5, turn = 45) => `<pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(${turn})"><rect width="${w}" height="${step}" fill="${ink}"/></pattern>`;
/** The corner marks a plotter leaves round a drawing. */
export const crosses = (area: Area, ink: string) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => `<path d="M${r1(area.x + a! * area.width - 12)} ${r1(area.y + b! * area.height)}h24M${r1(area.x + a! * area.width)} ${r1(area.y + b! * area.height - 12)}v24" stroke="${ink}" stroke-width="3"/>`).join('');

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

/** The ground, the title running up the side, the line along the top and the foot. */
export function poster(card: Card, format: Format, inks: Inks, ground: Ground, title: string, note: string) {
  const story = format === 'story';
  const tone = on(inks, ground);
  const { width, height } = ARTBOARD[format];
  const { no, year } = card.place!;
  const strip = story ? 168 : 116;
  const x = strip + (story ? 44 : 36);
  const w = 1080 - x - 48;
  const top = story ? 92 : 44;
  const small = (y: number) => paragraph(note, 'mono', MIN_TEXT, x, y, w, 2, { color: tone.ink, leading: 1.35 });
  const command = story ? height - 64 - small(0).bottom - 50 : height - 52;
  // The title is set on its side: a box as long as the card, turned about its middle.
  const long = height - (story ? 170 : 90);
  const size = fitType(title, 'wideset', long, story ? 118 : 80);
  const line = set(title, 'wideset', size, long / 2, (strip - inkHeight(title, 'wideset', size)) / 2, tone.name, 'center');
  const turned = box(strip / 2 - long / 2, height / 2 - strip / 2, long, strip, { transform: 'rotate(-90deg)' }, line.nodes);
  const code = set(`MT-${String(year).slice(-2)} / ${SIDE_NAME[card.side]} / ${String(no).padStart(2, '0')}`, 'mono', MIN_TEXT, x, top, tone.ink);
  return {
    tone, x, width: w, strip, top: top + 24 + (story ? 60 : 38), bottom: command - (story ? 44 : 20),
    nodes: [
      box(0, 0, strip, height, { backgroundColor: tone.back }), withAnim(box(0, 0, strip, height, {}, [turned]), 'slide'),
      ...code.nodes, withLoop(box(code.x + code.width + 12, top, 14, code.bottom - top, { backgroundColor: tone.loud }), 'blink'), ...set(`#${card.hash}`, 'mono', MIN_TEXT, x + w, top, tone.ink, 'right').nodes, box(x, top + 38, w, 4, { backgroundColor: tone.ink }),
      ...set(COMMAND, 'mono', story ? 30 : MIN_TEXT, x, command, tone.ink).nodes, ...(story ? small(command + 50).nodes : []),
    ],
  };
}

/** The shape the cards share: a title up the side, and beside it the signal, the number and what it says. */
export function panel(card: Card, { format, kit, progress }: ElectronicInput, p: Panel): Scene {
  const story = format === 'story';
  const sheet = poster(card, format, kit.inks, p.ground, p.title, p.note);
  const { tone, x, width } = sheet;
  const gap = story ? 46 : 18;
  const nodes: Node[] = [];
  const size = story ? 46 : 31;
  const caption = (y: number) => paragraph(p.said, 'grotesk', size, x, y, width, story ? 3 : 2, { color: tone.ink, leading: 1.2 });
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
    const type = fitType(p.big.value, 'wideset', width - 12, Math.min(p.big.max ?? 300, story ? 300 : 130));
    const at = (y: number) => offsetText(p.big!.value, type, x - 4, y, { color: tone.ink, under: tone.under, count: p.big!.count, progress, role: 'wideset' });
    let s = story ? 60 : 38;
    while (s > MIN_TEXT && wrapType(words, 'grotesk', s, width, 1).some((l) => l.endsWith('…'))) s--;
    const under = words ? inkHeight(words, 'grotesk', s) + (story ? 28 : 14) : 0;
    const y = p.at === 'above' ? top : bottom - under - at(0).bottom;
    const big = at(y);
    nodes.push(...big.nodes, ...(words ? set(cutType(words, 'grotesk', s, width), 'grotesk', s, x, big.bottom + (story ? 28 : 14), tone.loud).nodes : []));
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
/** A readout: a rule under each line, what it is on the left and how much on the right. */
export function readout(list: Entry[], area: Area, tone: Tone, line = LINE): Node[] {
  return list.flatMap((r, i) => {
    const y = area.y + i * line;
    const mid = (value: string, role: FontRole, size: number) => y + (line - 4 - inkHeight(value, role, size)) / 2;
    const share = r.share ? set(r.share, 'grotesk', 38, area.x + area.width, mid(r.share, 'grotesk', 38), tone.loud, 'right') : null;
    const name = cutType(r.name, 'grotesk', 34, r.about ? 350 : area.width - (share?.width ?? 0) - 30);
    const about = r.about ? cutType(r.about, 'mono', MIN_TEXT, area.width - 370 - (share?.width ?? 0) - 20) : null;
    return [...set(name, 'grotesk', 34, area.x, mid(name, 'grotesk', 34), tone.ink).nodes, ...(about ? set(about, 'mono', MIN_TEXT, area.x + 370, mid(about, 'mono', MIN_TEXT), tone.ink).nodes : []), ...(share ? [moving(share, 'step', -i / list.length)] : []), box(area.x, y + line - 4, area.width, 3, { backgroundColor: tone.dim })];
  });
}

/** One line beside a chart, as large as fits. */
export function label(value: string, width: number, max: number, x: number, middle: number, color: string, align?: TextOptions['align']): Node[] {
  const size = Math.max(MIN_TEXT, fitType(value, 'grotesk', width, max));
  const line = cutType(value, 'grotesk', size, width);
  return set(line, 'grotesk', size, x, middle - inkHeight(line, 'grotesk', size) / 2, color, align).nodes;
}
export const grid = (area: { width: number; height: number }, ink: string, cols: number, rows: number) => `<path d="${Array.from({ length: cols + 1 }, (_, i) => `M${r1((area.width * i) / cols)} 0V${r1(area.height)}`).join('')}${Array.from({ length: rows + 1 }, (_, i) => `M0 ${r1((area.height * i) / rows)}H${r1(area.width)}`).join('')}" stroke="${ink}" stroke-width="2" fill="none"/>`;
export const page = (format: Format, body: string) => drawing({ x: 0, y: 0, ...ARTBOARD[format] }, body);
