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
  const cards = buildCards(filterStats(sensitiveStats(), 'minimal', { showSpend: false }), { displayName: 'Ada Example', drop: [], cards: 'all' });
  for (const id of ['hero', 'orchestra']) {
    const card = cards.find((c) => c.id === id)!;
    for (const size of ['square', 'story'] as const) {
      writeFileSync(fileURLToPath(new URL(`../docs/examples/${id}-${size}.png`, import.meta.url)), await renderPng(card, size));
    }
  }
});
