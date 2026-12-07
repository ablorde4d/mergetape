export { jazzCover, jazzDivider } from './cover.js';
import { linerNotes, mostLike } from './cover.js';
import type { JazzScenes } from './frame.js';
import { JAZZ_SIDE_A } from './sideA.js';

export const JAZZ_SCENES: JazzScenes = { ...JAZZ_SIDE_A, musician: mostLike, 'liner-sheet': linerNotes };
