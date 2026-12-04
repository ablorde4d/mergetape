import type { ShareLevel } from './share.js';

/**
 * A note about missing or partial data. `text` is generic and safe at every sharing level: no repo
 * names, paths, emails, branch names or raw error text. Anything specific goes in `detail`, which is
 * shown only at `full`.
 */
export type Caveat = { text: string; detail?: string };

export const caveatLine = (c: Caveat, level: ShareLevel): string =>
  level === 'full' && c.detail ? `${c.text} (${c.detail})` : c.text;

/** One line per distinct caveat at this level, in first-seen order. */
export const caveatLines = (cs: Caveat[], level: ShareLevel): string[] => [...new Set(cs.map((c) => caveatLine(c, level)))];
