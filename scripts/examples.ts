/**
 * Regenerates the README's example cards (docs/examples) from the test fixture's made-up year, so the
 * README never shows anyone's real data. Run: npm run examples
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { renderPng } from '../src/render/png.js';
import { filterStats } from '../src/share.js';
import { sensitiveStats } from '../test/fixtures/stats.js';

it('writes the example cards', async () => {
  const stats = filterStats(sensitiveStats(), 'minimal', { showSpend: false });
  const cards = buildCards(stats, { displayName: 'Ada Example', drop: [], cards: 'all' });
  const hiphop = buildCards(stats, { displayName: 'Ada Example', drop: [], cards: 'all', genre: 'hiphop' });
  const shots: [string, 'square' | 'story', typeof cards][] = [
    ['hero', 'square', cards], ['credits', 'square', cards], ['orchestra', 'square', cards], ['studio-time', 'square', cards],
    ['musician', 'square', hiphop], ['back-cover', 'square', hiphop],
  ];
  for (const [id, size, deck] of shots) {
    const card = deck.find((c) => c.id === id)!;
    writeFileSync(fileURLToPath(new URL(`../docs/examples/${id}-${size}.png`, import.meta.url)), await renderPng(card, size));
  }
});
