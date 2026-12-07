export { metalCover, metalDivider } from './cover.js';
import { METAL_CARDS } from './cards.js';
import { mostLike, readoutCard } from './cover.js';
import type { MetalScenes } from './frame.js';

export const METAL_SCENES: MetalScenes = { ...METAL_CARDS, musician: mostLike, 'liner-sheet': readoutCard };
