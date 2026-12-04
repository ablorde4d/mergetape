import { readFileSync } from 'node:fs';
import type { Card, CardLine, Side } from '../cards.js';
import { toHtml } from './nodes.js';
import { SIDE_TITLES, THEME, vinylSvg } from './theme.js';
import { visualNode } from './visuals.js';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The bundled fonts, inlined so the page makes no network requests. */
function fontFaces(): string {
  const face = (family: string, file: string, weight: number, style: 'normal' | 'italic') => {
    // assets/ sits two levels up from both src/render and dist/render.
    const data = readFileSync(new URL(`../../assets/${file}`, import.meta.url)).toString('base64');
    return `@font-face { font-family: "${family}"; src: url(data:font/woff;base64,${data}) format("woff"); font-weight: ${weight}; font-style: ${style}; }`;
  };
  return [
    face('Source Serif 4', 'SourceSerif4-Regular.woff', 400, 'normal'),
    face('Source Serif 4', 'SourceSerif4-Italic.woff', 400, 'italic'),
    face('Source Serif 4', 'SourceSerif4-Semibold.woff', 600, 'normal'),
    face('JetBrains Mono', 'JetBrainsMono-Regular.woff', 400, 'normal'),
  ].join('\n');
}

const SCRIPT = `(() => {
  const slides = [...document.querySelectorAll('section')];
  const segs = [...document.querySelectorAll('.seg')];
  if (!slides.length) return;
  let i = 0;
  const show = (n) => {
    i = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach((c, k) => c.classList.toggle('on', k === i));
    segs.forEach((s, k) => s.classList.toggle('done', k <= i));
    document.getElementById('count').textContent = (i + 1) + ' / ' + slides.length;
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); show(i + 1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(i - 1); }
    if (e.key === 'Home') show(0);
    if (e.key === 'End') show(slides.length - 1);
  });
  document.addEventListener('click', (e) => {
    show(e.clientX < window.innerWidth / 3 ? i - 1 : i + 1);
  });
  show(0);
})();`;

function lineHtml(l: CardLine): string {
  const scope = l.accent === 'feat' ? /^\((.*)\)$/.exec(l.text) : null;
  const text = scope ? `(<span class="scope">${esc(scope[1]!)}</span>)` : esc(l.text);
  const accent = l.accent ? `<span class="accent${scope ? ' tight' : ''}">${esc(l.accent)}</span>` : '';
  return `<li><span>${accent}${text}</span>${l.value ? `<span class="value">${esc(l.value)}</span>` : ''}</li>`;
}

function gridHtml(grid: number[][]): string {
  const rows = Array.from({ length: 7 }, (_, d) => `<div class="grow">${grid.map((w) => `<i class="s${w[d] ?? 0}"></i>`).join('')}</div>`);
  return `<div class="grid" aria-label="Contribution grid">${rows.join('')}</div>`;
}

/** THEME colours to page variables; ink first, since the darkest shade is the ink itself. */
const COLOR_VARS: Record<string, string> = {
  [THEME.ink]: 'var(--ink)', [THEME.paper]: 'var(--paper)', [THEME.brown]: 'var(--brown)', [THEME.rule]: 'var(--rule)',
  [THEME.accent]: 'var(--accent)', [THEME.scope]: 'var(--scope)',
  ...Object.fromEntries(THEME.shades.slice(0, 4).map((c, i) => [c, `var(--s${i})`])),
};

/**
 * The chart drawn by the PNG renderer. Widths are shares, so it narrows on a phone; the dot size is
 * worked out for a phone-wide box, so on a desktop the dots just take fewer rows.
 */
function visualHtml(c: Card): string {
  if (!c.visual) return '';
  const height = c.visual.kind === 'timeline' ? 120 : 260;
  return `<div class="viz">${toHtml(visualNode(c.visual, { width: 340, height, text: 15 }), COLOR_VARS)}</div>`;
}

function cardHtml(c: Card): string {
  const vinyl = c.id === 'hero' || c.id === 'back-cover' ? `<div class="vinyl" aria-hidden="true">${vinylSvg(600)}</div>` : '';
  return `<section class="card card-${c.id}" aria-label="${esc(c.label)}">
  ${vinyl}<header><span>${esc(c.label)}</span><span>${esc(c.tag)}</span></header>
  <p class="cmd">${esc(c.command)}</p>
  <div class="body">
    <h2 class="big${c.big.length > 12 ? ' long' : ''}">${esc(c.big)}</h2>
    <p class="caption">${esc(c.caption)}</p>
    ${c.lines?.length ? `<ul class="lines">${c.lines.map(lineHtml).join('')}</ul>` : ''}
    ${c.grid?.length ? gridHtml(c.grid) : ''}
    ${visualHtml(c)}
  </div>
  <footer><span>mergetape · ${esc(c.footer)}</span><span class="hash">#${esc(c.hash)}</span></footer>
</section>`;
}

/** One self-contained HTML file: the deck as slides you click or arrow through, with a break before each side. */
/** Night colours: used when the system is dark, unless a host page sets data-theme="light" on the root (and always with data-theme="dark"). */
const DARK = '--paper: #1c1712; --ink: #f3ead8; --brown: #b8a588; --rule: #4a3f33; --s0: #2a231b; --s1: #4a3f33; --s2: #7a6650; --s3: #b8a588;';

/** The front cover: the first slide, before side A, like the sleeve of the album. */
function coverHtml(cards: Card[], meta: { displayName: string; year: number }): string {
  const feat = cards.find((c) => c.id === 'credits')?.caption ?? 'feat. your agents';
  const sides = [...new Set(cards.map((c) => c.side))].map((sd) => esc(SIDE_TITLES[sd])).join(' · ');
  return `<section class="cover" aria-label="Front cover"><div class="vinyl" aria-hidden="true">${vinylSvg(600)}</div>
  <header><span>MERGETAPE</span><span>${meta.year}</span></header>
  <div class="body"><p class="cmd">$ mergetape --year ${meta.year}</p><h1>${esc(`MERGETAPE '${String(meta.year).slice(-2)}`)}</h1>
  <p class="artist">${esc(meta.displayName)}</p><p class="caption">${esc(feat)}</p><p class="sides">${sides}</p></div>
  <footer><span>tap or press \u2192 to play</span><span class="hash">${cards.length} tracks</span></footer></section>`;
}

export function renderHtml(cards: Card[], meta: { displayName: string; year: number }): string {
  const slides: string[] = cards.length ? [coverHtml(cards, meta)] : [];
  let side: Side | null = null;
  for (const c of cards) {
    if (c.side !== side) {
      side = c.side;
      slides.push(`<section class="break" aria-label="${esc(SIDE_TITLES[side])}"><p class="cmd">$ mergetape --side ${side}</p><h2>${esc(SIDE_TITLES[side])}</h2></section>`);
    }
    slides.push(cardHtml(c));
  }
  const segs = slides.map(() => '<span class="seg"></span>').join('');
  const empty = cards.length
    ? ''
    : `<div class="empty"><p class="cmd">MERGETAPE '${String(meta.year).slice(-2)}</p><h2>Nothing to show for ${meta.year} yet.</h2><p>No cards had data at this sharing level.</p></div>`;
  const shades = THEME.shades.map((_, i) => `.s${i} { background: var(--s${i}); }`).join(' ');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.displayName)} · mergetape ${meta.year}</title>
<style>
${fontFaces()}
:root { --paper: ${THEME.paper}; --ink: ${THEME.ink}; --brown: ${THEME.brown}; --rule: ${THEME.rule}; --accent: ${THEME.accent}; --scope: ${THEME.scope};
  ${THEME.shades.slice(0, 4).map((c, i) => `--s${i}: ${c};`).join(' ')} --s4: var(--ink);
  --serif: "Source Serif 4", Georgia, serif; --mono: "JetBrains Mono", ui-monospace, Menlo, monospace; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${DARK} } }
:root[data-theme="dark"] { ${DARK} }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--paper); color: var(--ink); overflow: hidden; user-select: none; font-family: var(--serif); }
.bar { position: fixed; top: 10px; left: 16px; right: 16px; display: flex; gap: 4px; z-index: 2; }
.seg { flex: 1; height: 3px; background: var(--rule); transition: background .2s; }
.seg.done { background: var(--ink); }
#count { position: fixed; bottom: 12px; right: 16px; font: 12px var(--mono); color: var(--brown); background: var(--paper); padding: 2px 6px; z-index: 2; }
section { position: fixed; inset: 0; display: none; flex-direction: column; padding: 6vh max(6vw, 16px) 5vh; background: var(--paper); overflow: hidden; }
section.on { display: flex; animation: in .35s ease-out; }
@keyframes in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
header { display: flex; justify-content: space-between; gap: 1em; font: clamp(11px, 1.6vw, 16px) var(--mono); letter-spacing: .18em; text-transform: uppercase;
  color: var(--brown); border-bottom: 2px solid var(--rule); padding-bottom: .8em; position: relative; }
.cmd { font: clamp(11px, 1.5vw, 15px) var(--mono); color: var(--brown); margin: 1em 0 0; overflow-wrap: anywhere; position: relative; }
.body { flex: 1; display: flex; flex-direction: column; justify-content: center; max-width: 60rem; position: relative; }
.big { font-weight: 600; font-size: clamp(56px, 14vw, 200px); line-height: 1; letter-spacing: -.02em; margin: 0; overflow-wrap: anywhere; }
.big.long { font-size: clamp(36px, 8vw, 120px); }
.caption { font-style: italic; font-size: clamp(18px, 3vw, 34px); line-height: 1.3; margin: .6em 0 0; max-width: 32ch; }
.lines { list-style: none; padding: .8em 0 0; margin: 1.2em 0 0; border-top: 1px solid var(--rule); font: clamp(13px, 1.9vw, 20px)/1.6 var(--mono); max-width: 46rem; }
.lines li { display: flex; justify-content: space-between; gap: 1em; }
.accent { color: var(--accent); margin-right: .6em; } .accent.tight { margin-right: 0; }
.scope { color: var(--scope); } .value { color: var(--brown); white-space: nowrap; }
.grid { display: flex; flex-direction: column; gap: 2px; margin-top: 1.4em; max-width: 46rem; }
.viz { display: flex; width: 100%; max-width: 46rem; margin-top: 1.6em; }
@media (min-width: 700px) { .card-hero .viz, .card-back-cover .viz { max-width: min(46rem, 55vw); } }
.grow { display: flex; gap: 2px; } .grow i { flex: 1; aspect-ratio: 1; } ${shades}
footer { display: flex; justify-content: space-between; gap: 1em; font: clamp(11px, 1.4vw, 14px) var(--mono); color: var(--brown);
  border-top: 2px solid var(--rule); padding-top: .8em; position: relative; }
.hash { color: var(--accent); }
.vinyl { position: absolute; right: -22vmin; bottom: -22vmin; width: 60vmin; height: 60vmin; }
.vinyl svg { width: 100%; height: 100%; }
.card-hero footer, .card-back-cover footer { margin-right: 40vmin; }
section.break { justify-content: center; }
section.break h2 { font-weight: 600; font-size: clamp(40px, 9vw, 120px); margin: .2em 0 0; }
section.cover h1 { font-weight: 600; font-size: clamp(56px, 13vw, 190px); line-height: .95; letter-spacing: -.02em; margin: .2em 0 0; }
section.cover .artist { font-size: clamp(26px, 5vw, 64px); font-weight: 600; margin: .5em 0 0; }
section.cover .sides { font: clamp(12px, 1.7vw, 17px) var(--mono); color: var(--brown); margin: 1.4em 0 0; }
section.cover footer { margin-right: 40vmin; }
.empty { height: 100%; display: flex; flex-direction: column; justify-content: center; padding: 0 max(6vw, 16px); }
@media (prefers-reduced-motion: reduce) { section.on { animation: none; } }
</style>
</head>
<body>
<div class="bar" aria-hidden="true">${segs}</div>
${slides.join('\n')}${empty}
<div id="count" aria-live="polite"></div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
