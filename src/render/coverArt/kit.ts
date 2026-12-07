import type { Genre } from '../../genres.js';
import type { FontRole } from './type.js';

/**
 * A genre's kit for the Cover Art look: the inks and typefaces its scenes print with. Each genre has its own
 * set of scenes (scenes.ts); what they share is the cards' numbers and the way type is measured and placed.
 */
export type RapKit = {
  genre: 'hiphop';
  fonts: FontRole[];
  inks: { black: string; paper: string; red: string; blue: string; yellow: string; casing: string; cone: string; well: string; rim: string; pad: string; tile0: string; tile1: string };
  words: { presents: (agent: string) => string; stamp: string; flyer: string; flyerLine: string };
};
export type Kit = RapKit;

const RAP: RapKit = {
  genre: 'hiphop', fonts: ['mega', 'wide', 'title', 'voice', 'mono'],
  inks: {
    black: '#15130f', paper: '#f2ede3', red: '#ff4422', blue: '#2c40e3', yellow: '#ffd43b',
    casing: '#1b1a18', cone: '#2b2824', well: '#211e1a', rim: '#6f685d', pad: '#3a3731', tile0: '#e0d9ca', tile1: '#b9b0a0',
  },
  words: {
    presents: (agent) => `DJ ${agent.toUpperCase()} PRESENTS`,
    stamp: 'RAW · UNCUT', flyer: 'Block Party', flyerLine: 'ALL YEAR · YOUR TERMINAL · FREE ENTRY',
  },
};

/** Every kit. The tests draw them all, including one that isn't switched on yet. */
export const ALL_KITS: Kit[] = [RAP];
/** Genres drawn as album covers. The others keep the original look: a themed sleeve around a chart. */
const KITS = { hiphop: RAP } satisfies Partial<Record<Genre, Kit>>;
export type SleeveGenre = Exclude<Genre, keyof typeof KITS>;

/** The kit a genre is drawn with, or null for the original look. */
export const kitFor = (genre: Genre): Kit | null => (KITS as Partial<Record<Genre, Kit>>)[genre] ?? null;
/** For the original renderers, once `kitFor` has said no. */
export const asSleeve = (genre: Genre): SleeveGenre => {
  if (kitFor(genre)) throw new Error(`${genre} is drawn with its kit, not a sleeve`);
  return genre as SleeveGenre;
};
