/**
 * Regenerates the README's example cards (docs/examples) from the test fixture's made-up year, so the
 * README never shows anyone's real data. Run: npm run examples
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { DEFAULT_GENRE } from '../src/genres.js';
import { renderPng } from '../src/render/png.js';
import { filterStats } from '../src/share.js';
import { sensitiveStats } from '../test/fixtures/stats.js';

it('writes the example cards', async () => {
  const stats = filterStats(sensitiveStats(), 'minimal', { showSpend: false });
  const cards = buildCards(stats, { displayName: 'Ada Example', drop: [], cards: 'all', genre: DEFAULT_GENRE });
  for (const id of ['hero', 'golden-hour', 'musician', 'orchestra', 'streak', 'liner-sheet']) {
    const card = cards.find((c) => c.id === id)!;
    writeFileSync(fileURLToPath(new URL(`../docs/examples/${id}-square.png`, import.meta.url)), await renderPng(card, 'square', 1, DEFAULT_GENRE));
  }
});
