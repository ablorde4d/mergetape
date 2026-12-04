import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import type { Card, CardLine } from '../cards.js';
import { countAt, countsUp } from './countUp.js';
import { col, el, row, type Child, type Node } from './nodes.js';
import { SIDE_TITLES, THEME, vinylDataUri } from './theme.js';
import { stagger, visualNode } from './visuals.js';

export type PngSize = 'square' | 'story';
const DIMENSIONS: Record<PngSize, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
};

/**
 * Type sizes per format: the story uses the same layout with more air. `solo*` sizes are for cards
 * with nothing under the caption; `visual` is the chart height and `text` its label size.
 */
const SCALE: Record<PngSize, {
  pad: number; label: number; command: number; bigMax: number; soloBigMax: number; caption: number; soloCaption: number;
  line: number; footer: number; gap: number; visual: number; text: number;
}> = {
  square: { pad: 72, label: 24, command: 22, bigMax: 200, soloBigMax: 300, caption: 36, soloCaption: 48, line: 26, footer: 21, gap: 22, visual: 330, text: 22 },
  story: { pad: 88, label: 28, command: 26, bigMax: 280, soloBigMax: 440, caption: 48, soloCaption: 96, line: 40, footer: 24, gap: 44, visual: 700, text: 30 },
};

const SERIF = 'Source Serif 4';
const MONO = 'JetBrains Mono';
/** Arrows and other symbols outside the bundled Latin subsets fall back to Inter. */
const FALLBACK = 'Inter';

type Font = { name: string; data: Buffer; weight: 400 | 600 | 700; style: 'normal' | 'italic' };
let fonts: Promise<Font[]> | null = null;
function loadFonts(): Promise<Font[]> {
  // assets/ sits two levels up from both src/render and dist/render.
  const file = (name: string) => readFile(new URL(`../../assets/${name}`, import.meta.url));
  fonts ??= Promise.all([
    file('SourceSerif4-Regular.woff'), file('SourceSerif4-Italic.woff'), file('SourceSerif4-Semibold.woff'),
    file('JetBrainsMono-Regular.woff'), file('JetBrainsMono-Bold.woff'), file('Inter-Regular.ttf'),
  ]).then(([serif, serifItalic, serifSemi, mono, monoBold, inter]) => [
    { name: SERIF, data: serif, weight: 400, style: 'normal' },
    { name: SERIF, data: serifItalic, weight: 400, style: 'italic' },
    { name: SERIF, data: serifSemi, weight: 600, style: 'normal' },
    { name: MONO, data: mono, weight: 400, style: 'normal' },
    { name: MONO, data: monoBold, weight: 700, style: 'normal' },
    { name: FALLBACK, data: inter, weight: 400, style: 'normal' },
  ]);
  return fonts;
}


/** JetBrains Mono glyphs are 0.6em wide; Source Serif semibold averages about 0.62em with spacing. */
const MONO_EM = 0.6;
const SERIF_EM = 0.62;

/** Largest size (up to `max`, at least `min`) at which `text` fits one line of `width`. */
export function fitSize(text: string, width: number, max: number, em = SERIF_EM, min = 44): number {
  return Math.max(min, Math.min(max, Math.floor(width / (Math.max(text.length, 1) * em))));
}

/** Cuts mono text to the characters that fit `width` at `size`, ending in an ellipsis. */
export function clip(text: string, width: number, size: number): string {
  const max = Math.max(4, Math.floor(width / (size * MONO_EM)));
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** A list line: the accent word in red (feat's scope in green), then the text, then the value at the right. */
function lineNode(l: CardLine, width: number, size: number): Node {
  const accent = l.accent ? `${l.accent} ` : '';
  const valueChars = l.value ? Math.min(l.value.length + 2, Math.floor((width * 0.45) / (size * MONO_EM))) : 0;
  const textWidth = width - valueChars * size * MONO_EM;
  const text = clip(`${accent}${l.text}`, textWidth, size).slice(accent.length);
  const scope = l.accent === 'feat' ? /^\((.*)\)$/.exec(text) : null;
  const left: Child[] = [];
  if (l.accent) left.push(el('span', { color: THEME.accent, marginRight: scope ? 0 : size * MONO_EM }, l.accent));
  if (scope) left.push(el('span', {}, '('), el('span', { color: THEME.scope }, scope[1]!), el('span', {}, ')'));
  else left.push(el('span', {}, text));
  return row({ justifyContent: 'space-between', width, fontFamily: MONO, fontSize: size, lineHeight: 1.45, color: THEME.ink }, [
    row({}, left),
    ...(l.value ? [el('span', { color: THEME.brown }, clip(l.value, valueChars * size * MONO_EM, size))] : []),
  ]);
}

/** The weekly grid as flex rows (satori has no CSS grid): 7 rows of week columns, cells as tall as fit. */
function gridNode(grid: number[][], width: number, height: number): Node {
  const weeks = grid.length;
  const gap = 3;
  const cell = Math.floor((width - gap * (weeks - 1)) / weeks);
  const tall = Math.max(cell, Math.min(cell * 3, Math.floor((height - gap * 6) / 7)));
  return col({ gap }, Array.from({ length: 7 }, (_, d) =>
    row({ gap }, grid.map((w) => el('div', { width: cell, height: tall, backgroundColor: THEME.shades[w[d] ?? 0] }))),
  ));
}

/**
 * A card as PNG, rendered without a browser: object tree → satori (SVG) → resvg (PNG). `progress`
 * (0–1, default 1) draws an MP4 motion frame: the headline counted up, the chart and list partway in,
 * with every size taken from the finished card so nothing jumps.
 */
export async function renderPng(card: Card, size: PngSize, progress = 1): Promise<Buffer> {
  const { width, height } = DIMENSIONS[size];
  const k = SCALE[size];
  const inner = width - k.pad * 2;
  const lines = card.lines ?? [];
  // Nothing under the caption but a few lines: the numbers get the room.
  const solo = !card.visual && !card.grid?.length && lines.length <= 3;
  const bigSize = fitSize(card.big, inner, solo ? k.soloBigMax : k.bigMax);
  const big = progress < 1 && countsUp(card) ? countAt(card.big, progress) : card.big;
  const story = size === 'story';
  const grouped = card.visual?.kind === 'timeline' && !!card.visual.groups;
  const maxLines = card.visual ? (story ? 8 : grouped ? 5 : card.visual.kind === 'timeline' ? 4 : 2) : story ? 12 : card.grid ? 4 : 8;
  const lineSize = lines.length > 6 && !story ? Math.round(k.line * 0.85) : solo ? Math.round(k.line * 1.2) : k.line;
  const vinyl = card.id === 'hero' || card.id === 'back-cover';
  const disc = story ? 900 : 760;
  // The chart stays clear of the vinyl disc in the bottom-right corner.
  const visualWidth = vinyl ? Math.round(inner * 0.6) : inner;
  const shown = lines.slice(0, maxLines);
  // A timeline coloured by group carries its legend and stacked dots: it gets a fixed share instead.
  const visualHeight = grouped
    ? Math.round(k.visual * (story ? 0.6 : 0.75))
    : Math.round(k.visual * (card.visual?.kind === 'timeline' ? 0.45 : 1) - (story ? 0 : Math.max(0, shown.length - 1) * k.line * 1.45));

  // A long footer steps down a little in size (to three quarters at most) before it is cut short.
  const footText = `mergetape · ${card.footer}`;
  const footSize = vinyl
    ? k.footer
    : Math.max(Math.round(k.footer * 0.75), Math.min(k.footer, Math.floor(inner / ((footText.length + 11) * MONO_EM))));
  const head: Child[] = [
    row({ justifyContent: 'space-between', borderBottom: `2px solid ${THEME.rule}`, paddingBottom: 14, fontFamily: MONO, fontSize: k.label, letterSpacing: 3, color: THEME.brown }, [
      el('span', {}, clip(card.label, inner * 0.68, k.label)),
      el('span', {}, card.tag),
    ]),
    el('div', { display: 'flex', fontFamily: MONO, fontSize: k.command, color: THEME.brown, marginTop: 16 }, clip(card.command, inner, k.command)),
  ];
  const body: Child[] = [
    el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: bigSize, lineHeight: 1.02, color: THEME.ink, marginTop: k.gap, letterSpacing: -bigSize * 0.02 }, big),
    el('div', { display: 'flex', fontFamily: SERIF, fontStyle: 'italic', fontSize: solo ? k.soloCaption : k.caption, lineHeight: 1.3, color: THEME.ink, marginTop: k.gap * (solo ? 1 : 0.6), maxWidth: inner, flexWrap: 'wrap' }, card.caption),
  ];
  if (shown.length) {
    body.push(col({ marginTop: k.gap, borderTop: `1px solid ${THEME.rule}`, paddingTop: 12 }, shown.map((l, i) => {
      const t = stagger(progress, i, shown.length);
      const node = lineNode(l, inner, lineSize);
      return t >= 1 ? node : { ...node, props: { ...node.props, style: { ...node.props.style, opacity: Math.round(t * 100) / 100 } } };
    })));
  }
  if (card.grid?.length) {
    body.push(el('div', { display: 'flex', marginTop: k.gap * 1.5 }, [gridNode(card.grid, vinyl ? inner * 0.6 : inner, story ? 420 : 300)]));
  }
  if (card.visual) {
    body.push(el('div', { display: 'flex', width: visualWidth, marginTop: k.gap * 1.6 }, [
      visualNode(card.visual, { width: visualWidth, height: visualHeight, text: k.text }, progress),
    ]));
  }

  const tree = el(
    'div',
    { width, height, display: 'flex', flexDirection: 'column', padding: k.pad, backgroundColor: THEME.paper, color: THEME.ink, position: 'relative', overflow: 'hidden', fontFamily: SERIF },
    [
      ...(vinyl ? [{ type: 'img', props: { src: vinylDataUri(disc), width: disc, height: disc, style: { position: 'absolute', right: -disc * 0.42, bottom: -disc * 0.42 } } } as Node] : []),
      ...head,
      // The body is centred in the space between the header and the pinned footer.
      col({ flexGrow: 1, justifyContent: 'center', paddingBottom: k.footer * 2.4 }, body),
      row(
        // On vinyl cards the footer stops where the disc begins.
        { position: 'absolute', left: k.pad, right: vinyl ? disc * 0.58 + 24 : k.pad, bottom: k.pad * 0.7, justifyContent: 'space-between', borderTop: `2px solid ${THEME.rule}`, paddingTop: 12, fontFamily: MONO, fontSize: footSize, color: THEME.brown },
        [
          // Beside the disc the footer has little room, so it wraps there instead of losing its end.
          vinyl
            ? el('div', { display: 'flex', flexShrink: 1, flexWrap: 'wrap', marginRight: k.footer }, footText)
            : el('span', {}, clip(footText, inner - 11 * footSize * MONO_EM, footSize)),
          el('span', { color: THEME.accent, flexShrink: 0, alignSelf: 'flex-end' }, `#${card.hash}`),
        ],
      ),
    ],
  );

  return toPng(tree, width, height);
}

async function toPng(tree: Node, width: number, height: number): Promise<Buffer> {
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width, height, fonts: await loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}

/**
 * The front cover as a story-size PNG, the MP4's first frame: the page's cover slide (year, your name,
 * your agents from the credits card, the sides), drawn from the same cards and nothing else.
 */
export async function renderCoverPng(cards: Card[], meta: { displayName: string; year: number }): Promise<Buffer> {
  const { width, height } = DIMENSIONS.story;
  const k = SCALE.story;
  const inner = width - k.pad * 2;
  const disc = 900;
  const title = `MERGETAPE '${String(meta.year).slice(-2)}`;
  const feat = cards.find((c) => c.id === 'credits')?.caption ?? 'feat. your agents';
  const sides = [...new Set(cards.map((c) => c.side))].map((sd) => SIDE_TITLES[sd]).join(' · ');
  const mono = (text: string, size: number, color: string = THEME.brown, style: Record<string, unknown> = {}) =>
    el('div', { display: 'flex', fontFamily: MONO, fontSize: size, color, ...style }, clip(text, inner, size));
  const titleSize = fitSize(title, inner, 200);
  const tree = el(
    'div',
    { width, height, display: 'flex', flexDirection: 'column', padding: k.pad, backgroundColor: THEME.paper, color: THEME.ink, position: 'relative', overflow: 'hidden', fontFamily: SERIF },
    [
      { type: 'img', props: { src: vinylDataUri(disc), width: disc, height: disc, style: { position: 'absolute', right: -disc * 0.42, bottom: -disc * 0.42 } } } as Node,
      row({ justifyContent: 'space-between', borderBottom: `2px solid ${THEME.rule}`, paddingBottom: 14, fontFamily: MONO, fontSize: k.label, letterSpacing: 3, color: THEME.brown }, [
        el('span', {}, 'MERGETAPE'),
        el('span', {}, String(meta.year)),
      ]),
      col({ flexGrow: 1, justifyContent: 'center', paddingBottom: k.footer * 6 }, [
        mono(`$ mergetape --year ${meta.year}`, k.command),
        el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: titleSize, lineHeight: 1, letterSpacing: -titleSize * 0.02, marginTop: k.gap }, title),
        el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: fitSize(meta.displayName, inner, 96, SERIF_EM, 40), marginTop: k.gap }, meta.displayName),
        el('div', { display: 'flex', fontFamily: SERIF, fontStyle: 'italic', fontSize: k.caption, lineHeight: 1.3, marginTop: k.gap * 0.6, maxWidth: inner, flexWrap: 'wrap' }, feat),
        mono(sides, k.command, THEME.brown, { marginTop: k.gap }),
      ]),
      row(
        { position: 'absolute', left: k.pad, right: disc * 0.58 + 24, bottom: k.pad * 0.7, justifyContent: 'space-between', borderTop: `2px solid ${THEME.rule}`, paddingTop: 12, fontFamily: MONO, fontSize: k.footer, color: THEME.brown },
        [el('span', {}, 'mergetape'), el('span', { color: THEME.accent }, `${cards.length} ${cards.length === 1 ? 'track' : 'tracks'}`)],
      ),
    ],
  );
  return toPng(tree, width, height);
}
