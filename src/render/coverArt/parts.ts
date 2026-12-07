import { countAt } from '../countUp.js';
import type { Anim, Loop, Node } from '../nodes.js';
import type { RapKit } from './kit.js';
import { cutType, FAMILY, inkSpan, textWidth, wrapType, type FontRole } from './type.js';

/**
 * The pieces Cover Art scenes are built from. Everything is placed on a fixed artboard by its ink, not
 * its line box: `y` is where the tallest letter starts and `bottom` is where the lowest comma ends, so
 * a scene that puts one piece under another's `bottom` cannot overlap it.
 */
export type Placed = { nodes: Node[]; x: number; y: number; width: number; bottom: number };

/** The smallest text any card may use, in artboard px. */
export const MIN_TEXT = 24;

const px = (n: number) => Math.round(n * 100) / 100;
export const box = (x: number, y: number, width: number, height: number, style: Record<string, unknown> = {}, children?: Node[]): Node => ({
  type: 'div',
  props: { style: { display: 'flex', position: 'absolute', left: px(x), top: px(y), width: px(width), height: px(height), ...style }, children: children ?? [] },
});
export const withAnim = (node: Node, anim: Anim): Node => ({ ...node, props: { ...node.props, anim } });
/** A piece that keeps moving. `phase` is how far round its cycle it starts, so neighbours can take turns. */
export const withLoop = (node: Node, loop: Loop, phase = 0): Node => ({ ...node, props: { ...node.props, loop, ...(phase ? { phase: Math.round((((phase % 1) + 1) % 1) * 1000) / 1000 } : {}) } });

export type TextOptions = { color: string; align?: 'left' | 'center' | 'right'; tracking?: number; anim?: Anim };

/** One line of text with its tallest ink at `y`. `x` is the left edge, the centre or the right edge. */
export function text(value: string, role: FontRole, size: number, x: number, y: number, o: TextOptions): Placed {
  const tracking = o.tracking ?? 0;
  const ink = inkSpan(value, role, size);
  const width = textWidth(value, role, size, tracking);
  const left = o.align === 'center' ? x - width / 2 : o.align === 'right' ? x - width : x;
  const node: Node = {
    type: 'div',
    props: {
      style: {
        display: 'flex', position: 'absolute', left: px(left), top: px(y - ink.top), height: size,
        fontFamily: FAMILY[role], fontWeight: 400, fontSize: size, lineHeight: 1, letterSpacing: tracking, whiteSpace: 'pre', color: o.color,
      },
      ...(o.anim ? { anim: o.anim } : {}),
      children: value,
    },
  };
  return { nodes: [node], x: left, y, width, bottom: y + ink.bottom - ink.top };
}

/** Wrapped text, one node per line so every output breaks in the same place. */
export function paragraph(value: string, role: FontRole, size: number, x: number, y: number, width: number, maxLines: number, o: TextOptions & { leading?: number }): Placed {
  const lines = wrapType(value, role, size, width, maxLines, o.tracking);
  if (!lines.length) return { nodes: [], x, y, width: 0, bottom: y };
  const step = size * (o.leading ?? 1.22);
  const first = inkSpan(lines[0]!, role, size).top;
  const placed = lines.map((l, i) => text(l, role, size, x, y - first + i * step + inkSpan(l, role, size).top, o));
  return { nodes: placed.flatMap((p) => p.nodes), x, y, width: Math.max(...placed.map((p) => p.width)), bottom: Math.max(...placed.map((p) => p.bottom)) };
}

const shifted = (node: Node, dx: number, dy: number, style: Record<string, unknown>): Node => {
  const s = node.props.style!;
  return { ...node, props: { ...node.props, hidden: true, style: { ...s, left: px((s.left as number) + dx), top: px((s.top as number) + dy), ...style } } };
};

/**
 * The headline in two inks, the second printed out of register behind the first. `count` counts a
 * number up with `progress`; the size and place are always the finished number's.
 */
export function offsetText(value: string, size: number, x: number, y: number, o: { color: string; under: string; count?: boolean; progress?: number; role?: FontRole; align?: TextOptions['align'] }): Placed {
  const t = text(value, o.role ?? 'mega', size, x, y, { color: o.color, align: o.align });
  const shown = o.count && (o.progress ?? 1) < 1 ? countAt(value, o.progress!) : value;
  const dx = Math.max(5, Math.round(size * 0.028));
  const dy = Math.max(4, Math.round(size * 0.022));
  // The second ink arrives out of register and snaps into place.
  const late = 1 + 3 * (1 - Math.min(1, Math.max(0, o.progress ?? 1)));
  const front: Node = { ...t.nodes[0]!, props: { ...t.nodes[0]!.props, children: shown, ...(o.count ? { count: true, shadow: `${dx}px ${dy}px 0 ${o.under}` } : {}) } };
  return { ...t, nodes: [shifted(front, dx * late, dy * late, { color: o.under }), front], width: t.width + dx, bottom: t.bottom + dy };
}

/** How far a graffiti title leans and how deep its block shadow is, as shares of its size. */
const DEPTH = 0.14;
export const TITLE_LEAN = 4;

/**
 * A graffiti title: outline and block shadow are stacked copies, because the image engine has neither
 * paint-order nor many-layer text shadows. Only the top copy is real text on the page.
 * Returns the upright box that holds the leaning title.
 */
export function graffiti(value: string, size: number, x: number, y: number, o: { fill: string; block: string; outline: string; lean?: number }): Placed {
  const lean = o.lean ?? TITLE_LEAN;
  const ink = inkSpan(value, 'title', size);
  const line = Math.max(3, Math.round(size * 0.035));
  const depth = Math.round(size * DEPTH);
  const w = textWidth(value, 'title', size) + line * 2 + depth;
  const h = ink.bottom - ink.top + line * 2 + depth;
  const sin = Math.sin((lean * Math.PI) / 180);
  const cos = Math.cos((lean * Math.PI) / 180);
  const outerW = w * cos + h * sin;
  const outerH = h * cos + w * sin;
  const base = text(value, 'title', size, line, line, { color: o.fill }).nodes[0]!;
  const stroke = (color: string) => ({ color, WebkitTextStroke: `${line * 2}px ${color}` });
  const steps = Math.max(4, Math.ceil(depth / 2.5));
  const block = Array.from({ length: steps }, (_, i) => {
    const d = depth * (1 - i / steps);
    return shifted(base, d, d, stroke(d > depth * 0.8 ? o.outline : o.block));
  });
  const inner = box((outerW - w) / 2, (outerH - h) / 2, w, h, { transform: `rotate(${-lean}deg)` }, [...block, shifted(base, 0, 0, stroke(o.outline)), base]);
  return { nodes: [withAnim(box(x, y, outerW, outerH, {}, [inner]), 'rise')], x, y, width: outerW, bottom: y + outerH };
}

/** The size at which a leaning title fits `width`, up to `max`. */
export function fitGraffiti(value: string, width: number, max: number): number {
  const at = (size: number) => graffiti(value, size, 0, 0, { fill: '#000', block: '#000', outline: '#000' }).width;
  return Math.max(1, Math.min(max, Math.floor((max * width) / at(max))));
}

/** An SVG drawing as an image node (decoration: hidden from screen readers). */
export function art(svg: string, x: number, y: number, width: number, height: number, style: Record<string, unknown> = {}): Node {
  return {
    type: 'img',
    props: {
      src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, width, height,
      style: { position: 'absolute', left: px(x), top: px(y), width: px(width), height: px(height), ...style },
    },
  };
}
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** A loudspeaker cone of diameter `d`; `lit` rings it in the given ink. */
export function cone(d: number, x: number, y: number, kit: RapKit, lit?: string): Node {
  const i = kit.inks;
  const ring = (r: number, fill: string) => `<circle cx="100" cy="100" r="${r}" fill="${fill}"/>`;
  const body = ring(100, i.black) + ring(94, lit ?? i.rim) + ring(84, i.black) + ring(74, i.cone) + ring(56, i.well) + ring(34, i.black) + ring(26, i.rim) + ring(20, i.cone);
  return withLoop(art(svg(200, 200, body), x - d / 2, y - d / 2, d, d), 'thump');
}

/** A starburst sticker with centred lines of text; text is sized to stay inside the burst. */
export function sticker(lines: { text: string; role: 'mono' | 'wide' | 'mega'; max: number }[], d: number, x: number, y: number, o: { fill: string; color: string; turn: number; progress?: number }): Placed {
  const p = Math.max(0, Math.min(1, ((o.progress ?? 1) - 0.55) / 0.45));
  if (p <= 0) return { nodes: [], x, y, width: d, bottom: y + d };
  const points = Array.from({ length: 44 }, (_, k) => {
    const r = k % 2 ? 86 : 100;
    const a = (Math.PI * k) / 22;
    return `${px(100 + r * Math.sin(a))},${px(100 - r * Math.cos(a))}`;
  }).join(' ');
  const room = d * 0.74;
  const sized = lines.map((l) => {
    const size = Math.max(MIN_TEXT, Math.min(l.max, Math.floor((room / Math.max(1, textWidth(l.text, l.role, 1000))) * 1000)));
    const value = cutType(l.text, l.role, size, room);
    const ink = inkSpan(value, l.role, size);
    return { ...l, value, size, height: ink.bottom - ink.top };
  });
  const gap = d * 0.045;
  let top = (d - sized.reduce((s, l) => s + l.height, 0) - gap * (sized.length - 1)) / 2;
  const words = sized.flatMap((l) => {
    const t = text(l.value, l.role, l.size, d / 2, top, { color: o.color, align: 'center' });
    top += l.height + gap;
    return t.nodes;
  });
  const scale = p >= 1 ? '' : ` scale(${px(1.6 - 0.6 * p)})`;
  const turned = box(0, 0, d, d, { transform: `rotate(${o.turn}deg)${scale}`, ...(p < 1 ? { opacity: px(p) } : {}) }, [art(svg(200, 200, `<polygon points="${points}" fill="${o.fill}"/>`), 0, 0, d, d), ...words]);
  return { nodes: [withLoop(withAnim(box(x, y, d, d, {}, [turned]), 'slap'), 'sway')], x, y, width: d, bottom: y + d };
}

/** A barcode drawn from the card's fingerprint, so it differs from card to card. Decoration only. */
export function barcode(hash: string, x: number, y: number, width: number, height: number, color: string): Node {
  let at = 0;
  let bars = '';
  for (let i = 0; at < 200; i++) {
    const n = parseInt(hash[i % hash.length] ?? '7', 16) || 0;
    const w = 1.5 + (n % 4) * 1.5;
    bars += `<rect x="${at}" y="0" width="${Math.min(w, 200 - at)}" height="60" fill="${color}"/>`;
    at += w + 2 + ((n >> 2) + i) % 3;
  }
  return art(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60" viewBox="0 0 200 60" preserveAspectRatio="none">${bars}</svg>`, x, y, width, height);
}

/** A soft round light behind the artwork. */
export function glow(cx: number, cy: number, rx: number, ry: number, color: string, strength: number): Node {
  const body = `<defs><radialGradient id="g"><stop offset="0" stop-color="${color}" stop-opacity="${strength}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><rect width="200" height="200" fill="url(#g)"/>`;
  return art(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200" preserveAspectRatio="none">${body}</svg>`, cx - rx, cy - ry, rx * 2, ry * 2);
}

/** A car rim, spokes turned by `progress`. Decoration only. */
export function rim(d: number, x: number, y: number, kit: RapKit): Node[] {
  const i = kit.inks;
  const bolts = Array.from({ length: 12 }, (_, k) => {
    const a = (k * Math.PI) / 6;
    return `<circle cx="${px(330 + 290 * Math.cos(a))}" cy="${px(330 + 290 * Math.sin(a))}" r="13" fill="${i.paper}"/>`;
  }).join('');
  const spokes = [0, 60, 120].map((a) => `<rect x="110" y="319" width="440" height="22" rx="11" fill="${i.paper}" transform="rotate(${a} 330 330)"/>`).join('');
  const back = `<circle cx="330" cy="330" r="330" fill="${i.casing}"/><circle cx="330" cy="330" r="312" fill="${i.black}" stroke="${i.paper}" stroke-width="6"/>${bolts}`;
  return [
    art(svg(660, 660, back), x, y, d, d),
    withLoop(withAnim(art(svg(660, 660, `${spokes}<circle cx="330" cy="330" r="70" fill="${i.yellow}" stroke="${i.paper}" stroke-width="12"/>`), x, y, d, d), 'spin'), 'roll'),
  ];
}

/** A sector of a ring, from 12 o'clock clockwise, as an SVG path. `share` is of the full turn. */
export function ringArc(c: number, r: number, width: number, share: number, color: string): string {
  if (share <= 0) return '';
  if (share >= 0.9999) return `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
  const a = share * 2 * Math.PI;
  return `<path d="M${c} ${c - r}A${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${px(c + r * Math.sin(a))} ${px(c - r * Math.cos(a))}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
}

/** A record's label of radius `r` on a 1000-wide disc, with two printed lines so you can see it turn. */
export function spinningLabel(r: number, ink: string, kit: RapKit, at: { x: number; y: number; d: number }, plain = false): Node {
  const i = kit.inks;
  const c = r + 2;
  const print = plain ? '' : `<g fill="${i.black}"><rect x="${px(c - r * 0.45)}" y="${px(c - r * 0.62)}" width="${px(r * 0.9)}" height="${px(r * 0.1)}"/><rect x="${px(c - r * 0.28)}" y="${px(c - r * 0.44)}" width="${px(r * 0.56)}" height="${px(r * 0.06)}"/></g>`;
  const k = at.d / 1000;
  const label = withAnim(art(svg(c * 2, c * 2, `<circle cx="${c}" cy="${c}" r="${r}" fill="${ink}"/>${print}<circle cx="${c}" cy="${c}" r="13" fill="${i.paper}"/>`), at.x + (500 - c) * k, at.y + (500 - c) * k, c * 2 * k, c * 2 * k), 'spin');
  return plain ? label : withLoop(label, 'spin');
}

/** A record: grooves, two glints of light, a label and the spindle hole. `rings` is drawn over the grooves, on a 1000-wide disc. */
export function vinyl(d: number, x: number, y: number, kit: RapKit, o: { label: string; labelSize?: number; rings?: string; plain?: boolean }): Node[] {
  const i = kit.inks;
  const r = o.labelSize ?? 190;
  let grooves = '';
  for (let g = 492; g > r + 8; g -= 9) grooves += `<circle cx="500" cy="500" r="${g}"/>`;
  let light = '';
  for (const [from, strength] of [[-62, 0.2], [118, 0.15]] as const) {
    for (let k = 0; k < 32; k += 2) {
      const [a, b] = [from + k, from + k + 2.2].map((v) => (v * Math.PI) / 180) as [number, number];
      light += `<path d="M500 500L${px(500 + 500 * Math.cos(a))} ${px(500 + 500 * Math.sin(a))}A500 500 0 0 1 ${px(500 + 500 * Math.cos(b))} ${px(500 + 500 * Math.sin(b))}Z" fill="${i.paper}" fill-opacity="${px(strength * (1 - Math.abs(k - 16) / 16))}"/>`;
    }
  }
  const disc = `<circle cx="500" cy="500" r="500" fill="${i.black}"/><g fill="none" stroke="${i.cone}" stroke-width="2">${grooves}</g>${o.rings ?? ''}${light}`;
  return [art(svg(1000, 1000, disc), x, y, d, d), spinningLabel(r, o.label, kit, { x, y, d }, o.plain)];
}

/** Free-form SVG artwork filling an area; the drawing uses the area's own pixels from its top left. */
export const drawing = (area: { x: number; y: number; width: number; height: number }, body: string) => art(svg(Math.round(area.width), Math.round(area.height), body.replace(/\d+\.\d{4,}/g, (v) => String(Number(Number(v).toFixed(3))))), area.x, area.y, Math.round(area.width), Math.round(area.height));
