export { classicalCover, classicalDivider } from './cover.js';
import { CLASSICAL_CARDS } from './cards.js';
import { mostLike, theProgram } from './cover.js';
import type { ClassicalScenes } from './frame.js';

export const CLASSICAL_SCENES: ClassicalScenes = { ...CLASSICAL_CARDS, musician: mostLike, 'liner-sheet': theProgram };
