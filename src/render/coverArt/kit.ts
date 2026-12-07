import type { Genre } from '../../genres.js';

/**
 * A genre's kit for the Cover Art look: its inks and its words. Scenes draw with a kit and never name a
 * colour themselves, so another genre is another kit, not another set of cards.
 */
export type Kit = {
  genre: Genre;
  inks: { black: string; paper: string; red: string; blue: string; yellow: string; casing: string; cone: string; well: string; rim: string; pad: string; tile0: string; tile1: string };
  words: { presents: (agent: string) => string; stamp: string; flyer: string; flyerLine: string };
};

const RAP: Kit = {
  genre: 'hiphop',
  inks: {
    black: '#15130f', paper: '#f2ede3', red: '#ff4422', blue: '#2c40e3', yellow: '#ffd43b',
    casing: '#1b1a18', cone: '#2b2824', well: '#211e1a', rim: '#6f685d', pad: '#3a3731', tile0: '#e0d9ca', tile1: '#b9b0a0',
  },
  words: {
    presents: (agent) => `DJ ${agent.toUpperCase()} PRESENTS`,
    stamp: 'RAW · UNCUT', flyer: 'Block Party', flyerLine: 'ALL YEAR · YOUR TERMINAL · FREE ENTRY',
  },
};

/** Genres without a kit keep the original look for the whole deck. */
const KITS: Partial<Record<Genre, Kit>> = { hiphop: RAP };
export const LOOKS = ['cover-art'] as const;
export type Look = (typeof LOOKS)[number];

/** The kit to draw with, or null for the original look. */
export const kitFor = (genre: Genre, look: Look | null | undefined): Kit | null => (look === 'cover-art' ? KITS[genre] ?? null : null);
