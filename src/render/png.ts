import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import type { Card, CardLine, HypeBadge, Side } from '../cards.js';
import type { Genre } from '../genres.js';
import { countAt, countsUp } from './countUp.js';
import { asSleeve, kitFor, type Kit } from './coverArt/kit.js';
import { artboard, coverScene, dividerScene, sceneFor, type Scene } from './coverArt/scenes.js';
import { assetUrl, FAMILY, FONT_FILE } from './coverArt/type.js';
import { col, el, row, type Child, type Node } from './nodes.js';
import { backdropDataUri, badgeColors, emblemDataUri, emblemPlacement, flipTheme, SIDE_TITLES, themeFor, type Theme } from './theme.js';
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

/** A list line: the accent word in the theme's accent (feat's scope in scope), then text, then value. */
function lineNode(l: CardLine, width: number, size: number, t: Theme): Node {
  const accent = l.accent ? `${l.accent} ` : '';
  const valueChars = l.value ? Math.min(l.value.length + 2, Math.floor((width * 0.45) / (size * MONO_EM))) : 0;
  const textWidth = width - valueChars * size * MONO_EM;
  const text = clip(`${accent}${l.text}`, textWidth, size).slice(accent.length);
  const scope = l.accent === 'feat' ? /^\((.*)\)$/.exec(text) : null;
  const left: Child[] = [];
  if (l.accent) left.push(el('span', { color: t.accent, marginRight: scope ? 0 : size * MONO_EM }, l.accent));
  if (scope) left.push(el('span', {}, '('), el('span', { color: t.scope }, scope[1]!), el('span', {}, ')'));
  else left.push(el('span', {}, text));
  return row({ justifyContent: 'space-between', width, fontFamily: MONO, fontSize: size, lineHeight: 1.45, color: t.ink }, [
    row({}, left),
    ...(l.value ? [el('span', { color: t.brown }, clip(l.value, valueChars * size * MONO_EM, size))] : []),
  ]);
}

/** The weekly grid as flex rows (satori has no CSS grid): 7 rows of week columns, cells as tall as fit. */
function gridNode(grid: number[][], width: number, height: number, progress: number, t: Theme): Node {
  const weeks = grid.length;
  const gap = 3;
  const cell = Math.floor((width - gap * (weeks - 1)) / weeks);
  const tall = Math.max(cell, Math.min(cell * 3, Math.floor((height - gap * 6) / 7)));
  return col({ gap }, Array.from({ length: 7 }, (_, d) =>
    row({ gap }, grid.map((w, wi) => {
      const p = stagger(progress, wi, weeks, 0.7);
      return el('div', {
        width: cell, height: tall, backgroundColor: t.shades[w[d] ?? 0],
        ...(p < 1 ? { opacity: Math.round(p * 100) / 100 } : {}),
      });
    })),
  ));
}

/** RIAA-style tilted hype sticker, slamming in late during MP4 motion frames. */
function badgeNode(badge: HypeBadge, top: number, right: number, baseSize: number, progress: number, t: Theme): Node | null {
  const p = progress >= 1 ? 1 : Math.max(0, Math.min(1, (progress - 0.55) / 0.45));
  if (p <= 0) return null;
  const s = badgeColors(t);
  const scale = p >= 1 ? 1 : +(1.6 - 0.6 * p).toFixed(3);
  return el('div', {
    display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'absolute',
    top, right,
    backgroundColor: s.bg, color: s.fg,
    border: `4px solid ${s.border}`,
    borderRadius: 12,
    paddingTop: Math.round(baseSize * 0.55), paddingBottom: Math.round(baseSize * 0.55),
    paddingLeft: Math.round(baseSize * 0.9), paddingRight: Math.round(baseSize * 0.9),
    boxShadow: `6px 6px 0 ${s.shadow}`,
    transform: p >= 1 ? 'rotate(7deg)' : `rotate(7deg) scale(${scale})`,
    ...(p < 1 ? { opacity: Math.round(p * 100) / 100 } : {}),
  }, [
    el('div', { display: 'flex', fontFamily: MONO, fontWeight: 700, fontSize: Math.round(baseSize * 0.68), letterSpacing: 2.5 }, badge.top),
    el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: Math.round(baseSize * 1.45), lineHeight: 1.05, marginTop: 2 }, badge.big),
    el('div', { display: 'flex', fontFamily: MONO, fontSize: Math.round(baseSize * 0.62), marginTop: 3, opacity: 0.88 }, badge.sub),
  ]);
}

/**
 * A card as PNG, rendered without a browser: object tree → satori (SVG) → resvg (PNG). `progress`
 * (0–1, default 1) draws an MP4 motion frame: the headline counted up, the chart and list partway in,
 * with every size taken from the finished card so nothing jumps.
 */
export async function renderPng(card: Card, size: PngSize, progress = 1, genre: Genre = 'mixed'): Promise<Buffer> {
  const kit = kitFor(genre);
  if (kit) return drawScene(sceneFor(card, { format: size, kit, progress }), kit, size, progress);
  const sleeve = asSleeve(genre);
  const baseTheme = themeFor(genre);
  const t = card.flip ? flipTheme(baseTheme) : baseTheme;
  const { width, height } = DIMENSIONS[size];
  const k = SCALE[size];
  const inner = width - k.pad * 2;
  const lines = card.lines ?? [];
  const isPoster = card.visual?.kind === 'poster';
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
  const emblem = vinyl ? emblemPlacement(sleeve, story) : null;
  const backdrop = card.flip ? null : backdropDataUri(sleeve, width, height);
  // The chart stays clear of the corner emblem in the bottom-right corner.
  const visualWidth = vinyl ? Math.round(inner * 0.6) : inner;
  const shown = lines.slice(0, maxLines);
  // A timeline coloured by group carries its legend and stacked dots; a poster fills the whole body.
  const visualHeight = isPoster
    ? height - k.pad * 2 - k.label * 2 - k.footer * 3.6
    : grouped
      ? Math.round(k.visual * (story ? 0.6 : 0.75))
      : Math.round(k.visual * (card.visual?.kind === 'timeline' ? 0.45 : 1) - (story ? 0 : Math.max(0, shown.length - 1) * k.line * 1.45));

  // A long footer steps down a little in size (to three quarters at most) before it is cut short.
  const footText = `mergetape · ${card.footer}`;
  const footSize = vinyl
    ? k.footer
    : Math.max(Math.round(k.footer * 0.75), Math.min(k.footer, Math.floor(inner / ((footText.length + 11) * MONO_EM))));
  const head: Child[] = [
    row({ justifyContent: 'space-between', borderBottom: `2px solid ${t.rule}`, paddingBottom: 14, fontFamily: MONO, fontSize: k.label, letterSpacing: 3, color: t.brown }, [
      el('span', {}, clip(card.label, inner * 0.68, k.label)),
      el('span', {}, card.tag),
    ]),
    ...(isPoster ? [] : [el('div', { display: 'flex', fontFamily: MONO, fontSize: k.command, color: t.brown, marginTop: 16 }, clip(card.command, inner, k.command))]),
  ];
  const body: Child[] = isPoster && card.visual
    ? [el('div', { display: 'flex', width: inner, marginTop: k.gap }, [visualNode(card.visual, { width: inner, height: visualHeight, text: k.text }, progress, t)])]
    : [
        el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: bigSize, lineHeight: 1.02, color: t.ink, marginTop: k.gap, letterSpacing: -bigSize * 0.02 }, big),
        el('div', { display: 'flex', fontFamily: SERIF, fontStyle: 'italic', fontSize: solo ? k.soloCaption : k.caption, lineHeight: 1.3, color: t.ink, marginTop: k.gap * (solo ? 1 : 0.6), maxWidth: inner, flexWrap: 'wrap' }, card.caption),
      ];
  if (!isPoster && shown.length) {
    body.push(col({ marginTop: k.gap, borderTop: `1px solid ${t.rule}`, paddingTop: 12 }, shown.map((l, i) => {
      const p = stagger(progress, i, shown.length);
      const node = lineNode(l, inner, lineSize, t);
      return p >= 1 ? node : { ...node, props: { ...node.props, style: { ...node.props.style, opacity: Math.round(p * 100) / 100 } } };
    })));
  }
  if (!isPoster && card.grid?.length) {
    body.push(el('div', { display: 'flex', marginTop: k.gap * 1.5 }, [gridNode(card.grid, vinyl ? inner * 0.6 : inner, story ? 420 : 300, progress, t)]));
  }
  if (!isPoster && card.visual) {
    body.push(el('div', { display: 'flex', width: visualWidth, marginTop: k.gap * 1.6 }, [
      visualNode(card.visual, { width: visualWidth, height: visualHeight, text: k.text }, progress, t),
    ]));
  }

  const ghostNode: Child[] = card.ghost
    ? [
        el('div', {
          display: 'flex', position: 'absolute', right: -Math.round(width * 0.03), top: Math.round(height * 0.1),
          fontFamily: SERIF, fontWeight: 600, fontSize: Math.round(width * 0.44), lineHeight: 0.85,
          color: t.ink, opacity: +(Math.min(1, progress * 1.4) * (card.flip ? 0.1 : 0.055)).toFixed(3),
        }, card.ghost),
      ]
    : [];
  const sticker = card.badge ? badgeNode(card.badge, Math.round(k.pad + k.label * 5.2), k.pad, k.label, progress, baseTheme) : null;
  const flipFrame: Child[] = card.flip
    ? [el('div', { display: 'flex', position: 'absolute', left: 26, right: 26, top: 26, bottom: 26, border: `2px dashed ${t.rule}` })]
    : [];
  const emblemData = card.emblem ? { ...card.emblem, progress } : progress < 1 ? { progress } : undefined;

  const tree = el(
    'div',
    { width, height, display: 'flex', flexDirection: 'column', padding: k.pad, backgroundColor: t.paper, color: t.ink, position: 'relative', overflow: 'hidden', fontFamily: SERIF },
    [
      ...(backdrop ? [{ type: 'img', props: { src: backdrop, width, height, style: { position: 'absolute', left: 0, top: 0 } } } as Node] : []),
      ...flipFrame,
      ...ghostNode,
      ...(emblem ? [{ type: 'img', props: { src: emblemDataUri(sleeve, emblem.width, emblem.height, emblemData), width: emblem.width, height: emblem.height, style: { position: 'absolute', right: emblem.right, bottom: emblem.bottom } } } as Node] : []),
      ...(sticker ? [sticker] : []),
      ...head,
      // The body is centred in the space between the header and the pinned footer.
      col({ flexGrow: 1, justifyContent: 'center', paddingBottom: isPoster ? k.footer * 2.1 : k.footer * 2.4 }, body),
      row(
        // On emblem cards the footer stops where the corner artwork begins.
        { position: 'absolute', left: k.pad, right: vinyl ? disc * 0.58 + 24 : k.pad, bottom: k.pad * 0.7, justifyContent: 'space-between', borderTop: `2px solid ${t.rule}`, paddingTop: 12, fontFamily: MONO, fontSize: footSize, color: t.brown },
        [
          // Beside the corner emblem the footer has little room, so it wraps there instead of losing its end.
          vinyl
            ? el('div', { display: 'flex', flexShrink: 1, flexWrap: 'wrap', marginRight: k.footer }, footText)
            : el('span', {}, clip(footText, inner - 11 * footSize * MONO_EM, footSize)),
          el('span', { color: t.accent, flexShrink: 0, alignSelf: 'flex-end' }, `#${card.hash}`),
        ],
      ),
    ],
  );

  return toPng(tree, width, height);
}

const coverFonts = new Map<Kit, Promise<Font[]>>();
/** A kit's faces, then the usual ones for any letter they lack. Read only when that kit is drawn. */
function loadCoverFonts(kit: Kit): Promise<Font[]> {
  const faces = coverFonts.get(kit) ?? Promise.all([
    ...kit.fonts.map(async (role): Promise<Font> => ({ name: FAMILY[role], data: await readFile(assetUrl(FONT_FILE[role])), weight: 400, style: 'normal' })),
  ]).then(async (faces) => [...faces, ...(await loadFonts())]);
  coverFonts.set(kit, faces);
  return faces;
}

export const drawScene = async (scene: Scene, kit: Kit, size: PngSize, progress: number) =>
  toPng(artboard(scene, size, progress), DIMENSIONS[size].width, DIMENSIONS[size].height, await loadCoverFonts(kit));

/** The slide before a side, for the video. Only Cover Art decks have one. */
export const renderDividerPng = (side: Side, cards: Card[], kit: Kit, progress = 1): Promise<Buffer> => drawScene(dividerScene(side, cards, kit), kit, 'story', progress);

async function toPng(tree: Node, width: number, height: number, faces?: Font[]): Promise<Buffer> {
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width, height, fonts: faces ?? (await loadFonts()) });
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}

/**
 * The front cover as a story-size PNG, the MP4's first frame: the page's cover slide (year, your name,
 * your agents from the credits card, the sides), drawn from the same cards and nothing else.
 */
export async function renderCoverPng(cards: Card[], meta: { displayName: string; year: number; genre?: Genre }, progress = 1): Promise<Buffer> {
  const genre = meta.genre ?? 'mixed';
  const kit = kitFor(genre);
  if (kit) return drawScene(coverScene(cards, meta, { kit, progress }), kit, 'story', progress);
  const sleeve = asSleeve(genre);
  const t = themeFor(genre);
  const { width, height } = DIMENSIONS.story;
  const k = SCALE.story;
  const inner = width - k.pad * 2;
  const disc = 900;
  const emblem = emblemPlacement(sleeve, true);
  const emblemData = cards.find((c) => c.emblem)?.emblem;
  const backdrop = backdropDataUri(sleeve, width, height);
  const title = `MERGETAPE '${String(meta.year).slice(-2)}`;
  const cat = `CAT. MT-${String(meta.year).slice(-2)}-${t.catalogCode}`;
  const feat = cards.find((c) => c.id === 'credits')?.caption ?? 'feat. your agents';
  const sides = [...new Set(cards.map((c) => c.side))].map((sd) => SIDE_TITLES[sd]).join(' · ');
  const mono = (text: string, size: number, color: string = t.brown, style: Record<string, unknown> = {}) =>
    el('div', { display: 'flex', fontFamily: MONO, fontSize: size, color, ...style }, clip(text, inner, size));
  const titleSize = fitSize(title, inner, 200);
  const tree = el(
    'div',
    { width, height, display: 'flex', flexDirection: 'column', padding: k.pad, backgroundColor: t.paper, color: t.ink, position: 'relative', overflow: 'hidden', fontFamily: SERIF },
    [
      ...(backdrop ? [{ type: 'img', props: { src: backdrop, width, height, style: { position: 'absolute', left: 0, top: 0 } } } as Node] : []),
      { type: 'img', props: { src: emblemDataUri(sleeve, emblem.width, emblem.height, emblemData), width: emblem.width, height: emblem.height, style: { position: 'absolute', right: emblem.right, bottom: emblem.bottom } } } as Node,
      row({ justifyContent: 'space-between', borderBottom: `2px solid ${t.rule}`, paddingBottom: 14, fontFamily: MONO, fontSize: k.label, letterSpacing: 3, color: t.brown }, [
        el('span', {}, 'MERGETAPE'),
        el('span', {}, `${cat} · ${meta.year}`),
      ]),
      col({ flexGrow: 1, justifyContent: 'center', paddingBottom: k.footer * 6 }, [
        mono(`$ mergetape --year ${meta.year}`, k.command),
        el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: titleSize, lineHeight: 1, letterSpacing: -titleSize * 0.02, marginTop: k.gap }, title),
        el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: fitSize(meta.displayName, inner, 96, SERIF_EM, 40), marginTop: k.gap }, meta.displayName),
        el('div', { display: 'flex', fontFamily: SERIF, fontStyle: 'italic', fontSize: k.caption, lineHeight: 1.3, marginTop: k.gap * 0.6, maxWidth: inner, flexWrap: 'wrap' }, feat),
        mono(sides, k.command, t.brown, { marginTop: k.gap }),
      ]),
      row(
        { position: 'absolute', left: k.pad, right: disc * 0.58 + 24, bottom: k.pad * 0.7, justifyContent: 'space-between', borderTop: `2px solid ${t.rule}`, paddingTop: 12, fontFamily: MONO, fontSize: k.footer, color: t.brown },
        [el('span', {}, 'mergetape'), el('span', { color: t.accent }, `${cards.length} ${cards.length === 1 ? 'track' : 'tracks'}`)],
      ),
    ],
  );
  return toPng(tree, width, height);
}
