import type { Genre } from '../../genres.js';
import type { Tempo } from './loops.js';
import type { FontRole } from './type.js';

/**
 * A genre's kit for the Cover Art look: the inks and typefaces its scenes print with. Each genre has its own
 * set of scenes (scenes.ts); what they share is the cards' numbers and the way type is measured and placed.
 */
export type RapKit = {
  genre: 'hiphop';
  fonts: FontRole[];
  tempo: Tempo;
  inks: { black: string; paper: string; red: string; blue: string; yellow: string; casing: string; cone: string; well: string; rim: string; pad: string; tile0: string; tile1: string };
  words: { presents: (agent: string) => string; stamp: string; flyer: string; flyerLine: string };
};
export type RnbKit = {
  genre: 'rnb';
  fonts: FontRole[];
  tempo: Tempo;
  /** For type, rules and flat shapes. Painted grounds (satin, skies, petals) mix their own tints of these. */
  inks: { night: string; plum: string; violet: string; lilac: string; rose: string; wine: string; deep: string; navy: string; teal: string; umber: string; amber: string; cream: string; gold: string; paper: string };
};
export type JazzKit = {
  genre: 'jazz';
  fonts: FontRole[];
  tempo: Tempo;
  /** Flat blocks. `orange` is for blocks; `rust` is the same ink dark enough to read as type on cream. */
  inks: { black: string; cream: string; teal: string; orange: string; rust: string; mustard: string; blue: string };
};
export type RockKit = {
  genre: 'rock';
  fonts: FontRole[];
  tempo: Tempo;
  /** Two-colour photocopies. `pink` is for paper and blocks; `hot` is the same ink dark enough to read as type on white. */
  inks: { black: string; white: string; pink: string; hot: string; yellow: string; grey: string };
};
export type ClassicalKit = {
  genre: 'classical';
  fonts: FontRole[];
  tempo: Tempo;
  /** An engraved concert program. `gilt` is for lines and shapes; `bronze` is the same ink dark enough to read as type on ivory. */
  inks: { ink: string; ivory: string; burgundy: string; navy: string; green: string; gilt: string; bronze: string; pale: string };
};
export type ElectronicKit = {
  genre: 'electronic';
  fonts: FontRole[];
  tempo: Tempo;
  /** A warehouse poster: one flat colour, black, and a signal on it. */
  inks: { black: string; white: string; lime: string; blue: string; silver: string; coral: string };
};
export type MetalKit = {
  genre: 'metal';
  fonts: FontRole[];
  tempo: Tempo;
  /** A xeroxed demo-tape flyer: black, bone and blood. `red` is for marks on black; `blood` and `gore` read as type on bone. */
  inks: { black: string; bone: string; red: string; blood: string; gore: string; steel: string; ash: string };
};
export type MixedKit = {
  genre: 'mixed';
  /** White label (test pressing) or black label (promo pressing); both share the same scenes. */
  edition: 'white' | 'black';
  fonts: FontRole[];
  tempo: Tempo;
  /** Plain sleeve, rubber stamps, handwritten notes and the commit-kind mix palette. `stampInk` is `stamp` tuned to read as small type. */
  inks: {
    sleeve: string; paper: string; label: string; ink: string; stamp: string; stampInk: string; shadow: string; pen: string;
    muted: string; rule: string; vinyl: string; groove: string;
    mix0: string; mix1: string; mix2: string; mix3: string; mix4: string; mix5: string; other: string;
  };
};
export type Kit = RapKit | RnbKit | JazzKit | RockKit | ClassicalKit | ElectronicKit | MetalKit | MixedKit;

const RAP: RapKit = {
  genre: 'hiphop', tempo: { bpm: 90, beats: 2 }, fonts: ['mega', 'wide', 'title', 'voice', 'mono'],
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
  genre: 'rnb', tempo: { bpm: 70, beats: 2 }, fonts: ['didone', 'didoneText', 'script', 'mono'],
  inks: {
    night: '#0e0619', plum: '#1a0b2e', violet: '#5b2a92', lilac: '#8d5bc4', rose: '#b5303c', wine: '#43101a', deep: '#1f0a10',
    navy: '#0a1230', teal: '#082328', umber: '#24120a', amber: '#ffa573', cream: '#f7ede4', gold: '#e0b058', paper: '#f6ead9',
  },
};

const JAZZ: JazzKit = {
  genre: 'jazz', tempo: { bpm: 120, beats: 4 }, fonts: ['slab', 'lower', 'voice', 'mono'],
  inks: { black: '#1a1a1a', cream: '#efe6d2', teal: '#114749', orange: '#e2643b', rust: '#b03a1a', mustard: '#e3a72f', blue: '#1c3f66' },
};

const ROCK: RockKit = {
  genre: 'rock', tempo: { bpm: 180, beats: 4 }, fonts: ['poster', 'marker', 'typed', 'mono'],
  inks: { black: '#0d0d0d', white: '#f1efe8', pink: '#ff2e88', hot: '#cf1263', yellow: '#f5e50a', grey: '#b9b6ad' },
};

const CLASSICAL: ClassicalKit = {
  genre: 'classical', tempo: { bpm: 60, beats: 2 }, fonts: ['capitals', 'figures', 'garamond', 'mono'],
  inks: { ink: '#1f1a24', ivory: '#f5edda', burgundy: '#651425', navy: '#1a2847', green: '#24463a', gilt: '#d0a856', bronze: '#76541a', pale: '#e0d3b6' },
};

const ELECTRONIC: ElectronicKit = {
  genre: 'electronic', tempo: { bpm: 128, beats: 4 }, fonts: ['wideset', 'grotesk', 'mono'],
  inks: { black: '#0b0b0f', white: '#f6f7f8', lime: '#c9fb1e', blue: '#2a2cf0', silver: '#cfd3da', coral: '#ff5a3c' },
};

const METAL: MetalKit = {
  genre: 'metal', tempo: { bpm: 160, beats: 4 }, fonts: ['blackletter', 'mega', 'typed', 'mono'],
  inks: { black: '#0b0a0a', bone: '#ece6d6', red: '#ff3333', blood: '#9e0f16', gore: '#7a0b11', steel: '#a6abb3', ash: '#3b3836' },
};

// 133 BPM × 4 beats = 1.800s per cycle (27 draws at 15 fps): one revolution of a 33⅓ RPM pressing.
const MIXED_TEMPO: Tempo = { bpm: 133, beats: 4 };
const MIXED_FONTS: FontRole[] = ['mega', 'wide', 'voice', 'mono', 'hand', 'courier'];

export const MIXED: MixedKit = {
  genre: 'mixed', edition: 'white', tempo: MIXED_TEMPO, fonts: MIXED_FONTS,
  inks: {
    sleeve: '#f4f2ec', paper: '#ffffff', label: '#ffffff', ink: '#141414', stamp: '#d8342a', stampInk: '#c4281f', shadow: '#d8342a', pen: '#2c40e3',
    muted: '#8c887e', rule: '#d2cfc6', vinyl: '#141414', groove: '#2a2826',
    mix0: '#ff4422', mix1: '#e3a72f', mix2: '#ff2e88', mix3: '#5b2a92', mix4: '#2a2cf0', mix5: '#24463a', other: '#9a968c',
  },
};

export const MIXED_BLACK: MixedKit = {
  genre: 'mixed', edition: 'black', tempo: MIXED_TEMPO, fonts: MIXED_FONTS,
  inks: {
    sleeve: '#0e0e0f', paper: '#1b1b1d', label: '#232325', ink: '#ece8de', stamp: '#ff4a3a', stampInk: '#ff5b4c', shadow: '#d6382d', pen: '#ffe7a8',
    muted: '#8c8a86', rule: '#333338', vinyl: '#141416', groove: '#2d2d32',
    mix0: '#ff4422', mix1: '#e3a72f', mix2: '#ff2e88', mix3: '#a57be0', mix4: '#5f61ff', mix5: '#4bb88a', other: '#6e6c66',
  },
};

/** Every kit. The tests draw them all, including editions that aren't the active default. */
export const ALL_KITS: Kit[] = [RAP, RNB, JAZZ, ROCK, CLASSICAL, ELECTRONIC, METAL, MIXED, MIXED_BLACK];
/** Genres drawn as album covers. Every genre now has a kit (`mixed` uses the black-label edition). */
const KITS = { hiphop: RAP, rnb: RNB, jazz: JAZZ, rock: ROCK, classical: CLASSICAL, electronic: ELECTRONIC, metal: METAL, mixed: MIXED_BLACK } satisfies Record<Genre, Kit>;
export type SleeveGenre = 'mixed';

/** The kit a genre is drawn with, or null for the original look. */
export const kitFor = (genre: Genre): Kit | null => (KITS as Partial<Record<Genre, Kit>>)[genre] ?? null;
/** For the original renderers, once `kitFor` has said no. */
export const asSleeve = (genre: Genre): SleeveGenre => {
  if (kitFor(genre)) throw new Error(`${genre} is drawn with its kit, not a sleeve`);
  return genre as SleeveGenre;
};
