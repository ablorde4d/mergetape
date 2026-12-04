import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import type { Card } from '../cards.js';
import { CARD_COLORS } from './html.js';

export type PngSize = 'square' | 'story';
const DIMENSIONS: Record<PngSize, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
};
const PADDING = 96;

type Font = { name: string; data: Buffer; weight: 400 | 700; style: 'normal' };
let fonts: Promise<Font[]> | null = null;
function loadFonts(): Promise<Font[]> {
  // assets/ sits two levels up from both src/render and dist/render.
  fonts ??= Promise.all([
    readFile(new URL('../../assets/Inter-Regular.ttf', import.meta.url)),
    readFile(new URL('../../assets/Inter-Bold.ttf', import.meta.url)),
  ]).then(([regular, bold]) => [
    { name: 'Inter', data: regular, weight: 400, style: 'normal' },
    { name: 'Inter', data: bold, weight: 700, style: 'normal' },
  ]);
  return fonts;
}

type Node = { type: string; props: { style?: Record<string, unknown>; children?: (Node | string)[] | Node | string } };
const el = (type: string, style: Record<string, unknown>, children?: Node['props']['children']): Node => ({
  type,
  props: { style, children },
});

/** Largest font size (up to `max`) at which `text` fits on one line of `width`; Inter Bold averages ~0.62em per glyph. */
function fitSize(text: string, width: number, max: number): number {
  return Math.max(48, Math.min(max, Math.floor(width / (Math.max(text.length, 1) * 0.62))));
}

/** A share card as PNG, rendered without a browser: object tree → satori (SVG) → resvg (PNG). */
export async function renderPng(card: Card, size: PngSize): Promise<Buffer> {
  const { width, height } = DIMENSIONS[size];
  const { bg, fg } = CARD_COLORS[card.id];
  const inner = width - PADDING * 2;
  const bigSize = fitSize(card.big, inner, size === 'story' ? 300 : 260);

  const tree = el(
    'div',
    {
      width, height, display: 'flex', flexDirection: 'column', justifyContent: 'center',
      padding: PADDING, backgroundColor: bg, color: fg, fontFamily: 'Inter', position: 'relative',
    },
    [
      el('div', { fontSize: 34, fontWeight: 700, letterSpacing: 5, marginBottom: 28 }, card.eyebrow),
      el('div', { fontSize: bigSize, fontWeight: 700, lineHeight: 1, letterSpacing: -bigSize * 0.04, flexWrap: 'wrap' }, card.big),
      el('div', { fontSize: 52, fontWeight: 700, marginTop: 40, lineHeight: 1.2, maxWidth: inner }, card.caption),
      el('div', { position: 'absolute', left: PADDING, bottom: 72, fontSize: 30, fontWeight: 700, opacity: 0.75 }, 'mergetape'),
    ],
  );

  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width, height, fonts: await loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}
