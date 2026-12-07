import { describe, expect, it } from 'vitest';
import { buildCards, type Card } from '../src/cards.js';
import { GENRES, type Genre } from '../src/genres.js';
import type { SleeveGenre } from '../src/render/coverArt/kit.js';
import { renderHtml } from '../src/render/html.js';
import { renderCoverPng, renderPng } from '../src/render/png.js';
import { backdropSvg, badgeColors, emblemPlacement, emblemSvg, flipTheme, themeFor, THEMES, type EmblemData } from '../src/render/theme.js';
import { filterStats } from '../src/share.js';
import { sensitiveStats } from './fixtures/stats.js';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const size = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

const base = { tag: 'SIDE A · 2026', command: '$ git log', footer: 'Ada Example', hash: 'abc1234' };
const sampleDeck: Card[] = [
  {
    ...base,
    id: 'hero',
    side: 'A',
    label: 'THE SINGLE',
    big: '4,280',
    caption: 'commits · 78% feat. your agents',
    lines: [{ accent: 'feat', text: '(claude)', value: '2,410 · 56%' }],
  },
  {
    ...base,
    id: 'credits',
    side: 'A',
    label: 'THE CREDITS',
    big: 'Ada Example',
    caption: 'feat. Claude, Codex',
    visual: { kind: 'bars', bars: [{ value: 3, label: 'J' }, { value: 5, label: 'F', accent: true }] },
  },
  {
    ...base,
    id: 'back-cover',
    side: 'bonus',
    label: 'THE TRACKLIST',
    big: "MERGETAPE '26",
    caption: 'highlights',
  },
];

/** Rap is drawn as album covers (coverArt.test.ts); these are the genres with a themed sleeve. */
const SLEEVES = GENRES.filter((g): g is SleeveGenre => g !== 'hiphop' && g !== 'rnb' && g !== 'jazz');

describe('genre themes', () => {
  it('defines a complete palette, Satori-safe emblem (no <text>) and placement for every genre', () => {
    for (const genre of SLEEVES) {
      const t = themeFor(genre);
      expect(t).toBe(THEMES[genre]);
      expect(t.shades).toHaveLength(5);
      for (const story of [false, true]) {
        const p = emblemPlacement(genre, story);
        expect(p.width).toBeGreaterThan(0);
        expect(p.height).toBeGreaterThan(0);
        const svg = emblemSvg(genre, p.width, p.height);
        expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
        // Embedded data-URI SVGs must not use <text>, since resvg has no bundled fonts there.
        expect(svg).not.toContain('<text');
      }
      const bg = backdropSvg(genre, 1080, 1080);
      if (genre === 'mixed') expect(bg).toBeNull();
      else expect(bg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    }
  });

  it('applies each genre palette, emblem, backdrop and dark-mode policy in renderHtml', () => {
    const darkGenres: Genre[] = ['rock', 'electronic'];
    const lightGenres: Genre[] = ['mixed', 'classical'];

    for (const genre of SLEEVES) {
      const t = themeFor(genre);
      const html = renderHtml(sampleDeck, { displayName: 'Ada Example', year: 2026, genre });
      expect(html).toContain(`--paper: ${t.paper};`);
      expect(html).toContain(`--accent: ${t.accent};`);
      expect(html).toContain(`--scope: ${t.scope};`);
      // Same three places as vinyl: cover, hero and back-cover (not credits).
      expect(html.match(/<div class="vinyl"/g)).toHaveLength(3);
      // Visual uses CSS variables, never hardcoded hex colours.
      const viz = /<div class="viz"[^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<footer>/.exec(html)?.[1] ?? '';
      expect(viz).toContain('var(--accent)');
      expect(viz).not.toMatch(/#[0-9a-f]{6}/i);
      if (genre === 'mixed') expect(html).not.toContain('class="backdrop"');
      else expect(html).toContain('class="backdrop"');
      if (darkGenres.includes(genre)) expect(html).not.toContain('prefers-color-scheme: dark');
      if (lightGenres.includes(genre)) expect(html).toContain('prefers-color-scheme: dark');
    }

    // Genre-specific emblem animations inside prefers-reduced-motion: no-preference.
    expect(renderHtml(sampleDeck, { displayName: 'Ada', year: 2026, genre: 'electronic' })).toContain('section.on .vinyl .strobe');
    expect(renderHtml(sampleDeck, { displayName: 'Ada', year: 2026, genre: 'rock' })).not.toContain('section.on .vinyl svg { animation: spin');
  });

  it('renders distinct valid PNGs and covers for every genre', async () => {
    const deck = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Ada Example', drop: [], cards: ['hero', 'credits'] });
    const hero = deck.find((c) => c.id === 'hero')!;
    const credits = deck.find((c) => c.id === 'credits')!;
    const mixedHero = await renderPng(hero, 'square', 1, 'mixed');
    const mixedCredits = await renderPng(credits, 'square', 1, 'mixed');
    const mixedCover = await renderCoverPng(deck, { displayName: 'Ada Example', year: 2026, genre: 'mixed' });

    for (const genre of SLEEVES) {
      const sq = await renderPng(hero, 'square', 1, genre);
      const st = await renderPng(hero, 'story', 1, genre);
      const cr = await renderPng(credits, 'square', 1, genre);
      const cov = await renderCoverPng(deck, { displayName: 'Ada Example', year: 2026, genre });
      for (const buf of [sq, st, cr, cov]) expect(buf.subarray(0, 8).equals(SIGNATURE)).toBe(true);
      expect(size(sq)).toEqual({ width: 1080, height: 1080 });
      expect(size(st)).toEqual({ width: 1080, height: 1920 });
      expect(size(cov)).toEqual({ width: 1080, height: 1920 });
      if (genre !== 'mixed') {
        expect(sq.equals(mixedHero)).toBe(false);
        expect(cr.equals(mixedCredits)).toBe(false);
        expect(cov.equals(mixedCover)).toBe(false);
      }
    }
  });

  it('generative emblems reflect agent shares, monthly EQ and MP4 rotation without <text>', () => {
    const agentShares = [0.85, 0.1, 0.05];
    const monthly = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 0.8, 0.5];
    for (const [genre, data] of [['mixed', { agentShares }], ['electronic', { monthly }]] as const) {
      const base = emblemSvg(genre, 600, 600);
      const personalised = emblemSvg(genre, 600, 600, { data: { ...data } as EmblemData });
      const rotating = emblemSvg(genre, 600, 600, { data: { ...data, progress: 0.5 } as EmblemData });
      expect(personalised, genre).not.toBe(base);
      expect(rotating, genre).not.toBe(personalised);
      expect(rotating, genre).toContain('rotate(');
      expect(personalised, genre).not.toContain('<text');
    }

    for (const genre of SLEEVES) {
      const t = themeFor(genre);
      const flipped = flipTheme(t);
      expect(flipped.paper).toBe(t.accent);
      expect(flipped.ink).toBe(t.flipInk);
      const bc = badgeColors(t);
      expect(bc.bg).not.toBe(bc.fg);
    }
  });
});
