import { readFileSync } from 'node:fs';
import type { Card, CardLine, HypeBadge, Side } from '../cards.js';
import type { Genre } from '../genres.js';
import { countAt, countParts, countsUp } from './countUp.js';
import { asSleeve, kitFor, type SleeveGenre } from './coverArt/kit.js';
import { cardSection, coverArtCss, coverSection, dividerSection } from './coverArt/page.js';
import { toHtml } from './nodes.js';
import { backdropSvg, badgeColors, emblemHtmlCss, emblemSvg, SIDE_TITLES, themeFor, type EmblemData, type Theme } from './theme.js';
import { visualNode } from './visuals.js';

/** How long each slide plays: cards, then the cover and side breaks; and the count-up. */
export const CARD_MS = 5000;
export const BREAK_MS = 2500;
export const COUNT_MS = 1000;

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The bundled fonts, inlined so the page makes no network requests. A Cover Art page brings its own and needs only the mono here. */
function fontFaces(monoOnly: boolean): string {
  const face = (family: string, file: string, weight: number, style: 'normal' | 'italic') => {
    // assets/ sits two levels up from both src/render and dist/render.
    const data = readFileSync(new URL(`../../assets/${file}`, import.meta.url)).toString('base64');
    return `@font-face { font-family: "${family}"; src: url(data:font/woff;base64,${data}) format("woff"); font-weight: ${weight}; font-style: ${style}; }`;
  };
  return [
    ...(monoOnly ? [] : [
      face('Source Serif 4', 'SourceSerif4-Regular.woff', 400, 'normal'),
      face('Source Serif 4', 'SourceSerif4-Italic.woff', 400, 'italic'),
      face('Source Serif 4', 'SourceSerif4-Semibold.woff', 600, 'normal'),
    ]),
    face('JetBrains Mono', 'JetBrainsMono-Regular.woff', 400, 'normal'),
  ].join('\n');
}

/**
 * The player. Slides play on their own, Wrapped-style: each runs for a few seconds while its segment
 * in the top bar fills, big numbers count up from the text already on the page, and charts draw in.
 * Tap the middle (or press space) to pause, the sides to go back or on; arrows, Home and End still
 * move. With reduced motion asked for, nothing moves or advances: taps and keys step through.
 * The count-up functions are the TS ones in countUp.ts, embedded as source.
 */
const SCRIPT = `(() => {
  /*count-up*/${countParts.toString()}
  ${countAt.toString()}/*end count-up*/
  const slides = [...document.querySelectorAll('section')];
  const segs = [...document.querySelectorAll('.seg')];
  if (!slides.length) return;
  const still = !window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const counter = document.getElementById('count');
  const runs = new Map();
  let i = 0, elapsed = 0, paused = false, last = 0;
  const length = (s) => (s.classList.contains('card') ? ${CARD_MS} : ${BREAK_MS});
  slides.forEach((s) => {
    const parts = s.querySelectorAll('[data-anim], .lines li');
    const step = Math.min(70, 700 / Math.max(1, parts.length));
    parts.forEach((p, k) => { p.style.animationDelay = Math.round(200 + k * step) + 'ms'; });
  });
  const countUp = (slide) => slide.querySelectorAll('.big[data-count]').forEach((el) => {
    const final = el.dataset.final || (el.dataset.final = el.textContent);
    const run = {};
    runs.set(el, run);
    el.textContent = countAt(final, 0);
    const t0 = performance.now();
    const step = (now) => {
      if (runs.get(el) !== run) return;
      const t = Math.min(1, Math.max(0, now - t0) / ${COUNT_MS});
      el.textContent = countAt(final, 1 - Math.pow(1 - t, 3));
      if (t < 1) requestAnimationFrame(step); else runs.delete(el);
    };
    requestAnimationFrame(step);
  });
  const settle = (slide) => slide.querySelectorAll('.big[data-final]').forEach((el) => { runs.delete(el); el.textContent = el.dataset.final; });
  const label = () => { counter.textContent = (i + 1) + ' / ' + slides.length + (paused ? ' · paused' : ''); };
  const pause = (on) => { paused = on; document.body.classList.toggle('paused', on); label(); };
  const show = (n) => {
    settle(slides[i]);
    i = Math.max(0, Math.min(slides.length - 1, n));
    elapsed = 0;
    slides.forEach((c, k) => { c.classList.toggle('on', k === i); c.classList.remove('play'); });
    segs.forEach((s, k) => { s.style.removeProperty('--fill'); s.classList.toggle('done', still ? k <= i : k < i); });
    if (!still) {
      void slides[i].offsetWidth;
      slides[i].classList.add('play');
      countUp(slides[i]);
    }
    pause(false);
  };
  const tick = (now) => {
    const dt = Math.min(100, Math.max(0, now - (last || now)));
    last = now;
    if (!paused) {
      const d = length(slides[i]);
      elapsed = Math.min(d, elapsed + dt);
      if (segs[i]) segs[i].style.setProperty('--fill', String(elapsed / d));
      if (elapsed >= d && i < slides.length - 1) show(i + 1);
    }
    requestAnimationFrame(tick);
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); if (still) show(i + 1); else pause(!paused); }
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); show(i + 1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(i - 1); }
    if (e.key === 'Home') show(0);
    if (e.key === 'End') show(slides.length - 1);
  });
  document.addEventListener('click', (e) => {
    const x = e.clientX / window.innerWidth;
    if (x < 1 / 3) show(i - 1);
    else if (still || x > 2 / 3) show(i + 1);
    else pause(!paused);
  });
  show(0);
  if (!still) requestAnimationFrame(tick);
})();`;

/** Motion CSS for the active genre's emblem (only emitted inside prefers-reduced-motion: no-preference). */
function emblemMotionCss(genre: SleeveGenre): string {
  if (genre === 'mixed') return '  section.on .vinyl svg { animation: spin 7s linear infinite; }\n';
  if (genre === 'electronic') return '  section.on .vinyl .strobe { transform-box: fill-box; transform-origin: center; animation: spin 24s linear infinite; }\n';
  if (genre === 'rock') return '  section.on .vinyl svg { animation: sway 4.5s ease-in-out infinite; }\n';
  if (genre === 'jazz') return '  section.on .vinyl svg { animation: sway 5.5s ease-in-out infinite; }\n';
  if (genre === 'rnb') return '  section.on .vinyl svg { animation: sway 6s ease-in-out infinite; }\n';
  if (genre === 'classical') return '  section.on .vinyl svg { animation: sway 7s ease-in-out infinite; }\n';
  return '';
}

/**
 * Motion, only when the system allows it. Pieces start hidden only while their slide plays, so the
 * page without JavaScript (or with reduced motion) shows every chart and number as rendered.
 */
const motionCss = (genre: Genre) => `@media (prefers-reduced-motion: no-preference) {
  section.play .big[data-count] { font-variant-numeric: tabular-nums; }
  section.play [data-anim=grow] { transform-origin: bottom; animation: grow .7s cubic-bezier(.2,.8,.2,1) both; }
  section.play [data-anim=fill] { transform-origin: left; animation: fill .8s cubic-bezier(.2,.8,.2,1) both; }
  section.play [data-anim=sweep], section.play .grid { animation: sweep 1s cubic-bezier(.2,.8,.2,1) both; }
  section.play [data-anim=pop] { animation: pop .35s ease-out both; }
  section.play [data-anim=fade], section.play .lines li { animation: fade .5s ease-out both; }
  section.play [data-anim=stamp] { animation: stamp .5s cubic-bezier(.2,.9,.3,1) both; }
  section.play .hype-sticker { animation: stampR .55s cubic-bezier(.2,.9,.3,1) .5s both; }
  section.play .ghost { animation: ghost .85s ease-out both; }
  section.on.flip { animation: flipIn .42s cubic-bezier(.2,.8,.2,1); }
  section.cover.play h1 { animation: sweep 1.1s cubic-bezier(.2,.8,.2,1) both; }
  section.cover.play .artist { animation: fade .6s ease-out .6s both; }
${kitFor(genre) ? '' : emblemMotionCss(asSleeve(genre))}  body.paused section * { animation-play-state: paused !important; }
  @keyframes grow { from { transform: scaleY(0); } }
  @keyframes fill { from { transform: scaleX(0); } }
  @keyframes sweep { from { clip-path: inset(0 100% 0 0); } }
  @keyframes pop { from { transform: scale(0); opacity: 0; } }
  @keyframes fade { from { opacity: 0; transform: translateY(8px); } }
  @keyframes stamp { 0% { opacity: 0; transform: scale(1.75) rotate(-14deg); } 70% { opacity: 1; transform: scale(.94) rotate(-5deg); } 100% { opacity: 1; transform: scale(1) rotate(-6deg); } }
  @keyframes stampR { 0% { opacity: 0; transform: scale(1.75) rotate(15deg); } 70% { opacity: 1; transform: scale(.94) rotate(6deg); } 100% { opacity: 1; transform: scale(1) rotate(7deg); } }
  @keyframes ghost { from { opacity: 0; transform: translateX(3vw); } }
  @keyframes flipIn { from { opacity: 0; transform: scale(1.03); } to { opacity: 1; transform: none; } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes sway { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(2.5deg); } }
}
@media (prefers-reduced-motion: reduce) { .hint-motion { display: none; } }
@media (prefers-reduced-motion: no-preference) { .hint-still { display: none; } }`;

/** Without JavaScript the slides stack into one long page. */
const NOSCRIPT_CSS = 'section { display: flex; position: relative; min-height: 100vh; } body { overflow: auto; } .bar, #count, .hint-motion, .hint-still { display: none; }';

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

/** Theme colours to page variables; ink first, since the darkest shade can match ink. */
function colorVars(t: Theme): Record<string, string> {
  const map: Record<string, string> = {
    [t.ink]: 'var(--ink)', [t.paper]: 'var(--paper)', [t.brown]: 'var(--brown)', [t.rule]: 'var(--rule)',
    [t.accent]: 'var(--accent)', [t.scope]: 'var(--scope)', [t.blue]: 'var(--blue)',
    ...Object.fromEntries(t.shades.slice(0, 4).map((c, i) => [c, `var(--s${i})`])),
  };
  if (!(t.shades[4] in map)) map[t.shades[4]] = 'var(--s4)';
  if (!(t.flipInk in map)) map[t.flipInk] = 'var(--flip-ink)';
  if (!(t.flipMuted in map)) map[t.flipMuted] = 'var(--flip-muted)';
  if (!(t.flipRule in map)) map[t.flipRule] = 'var(--flip-rule)';
  if (!(t.flipTrack in map)) map[t.flipTrack] = 'var(--flip-track)';
  return map;
}

/**
 * The chart drawn by the PNG renderer. Widths are shares, so it narrows on a phone; the dot size is
 * worked out for a phone-wide box, so on a desktop the dots just take fewer rows.
 */
function visualHtml(c: Card, t: Theme, vars: Record<string, string>): string {
  if (!c.visual) return '';
  const height = c.visual.kind === 'poster' ? 420 : c.visual.kind === 'timeline' ? (c.visual.groups ? 190 : 120) : 260;
  return `<div class="viz${c.visual.kind === 'poster' ? ' viz-poster' : ''}">${toHtml(visualNode(c.visual, { width: c.visual.kind === 'poster' ? 560 : 340, height, text: 15 }, 1, t), vars)}</div>`;
}

function emblemDiv(genre: SleeveGenre, data?: Omit<EmblemData, 'progress'>): string {
  return `<div class="vinyl" aria-hidden="true">${emblemSvg(genre, 600, 600, { print: true, data })}</div>`;
}

function hypeBadgeHtml(b: HypeBadge): string {
  return `<div class="hype-sticker" aria-hidden="true"><div class="hype-top">${esc(b.top)}</div><div class="hype-big">${esc(b.big)}</div><div class="hype-sub">${esc(b.sub)}</div></div>`;
}

function cardHtml(c: Card, t: Theme, vars: Record<string, string>, backdrop: string): string {
  const emblem = c.id === 'hero' || c.id === 'back-cover' ? emblemDiv(asSleeve(t.genre), c.emblem) : '';
  const isPoster = c.visual?.kind === 'poster';
  const ghost = c.ghost ? `<div class="ghost" aria-hidden="true">${esc(c.ghost)}</div>` : '';
  const badge = c.badge ? hypeBadgeHtml(c.badge) : '';
  return `<section class="card card-${c.id}${c.flip ? ' flip' : ''}${isPoster ? ' poster' : ''}" aria-label="${esc(c.label)}">
  ${c.flip ? '' : backdrop}${ghost}${emblem}${badge}<header><span>${esc(c.label)}</span><span>${esc(c.tag)}</span></header>
  ${isPoster ? '' : `<p class="cmd">${esc(c.command)}</p>`}
  <div class="body">
    ${isPoster
      ? `<h2 class="big sr-only">${esc(c.big)}</h2>${visualHtml(c, t, vars)}`
      : `<h2 class="big${c.big.length > 12 ? ' long' : ''}"${countsUp(c) ? ' data-count' : ''}>${esc(c.big)}</h2>
    <p class="caption">${esc(c.caption)}</p>
    ${c.lines?.length ? `<ul class="lines">${c.lines.map(lineHtml).join('')}</ul>` : ''}
    ${c.grid?.length ? gridHtml(c.grid) : ''}
    ${visualHtml(c, t, vars)}`}
  </div>
  <footer><span>mergetape · ${esc(c.footer)}</span><span class="hash">#${esc(c.hash)}</span></footer>
</section>`;
}

/** The front cover: the first slide, before side A, like the sleeve of the album. */
function coverHtml(cards: Card[], meta: { displayName: string; year: number }, t: Theme, backdrop: string): string {
  const feat = cards.find((c) => c.id === 'credits')?.caption ?? 'feat. your agents';
  const sides = [...new Set(cards.map((c) => c.side))].map((sd) => esc(SIDE_TITLES[sd])).join(' · ');
  const emblemData = cards.find((c) => c.emblem)?.emblem;
  const cat = `CAT. MT-${String(meta.year).slice(-2)}-${t.catalogCode}`;
  return `<section class="cover" aria-label="Front cover">${backdrop}${emblemDiv(asSleeve(t.genre), emblemData)}
  <header><span>MERGETAPE</span><span>${esc(cat)} · ${meta.year}</span></header>
  <div class="body"><p class="cmd">$ mergetape --year ${meta.year}</p><h1>${esc(`MERGETAPE '${String(meta.year).slice(-2)}`)}</h1>
  <p class="artist">${esc(meta.displayName)}</p><p class="caption">${esc(feat)}</p><p class="sides">${sides}</p></div>
  <footer><span><span class="hint-motion">plays on its own · tap or press space to pause</span><span class="hint-still">tap or press \u2192 to play</span></span><span class="hash">${cards.length} tracks</span></footer></section>`;
}

/** One self-contained HTML file: the deck as slides you click or arrow through, with a break before each side. */
export function renderHtml(cards: Card[], meta: { displayName: string; year: number; genre?: Genre }): string {
  const genre = meta.genre ?? 'mixed';
  const kit = kitFor(genre);
  const t = themeFor(genre);
  const vars = colorVars(t);
  const bg = kit ? null : backdropSvg(asSleeve(genre), 1080, 1080);
  const backdrop = bg ? `<div class="backdrop" aria-hidden="true">${bg}</div>` : '';
  const slides: string[] = cards.length ? [kit ? coverSection(cards, meta, kit) : coverHtml(cards, meta, t, backdrop)] : [];
  let side: Side | null = null;
  for (const c of cards) {
    if (c.side !== side) {
      side = c.side;
      slides.push(kit ? dividerSection(side, cards, kit) : `<section class="break" aria-label="${esc(SIDE_TITLES[side])}">${backdrop}<p class="cmd">$ mergetape --side ${side}</p><h2>${esc(SIDE_TITLES[side])}</h2></section>`);
    }
    slides.push(kit ? cardSection(c, kit) : cardHtml(c, t, vars, backdrop));
  }
  const segs = slides.map(() => '<span class="seg"></span>').join('');
  const empty = cards.length
    ? ''
    : `<div class="empty"><p class="cmd">MERGETAPE '${String(meta.year).slice(-2)}</p><h2>Nothing to show for ${meta.year} yet.</h2><p>No cards had data at this sharing level.</p></div>`;
  const shades = t.shades.map((_, i) => `.s${i} { background: var(--s${i}); }`).join(' ');
  const darkCss = t.darkOverride
    ? `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${t.darkOverride} } }\n:root[data-theme="dark"] { ${t.darkOverride} }\n`
    : '';
  const s4 = t.shades[4] === t.ink ? 'var(--ink)' : t.shades[4];
  const badge = badgeColors(t);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.displayName)} · mergetape ${meta.year}</title>
<style>
${fontFaces(kit !== null && cards.length > 0)}
:root { --paper: ${t.paper}; --ink: ${t.ink}; --brown: ${t.brown}; --rule: ${t.rule}; --accent: ${t.accent}; --scope: ${t.scope}; --blue: ${t.blue};
  ${t.shades.slice(0, 4).map((c, i) => `--s${i}: ${c};`).join(' ')} --s4: ${s4};
  --flip-ink: ${t.flipInk}; --flip-muted: ${t.flipMuted}; --flip-rule: ${t.flipRule}; --flip-track: ${t.flipTrack};
  --badge-bg: ${badge.bg}; --badge-fg: ${badge.fg}; --badge-border: ${badge.border}; --badge-shadow: ${badge.shadow};
  --serif: "Source Serif 4", Georgia, serif; --mono: "JetBrains Mono", ui-monospace, Menlo, monospace; }
${darkCss}* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--paper); color: var(--ink); overflow: hidden; user-select: none; font-family: var(--serif); }
.bar { position: fixed; top: 10px; left: 16px; right: 16px; display: flex; gap: 4px; z-index: 2; }
.seg { flex: 1; height: 3px; background: var(--rule); overflow: hidden; }
.seg::after { content: ""; display: block; height: 100%; background: var(--ink); transform-origin: left; transform: scaleX(var(--fill, 0)); }
.seg.done { --fill: 1; }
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
.backdrop { position: absolute; inset: 0; pointer-events: none; }
.backdrop svg { width: 100%; height: 100%; display: block; }
.vinyl { position: absolute; ${kit ? '' : emblemHtmlCss(asSleeve(genre))} }
.vinyl svg { width: 100%; height: 100%; display: block; }
.card-hero footer, .card-back-cover footer { margin-right: 40vmin; }
section.card.flip { --paper: var(--accent); --ink: var(--flip-ink); --brown: var(--flip-muted); --rule: var(--flip-rule); --s0: var(--flip-track); --s3: var(--flip-ink); --s4: var(--flip-ink); color: var(--ink); }
section.card.flip::after { content: ""; position: absolute; inset: 18px; border: 2px dashed var(--rule); pointer-events: none; }
section.card.flip .hash, section.card.flip .accent { color: var(--ink); font-weight: 700; }
.ghost { position: absolute; right: -2vw; top: 9vh; font: 600 clamp(140px, 38vmin, 420px)/.85 var(--serif); color: var(--ink); opacity: .06; pointer-events: none; }
section.card.flip .ghost { opacity: .1; }
.hype-sticker { position: absolute; top: 15vh; right: max(6vw, 16px); z-index: 2; background: var(--badge-bg); color: var(--badge-fg); border: 3px solid var(--badge-border); border-radius: 8px; padding: 8px 14px; text-align: center; transform: rotate(7deg); box-shadow: 4px 4px 0 var(--badge-shadow); pointer-events: none; }
.hype-top { font: 700 10px/1 var(--mono); letter-spacing: .16em; }
.hype-big { font: 600 22px/1.05 var(--serif); margin-top: 2px; }
.hype-sub { font: 9px/1.2 var(--mono); opacity: .88; margin-top: 2px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
.viz-poster { max-width: 56rem; margin-top: 0; }
section.break { justify-content: center; }
section.break h2 { font-weight: 600; font-size: clamp(40px, 9vw, 120px); margin: .2em 0 0; }
section.cover h1 { font-weight: 600; font-size: clamp(56px, 13vw, 190px); line-height: .95; letter-spacing: -.02em; margin: .2em 0 0; }
section.cover .artist { font-size: clamp(26px, 5vw, 64px); font-weight: 600; margin: .5em 0 0; }
section.cover .sides { font: clamp(12px, 1.7vw, 17px) var(--mono); color: var(--brown); margin: 1.4em 0 0; }
section.cover footer { margin-right: 40vmin; }
.empty { height: 100%; display: flex; flex-direction: column; justify-content: center; padding: 0 max(6vw, 16px); }
@media (prefers-reduced-motion: reduce) { section.on { animation: none; } }
${motionCss(genre)}${kit ? `\n${coverArtCss(kit)}` : ''}
</style>
<noscript><style>${NOSCRIPT_CSS}</style></noscript>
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
