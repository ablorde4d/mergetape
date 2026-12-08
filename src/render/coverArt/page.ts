import { readFileSync } from 'node:fs';
import type { Card, Side } from '../../cards.js';
import { SIDE_TITLES } from '../theme.js';
import type { Child, Loop, Node } from '../nodes.js';
import type { Kit } from './kit.js';
import { cycleSeconds, loopCss } from './loops.js';
import { artboard, coverScene, dividerScene, sceneFor, type Scene } from './scenes.js';
import { assetUrl, FAMILY, FONT_FILE } from './type.js';

/**
 * Cover Art on the page: the story artboard, drawn by the same scenes as the PNGs. Every length is a
 * multiple of `--u` (one artboard pixel), which CSS works out from the window, so the card scales to any
 * screen without JavaScript.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const UNITLESS = new Set(['opacity', 'lineHeight', 'fontWeight']);
const unit = (v: string | number) => `calc(${Number(Number(v).toFixed(1))}*var(--u))`;

function css(style: Record<string, unknown>): string {
  return Object.entries(style)
    .map(([k, v]) => {
      const value = typeof v === 'number' ? (UNITLESS.has(k) || v === 0 ? String(v) : unit(v)) : String(v).replace(/(-?[\d.]+)px/g, (_, num: string) => unit(num));
      const name = k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      return `${name}:${name === 'font-family' ? `'${value}', sans-serif` : value}`;
    })
    .join(';');
}

export function sceneHtml(node: Child): string {
  if (typeof node === 'string') return esc(node);
  const p = node.props;
  if (p.count && p.hidden) return '';
  if (p.loop) {
    // The loop is on a wrapper with no size of its own, turning about the piece's middle, so it adds to the entrance.
    const s = p.style as { left?: number; top?: number; width?: number; height?: number };
    const { loop, phase, ...rest } = p;
    const at = `${unit((s.left ?? 0) + (s.width ?? 0) / 2)} ${unit((s.top ?? 0) + (s.height ?? 0) / 2)}`;
    return `<div data-loop="${loop}" style="transform-origin:${at};--from:${phase ? `calc(${phase}*var(--cycle)*-1)` : '0s'}">${sceneHtml({ ...node, props: rest })}</div>`;
  }
  const style = ` style="${esc(css({ ...p.style, ...(p.shadow ? { textShadow: p.shadow } : {}) }))}"`;
  const anim = p.anim ? ` data-anim="${p.anim}"` : '';
  if (node.type === 'img') return `<img alt="" src="${esc(p.src ?? '')}"${anim}${style}>`;
  const said = p.label ? ` role="img" aria-label="${esc(p.label)}"` : '';
  const kids = (Array.isArray(p.children) ? p.children : p.children === undefined ? [] : [p.children]).map(sceneHtml).join('');
  // The player counts up `.big[data-count]`; the type sizes come from the inline style.
  return `<div${p.count ? ' class="big" data-count' : ''}${p.hidden ? ' aria-hidden="true"' : ''}${said}${anim}${style}>${kids}</div>`;
}

const section = (kind: string, label: string, scene: Scene, after = '') => {
  const board: Node = artboard(scene, 'story');
  return `<section class="${kind} art" style="background:${scene.ground}" aria-label="${esc(label)}">${sceneHtml(board)}${after}</section>`;
};

export const coverSection = (cards: Card[], meta: { displayName: string; year: number }, kit: Kit) =>
  section('cover', 'Front cover', coverScene(cards, meta, { kit, progress: 1 }), '<p class="hint"><span class="hint-motion">plays on its own · tap to pause</span><span class="hint-still">tap or press → to play</span></p>');

export const dividerSection = (side: Side, cards: Card[], kit: Kit) => section('break', SIDE_TITLES[side], dividerScene(side, cards, kit));

/** The card as a slide. */
export const cardSection = (card: Card, kit: Kit) => section(`card card-${card.id}`, card.label, sceneFor(card, { format: 'story', kit, progress: 1 }));

/** The look's fonts and rules, added after the page's own. */
export function coverArtCss(kit: Kit, loops: Loop[]): string {
  const faces = kit.fonts.map(
    (r) => `@font-face { font-family: "${FAMILY[r]}"; src: url(data:font/woff;base64,${readFileSync(assetUrl(FONT_FILE[r])).toString('base64')}) format("woff"); }`,
  );
  return `${faces.join('\n')}
section.art { --u: min(calc(100vw / 1080), calc(100vh / 1920)); padding: 0; align-items: center; justify-content: center; }
@supports (height: 100dvh) { section.art { --u: min(calc(100vw / 1080), calc(100dvh / 1920)); } }
section.art > div { flex-shrink: 0; overflow: hidden; --cycle: ${cycleSeconds(kit.tempo).toFixed(3)}s; }
section.art [data-loop] { position: absolute; left: 0; top: 0; width: 0; height: 0; }
section.on [data-loop] { will-change: transform, opacity; }
section.art .hint { position: absolute; left: 16px; bottom: 12px; margin: 0; padding: 2px 6px; font: 12px var(--mono); color: var(--brown); background: var(--paper); z-index: 2; }
body.paused section.art .hint { display: none; }
/* On screens the card nearly fills there is no spare edge: no hint, and the counter moves up beside the progress bar. */
@media (min-aspect-ratio: 9/19) and (max-aspect-ratio: 1/1) { section.art .hint { display: none; } #count { top: 14px; bottom: auto; right: 1px; padding: 0 1px; font-size: 9px; line-height: 12px; } }
section.art .big { margin: 0; overflow-wrap: normal; font-variant-numeric: normal; }
.bar { mix-blend-mode: difference; } .seg { background: rgba(255,255,255,.35); } .seg::after { background: #fff; }
@media (prefers-reduced-motion: no-preference) {
  section.play [data-anim=rise] { animation: rise .6s cubic-bezier(.2,.8,.2,1) both; }
  section.play [data-anim=flicker] { animation: flicker .9s linear both; }
  section.play [data-anim=slide] { animation: slide .6s cubic-bezier(.1,.9,.2,1) both; }
  section.play [data-anim=slap] { animation: slap .45s cubic-bezier(.2,.9,.3,1.2) .7s both; }
  @keyframes rise { from { opacity: 0; transform: translateY(40px); } }
  @keyframes flicker { 0% { opacity: .45; } 8%, 16% { opacity: 1; } 17%, 26% { opacity: .55; } 27% { opacity: 1; } }
  @keyframes slide { from { transform: translateX(-4vw); } }
  @keyframes slap { from { opacity: 0; transform: scale(1.9) rotate(-24deg); } }
${loopCss(kit.tempo, loops)}
}`;
}
