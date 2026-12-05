import { describe, expect, it } from 'vitest';
import { buildCards, type Card } from '../src/cards.js';
import { countAt, countParts, countsUp } from '../src/render/countUp.js';
import { BREAK_MS, CARD_MS, renderHtml } from '../src/render/html.js';
import { filterStats } from '../src/share.js';
import { sensitiveStats } from './fixtures/stats.js';
import { TINTS } from '../src/render/visuals.js';
import { THEME } from '../src/render/theme.js';

const base = { tag: 'SIDE A · 2026', command: '$ git log', footer: 'f', hash: 'abc1234' };
const cards: Card[] = [
  { ...base, id: 'hero', side: 'A', label: "MERGETAPE '26", big: '1,234', caption: 'commits · 75% feat. your agents' },
  { ...base, id: 'credits', side: 'A', label: 'THE CREDITS', big: '<b>&', caption: '(feat. Claude, Codex)' },
];

describe('renderHtml: the credits card', () => {
  it('shows the "no agent on record" row and what it means', () => {
    const deck = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Ada Example', drop: [], cards: ['hero', 'credits'] });
    const page = renderHtml(deck, { displayName: 'Ada Example', year: 2026 });
    expect(page).toContain('no agent on record');
    expect(page).toContain('no agent on record = no co-author line, agent branch or agent session at commit time');
    expect(page).toContain('with no agent on record');
    expect(page).not.toContain('no agent found');
  });
});

describe('renderHtml', () => {
  const html = renderHtml(cards, { displayName: '<b>&', year: 2026 });

  it('contains every card, HTML-escaped', () => {
    expect(html).toContain('1,234');
    expect(html).toContain('commits · 75% feat. your agents');
    expect(html).toContain('(feat. Claude, Codex)');
    expect(html).toContain('&lt;b&gt;&amp;');
    expect(html).not.toContain('<b>&');
    expect(html).toContain('MERGETAPE &#39;26');
  });

  it('is self-contained', () => {
    expect(html).not.toMatch(/src="http/);
    expect(html).not.toMatch(/url\(\s*['"]?https?:/);
    expect(html).not.toMatch(/href="http/);
    expect(html).not.toContain('@import');
    expect(html).not.toMatch(/url\(\s*['"]?http/);
  });

  it('supports dark mode, overridable by a host theme, and keyboard plus tap navigation', () => {
    expect(html).toContain('@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --paper: #1c1712;');
    expect(html).toContain(':root[data-theme="dark"] { --paper: #1c1712;');
    expect(html).toContain('ArrowRight');
    expect(html).toContain('ArrowLeft');
    expect(html).toMatch(/addEventListener\(['"]click/);
  });

  it('opens on a front cover, then a break before each side, one section per card, one progress segment per slide', () => {
    expect(html.indexOf('<section class="cover"')).toBeGreaterThan(-1);
    expect(html.indexOf('<section class="cover"')).toBeLessThan(html.indexOf('<section class="break"'));
    expect(html.match(/<section class="card /g)).toHaveLength(2);
    expect(html.match(/<section class="break"/g)).toHaveLength(1);
    expect(html).toContain('Side A — you');
    expect(html.match(/class="seg"/g)).toHaveLength(4);
  });

  it("puts the year, your name and your agents on the cover, escaped", () => {
    const cover = html.slice(html.indexOf('<section class="cover"'), html.indexOf('</section>', html.indexOf('<section class="cover"')));
    expect(cover).toContain('MERGETAPE &#39;26');
    expect(cover).toContain('<p class="artist">&lt;b&gt;&amp;</p>');
    expect(cover).toContain('tap or press');
    expect(cover).toContain('Side A — you');
  });

  it('uses the A×C tokens and fonts, inlined', () => {
    expect(html).toContain('--paper: #f3ead8');
    expect(html).toContain('--accent: #c0502e');
    expect(html).toMatch(/@font-face \{ font-family: "Source Serif 4"; src: url\(data:font\/woff;base64,/);
    expect(html).toContain('#abc1234');
  });

  it('draws the vinyl as SVG on the cover and the hero (and the back cover)', () => {
    expect(html.match(/<div class="vinyl"/g)).toHaveLength(2);
    expect(html).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
  });

  it('renders a friendly page when there are no cards', () => {
    const empty = renderHtml([], { displayName: 'Ada', year: 2026 });
    expect(empty).toContain('Nothing to show');
    expect(empty).not.toContain('<section class="cover"');
  });

  it('draws a card visual with the page colour variables, so it follows dark mode', () => {
    const withVisual: Card[] = [{
      ...base, id: 'orchestra', side: 'B', label: 'THE ORCHESTRA', big: '12', caption: 'agent sessions',
      visual: { kind: 'bars', bars: [{ value: 3, label: '<J>' }, { value: 0 }, { value: 5, accent: true }] },
    }];
    const page = renderHtml(withVisual, { displayName: 'Ada Example', year: 2026 });
    const viz = /<div class="viz"[^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<footer>/.exec(page)?.[1] ?? '';
    expect(viz).toContain('&lt;J&gt;');
    expect(viz).toContain('var(--accent)');
    expect(viz).toContain('var(--s3)');
    expect(viz).not.toMatch(/#[0-9a-f]{6}/i);
    expect(page).toMatch(/prefers-color-scheme: dark\) \{[^}]*--s3:/);
    expect(page).not.toContain('class="viz"></div>');
  });

  it('leaves out the visual box on cards without one', () => {
    expect(html).not.toContain('class="viz"');
  });
});

describe('split bar labels', () => {
  const page = (visual: Card['visual']) =>
    renderHtml([{ id: 'bug-feature', side: 'A', tag: 'SIDE A · 2026', hash: 'abc1234', label: 'X', command: '$ x', big: '1', caption: 'c', footer: 'f', track: 't', visual } as Card], { displayName: 'Ada', year: 2026 });

  it('says plain counts for count bars, never years', () => {
    const html = page({ kind: 'split', unit: 'count', parts: [{ label: 'bugs', value: 354 }, { label: 'features', value: 556, faded: true }] });
    expect(html).toContain('● 354 bugs');
    expect(html).toContain('○ 556 features');
    expect(html).not.toContain(' yr ');
    expect(html).not.toContain('round-the-clock');
  });

  it('keeps years and year ticks for hours', () => {
    const html = page({ kind: 'split', unit: 'hours', parts: [{ label: 'top-level', value: 22_067 }] });
    expect(html).toContain('● 2.5 yr top-level');
    expect(html).toContain('red ticks: each full year of round-the-clock work');
  });
});

describe('the animated page', () => {
  const deck = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Ada Example', drop: [], cards: 'all' });
  const page = renderHtml(deck, { displayName: 'Ada Example', year: 2026 });
  const script = /<script>([\s\S]*)<\/script>/.exec(page)![1]!;
  const css = /<style>([\s\S]*?)<\/style>/.exec(page)![1]!;

  it('embeds the same count-up functions as countUp.ts, and they give the same answers', () => {
    const src = /\/\*count-up\*\/([\s\S]*)\/\*end count-up\*\//.exec(script)![1]!;
    const embedded = new Function(`${src}\nreturn { countParts, countAt };`)() as { countParts: typeof countParts; countAt: typeof countAt };
    for (const text of ['23,524', '$170,249', '354 : 556', '86%', '2 days', '3,307 commits', '2.5 days', 'Mar 14', '2 AM', "MERGETAPE '26"]) {
      expect(embedded.countParts(text)).toEqual(countParts(text));
      for (const t of [0, 0.13, 0.5, 0.97, 1]) expect(embedded.countAt(text, t)).toBe(countAt(text, t));
    }
  });

  it('marks only quantity headlines to count up, and keeps their final text in the page (JavaScript off shows the real numbers)', () => {
    const bigs = [...page.matchAll(/<h2 class="big[^"]*"( data-count)?>([^<]*)<\/h2>/g)].map((m) => ({ count: !!m[1], text: m[2]! }));
    expect(bigs).toHaveLength(deck.length);
    for (const [k, b] of bigs.entries()) {
      expect(b.text).toBe(deck[k]!.big.replace(/&/g, '&amp;').replace(/'/g, '&#39;'));
      expect(b.count, deck[k]!.id).toBe(countsUp(deck[k]!));
    }
    expect(bigs.find((b, k) => deck[k]!.id === 'hero')).toEqual({ count: true, text: '15,400' });
    expect(bigs.filter((b) => b.count).length).toBeGreaterThan(8);
    expect(bigs.find((b, k) => deck[k]!.id === 'credits')!.count).toBe(false);
    // Without JavaScript the slides stack, and no piece is hidden: every motion rule needs the .play class the script adds.
    expect(page).toMatch(/<noscript><style>section \{ display: flex; position: relative;/);
    const hidden = css.split('\n').filter((l) => /animation:/.test(l) && !/section\.on \{ display: flex; animation: in/.test(l));
    for (const l of hidden) expect(l, l).toMatch(/section\.(play|on|cover\.play)|body\.paused/);
  });

  it('puts every motion behind prefers-reduced-motion: no-preference, and the script stops auto-advance under reduce', () => {
    const motion = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference) {'));
    expect(motion.length).toBeGreaterThan(0);
    const before = css.slice(0, css.indexOf('@media (prefers-reduced-motion: no-preference) {'));
    expect(before).not.toMatch(/@keyframes (grow|fill|sweep|pop|fade|spin)/);
    expect(before).not.toMatch(/data-anim/);
    expect(script).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
    expect(script).toMatch(/if \(!still\) requestAnimationFrame\(tick\)/);
  });

  it('auto-advances with a real-time progress fill, pauses on space or a middle tap, and still navigates', () => {
    expect(script).toContain(`s.classList.contains('card') ? ${CARD_MS} : ${BREAK_MS}`);
    expect(CARD_MS).toBe(5000);
    expect(BREAK_MS).toBe(2500);
    expect(script).toMatch(/style\.setProperty\('--fill'/);
    expect(css).toContain('transform: scaleX(var(--fill, 0))');
    expect(script).toMatch(/e\.key === ' '\) \{ e\.preventDefault\(\); if \(still\) show\(i \+ 1\); else pause\(!paused\); \}/);
    expect(script).toMatch(/else if \(still \|\| x > 2 \/ 3\) show\(i \+ 1\);\s*else pause\(!paused\);/);
    expect(script).toContain("document.body.classList.toggle('paused', on)");
    expect(css).toContain('body.paused section * { animation-play-state: paused !important; }');
    // Reaching the end stops: no wrap-around.
    expect(script).toContain('if (elapsed >= d && i < slides.length - 1) show(i + 1);');
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) expect(script).toContain(`'${key}'`);
  });

  it('marks chart pieces for the page to draw in, and spins a vinyl with print on its label', () => {
    for (const kind of ['grow', 'fill', 'sweep', 'pop', 'fade']) expect(page, kind).toContain(`data-anim="${kind}"`);
    expect(css).toContain('section.on .vinyl svg { animation: spin');
    expect(page.match(/fill-opacity="0.75"/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it('stays small: the player and its motion add well under 20 KB', () => {
    expect(script.length + css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference) {')).length).toBeLessThan(12_000);
  });
});

describe('band-role colours', () => {
  it('five clearly different colours, plan in the darkest (ink)', () => {
    expect(new Set(TINTS).size).toBe(5);
    expect(TINTS[0]).toBe(THEME.ink);
    // Every pair differs by at least 60 in some RGB channel: no two near-identical tans.
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    for (let i = 0; i < TINTS.length; i++) {
      for (let j = i + 1; j < TINTS.length; j++) {
        const [a, b] = [rgb(TINTS[i]!), rgb(TINTS[j]!)];
        expect(Math.max(...a.map((x, k) => Math.abs(x - b[k]!)))).toBeGreaterThanOrEqual(60);
      }
    }
  });

  it('every class colour follows the page theme in the HTML', () => {
    const card: Card = {
      id: 'band-roles', side: 'B', label: 'HOW YOU USE EACH AGENT', tag: 'SIDE B · 2026', command: '$ x', big: 'Claude on build', caption: 'c', footer: 'f', hash: 'abc1234',
      visual: { kind: 'stacked', legend: ['plan', 'build', 'fix', 'review', 'test'], rows: [{ label: 'Claude', parts: [1, 1, 1, 1, 1] }] },
    };
    const html = renderHtml([card], { displayName: 'Ada', year: 2026 });
    const viz = html.slice(html.indexOf('class="viz"'));
    for (const c of TINTS) expect(viz).not.toContain(c);
    for (const v of ['var(--ink)', 'var(--blue)', 'var(--accent)', 'var(--s2)', 'var(--scope)']) expect(viz).toContain(v);
  });
});
