import { MUSICIANS } from './musicians.js';

/**
 * Genres a person can pick (--genre): they choose which artist names each musician archetype,
 * the matching sleeve theme, and genre-fitting archetype names where needed. `mixed` keeps the
 * original cross-genre artists.
 */
export const GENRES = ['mixed', 'hiphop', 'rnb', 'jazz', 'classical', 'rock', 'electronic', 'metal'] as const;
export type Genre = (typeof GENRES)[number];
/** The genre when nobody picks one: its cards are drawn as album covers. `mixed` is the original liner-notes look. */
export const DEFAULT_GENRE: Genre = 'hiphop';

const ALIASES: Record<string, Genre> = {
  mixed: 'mixed', any: 'mixed', pop: 'mixed',
  hiphop: 'hiphop', 'hip-hop': 'hiphop', rap: 'hiphop',
  rnb: 'rnb', 'r&b': 'rnb', soul: 'rnb',
  jazz: 'jazz',
  classical: 'classical',
  rock: 'rock', punk: 'rock',
  electronic: 'electronic', edm: 'electronic', house: 'electronic', techno: 'electronic',
  metal: 'metal', 'heavy-metal': 'metal', heavy: 'metal', 'black-metal': 'metal', 'death-metal': 'metal', thrash: 'metal', doom: 'metal',
};

/** "rap,R&B, jazz" → ['hiphop', 'rnb', 'jazz']; unknown names throw with the list of valid ones. */
export function parseGenres(raw: string[]): Genre[] {
  const out: Genre[] = [];
  for (const part of raw.flatMap((r) => r.split(','))) {
    const name = part.trim().toLowerCase();
    if (!name) continue;
    const g = ALIASES[name];
    if (!g) throw new Error(`Unknown genre "${part.trim()}": use any of ${GENRES.join(', ')} (rap, r&b, edm and black-metal work too)`);
    if (!out.includes(g)) out.push(g);
  }
  return out;
}

/**
 * Per-genre archetype label overrides for the few archetypes whose default title belongs to one
 * genre (so e.g. Lil Wayne in `--genre hiphop` isn't called "The Three-Chord Punk").
 */
export const ARCHETYPE_NAMES: Partial<Record<Exclude<Genre, 'mixed'>, Record<string, string>>> = {
  hiphop: { punk: 'The Double-Time MC', mixtape: 'The Mixtape Machine' },
  rnb: { punk: 'The Up-Tempo Showstopper', mixtape: 'The Mixtape Machine' },
  jazz: { punk: 'The Bebop Sprinter', mixtape: 'The Hard-Bop Sessionist' },
  classical: { punk: 'The Allegro Prodigy', mixtape: 'The Chamber Prolific' },
  rock: { punk: 'The Three-Chord Punk', mixtape: 'The Garage Tape Machine' },
  electronic: { punk: 'The High-BPM Raver', mixtape: 'The White-Label Machine' },
  metal: { punk: 'The Blast-Beat Grinder', mixtape: 'The Demo-Tape Machine' },
};

/** Archetype display name for `id` in `genre`, falling back to the default archetype title. */
export function archetypeFor(id: string, genre: Genre = 'mixed'): string {
  if (genre !== 'mixed') {
    const custom = ARCHETYPE_NAMES[genre]?.[id];
    if (custom) return custom;
  }
  return MUSICIANS.find((m) => m.id === id)?.archetype ?? id;
}

/**
 * The artist for each musician archetype, per genre (31 distinct artists per genre). Each pick is
 * a well-known fit for the archetype's line on the card.
 */
export const ARTISTS: Record<Exclude<Genre, 'mixed'>, Record<string, string>> = {
  hiphop: {
    surprise: 'Drake', ambient: 'Madlib', chameleon: 'Tyler, the Creator', perfectionist: 'Kendrick Lamar', punk: 'Lil Wayne',
    looper: 'Timbaland', songwriter: 'Nas', weekend: 'DJ Jazzy Jeff & The Fresh Prince', duo: 'T-Pain', conductor: 'Dr. Dre',
    prolific: 'MF DOOM', rework: 'Eminem', night: 'Kid Cudi', steady: 'Jay-Z',
    factory: 'Metro Boomin', freestyle: 'The Notorious B.I.G.', arranger: 'Pharrell', loyal: 'Gang Starr',
    earlybird: 'Common', marathon: 'Nipsey Hussle', encore: 'Travis Scott',
    hitmaker: 'Future', houseband: 'The Roots', virtuoso: 'Busta Rhymes', remixer: 'DJ Premier',
    polyglot: 'André 3000', touring: 'Snoop Dogg', concept: 'Outkast', mastering: 'Questlove',
    vault: 'Playboi Carti', mixtape: 'Gucci Mane',
  },
  rnb: {
    surprise: 'Beyoncé', ambient: 'Sade', chameleon: 'Prince', perfectionist: "D'Angelo", punk: 'Chris Brown',
    looper: 'Anderson .Paak', songwriter: 'Babyface', weekend: 'Kool & the Gang', duo: 'Roger Troutman', conductor: 'Quincy Jones',
    prolific: 'Stevie Wonder', rework: 'Frank Ocean', night: 'The Weeknd', steady: 'Aretha Franklin',
    factory: 'Berry Gordy', freestyle: 'Amy Winehouse', arranger: 'Jimmy Jam & Terry Lewis', loyal: 'Silk Sonic',
    earlybird: 'Bill Withers', marathon: 'James Brown', encore: 'Mariah Carey',
    hitmaker: 'Usher', houseband: 'The Funk Brothers', virtuoso: 'Whitney Houston', remixer: 'Kaytranada',
    polyglot: 'Erykah Badu', touring: 'Alicia Keys', concept: 'Janelle Monáe', mastering: 'Raphael Saadiq',
    vault: 'Lauryn Hill', mixtape: 'Miguel',
  },
  jazz: {
    surprise: 'Kamasi Washington', ambient: 'Pharoah Sanders', chameleon: 'Miles Davis', perfectionist: 'Bill Evans', punk: 'Charlie Parker',
    looper: 'Jacob Collier', songwriter: 'Nina Simone', weekend: 'Count Basie', duo: 'Herbie Hancock', conductor: 'Duke Ellington',
    prolific: 'Art Tatum', rework: 'John Coltrane', night: 'Thelonious Monk', steady: 'Ella Fitzgerald',
    factory: 'Rudy Van Gelder', freestyle: 'Dizzy Gillespie', arranger: 'Gil Evans', loyal: 'Dave Brubeck & Paul Desmond',
    earlybird: 'Chet Baker', marathon: 'Keith Jarrett', encore: 'Sarah Vaughan',
    hitmaker: 'Louis Armstrong', houseband: 'Art Blakey', virtuoso: 'Oscar Peterson', remixer: 'Sun Ra',
    polyglot: 'Chick Corea', touring: 'Sonny Rollins', concept: 'Charles Mingus', mastering: 'Ron Carter',
    vault: 'Eric Dolphy', mixtape: 'John Zorn',
  },
  classical: {
    surprise: 'Haydn', ambient: 'Erik Satie', chameleon: 'Stravinsky', perfectionist: 'Brahms', punk: 'Mozart',
    looper: 'Steve Reich', songwriter: 'Schubert', weekend: 'Handel', duo: 'Wendy Carlos', conductor: 'Leonard Bernstein',
    prolific: 'J.S. Bach', rework: 'Bruckner', night: 'Chopin', steady: 'Telemann',
    factory: 'Vivaldi', freestyle: 'Rossini', arranger: 'Ravel', loyal: 'Clara & Robert Schumann',
    earlybird: 'Debussy', marathon: 'Beethoven', encore: 'Tchaikovsky',
    hitmaker: 'Verdi', houseband: 'Arcangelo Corelli', virtuoso: 'Paganini', remixer: 'Liszt',
    polyglot: 'Saint-Saëns', touring: 'Dvořák', concept: 'Mahler', mastering: 'Nadia Boulanger',
    vault: 'Charles Ives', mixtape: 'Scarlatti',
  },
  rock: {
    surprise: 'Radiohead', ambient: 'Brian Eno', chameleon: 'David Bowie', perfectionist: 'Steely Dan', punk: 'Ramones',
    looper: 'Tame Impala', songwriter: 'Bob Dylan', weekend: 'Bruce Springsteen', duo: 'Devo', conductor: 'George Martin',
    prolific: 'Dave Grohl', rework: 'Def Leppard', night: 'Arctic Monkeys', steady: 'The Rolling Stones',
    factory: 'Trent Reznor', freestyle: 'Elvis Presley', arranger: 'Jonny Greenwood', loyal: 'The White Stripes',
    earlybird: 'Jack Johnson', marathon: 'Tom Petty', encore: 'Queen',
    hitmaker: 'The Beatles', houseband: 'Fugazi', virtuoso: 'Eddie Van Halen', remixer: 'Jimi Hendrix',
    polyglot: 'Beck', touring: 'Grateful Dead', concept: 'Pink Floyd', mastering: 'Steve Albini',
    vault: 'Nirvana', mixtape: 'Guided by Voices',
  },
  electronic: {
    surprise: 'Aphex Twin', ambient: 'Brian Eno', chameleon: 'Björk', perfectionist: 'Boards of Canada', punk: 'The Prodigy',
    looper: 'Imogen Heap', songwriter: 'Robyn', weekend: 'Fatboy Slim', duo: 'Daft Punk', conductor: 'Jean-Michel Jarre',
    prolific: 'Moby', rework: 'deadmau5', night: 'Burial', steady: 'Kraftwerk',
    factory: 'Skrillex', freestyle: 'Fred again..', arranger: 'Jon Hopkins', loyal: 'Disclosure',
    earlybird: 'Four Tet', marathon: 'Carl Cox', encore: 'Calvin Harris',
    hitmaker: 'David Guetta', houseband: 'LCD Soundsystem', virtuoso: 'Squarepusher', remixer: 'The Avalanches',
    polyglot: 'Floating Points', touring: 'Tiësto', concept: 'Justice', mastering: 'Richie Hawtin',
    vault: 'SOPHIE', mixtape: 'Flume',
  },
  metal: {
    surprise: 'Avenged Sevenfold', ambient: 'Earth', chameleon: 'Ulver', perfectionist: 'Metallica', punk: 'Napalm Death',
    looper: 'Russian Circles', songwriter: 'Carcass', weekend: 'Bruce Dickinson', duo: 'Godflesh', conductor: 'Septicflesh',
    prolific: 'Bathory', rework: 'Dimmu Borgir', night: 'Type O Negative', steady: 'Cannibal Corpse',
    factory: 'Meshuggah', freestyle: 'Black Sabbath', arranger: 'Necrophagist', loyal: 'Iron Maiden',
    earlybird: 'Mastodon', marathon: 'Motörhead', encore: 'Slayer',
    hitmaker: 'Ghost', houseband: 'Sunn O)))', virtuoso: 'George Kollias', remixer: 'Fear Factory',
    polyglot: 'Ihsahn', touring: 'Attila Csihar', concept: 'King Diamond', mastering: 'Peter Tägtgren',
    vault: 'Chuck Schuldiner', mixtape: 'Venom',
  },
};
