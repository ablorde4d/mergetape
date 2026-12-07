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
export type RnbKit = {
  genre: 'rnb';
  fonts: FontRole[];
  /** For type, rules and flat shapes. Painted grounds (satin, skies, petals) mix their own tints of these. */
  inks: { night: string; plum: string; violet: string; lilac: string; rose: string; wine: string; deep: string; navy: string; teal: string; umber: string; amber: string; cream: string; gold: string; paper: string };
};
export type Kit = RapKit | RnbKit;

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

const RNB: RnbKit = {
  genre: 'rnb', fonts: ['didone', 'didoneText', 'script', 'mono'],
  inks: {
    night: '#0e0619', plum: '#1a0b2e', violet: '#5b2a92', lilac: '#8d5bc4', rose: '#b5303c', wine: '#43101a', deep: '#1f0a10',
    navy: '#0a1230', teal: '#082328', umber: '#24120a', amber: '#ffa573', cream: '#f7ede4', gold: '#e0b058', paper: '#f6ead9',
  },
};

/** Every kit. The tests draw them all, including one that isn't switched on yet. */
export const ALL_KITS: Kit[] = [RAP, RNB];
/** Genres drawn as album covers. The others keep the original look: a themed sleeve around a chart. */
const KITS = { hiphop: RAP, rnb: RNB } satisfies Partial<Record<Genre, Kit>>;
export type SleeveGenre = Exclude<Genre, keyof typeof KITS>;

/** The kit a genre is drawn with, or null for the original look. */
export const kitFor = (genre: Genre): Kit | null => (KITS as Partial<Record<Genre, Kit>>)[genre] ?? null;
/** For the original renderers, once `kitFor` has said no. */
export const asSleeve = (genre: Genre): SleeveGenre => {
  if (kitFor(genre)) throw new Error(`${genre} is drawn with its kit, not a sleeve`);
  return genre as SleeveGenre;
};
