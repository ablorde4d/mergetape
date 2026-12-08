export { mixedCover, mixedDivider } from './cover.js';
import { MIXED_CARDS } from './cards.js';
import { mostLike, sleeveIndex } from './cover.js';
import type { MixedScenes } from './frame.js';

export const MIXED_SCENES: MixedScenes = { ...MIXED_CARDS, musician: mostLike, 'liner-sheet': sleeveIndex };
