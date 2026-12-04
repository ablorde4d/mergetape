import type { Card, CardId } from '../cards.js';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Placeholder palette until the visual direction is settled (design §8): one bold block colour per card. */
export const CARD_COLORS: Record<CardId, { bg: string; fg: string }> = {
  hero: { bg: '#ff4f2e', fg: '#1a0b05' },
  feat: { bg: '#1e3dff', fg: '#f3f1ff' },
  models: { bg: '#c6f432', fg: '#132000' },
  'agent-hours': { bg: '#7b2cff', fg: '#f6efff' },
  streak: { bg: '#ffcf1f', fg: '#241900' },
  'busiest-month': { bg: '#00b38a', fg: '#00170f' },
  'late-night': { bg: '#11122b', fg: '#e7e8ff' },
  languages: { bg: '#ff7ac8', fg: '#2a0019' },
  areas: { bg: '#00c2ff', fg: '#001b24' },
};

const SCRIPT = `(() => {
  const cards = [...document.querySelectorAll('section')];
  const segs = [...document.querySelectorAll('.seg')];
  if (!cards.length) return;
  let i = 0;
  const show = (n) => {
    i = Math.max(0, Math.min(cards.length - 1, n));
    cards.forEach((c, k) => c.classList.toggle('on', k === i));
    segs.forEach((s, k) => s.classList.toggle('done', k <= i));
    document.body.style.color = getComputedStyle(cards[i]).color;
    document.getElementById('count').textContent = (i + 1) + ' / ' + cards.length;
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); show(i + 1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(i - 1); }
    if (e.key === 'Home') show(0);
    if (e.key === 'End') show(cards.length - 1);
  });
  document.addEventListener('click', (e) => {
    show(e.clientX < window.innerWidth / 3 ? i - 1 : i + 1);
  });
  show(0);
})();`;

/** One self-contained HTML file: story-style cards you click or arrow through. No network requests. */
export function renderHtml(cards: Card[], meta: { displayName: string; year: number }): string {
  const sections = cards
    .map((c) => {
      const { bg, fg } = CARD_COLORS[c.id];
      return `<section class="card card-${c.id}" style="--bg:${bg};--fg:${fg}" aria-label="${esc(c.eyebrow)}">
  <p class="eyebrow">${esc(c.eyebrow)}</p>
  <h2 class="big${c.big.length > 12 ? ' long' : ''}">${esc(c.big)}</h2>
  <p class="caption">${esc(c.caption)}</p>
  <p class="brand">mergetape</p>
</section>`;
    })
    .join('\n');
  const segs = cards.map(() => '<span class="seg"></span>').join('');
  const empty = cards.length
    ? ''
    : `<div class="empty"><p class="eyebrow">MERGETAPE '${String(meta.year).slice(-2)}</p><h2>Nothing to show for ${meta.year} yet.</h2><p>No cards had data at this sharing level.</p></div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.displayName)} · mergetape ${meta.year}</title>
<style>
:root { --page: #f4f1ea; --ink: #14130f; }
@media (prefers-color-scheme: dark) { :root { --page: #0c0c0e; --ink: #f2f0ea; } }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--page); color: var(--ink); overflow: hidden; user-select: none;
  font-family: Inter, "Helvetica Neue", Helvetica, Arial, system-ui, sans-serif; }
.bar { position: fixed; top: 12px; left: 16px; right: 16px; display: flex; gap: 6px; z-index: 2; }
.seg { flex: 1; height: 4px; border-radius: 2px; background: currentColor; opacity: .25; transition: opacity .2s; }
.seg.done { opacity: .9; }
#count { position: fixed; bottom: 14px; right: 18px; font-size: 13px; opacity: .6; z-index: 2; }
section { position: fixed; inset: 0; display: none; flex-direction: column; justify-content: center;
  padding: 10vh 8vw; background: var(--bg); color: var(--fg); }
section.on { display: flex; animation: in .35s ease-out; }
@keyframes in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
.eyebrow { font-weight: 700; letter-spacing: .14em; font-size: clamp(14px, 2.2vw, 22px); margin: 0 0 2vh; }
.big { font-weight: 900; font-size: clamp(56px, 16vw, 220px); line-height: .92; letter-spacing: -.04em; margin: 0; overflow-wrap: anywhere; }
.big.long { font-size: clamp(40px, 9vw, 140px); }
.caption { font-size: clamp(18px, 3.4vw, 40px); font-weight: 600; margin: 3vh 0 0; max-width: 28ch; }
.brand { position: absolute; bottom: 18px; left: 8vw; margin: 0; font-weight: 800; letter-spacing: .04em; opacity: .7; }
.empty { height: 100%; display: flex; flex-direction: column; justify-content: center; padding: 0 8vw; }
@media (prefers-color-scheme: dark) { section { filter: saturate(.92); } }
@media (prefers-reduced-motion: reduce) { section.on { animation: none; } }
</style>
</head>
<body>
<div class="bar" aria-hidden="true">${segs}</div>
${sections}${empty}
<div id="count" aria-live="polite"></div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
