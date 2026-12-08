import { readFileSync } from 'node:fs';

/**
 * Type for the Cover Art look. Text is measured from the bundled fonts' own letter widths and ink
 * heights (assets/cover-art-metrics.json, built by scripts/coverArtFonts.py), so sizes and line breaks
 * are worked out here once and come out the same in the PNGs, the video and the page.
 */
export type FontRole = 'mega' | 'wide' | 'title' | 'voice' | 'mono' | 'didone' | 'didoneText' | 'script' | 'slab' | 'lower' | 'poster' | 'marker' | 'typed' | 'capitals' | 'figures' | 'garamond' | 'wideset' | 'grotesk' | 'blackletter' | 'hand' | 'courier';

/** The family name each role is registered under, for satori and for the page's @font-face. */
export const FAMILY: Record<FontRole, string> = {
  mega: 'MT Mega', wide: 'MT Wide', title: 'MT Title', voice: 'MT Voice', mono: 'MT Mono', didone: 'MT Didone', didoneText: 'MT Didone Text', script: 'MT Script', slab: 'MT Slab', lower: 'MT Lower', poster: 'MT Poster', marker: 'MT Marker', typed: 'MT Typed', capitals: 'MT Capitals', figures: 'MT Figures', garamond: 'MT Garamond', wideset: 'MT Wideset', grotesk: 'MT Grotesk', blackletter: 'MT Blackletter', hand: 'MT Hand', courier: 'MT Courier',
};

export const FONT_FILE: Record<FontRole, string> = {
  mega: 'Archivo-CondensedBlack.woff', wide: 'Archivo-ExpandedExtraBold.woff', title: 'SedgwickAveDisplay-Regular.woff',
  voice: 'InstrumentSerif-Italic.woff', mono: 'JetBrainsMono-Bold.woff', didone: 'BodoniModa-Italic.woff', didoneText: 'BodoniModa-TextItalic.woff', script: 'Yellowtail-Regular.woff', slab: 'MergetapeSlab-Regular.woff', lower: 'Syne-ExtraBold.woff',
  poster: 'ArchivoBlack-Regular.woff', marker: 'PermanentMarker-Regular.woff', typed: 'SpecialElite-Regular.woff',
  capitals: 'Cinzel-Bold.woff', figures: 'MergetapeFigures-ExtraBold.woff', garamond: 'CormorantGaramond-BoldItalic.woff',
  wideset: 'Unbounded-Black.woff', grotesk: 'SpaceGrotesk-Bold.woff', blackletter: 'MergetapeBlackletter-Regular.woff', hand: 'Caveat-Bold.woff', courier: 'CourierPrime-Bold.woff',
};

/** Thousandths of the font size: [advance, lowest ink, highest ink], measured from the baseline. */
type Metrics = { ascent: number; descent: number; glyphs: Record<string, [number, number, number]> };

// assets/ sits three levels up from both src/render/coverArt and dist/render/coverArt.
export const assetUrl = (file: string) => new URL(`../../../assets/${file}`, import.meta.url);
let metrics: Record<FontRole | 'fallback', Metrics> | null = null;
const metricsFor = (role: FontRole | 'fallback'): Metrics => {
  metrics ??= JSON.parse(readFileSync(assetUrl('cover-art-metrics.json'), 'utf8')) as Record<FontRole | 'fallback', Metrics>;
  return metrics[role];
};

/** A letter the font lacks is drawn in Inter; one Inter lacks too is allowed a full square. */
const UNKNOWN_GLYPH: [number, number, number] = [1000, -250, 950];
const glyphsOf = (text: string, role: FontRole) => [...text].map((ch) => metricsFor(role).glyphs[ch] ?? metricsFor('fallback').glyphs[ch] ?? UNKNOWN_GLYPH);

export function textWidth(text: string, role: FontRole, size: number, tracking = 0): number {
  return glyphsOf(text, role).reduce((w, g) => w + (g[0] * size) / 1000 + tracking, 0);
}

/** Where the ink of one line sits inside its line box (line height 1), from the top of the box. */
export function inkSpan(text: string, role: FontRole, size: number): { top: number; bottom: number } {
  const m = metricsFor(role);
  const baseline = ((1000 - m.ascent - m.descent) / 2 + m.ascent) * (size / 1000);
  const inked = glyphsOf(text.replace(/\s/g, ''), role);
  if (!inked.length) return { top: 0, bottom: size };
  return {
    top: baseline - (Math.max(...inked.map((g) => g[2])) * size) / 1000,
    bottom: baseline - (Math.min(...inked.map((g) => g[1])) * size) / 1000,
  };
}

/** The largest whole size up to `max` at which the text fits `width` on one line. */
export function fitType(text: string, role: FontRole, width: number, max: number, tracking = 0): number {
  const unit = textWidth(text, role, 1000) / 1000;
  const room = width - tracking * [...text].length;
  return Math.max(1, Math.min(max, unit > 0 ? Math.floor(room / unit) : max));
}

/** Cuts one line to `width`, ending in an ellipsis. */
export function cutType(text: string, role: FontRole, size: number, width: number, tracking = 0): string {
  if (textWidth(text, role, size, tracking) <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && textWidth(`${chars.join('').trimEnd()}…`, role, size, tracking) > width) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Breaks text between words into at most `maxLines` lines; what doesn't fit ends in an ellipsis. */
export function wrapType(text: string, role: FontRole, size: number, width: number, maxLines: number, tracking = 0): string[] {
  const lines: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  while (words.length) {
    if (lines.length === maxLines - 1) {
      lines.push(cutType(words.join(' '), role, size, width, tracking));
      break;
    }
    let line = words.shift()!;
    while (words.length && textWidth(`${line} ${words[0]}`, role, size, tracking) <= width) line += ` ${words.shift()}`;
    lines.push(cutType(line, role, size, width, tracking));
  }
  return lines;
}

/** The height of one line's ink at a size. */
export const inkHeight = (text: string, role: FontRole, size: number) => {
  const ink = inkSpan(text, role, size);
  return ink.bottom - ink.top;
};

/** The space between a stacked name's lines, as a share of its size: ink to ink, so a comma never touches the line below. */
export const STACK_GAP = 0.09;

/** Splits a name into one or two lines, whichever can be set larger in `width` and `height`. */
export function stackName(name: string, role: FontRole, width: number, height: number, max: number): { lines: string[]; size: number; height: number } {
  const words = name.split(/\s+/).filter(Boolean);
  const options = [[words.join(' ')], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])];
  const tall = (lines: string[], size: number) => lines.reduce((h, l) => h + inkHeight(l, role, size), 0) + STACK_GAP * size * (lines.length - 1);
  const sized = options.map((lines) => {
    const size = Math.min(Math.floor((height / tall(lines, 1000)) * 1000), ...lines.map((l) => fitType(l, role, width, max)));
    return { lines, size, height: tall(lines, size) };
  });
  return sized.reduce((best, o) => (o.size > best.size ? o : best));
}
