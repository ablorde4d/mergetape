import { describe, expect, it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { ARTISTS, GENRES, parseGenres } from '../src/genres.js';
import { MUSICIANS } from '../src/musicians.js';
import { filterStats } from '../src/share.js';
import { sensitiveStats } from './fixtures/stats.js';

describe('genres', () => {
  it('reads a list in any spelling, keeps order, drops repeats', () => {
    expect(parseGenres(['rap,R&B', ' jazz ', 'Hip-Hop', 'classical'])).toEqual(['hiphop', 'rnb', 'jazz', 'classical']);
    expect(parseGenres([])).toEqual([]);
  });

  it('names the valid genres when one is unknown', () => {
    expect(() => parseGenres(['polka'])).toThrow(/Unknown genre "polka": use any of mixed, hiphop/);
  });

  it('has an artist for every archetype in every genre', () => {
    const ids = MUSICIANS.filter((m) => m.id !== 'fallback').map((m) => m.id).sort();
    for (const g of GENRES.filter((x) => x !== 'mixed')) expect(Object.keys(ARTISTS[g as Exclude<typeof g, 'mixed'>]).sort()).toEqual(ids);
  });

  it("names the musician card's artists from the first genre", () => {
    const stats = filterStats({ ...sensitiveStats(), musician: { id: 'conductor', runnerUp: 'punk' }, musicianScores: [{ id: 'conductor', score: 2 }, { id: 'punk', score: 1.5 }] }, 'minimal', { showSpend: false });
    const card = (genre?: 'hiphop' | 'classical') => buildCards(stats, { displayName: 'Ada', drop: [], cards: 'all', ...(genre ? { genre } : {}) }).find((c) => c.id === 'musician')!;
    expect(card('hiphop')).toMatchObject({ big: 'Dr. Dre', lines: [{ text: 'The Conductor' }, { text: 'Lil Wayne' }] });
    expect(card('classical').big).toBe('Leonard Bernstein');
    expect(card().big).toBe('Quincy Jones');
  });
});
