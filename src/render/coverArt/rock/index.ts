export { rockCover, rockDivider } from './cover.js';
import { ROCK_CARDS } from './cards.js';
import { mostLike, theZine } from './cover.js';
import type { RockScenes } from './frame.js';

export const ROCK_SCENES: RockScenes = { ...ROCK_CARDS, musician: mostLike, 'liner-sheet': theZine };
