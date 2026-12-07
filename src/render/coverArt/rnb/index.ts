export { rnbCover, rnbDivider } from './cover.js';
import { quietStorm, afterHours } from './city.js';
import { RNB_SIDE_A } from './sideA.js';
import { RNB_SIDE_B } from './sideB.js';
import { backingVocals, letter, mostLike, theSingle } from './singles.js';
import type { RnbScenes } from './frame.js';

export const RNB_SCENES: RnbScenes = { hero: theSingle, ...RNB_SIDE_A, ...RNB_SIDE_B, 'golden-hour': quietStorm, 'night-owl': afterHours, orchestra: backingVocals, musician: mostLike, 'liner-sheet': letter };
