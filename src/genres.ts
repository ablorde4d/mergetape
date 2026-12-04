/**
 * Genres a person can pick (--genre): they choose which artist names each musician archetype and how
 * the soundtrack is arranged. `mixed` keeps the original cross-genre artists.
 */
export const GENRES = ['mixed', 'hiphop', 'rnb', 'jazz', 'classical', 'rock', 'electronic'] as const;
export type Genre = (typeof GENRES)[number];

export const GENRE_LABELS: Record<Genre, string> = {
  mixed: 'mixed', hiphop: 'hip-hop', rnb: 'R&B', jazz: 'jazz', classical: 'classical', rock: 'rock', electronic: 'electronic',
};

const ALIASES: Record<string, Genre> = {
  mixed: 'mixed', any: 'mixed', pop: 'mixed',
  hiphop: 'hiphop', 'hip-hop': 'hiphop', rap: 'hiphop',
  rnb: 'rnb', 'r&b': 'rnb', soul: 'rnb',
  jazz: 'jazz',
  classical: 'classical',
  rock: 'rock', punk: 'rock',
  electronic: 'electronic', edm: 'electronic', house: 'electronic', techno: 'electronic',
};

/** "rap,R&B, jazz" → ['hiphop', 'rnb', 'jazz']; unknown names throw with the list of valid ones. */
export function parseGenres(raw: string[]): Genre[] {
  const out: Genre[] = [];
  for (const part of raw.flatMap((r) => r.split(','))) {
    const name = part.trim().toLowerCase();
    if (!name) continue;
    const g = ALIASES[name];
    if (!g) throw new Error(`Unknown genre "${part.trim()}": use any of ${GENRES.join(', ')} (rap, r&b and edm work too)`);
    if (!out.includes(g)) out.push(g);
  }
  return out;
}

/**
 * The artist for each musician archetype, per genre. Each pick is a well-known fit for the archetype's
 * line on the card (the Night Shift is Chopin's Nocturnes in classical, Kid Cudi's "Day 'n' Nite" in hip-hop).
 */
export const ARTISTS: Record<Exclude<Genre, 'mixed'>, Record<string, string>> = {
  hiphop: {
    surprise: 'Drake', ambient: 'Madlib', chameleon: 'Tyler, the Creator', perfectionist: 'Kendrick Lamar', punk: 'Lil Wayne',
    looper: 'Timbaland', songwriter: 'Nas', weekend: 'DJ Jazzy Jeff & The Fresh Prince', duo: 'T-Pain', conductor: 'Dr. Dre',
    prolific: 'MF DOOM', rework: 'Eminem', night: 'Kid Cudi', steady: 'Jay-Z',
  },
  rnb: {
    surprise: 'Beyoncé', ambient: 'Sade', chameleon: 'Prince', perfectionist: "D'Angelo", punk: 'Chris Brown',
    looper: 'Anderson .Paak', songwriter: 'Babyface', weekend: 'Kool & the Gang', duo: 'Roger Troutman', conductor: 'Quincy Jones',
    prolific: 'Stevie Wonder', rework: 'Frank Ocean', night: 'The Weeknd', steady: 'Aretha Franklin',
  },
  jazz: {
    surprise: 'Kamasi Washington', ambient: 'Pharoah Sanders', chameleon: 'Miles Davis', perfectionist: 'Bill Evans', punk: 'Charlie Parker',
    looper: 'Jacob Collier', songwriter: 'Nina Simone', weekend: 'Count Basie', duo: 'Herbie Hancock', conductor: 'Duke Ellington',
    prolific: 'Art Tatum', rework: 'John Coltrane', night: 'Thelonious Monk', steady: 'Ella Fitzgerald',
  },
  classical: {
    surprise: 'Haydn', ambient: 'Erik Satie', chameleon: 'Stravinsky', perfectionist: 'Brahms', punk: 'Mozart',
    looper: 'Steve Reich', songwriter: 'Schubert', weekend: 'Handel', duo: 'Wendy Carlos', conductor: 'Leonard Bernstein',
    prolific: 'J.S. Bach', rework: 'Bruckner', night: 'Chopin', steady: 'Telemann',
  },
  rock: {
    surprise: 'Radiohead', ambient: 'Brian Eno', chameleon: 'David Bowie', perfectionist: 'Steely Dan', punk: 'Ramones',
    looper: 'Tame Impala', songwriter: 'Bob Dylan', weekend: 'Bruce Springsteen', duo: 'Devo', conductor: 'George Martin',
    prolific: 'Dave Grohl', rework: 'Def Leppard', night: 'Arctic Monkeys', steady: 'The Rolling Stones',
  },
  electronic: {
    surprise: 'Aphex Twin', ambient: 'Brian Eno', chameleon: 'Björk', perfectionist: 'Boards of Canada', punk: 'The Prodigy',
    looper: 'Imogen Heap', songwriter: 'Robyn', weekend: 'Fatboy Slim', duo: 'Daft Punk', conductor: 'Jean-Michel Jarre',
    prolific: 'Moby', rework: 'deadmau5', night: 'Burial', steady: 'Kraftwerk',
  },
};
