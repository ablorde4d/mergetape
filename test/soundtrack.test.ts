import { describe, expect, it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { PLAYER_SCRIPT } from '../src/render/player.js';
import { renderHtml } from '../src/render/html.js';
import { filterStats } from '../src/share.js';
import { composeSoundtrack } from '../src/soundtrack.js';
import type { YearStats } from '../src/stats.js';
import { CANARIES, sensitiveStats } from './fixtures/stats.js';

const score = (over: Partial<YearStats> = {}) => composeSoundtrack(filterStats({ ...sensitiveStats(), ...over }, 'minimal', { showSpend: false }))!;

describe('composeSoundtrack', () => {
  it('is the same song every time for the same year', () => {
    expect(score()).toEqual(score());
  });

  it('gives each credited agent its own instrument, loudest for the most commits', () => {
    const s = score();
    expect(s.voices.map((v) => [v.agent, v.voice])).toEqual([['Claude', 'piano'], ['Codex', 'bass']]);
    expect(s.voices[0]!.level).toBeGreaterThan(s.voices[1]!.level);
  });

  it('two bars per month, with the drop in the busiest month', () => {
    const monthly = [1, 2, 3, 4, 5, 6, 7, 50, 9, 10, 11, 12];
    const s = score({ monthly });
    expect(s.bars).toHaveLength(24);
    expect(s.bars.filter((b) => b.drop)).toEqual([expect.objectContaining({ energy: 1 })]);
    expect(s.bars.findIndex((b) => b.drop)).toBe(14);
  });

  it('takes its groove from the musician, its mood from the genre and its tempo from the pace', () => {
    const conductor = score({ musician: { id: 'conductor', runnerUp: null } });
    expect(conductor.arrangements[0]!.style).toBe('swing');
    expect(score({ musician: { id: 'ambient', runnerUp: null } }).arrangements[0]!.style).toBe('ambient');
    expect(score({ genre: [{ prefix: 'fix', pct: 60 }, { prefix: 'feat', pct: 30 }] }).mode).toBe('minor');
    expect(score({ genre: [{ prefix: 'feat', pct: 60 }, { prefix: 'fix', pct: 30 }] }).mode).toBe('major');
    const slow = score({ musician: { id: 'conductor', runnerUp: null }, activeDays: 300, commits: { ...sensitiveStats().commits, total: 300 } });
    expect(slow.arrangements[0]!.bpm).toBeLessThan(conductor.arrangements[0]!.bpm);
    expect(slow.arrangements[0]!.bpm).toBeGreaterThanOrEqual(96);
  });

  it('arranges the song once per chosen genre, each with its own groove and tempo range', () => {
    const stats = filterStats(sensitiveStats(), 'minimal', { showSpend: false });
    const s = composeSoundtrack(stats, ['hiphop', 'rnb', 'jazz', 'classical'])!;
    expect(s.arrangements.map((a) => [a.genre, a.label, a.style])).toEqual([
      ['hiphop', 'hip-hop', 'boombap'], ['rnb', 'R&B', 'rnb'], ['jazz', 'jazz', 'jazz'], ['classical', 'classical', 'classical'],
    ]);
    const hiphop = s.arrangements[0]!.bpm;
    expect(hiphop).toBeGreaterThanOrEqual(84);
    expect(hiphop).toBeLessThanOrEqual(98);
    expect(composeSoundtrack(stats, ['rock'])!.arrangements[0]!.style).toBe('backbeat');
    expect(composeSoundtrack(stats)!.arrangements.map((a) => a.genre)).toEqual(['mixed']);
  });

  it('goes lo-fi for late-night years', () => {
    expect(score({ nightOwl: { commits: 500, pct: 25 } }).lofi).toBe(true);
    expect(score({ nightOwl: { commits: 50, pct: 5 } }).lofi).toBe(false);
  });

  it('has no song without commits', () => {
    expect(composeSoundtrack(filterStats({ ...sensitiveStats(), commits: { total: 0, solo: 0, withAgents: 0, agentAuthored: 0, unattributedAgent: 0, unnamedAgent: 0 } }, 'minimal', { showSpend: false }))).toBeNull();
  });

  it('carries no private text', () => {
    const text = JSON.stringify(score());
    for (const c of CANARIES) expect(text).not.toContain(c);
  });
});

describe('story page soundtrack', () => {
  const stats = filterStats(sensitiveStats(), 'minimal', { showSpend: false });
  const cards = buildCards(stats, { displayName: 'Ada', drop: [] });

  it('adds play and download buttons with the score, and keeps "<" out of the inline JSON', () => {
    const html = renderHtml(cards, { displayName: 'Ada', year: 2026, soundtrack: { ...composeSoundtrack(stats)!, voices: [{ agent: '</script>', voice: 'piano', level: 1 }] } });
    expect(html).toContain('id="play"');
    expect(html).toContain('data-name="mergetape-2026.wav"');
    expect(html).not.toContain('"agent":"</script>"');
    expect(html).toContain('\\u003c/script>');
  });

  it('offers a genre switch only when there is more than one arrangement', () => {
    const one = renderHtml(cards, { displayName: 'Ada', year: 2026, soundtrack: composeSoundtrack(stats) });
    expect(one).not.toContain('id="genre"');
    const many = renderHtml(cards, { displayName: 'Ada', year: 2026, soundtrack: composeSoundtrack(stats, ['hiphop', 'rnb']) });
    expect(many).toContain('<button type="button" data-i="0" aria-pressed="true">hip-hop</button>');
    expect(many).toContain('data-i="1" aria-pressed="false">R&amp;B</button>');
  });

  it('leaves the player out with no soundtrack', () => {
    const html = renderHtml(cards, { displayName: 'Ada', year: 2026 });
    expect(html).not.toContain('id="play"');
    expect(html).not.toContain('mergetapeRender');
  });

  it('ships a player script that parses', () => {
    expect(() => new Function(PLAYER_SCRIPT)).not.toThrow();
  });
});
