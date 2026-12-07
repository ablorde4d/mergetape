import type { Node } from '../../nodes.js';
import { drawing, withAnim } from '../parts.js';
import type { Area } from '../frame.js';

/** The R&B set's painting tools. Each returns SVG; nothing here is text. */
export const r1 = (v: number) => Math.round(v * 10) / 10;

export const lin = (id: string, stops: [number, string, number?][], dir = 'x1="0" y1="0" x2="0" y2="1"') =>
  `<linearGradient id="${id}" ${dir}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</linearGradient>`;
export const rad = (id: string, color: string, a: number) => `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
export const across = 'x1="0" y1="0" x2="1" y2="0"';

/** Satin over the whole card: dark, light and middle folds, with two soft shines. */
export const satin = (h: number, a: string, b: string, c: string, shine: string, strength = 0.3) =>
  `<defs>${lin('s', [[0, a], [0.4, b], [0.68, c], [1, a]], 'x1="0.1" y1="0" x2="0.9" y2="1"')}${rad('h', shine, strength)}</defs><rect width="1080" height="${h}" fill="url(#s)"/><ellipse cx="180" cy="${r1(h * 0.3)}" rx="900" ry="${r1(h * 0.17)}" fill="url(#h)" transform="rotate(-24 180 ${r1(h * 0.3)})"/><ellipse cx="940" cy="${r1(h * 0.64)}" rx="760" ry="${r1(h * 0.12)}" fill="url(#h)" transform="rotate(-24 940 ${r1(h * 0.64)})"/>`;

/** A plain night: one colour deepening into another. */
export const dusk = (h: number, ...stops: string[]) => `<defs>${lin('d', stops.map((c, i) => [i / (stops.length - 1), c]))}</defs><rect width="1080" height="${h}" fill="url(#d)"/>`;

export const stars = (count: number, w: number, h: number) =>
  Array.from({ length: count }, (_, i) => `<circle cx="${(i * 397 + i * i * 13) % w}" cy="${(i * 211 + i * i * 29) % Math.round(h)}" r="${1 + (i % 3) * 0.7}" fill="#f7ede4" fill-opacity="${r1(0.2 + (i % 4) * 0.15)}"/>`).join('');

/** A moon lit for `share` of its face (by area), waxing from the right. */
export function moon(x: number, y: number, r: number, share: number, lit: string, dark: string, edge: string): string {
  // The lit part is the right half plus or minus a half-ellipse, so its area is exactly the share.
  const bulge = r1(Math.abs(2 * share - 1) * r);
  const face = share >= 0.999 ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${lit}"/>` : share > 0 ? `<path d="M${x} ${r1(y - r)}A${r} ${r} 0 0 1 ${x} ${r1(y + r)}A${bulge} ${r} 0 0 ${share > 0.5 ? 1 : 0} ${x} ${r1(y - r)}Z" fill="${lit}"/>` : '';
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${dark}" stroke="${edge}" stroke-opacity=".55" stroke-width="2"/>${face}`;
}

export const ROSE = { cream: ['#f3e3cf', '#d9bf9f', '#fff8ec'], red: ['#cf4b44', '#9d2c27', '#f58a78'], deep: ['#c14f49', '#9d2c27', '#ec8a7c'] } as const;
/** A rosebud seen from the side, about 76 wide and 76 tall, centred on x, y. */
export const bud = (x: number, y: number, s: number, [a, b, c]: readonly string[]) =>
  `<g transform="translate(${r1(x)} ${r1(y)}) scale(${s.toFixed(3)})"><path d="M-30 4C-38 -24 -16 -44 0 -40C16 -44 38 -24 30 4C26 26 10 36 0 36C-10 36 -26 26 -30 4Z" fill="${a}"/><path d="M-30 4C-20 -14 -6 -10 2 2C10 16 4 30 0 36C-14 34 -27 24 -30 4Z" fill="${b}"/><path d="M30 4C24 -18 8 -22 -4 -14C8 -10 16 4 10 33C22 28 28 18 30 4Z" fill="${c}"/><path d="M-12 -20C-4 -34 14 -32 14 -20C14 -10 2 -6 -2 -14C2 -12 8 -16 6 -21C2 -27 -8 -26 -12 -20Z" fill="${c}"/></g>`;
export const leaves = (x: number, y: number) => `<path d="M${r1(x)} ${r1(y)}q30 -22 38 4q-18 18 -38 -4Z" fill="#4b7d57"/><path d="M${r1(x)} ${r1(y + 24)}q-30 -22 -38 4q18 18 38 -4Z" fill="#3c6847"/>`;

/** One loose petal, about 62 by 60, turned by `turn` degrees. */
export const petal = (x: number, y: number, s: number, turn: number, light: string, shade: string) =>
  `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(turn)}) scale(${s.toFixed(3)})"><path d="M0 30C-18 24 -34 2 -30 -14C-26 -28 -8 -33 6 -29C24 -27 35 -13 30 2C26 16 14 26 0 30Z" fill="${light}"/><path d="M0 30C-10 18 -10 0 2 -8C12 -14 24 -10 30 2C26 16 14 26 0 30Z" fill="${shade}"/></g>`;

/** A heart 100 wide and 92 tall, centred on x, y. */
export const heart = (x: number, y: number, s: number, fill: string, more = '') =>
  `<path transform="translate(${r1(x)} ${r1(y)}) scale(${s.toFixed(3)})" d="M0 46C-22 26 -50 8 -50 -18C-50 -36 -37 -46 -24 -46C-13 -46 -4 -40 0 -30C4 -40 13 -46 24 -46C37 -46 50 -36 50 -18C50 8 22 26 0 46Z" fill="${fill}" ${more}/>`;

/**
 * Marks that come on in turn, like windows at dusk: shared between a few layers that fade in one after another.
 * `mix` scatters them between the layers; without it the first layer is the first marks.
 */
export function comeOn(area: Area, marks: string[], o: { mix?: boolean; layers?: number; defs?: string } = {}): Node[] {
  const layers = Math.min(o.layers ?? 3, marks.length);
  return Array.from({ length: layers }, (_, k) => {
    const mine = marks.filter((_, i) => (o.mix ? (i * 7 + (i >> 2)) % layers : Math.floor((i * layers) / marks.length)) === k).join('');
    return withAnim(drawing(area, `${o.defs ? `<defs>${o.defs}</defs>` : ''}${mine}`), 'fade');
  });
}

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
