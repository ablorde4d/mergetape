import { describe, expect, it } from 'vitest';
import { buildCards, type Card } from '../src/cards.js';
import { countAt, countParts, countsUp } from '../src/render/countUp.js';
import { BREAK_MS, CARD_MS, renderHtml } from '../src/render/html.js';
import { filterStats } from '../src/share.js';
import { sensitiveStats } from './fixtures/stats.js';
import { toHtml } from '../src/render/nodes.js';
import { TINTS, visualNode } from '../src/render/visuals.js';
import { THEME } from '../src/render/theme.js';

const built = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: '<b>&', drop: [], cards: ['hero', 'credits'], genre: 'mixed' });
const cards: Card[] = built;

describe('renderHtml: the credits card', () => {
  it('shows the "no agent on record" row and what it means', () => {
    const deck = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Ada Example', drop: [], cards: ['hero', 'credits'], genre: 'mixed' });
    const page = renderHtml(deck, { displayName: 'Ada Example', year: 2026 });
    const plain = page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(plain).toContain('No agent on record');
    expect(plain).toContain('no agent on record = no co-author line, agent branch or agent session at commit time');
    expect(plain).toContain('with no agent on record');
    expect(plain).not.toContain('no agent found');
  });
});

describe('renderHtml', () => {
  const html = renderHtml(cards, { displayName: '<b>&', year: 2026 });

  it('contains every card, HTML-escaped', () => {
    expect(html).toContain('15,400');
    expect(html).toContain('Claude');
    expect(html).toContain('&lt;B&gt;&amp;');
    expect(html).not.toContain('<b>&');
    expect(html).toContain("MERGETAPE '26");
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
    expect(html.indexOf('<section class="cover art"')).toBeGreaterThan(-1);
    expect(html.indexOf('<section class="cover art"')).toBeLessThan(html.indexOf('<section class="break art"'));
    expect(html.match(/<section class="card /g)).toHaveLength(2);
    expect(html.match(/<section class="break art"/g)).toHaveLength(1);
    expect(html).toContain('Side A — you');
    expect(html.match(/class="seg"/g)).toHaveLength(4);
  });

  it("puts the year, your name and your agents on the cover, escaped", () => {
    const cover = html.slice(html.indexOf('<section class="cover art"'), html.indexOf('</section>', html.indexOf('<section class="cover art"')));
    expect(cover).toContain("MERGETAPE '26");
    expect(cover).toContain('&lt;B&gt;&amp;');
    expect(cover).toContain('tap or press');
    expect(cover).toContain('feat. Claude');
  });

  it('inlines the kit fonts and shows each card fingerprint', () => {
    expect(html).toMatch(/@font-face \{ font-family: "MT Hand"; src: url\(data:font\/woff;base64,/);
    expect(html).toMatch(/@font-face \{ font-family: "MT Courier"; src: url\(data:font\/woff;base64,/);
    expect(html).toContain(`#${cards[0]!.hash}`);
  });

  it('renders a friendly page when there are no cards', () => {
    const empty = renderHtml([], { displayName: 'Ada', year: 2026 });
    expect(empty).toContain('Nothing to show');
    expect(empty).not.toContain('<section class="cover');
  });
});

describe('split bar labels', () => {
  const htmlOf = (visual: NonNullable<Card['visual']>) => toHtml(visualNode(visual, { width: 904, height: 700, text: 30 }));

  it('says plain counts for count bars, never years', () => {
    const html = htmlOf({ kind: 'split', unit: 'count', parts: [{ label: 'bugs', value: 354 }, { label: 'features', value: 556, faded: true }] });
    expect(html).toContain('● 354 bugs');
    expect(html).toContain('○ 556 features');
    expect(html).not.toContain(' yr ');
    expect(html).not.toContain('round-the-clock');
  });

  it('keeps years and year ticks for hours', () => {
    const html = htmlOf({ kind: 'split', unit: 'hours', parts: [{ label: 'top-level', value: 22_067 }] });
    expect(html).toContain('● 2.5 yr top-level');
    expect(html).toContain('red ticks: each full year of round-the-clock work');
  });
});

describe('the animated page', () => {
  const deck = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Ada Example', drop: [], cards: 'all', genre: 'mixed' });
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

  it('marks quantity headlines to count up and keeps their final text in the page (JavaScript off shows the real numbers)', () => {
    const counting = [...page.matchAll(/<div class="big" data-count[^>]*>([^<]*)<\/div>/g)].map((m) => m[1]!);
    expect(counting).toContain('15,400');
    expect(counting.length).toBeGreaterThan(8);
    expect(countsUp(deck.find((c) => c.id === 'hero')!)).toBe(true);
    expect(countsUp(deck.find((c) => c.id === 'credits')!)).toBe(false);
    // Without JavaScript the slides stack, and no piece is hidden: every motion rule needs the .play or .on class.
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

  it('marks animated pieces and loop keyframes on the page', () => {
    for (const kind of ['slide', 'fade', 'spin', 'slap']) expect(page, kind).toContain(`data-anim="${kind}"`);
    for (const loop of ['spin', 'sway', 'xfade']) expect(page, loop).toContain(`data-loop="${loop}"`);
  });

  it('stays small: the player and its motion add well under 25 KB', () => {
    const motion = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference) {'), css.indexOf('@font-face { font-family: "MT'));
    const loops = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: no-preference) {'));
    expect(script.length + motion.length + loops.length).toBeLessThan(25_000);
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
    const html = toHtml(visualNode({ kind: 'stacked', legend: ['plan', 'build', 'fix', 'review', 'test'], rows: [{ label: 'Claude', parts: [1, 1, 1, 1, 1] }] }, { width: 904, height: 700, text: 30 }), {
      [THEME.ink]: 'var(--ink)', [THEME.blue]: 'var(--blue)', [THEME.accent]: 'var(--accent)', [THEME.shades[2]]: 'var(--s2)', [THEME.scope]: 'var(--scope)',
    });
    for (const c of TINTS) expect(html).not.toContain(c);
    for (const v of ['var(--ink)', 'var(--blue)', 'var(--accent)', 'var(--s2)', 'var(--scope)']) expect(html).toContain(v);
  });
});
