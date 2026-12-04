import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.js';
import { renderPng } from '../src/render/png.js';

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

  it('renders a 1080×1920 story card', async () => {
    const png = await renderPng({ ...hero, id: 'night-owl', big: '3:12 AM', caption: 'May 4 · example-app' }, 'story');
    expect(size(png)).toEqual({ width: 1080, height: 1920 });
  });

  it('shrinks long values instead of throwing', async () => {
    const big = 'A'.repeat(40);
    expect(big).toHaveLength(40);
    const png = await renderPng({ ...hero, id: 'credits', big, caption: '(feat. Claude, Codex, Gemini, Aider, Llama)' }, 'square');
    expect(size(png).width).toBe(1080);
  });
});
