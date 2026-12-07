export { electronicCover, electronicDivider } from './cover.js';
import { ELECTRONIC_CARDS } from './cards.js';
import { mostLike, readoutCard } from './cover.js';
import type { ElectronicScenes } from './frame.js';

export const ELECTRONIC_SCENES: ElectronicScenes = { ...ELECTRONIC_CARDS, musician: mostLike, 'liner-sheet': readoutCard };
