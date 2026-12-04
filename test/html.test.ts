import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.js';
import { renderHtml } from '../src/render/html.js';

const base = { tag: 'SIDE A · 2026', command: '$ git log', footer: 'f', hash: 'abc1234' };
const cards: Card[] = [
  { ...base, id: 'hero', side: 'A', label: "MERGETAPE '26", big: '1,234', caption: 'commits · 75% feat. your agents' },
  { ...base, id: 'credits', side: 'A', label: 'THE CREDITS', big: '<b>&', caption: '(feat. Claude, Codex)' },
];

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
