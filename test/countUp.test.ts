import { describe, expect, it } from 'vitest';
import { countAt, countParts, countsUp } from '../src/render/countUp.js';

/** Every number in `text`, commas dropped. */
const numbers = (text: string) => [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, '')));

describe('countParts', () => {
  it('parses the headline shapes the cards use', () => {
    expect(countParts('23,524')).toEqual([{ n: 23524, dec: 0, comma: true }]);
    expect(countParts('$170,249')).toEqual(['$', { n: 170249, dec: 0, comma: true }]);
    expect(countParts('354 : 556')).toEqual([{ n: 354, dec: 0, comma: false }, ' : ', { n: 556, dec: 0, comma: false }]);
    expect(countParts('86%')).toEqual([{ n: 86, dec: 0, comma: false }, '%']);
    expect(countParts('2 days')).toEqual([{ n: 2, dec: 0, comma: false }, ' days']);
    expect(countParts('3,307 commits')).toEqual([{ n: 3307, dec: 0, comma: true }, ' commits']);
    expect(countParts('2.5 days')).toEqual([{ n: 2.5, dec: 1, comma: false }, ' days']);
    expect(countParts('1,234.75')).toEqual([{ n: 1234.75, dec: 2, comma: true }]);
  });

  it('leaves alone anything that is not a quantity: dates, clock times, names, the album title', () => {
    for (const text of ["MERGETAPE '26", 'Mar 14', 'Jan 2 → Dec 1', '2 AM', '11 PM', '3:12 AM', 'Claude on review', 'GPT-5 on build', 'private-repo', 'src/', '2pac', '', '12 :', '$', 'Ada Example']) {
      expect(countParts(text), text).toBeNull();
    }
  });

  it('cards whose headline someone named never count, even when it looks like a number', () => {
    expect(countsUp({ id: 'hero', big: '1,284' })).toBe(true);
    expect(countsUp({ id: 'projects', big: '7 albums' })).toBe(true);
    expect(countsUp({ id: 'biggest-day', big: 'Mar 14' })).toBe(false);
    for (const id of ['credits', 'magnum-opus', 'musician', 'band-roles']) expect(countsUp({ id, big: '42 Wallaby' }), id).toBe(false);
  });
});

describe('countAt', () => {
  const samples = ['23,524', '$170,249', '354 : 556', '86%', '2 days', '3,307 commits', '2.5 days', '1,234.75', '0'];

  it('keeps the format at every step and lands on the exact text', () => {
    expect(countAt('23,524', 0)).toBe('0');
    expect(countAt('$170,249', 0.5)).toBe('$85,124');
    expect(countAt('354 : 556', 0.5)).toBe('177 : 278');
    expect(countAt('86%', 0.5)).toBe('43%');
    expect(countAt('3,307 commits', 0.5)).toBe('1,653 commits');
    expect(countAt('2.5 days', 0.5)).toBe('1.2 days');
    expect(countAt('1,234.75', 0.999)).toBe('1,233.51');
    for (const s of samples) {
      expect(countAt(s, 1)).toBe(s);
      expect(countAt(s, 7)).toBe(s);
    }
  });

  it('never shows a number above its final value, and never goes backwards', () => {
    for (const s of samples) {
      const final = numbers(s);
      let prev = final.map(() => -1);
      for (let k = 0; k <= 200; k++) {
        const now = numbers(countAt(s, k / 200));
        expect(now).toHaveLength(final.length);
        now.forEach((v, j) => {
          expect(v).toBeLessThanOrEqual(final[j]!);
          expect(v).toBeGreaterThanOrEqual(prev[j]!);
        });
        prev = now;
      }
    }
  });

  it('returns non-quantities unchanged at any step', () => {
    expect(countAt('Mar 14', 0)).toBe('Mar 14');
    expect(countAt('2 AM', 0.3)).toBe('2 AM');
    expect(countAt('23,524', -1)).toBe('0');
  });
});
