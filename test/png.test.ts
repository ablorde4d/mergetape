import { describe, expect, it } from 'vitest';
import { buildCards, type Card } from '../src/cards.js';
import { clip, fitSize, renderCoverPng, renderPng } from '../src/render/png.js';
import { filterStats } from '../src/share.js';
import { sensitiveStats } from './fixtures/stats.js';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const size = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

const hero: Card = {
  id: 'hero', side: 'A', label: 'THE SINGLE', tag: 'SIDE A · 2026', command: '$ git log', big: '15,400',
  caption: 'commits · 75% feat. your agents', footer: 'f', hash: 'abc1234',
};

describe('renderPng', () => {
  it('renders a 1080×1080 square card', async () => {
    const png = await renderPng(hero, 'square');
    expect(png.subarray(0, 8).equals(SIGNATURE)).toBe(true);
    expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(size(png)).toEqual({ width: 1080, height: 1080 });
  });

  it('renders every card of the deck at both sizes without throwing', async () => {
    const deck = buildCards(filterStats(sensitiveStats(), 'full', { showSpend: true }), { displayName: 'Ada Example', drop: [], cards: 'all' });
    expect(deck).toHaveLength(28);
    for (const card of deck) {
      expect(size(await renderPng(card, 'square'))).toEqual({ width: 1080, height: 1080 });
      expect(size(await renderPng(card, 'story'))).toEqual({ width: 1080, height: 1920 });
    }
  }, 60_000);

  it('shrinks long values to fit instead of throwing', async () => {
    const long: Card = {
      ...hero, id: 'credits', big: 'A'.repeat(60), caption: 'x '.repeat(200), command: `$ ${'y'.repeat(300)}`, footer: 'z'.repeat(300),
      lines: Array.from({ length: 20 }, (_, i) => ({ accent: 'feat', text: `(${'w'.repeat(120)})`, value: `${i} ${'v'.repeat(80)}` })),
    };
    for (const s of ['square', 'story'] as const) expect(size(await renderPng(long, s)).width).toBe(1080);
    expect(fitSize('A'.repeat(60), 936, 230)).toBeLessThan(fitSize('15,400', 936, 230));
    expect(fitSize('15,400', 936, 230)).toBe(230);
    expect(clip('abcdefghij', 6 * 10 * 0.6, 10)).toBe('abcde…');
    expect(clip('short', 600, 10)).toBe('short');
  });
});

describe('MP4 frames', () => {
  const deck = buildCards(filterStats(sensitiveStats(), 'minimal'), { displayName: 'Ada Example', drop: [], cards: 'default' });

  it('a partly drawn card is the same size as the card, differs from it, and progress 1 is the card itself', async () => {
    const card = deck.find((c) => c.id === 'hero')!;
    const done = await renderPng(card, 'story');
    expect((await renderPng(card, 'story', 1)).equals(done)).toBe(true);
    const half = await renderPng(card, 'story', 0.5);
    expect(size(half)).toEqual({ width: 1080, height: 1920 });
    expect(half.equals(done)).toBe(false);
  });

  it('counts the headline up in a motion frame; a headline that is not a quantity never changes', async () => {
    expect((await renderPng(hero, 'story', 0.5)).equals(await renderPng(hero, 'story'))).toBe(false);
    const day: Card = { ...hero, id: 'biggest-day', big: 'Mar 14' };
    const done = await renderPng(day, 'story');
    for (const p of [0, 0.5]) expect((await renderPng(day, 'story', p)).equals(done)).toBe(true);
  });

  it('draws the cover at story size', async () => {
    const cover = await renderCoverPng(deck, { displayName: 'Ada Example', year: 2026 });
    expect(cover.subarray(0, 8).equals(SIGNATURE)).toBe(true);
    expect(size(cover)).toEqual({ width: 1080, height: 1920 });
    expect(size(await renderCoverPng([], { displayName: 'x'.repeat(200), year: 2026 }))).toEqual({ width: 1080, height: 1920 });
  });
});
