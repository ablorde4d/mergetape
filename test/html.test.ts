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

  it('supports dark mode and keyboard plus tap navigation', () => {
    expect(html).toContain('prefers-color-scheme: dark');
    expect(html).toContain('ArrowRight');
    expect(html).toContain('ArrowLeft');
    expect(html).toMatch(/addEventListener\(['"]click/);
  });

  it('has one section per card plus a break before each side, and one progress segment per slide', () => {
    expect(html.match(/<section class="card /g)).toHaveLength(2);
    expect(html.match(/<section class="break"/g)).toHaveLength(1);
    expect(html).toContain('Side A — you');
    expect(html.match(/class="seg"/g)).toHaveLength(3);
  });

  it('uses the A×C tokens and fonts, inlined', () => {
    expect(html).toContain('--paper: #f3ead8');
    expect(html).toContain('--accent: #c0502e');
    expect(html).toMatch(/@font-face \{ font-family: "Source Serif 4"; src: url\(data:font\/woff;base64,/);
    expect(html).toContain('#abc1234');
  });

  it('draws the vinyl as SVG on the hero only (and the back cover)', () => {
    expect(html.match(/<div class="vinyl"/g)).toHaveLength(1);
    expect(html).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
  });

  it('renders a friendly page when there are no cards', () => {
    const empty = renderHtml([], { displayName: 'Ada', year: 2026 });
    expect(empty).toContain('Nothing to show');
  });
});
