import type { Card, CardId } from '../../../cards.js';
import type { Loop, Node } from '../../nodes.js';
import { ARTBOARD, COMMAND, MONTH_NAMES, PAD, SIDE_NAME, WIDTH, type Area, type Format, type Scene } from '../frame.js';
import type { MixedKit } from '../kit.js';
import { moving } from '../loops.js';
import { comeOn, mark, r1, scaled } from '../marks.js';
import { art, barcode, box, drawing, MIN_TEXT, offsetText, paragraph, text, withAnim, withLoop, type Placed, type TextOptions } from '../parts.js';
import { cutType, fitType, inkHeight, inkSpan, textWidth, wrapType, type FontRole } from '../type.js';
import { roundShare } from '../words.js';

export { MONTH_NAMES, PAD, SIDE_NAME, WIDTH, type Area, type Format, type Scene };
export type MixedInput = { format: Format; kit: MixedKit; progress: number };
export type MixedScenes = Partial<Record<CardId, (card: Card, input: MixedInput) => Scene>>;
export type Inks = MixedKit['inks'];

export const set = (value: string, role: FontRole, size: number, x: number, y: number, color: string, align?: TextOptions['align']) =>
  text(value, role, size, x, y, { color, align });

export const editionName = (kit: MixedKit) => (kit.edition === 'white' ? 'TEST PRESSING' : 'BLACK LABEL');
export const catalogCode = (kit: MixedKit, year: number) => `MT-${String(year).slice(-2)}-${kit.edition === 'white' ? 'WL' : 'BL'}`;
export const mixColors = (inks: Inks) => [inks.mix0, inks.mix1, inks.mix2, inks.mix3, inks.mix4, inks.mix5] as const;

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** Bounding box of a width×height rectangle turned by `deg`. */
function turnedSize(w: number, h: number, deg: number) {
  const rad = (Math.abs(deg) * Math.PI) / 180;
  const [sin, cos] = [Math.sin(rad), Math.cos(rad)];
  return { outerW: w * cos + h * sin, outerH: h * cos + w * sin };
}

/** Handwritten ballpoint or paint-marker line, slightly tilted inside an upright box so nothing collides with it. */
export function handLine(value: string, maxSize: number, x: number, y: number, maxW: number, color: string, o: { tilt?: number; align?: 'left' | 'center' | 'right'; anim?: 'slide' | 'fade' } = {}): Placed {
  const tilt = o.tilt ?? -2.5;
  const measure = (size: number) => {
    const ink = inkSpan(value, 'hand', size);
    const w = textWidth(value, 'hand', size) + 8;
    const h = ink.bottom - ink.top + 8;
    return { w, h, ...turnedSize(w, h, tilt) };
  };
  let size = Math.max(MIN_TEXT, Math.min(maxSize, Math.floor((maxSize * maxW) / Math.max(1, measure(maxSize).outerW))));
  while (size > MIN_TEXT && measure(size).outerW > maxW) size--;
  const shown = cutType(value, 'hand', size, maxW);
  const ink = inkSpan(shown, 'hand', size);
  const w = textWidth(shown, 'hand', size) + 8;
  const h = ink.bottom - ink.top + 8;
  const { outerW, outerH } = turnedSize(w, h, tilt);
  const left = o.align === 'center' ? x - outerW / 2 : o.align === 'right' ? x - outerW : x;
  const inner = box((outerW - w) / 2, (outerH - h) / 2, w, h, { transform: `rotate(${tilt}deg)` }, set(shown, 'hand', size, 4, 4, color).nodes);
  const node = box(left, y, outerW, outerH, {}, [inner]);
  return { nodes: [o.anim ? withAnim(node, o.anim) : node], x: left, y, width: outerW, bottom: y + outerH };
}

/** Stamped display number or headline in Archivo Condensed Black with Stamp Red registration offset. */
export function stampedBig(value: string, maxSize: number, x: number, y: number, maxW: number, kit: MixedKit, o: { count?: boolean; progress?: number; align?: TextOptions['align'] } = {}): Placed {
  const size = Math.max(MIN_TEXT, fitType(value, 'mega', maxW - 14, maxSize));
  const shown = cutType(value, 'mega', size, maxW - 14);
  return offsetText(shown, size, x, y, { color: kit.inks.ink, under: kit.inks.shadow, role: 'mega', count: o.count, progress: o.progress, align: o.align });
}

/** A rectangular rubber stamp (e.g. TEST PRESSING / NOT FOR SALE), opaque-backed so contrast stays true over vinyl edges. */
export function rubberStamp(top: string, sub: string | null, x: number, y: number, kit: MixedKit, o: { turn: number; topSize?: number; maxW?: number; progress?: number; loop?: Loop }): Placed {
  const { inks } = kit;
  const p = Math.max(0, Math.min(1, ((o.progress ?? 1) - 0.35) / 0.65));
  const maxW = o.maxW ?? 440;
  const [px, border] = [26, 4];
  const innerMax = maxW - (px + border) * 2;
  const topSize = Math.max(MIN_TEXT, fitType(top, 'mega', innerMax, o.topSize ?? 46));
  const topText = cutType(top, 'mega', topSize, innerMax);
  const subSize = MIN_TEXT;
  const subText = sub ? cutType(sub, 'courier', subSize, innerMax) : null;
  const textW = Math.max(textWidth(topText, 'mega', topSize), subText ? textWidth(subText, 'courier', subSize) : 0);
  const topH = inkHeight(topText, 'mega', topSize);
  const subH = subText ? inkHeight(subText, 'courier', subSize) : 0;
  const gap = subText ? 8 : 0;
  // Vertical clearance ensures the upright bounding box of the tilted text stays inside the solid sleeve interior even while swaying.
  const sweep = (Math.abs(o.turn) + 3) * (Math.PI / 180);
  const py = Math.max(16, Math.ceil(textW * Math.tan(sweep)) + 6);
  const w = textW + (px + border) * 2;
  const h = topH + gap + subH + (py + border) * 2;
  const { outerW, outerH } = turnedSize(w, h, o.turn);
  if (p <= 0) return { nodes: [], x, y, width: outerW, bottom: y + outerH };
  const scale = p >= 1 ? '' : ` scale(${r1(1.45 - 0.45 * p)})`;
  // Border drawn as an SVG frame inside the opaque stamp box so `problemsIn` does not mistake it for a page frame.
  const frame = art(svg(Math.round(w), Math.round(h), `<rect width="${Math.round(w)}" height="${Math.round(h)}" fill="${inks.sleeve}"/><rect x="${border / 2}" y="${border / 2}" width="${r1(w - border)}" height="${r1(h - border)}" fill="none" stroke="${inks.stamp}" stroke-width="${border}"/>`), 0, 0, Math.round(w), Math.round(h));
  const content = [
    frame,
    ...set(topText, 'mega', topSize, w / 2, py + border, inks.stampInk, 'center').nodes,
    ...(subText ? set(subText, 'courier', subSize, w / 2, py + border + topH + gap, inks.stampInk, 'center').nodes : []),
  ];
  const turned = box((outerW - w) / 2, (outerH - h) / 2, w, h, { transform: `rotate(${o.turn}deg)${scale}`, ...(p < 1 ? { opacity: r1(p) } : {}) }, content);
  const node = withLoop(withAnim(box(x, y, outerW, outerH, {}, [turned]), 'slap'), o.loop ?? 'sway');
  return { nodes: [node], x, y, width: outerW, bottom: y + outerH };
}

/** A circular rubber stamp (used for real certification badges on The Single), opaque-backed and swaying. */
export function roundStamp(top: string, big: string, d: number, x: number, y: number, kit: MixedKit, turn = 9, progress = 1): Placed {
  const { inks } = kit;
  const p = Math.max(0, Math.min(1, (progress - 0.35) / 0.65));
  if (p <= 0) return { nodes: [], x, y, width: d, bottom: y + d };
  const room = d * 0.72;
  const topText = cutType(top, 'courier', MIN_TEXT, room);
  const bigSize = Math.max(MIN_TEXT, fitType(big, 'mega', room, Math.round(d * 0.24)));
  const bigText = cutType(big, 'mega', bigSize, room);
  const topH = inkHeight(topText, 'courier', MIN_TEXT);
  const bigH = inkHeight(bigText, 'mega', bigSize);
  const gap = 8;
  const startY = (d - topH - gap - bigH) / 2;
  const ring = art(svg(200, 200, `<circle cx="100" cy="100" r="98" fill="${inks.sleeve}"/><circle cx="100" cy="100" r="94" fill="none" stroke="${inks.stamp}" stroke-width="6"/><circle cx="100" cy="100" r="82" fill="none" stroke="${inks.stamp}" stroke-width="2.5" stroke-dasharray="8 5"/>`), 0, 0, d, d);
  const scale = p >= 1 ? '' : ` scale(${r1(1.45 - 0.45 * p)})`;
  const inner = box(0, 0, d, d, { transform: `rotate(${turn}deg)${scale}`, ...(p < 1 ? { opacity: r1(p) } : {}) }, [
    ring,
    ...set(topText, 'courier', MIN_TEXT, d / 2, startY, inks.stampInk, 'center').nodes,
    ...set(bigText, 'mega', bigSize, d / 2, startY + topH + gap, inks.stampInk, 'center').nodes,
  ]);
  return { nodes: [withLoop(withAnim(box(x, y, d, d, {}, [inner]), 'slap'), 'sway')], x, y, width: d, bottom: y + d };
}

/** A spinning 33⅓ RPM vinyl test pressing: grooved disc with glints and a rotating center label. */
export function pressing(d: number, x: number, y: number, kit: MixedKit, labelTop: string, labelHand: string, o: { rings?: string; speed?: 'spin' | 'rewind' } = {}): Node[] {
  const { inks } = kit;
  const labelR = 225;
  let grooves = '';
  for (let g = 490; g > labelR + 18; g -= 10) grooves += `<circle cx="500" cy="500" r="${g}"/>`;
  // Run-out dead wax ring and subtle specular light wedges so black vinyl shines on dark sleeves too.
  let light = '';
  for (const [from, strength] of [[-58, 0.2], [122, 0.16]] as const) {
    for (let k = 0; k < 30; k += 2) {
      const [a, b] = [from + k, from + k + 2.2].map((v) => (v * Math.PI) / 180) as [number, number];
      light += `<path d="M500 500L${r1(500 + 498 * Math.cos(a))} ${r1(500 + 498 * Math.sin(a))}A498 498 0 0 1 ${r1(500 + 498 * Math.cos(b))} ${r1(500 + 498 * Math.sin(b))}Z" fill="#ffffff" fill-opacity="${r1(strength * (1 - Math.abs(k - 15) / 15))}"/>`;
    }
  }
  const rim = kit.edition === 'black' ? '#34343a' : inks.ink;
  const discBody = `<circle cx="500" cy="500" r="498" fill="${inks.vinyl}" stroke="${rim}" stroke-width="4"/><g fill="none" stroke="${inks.groove}" stroke-width="2">${grooves}</g><circle cx="500" cy="500" r="${labelR + 12}" fill="none" stroke="${inks.groove}" stroke-width="1.5" stroke-dasharray="14 8"/>${o.rings ?? ''}${light}`;
  const labelD = Math.round((d * labelR * 2) / 1000);
  const lx = x + (d - labelD) / 2;
  const ly = y + (d - labelD) / 2;
  const maxTextW = labelD * 0.78;
  const topLine = cutType(labelTop, 'courier', MIN_TEXT, maxTextW);
  const handSize = Math.max(MIN_TEXT, fitType(labelHand, 'hand', maxTextW, Math.round(labelD * 0.17)));
  const handText = cutType(labelHand, 'hand', handSize, maxTextW);
  const labelSvg = art(
    svg(450, 450, `<circle cx="225" cy="225" r="223" fill="${inks.label}" stroke="${inks.ink}" stroke-width="3"/><circle cx="225" cy="225" r="204" fill="none" stroke="${inks.rule}" stroke-width="2"/><line x1="66" y1="158" x2="384" y2="158" stroke="${inks.rule}" stroke-width="2"/><line x1="66" y1="292" x2="384" y2="292" stroke="${inks.rule}" stroke-width="2"/><circle cx="225" cy="225" r="20" fill="${inks.sleeve}" stroke="${inks.ink}" stroke-width="3"/>`),
    0, 0, labelD, labelD,
  );
  // Both lines sit inside the same rotating label box, clear of the spindle hole, so they stay readable at every angle.
  const topY = labelD * 0.24 - inkHeight(topLine, 'courier', MIN_TEXT) / 2;
  const botY = labelD * 0.75 - inkHeight(handText, 'hand', handSize) / 2;
  const spinLabel = withLoop(
    withAnim(
      box(lx, ly, labelD, labelD, {}, [
        labelSvg,
        ...set(topLine, 'courier', MIN_TEXT, labelD / 2, topY, inks.ink, 'center').nodes,
        ...set(handText, 'hand', handSize, labelD / 2, botY, inks.pen, 'center').nodes,
      ]),
      'spin',
    ),
    o.speed ?? 'spin',
  );
  return [art(svg(1000, 1000, discBody), x, y, d, d), spinLabel];
}

export type MixPart = { label: string; pct: number; color: string; isKind?: boolean };

/**
 * The signature commit-kind mix stripe: proportional colored blocks adding up to 100%, an optional legend below,
 * and a crossfader sliding smoothly across it. Only drawn when real share data exists.
 */
export function mixStripe(
  parts: MixPart[],
  area: { x: number; y: number; width: number },
  kit: MixedKit,
  progress: number,
  o: { headerLeft?: string; headerRight?: string; barH?: number; addOther?: boolean; legend?: boolean; legendSize?: number; markKind?: boolean } = {},
): { nodes: Node[]; bottom: number } {
  const { inks } = kit;
  const barH = o.barH ?? 48;
  const list = [...parts];
  if (o.addOther) {
    const sum = list.reduce((s, p) => s + p.pct, 0);
    const rest = Math.max(0, 100 - sum);
    if (rest >= 0.5) list.push({ label: 'other', pct: rest, color: inks.other });
  }
  const total = list.reduce((s, p) => s + p.pct, 0) || 1;
  const nodes: Node[] = [];
  let y = area.y;
  if (o.headerLeft || o.headerRight) {
    if (o.headerLeft) nodes.push(...set(o.headerLeft, 'courier', MIN_TEXT, area.x, y, inks.ink).nodes);
    if (o.headerRight) nodes.push(...set(o.headerRight, 'courier', MIN_TEXT, area.x + area.width, y, inks.stampInk, 'right').nodes);
    y += 34;
  }
  const innerW = area.width - 6;
  const innerH = barH - 6;
  let sx = 0;
  const rects = list.map((p) => {
    const w = scaled(p.pct, total, innerW, progress);
    const tag = o.markKind && p.isKind ? mark('kind', w) : '';
    const out = w > 0 ? `<rect ${tag} x="${r1(sx)}" y="0" width="${r1(w)}" height="${innerH}" fill="${p.color}"/>` : '';
    sx += w;
    return out;
  });
  // Crisp outer frame drawn in SVG + lit segments via comeOn + sliding crossfader knob.
  nodes.push(
    drawing({ x: area.x, y, width: area.width, height: barH }, `<rect width="${area.width}" height="${barH}" fill="${inks.sleeve}"/>`),
    ...comeOn({ x: area.x + 3, y: y + 3, width: innerW, height: innerH }, rects, { layers: Math.min(4, list.length) }),
    drawing({ x: area.x, y, width: area.width, height: barH }, `<rect x="1.5" y="1.5" width="${area.width - 3}" height="${barH - 3}" fill="none" stroke="${inks.ink}" stroke-width="3"/>`),
  );
  const knobW = 30;
  // On a tall stripe the knob stays knob-sized, halfway down.
  const knobH = Math.min(barH + 24, 190);
  const knob = drawing(
    { x: area.x + area.width / 2 - knobW / 2, y: y + (barH - knobH) / 2, width: knobW, height: knobH },
    `<rect x="2" y="2" width="${knobW - 4}" height="${knobH - 4}" rx="4" fill="${inks.sleeve}" stroke="${inks.ink}" stroke-width="4"/><rect x="${knobW / 2 - 2}" y="12" width="4" height="${knobH - 24}" rx="1" fill="${inks.stamp}"/>`,
  );
  nodes.push(withLoop(knob, 'xfade'));
  y += barH + 20;

  if (o.legend !== false) {
    let lx = 0;
    let row = 0;
    const size = o.legendSize ?? MIN_TEXT;
    const [rowH, chip, gap] = [Math.round(size * 1.42), Math.round(size * 0.75), Math.round(size * 1.08)];
    for (const p of list) {
      const word = `${p.label.toUpperCase()} ${roundShare(p.pct).replace('under ', '<')}`;
      const itemW = gap + textWidth(word, 'courier', size) + gap;
      if (lx + itemW - gap > area.width && lx > 0) {
        lx = 0;
        row++;
      }
      const iy = y + row * rowH;
      nodes.push(
        drawing({ x: area.x + lx, y: iy + 2, width: chip, height: chip }, `<rect width="${chip}" height="${chip}" fill="${p.color}" stroke="${inks.ink}" stroke-width="1.5"/>`),
        ...set(word, 'courier', size, area.x + lx + gap, iy, inks.ink).nodes,
      );
      lx += itemW;
    }
    y += (row + 1) * rowH;
  }
  return { nodes, bottom: y };
}

/** Ruled studio notepad card (as on Most Agents), with subtle red margin rule and typed sheet header. */
export function notepad(area: Area, kit: MixedKit, headerText: string): { nodes: Node[]; inner: Area } {
  const { inks } = kit;
  const step = 54;
  let rules = '';
  for (let y = step; y < area.height; y += step) rules += `<line x1="0" y1="${y}" x2="${Math.round(area.width)}" y2="${y}" stroke="${inks.rule}" stroke-width="2"/>`;
  const body = `<rect x="10" y="10" width="${Math.round(area.width - 10)}" height="${Math.round(area.height - 10)}" fill="${kit.edition === 'white' ? '#dcd8ce' : '#050506'}"/>` +
    `<rect x="0" y="0" width="${Math.round(area.width - 10)}" height="${Math.round(area.height - 10)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="2.5"/>` +
    rules +
    `<line x1="68" y1="0" x2="68" y2="${Math.round(area.height - 10)}" stroke="${inks.stamp}" stroke-width="3" stroke-opacity="0.55"/>`;
  const title = cutType(headerText, 'courier', MIN_TEXT, area.width - 106);
  const headY = area.y + 15;
  return {
    nodes: [withAnim(drawing(area, body), 'fade'), ...set(title, 'courier', MIN_TEXT, area.x + 86, headY, inks.ink).nodes],
    inner: { x: area.x + 86, y: area.y + step + 8, width: area.width - 112, height: area.height - step - 30 },
  };
}

/** The sleeve header and footer shared across all cards. */
export function sleeveChrome(card: Card, format: Format, kit: MixedKit, note: string) {
  const { inks } = kit;
  const story = format === 'story';
  const { height } = ARTBOARD[format];
  const { no, year } = card.place!;
  const topY = story ? 92 : 46;
  const leftHead = `${catalogCode(kit, year)} · ${editionName(kit)} · ${String(no).padStart(2, '0')}`;
  const headLeft = set(leftHead, 'courier', MIN_TEXT, PAD, topY, inks.ink);
  const headRight = set(`#${card.hash}`, 'courier', MIN_TEXT, 1080 - PAD, topY, inks.ink, 'right');

  let footTop: number;
  let footNodes: Node[];
  if (story) {
    const small = paragraph(note, 'courier', MIN_TEXT, PAD, 0, WIDTH, 2, { color: inks.ink, leading: 1.3 });
    const noteTop = height - 62 - small.bottom;
    const commandTop = noteTop - 56;
    const makeTop = commandTop - 36;
    footTop = makeTop - 22;
    footNodes = [
      box(PAD, footTop, WIDTH, 2, { backgroundColor: inks.rule }),
      ...set('MAKE YOUR OWN', 'mono', MIN_TEXT, PAD, makeTop, inks.ink).nodes,
      ...set(COMMAND, 'mono', 28, PAD, commandTop, inks.ink).nodes,
      barcode(card.hash, 1080 - PAD - 210, makeTop, 210, 66, inks.ink),
      ...paragraph(note, 'courier', MIN_TEXT, PAD, noteTop, WIDTH, 2, { color: inks.ink, leading: 1.3 }).nodes,
    ];
  } else {
    const y = 1004;
    footTop = y - 16;
    footNodes = [
      box(PAD, footTop, WIDTH, 2, { backgroundColor: inks.rule }),
      ...set(COMMAND, 'mono', MIN_TEXT, PAD, y, inks.ink).nodes,
      barcode(card.hash, 848, y - 8, 160, 36, inks.ink),
    ];
  }
  return {
    headBottom: headLeft.bottom + 14,
    footTop,
    nodes: [...headLeft.nodes, ...headRight.nodes, box(PAD, headLeft.bottom + 10, WIDTH, 2, { backgroundColor: inks.rule }), ...footNodes],
  };
}

export type Entry = { name: string; about?: string; share?: string };
export const LINE = 66;
/** Typed pressing-sheet list: courier label left, stamped value right, hairline rule beneath. */
export function sheetList(list: Entry[], area: Area, kit: MixedKit, line = LINE): Node[] {
  const { inks } = kit;
  return list.flatMap((r, i) => {
    const y = area.y + i * line;
    const mid = (value: string, role: FontRole, size: number) => y + (line - 6 - inkHeight(value, role, size)) / 2;
    const share = r.share ? set(r.share, 'wide', 32, area.x + area.width, mid(r.share, 'wide', 32), inks.stampInk, 'right') : null;
    const nameMax = r.about ? 390 : area.width - (share?.width ?? 0) - 28;
    const name = cutType(r.name, 'courier', 30, nameMax);
    const about = r.about ? cutType(r.about, 'courier', MIN_TEXT, area.width - 410 - (share?.width ?? 0) - 20) : null;
    return [
      ...set(name, 'courier', 30, area.x, mid(name, 'courier', 30), inks.ink).nodes,
      ...(about ? set(about, 'courier', MIN_TEXT, area.x + 410, mid(about, 'courier', MIN_TEXT), inks.ink).nodes : []),
      ...(share ? [moving(share, 'step', -i / list.length)] : []),
      box(area.x, y + line - 4, area.width, 2, { backgroundColor: inks.rule }),
    ];
  });
}

/** One typed label beside a chart, fitted cleanly to `width`. */
export function label(value: string, width: number, max: number, x: number, middle: number, color: string, align?: TextOptions['align']): Node[] {
  const size = Math.max(MIN_TEXT, fitType(value, 'courier', width, max));
  const line = cutType(value, 'courier', size, width);
  return set(line, 'courier', size, x, middle - inkHeight(line, 'courier', size) / 2, color, align).nodes;
}

export type Sheet = {
  title: string;
  at?: 'above' | 'below';
  big: { value: string; count?: boolean; max?: number; handLabel?: boolean } | null;
  label?: string;
  said: string;
  note: string;
  /** What one mark stands for, shown on both story and square. */
  key?: string | null;
  stamp?: { top: string; sub?: string; turn?: number };
  roundBadge?: { top: string; big: string };
  list?: { height: number; draw: (area: Area) => Node[] };
  art: (area: Area) => Node[];
};

/**
 * The layout most Mixed cards share: typed top bar, handwritten title, stamped number, italic voice caption,
 * and artwork filling whatever space sits between them.
 */
export function panel(card: Card, { format, kit, progress }: MixedInput, p: Sheet): Scene {
  const { inks } = kit;
  const story = format === 'story';
  const chrome = sleeveChrome(card, format, kit, p.note);
  const badgeD = story ? 220 : 170;
  const stampW = story ? 310 : 250;
  const titleRoom = p.roundBadge ? WIDTH - badgeD - 16 : p.stamp ? WIDTH - stampW - 16 : WIDTH;
  const title = handLine(p.title, story ? 112 : 74, PAD - 4, chrome.headBottom + (story ? 14 : 6), titleRoom, inks.pen, { tilt: -2.5, anim: 'slide' });

  const badge = p.roundBadge
    ? roundStamp(p.roundBadge.top, p.roundBadge.big, badgeD, 1080 - PAD - badgeD + 8, chrome.headBottom + (story ? 10 : 4), kit, 10, progress)
    : p.stamp
      ? rubberStamp(p.stamp.top, p.stamp.sub ?? null, 1080 - PAD - stampW, chrome.headBottom + (story ? 14 : 6), kit, { turn: p.stamp.turn ?? -9, topSize: story ? 38 : 30, maxW: stampW, progress })
      : null;

  const gap = story ? 38 : 16;
  const nodes: Node[] = [];
  const capSize = story ? 52 : 34;
  const caption = (y: number) => paragraph(p.said, 'voice', capSize, PAD, y, WIDTH, story ? 3 : 2, { color: inks.ink, leading: 1.15 });
  let bottom = chrome.footTop - (story ? 28 : 14) - caption(0).bottom;
  nodes.push(...caption(bottom).nodes);

  if (p.list && p.list.height > 0) {
    bottom -= p.list.height + (story ? 32 : 16);
    nodes.push(...p.list.draw({ x: PAD, y: bottom, width: WIDTH, height: p.list.height }));
  }

  let top = Math.max(title.bottom, badge?.bottom ?? 0) + (story ? 26 : 12);
  bottom -= gap;

  if (p.big) {
    const words = p.label ?? '';
    const maxBig = Math.min(p.big.max ?? 340, story ? 340 : 165);
    const bigWidth = p.at === 'above' && badge ? WIDTH - (p.roundBadge ? badgeD : stampW) - 18 : WIDTH;
    const at = (y: number) => stampedBig(p.big!.value, maxBig, PAD - 4, y, bigWidth, kit, { count: p.big!.count, progress });
    let labelNodes: (y: number) => { nodes: Node[]; bottom: number } = (y) => ({ nodes: [], bottom: y });
    let underH = 0;
    if (words) {
      if (p.big.handLabel) {
        const sample = handLine(words, story ? 64 : 42, PAD, 0, WIDTH, inks.pen, { tilt: -2 });
        underH = sample.bottom + (story ? 16 : 8);
        labelNodes = (y) => handLine(words, story ? 64 : 42, PAD, y, WIDTH, inks.pen, { tilt: -2 });
      } else {
        const up = words.toUpperCase();
        let s = story ? 50 : 34;
        while (s > MIN_TEXT && wrapType(up, 'wide', s, WIDTH, 1).some((l) => l.endsWith('…'))) s--;
        const shown = cutType(up, 'wide', s, WIDTH);
        underH = inkHeight(shown, 'wide', s) + (story ? 24 : 12);
        labelNodes = (y) => set(shown, 'wide', s, PAD, y, inks.ink);
      }
    }
    const bigH = at(0).bottom;
    const y = p.at === 'above' ? top : bottom - underH - bigH;
    const big = at(y);
    nodes.push(...big.nodes, ...(words ? labelNodes(big.bottom + (story ? 20 : 10)).nodes : []));
    if (p.at === 'above') top = big.bottom + underH + gap;
    else bottom = y - gap;
  }

  if (p.key) {
    const key = (y: number) => paragraph(p.key!, 'courier', MIN_TEXT, PAD, y, WIDTH, 2, { color: inks.ink, leading: 1.25 });
    bottom -= key(0).bottom;
    nodes.push(...key(bottom).nodes);
    bottom -= story ? 22 : 12;
  }

  return {
    ground: inks.sleeve,
    nodes: [...p.art({ x: PAD, y: top, width: WIDTH, height: Math.max(40, bottom - top) }), ...chrome.nodes, ...title.nodes, ...nodes, ...(badge?.nodes ?? [])],
  };
}
