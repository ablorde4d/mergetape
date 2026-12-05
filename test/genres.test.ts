import { describe, expect, it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { archetypeFor, ARTISTS, GENRES, parseGenres } from '../src/genres.js';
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

  it('has a distinct artist for every archetype in every genre', () => {
    const ids = MUSICIANS.filter((m) => m.id !== 'fallback').map((m) => m.id).sort();
    for (const g of GENRES.filter((x) => x !== 'mixed')) {
      const map = ARTISTS[g as Exclude<typeof g, 'mixed'>];
      expect(Object.keys(map).sort()).toEqual(ids);
      const artists = Object.values(map);
      expect(new Set(artists).size).toBe(artists.length);
    }
  });

  it('tailors genre-specific archetype names so Lil Wayne in hip-hop is not called Three-Chord Punk', () => {
    expect(archetypeFor('punk', 'hiphop')).toBe('The Double-Time MC');
    expect(archetypeFor('punk', 'jazz')).toBe('The Bebop Sprinter');
    expect(archetypeFor('punk', 'rock')).toBe('The Three-Chord Punk');
    expect(archetypeFor('punk', 'mixed')).toBe('The Three-Chord Punk');
    const stats = filterStats(
      { ...sensitiveStats(), musician: { id: 'punk', runnerUp: 'conductor' }, musicianScores: [{ id: 'punk', score: 2.4 }, { id: 'conductor', score: 2.1 }] },
      'minimal',
      { showSpend: false },
    );
    const hiphop = buildCards(stats, { displayName: 'Ada', drop: [], cards: 'all', genre: 'hiphop' }).find((c) => c.id === 'musician')!;
    expect(hiphop.big).toBe('Lil Wayne');
    expect(hiphop.lines![0]!.text).toBe('The Double-Time MC');
  });

  it("names the musician card's artists from the first genre", () => {
    const stats = filterStats({ ...sensitiveStats(), musician: { id: 'conductor', runnerUp: 'punk' }, musicianScores: [{ id: 'conductor', score: 2 }, { id: 'punk', score: 1.5 }] }, 'minimal', { showSpend: false });
    const card = (genre?: 'hiphop' | 'classical') => buildCards(stats, { displayName: 'Ada', drop: [], cards: 'all', ...(genre ? { genre } : {}) }).find((c) => c.id === 'musician')!;
    expect(card('hiphop')).toMatchObject({ big: 'Dr. Dre', lines: [{ text: 'The Conductor' }, { text: 'Lil Wayne' }] });
    expect(card('classical').big).toBe('Leonard Bernstein');
    expect(card().big).toBe('Quincy Jones');
  });
});
