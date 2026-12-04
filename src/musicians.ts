/**
 * "The musician you're most like": an ordered table of rules over your year's numbers. Names only:
 * no images, no logos, and no suggestion that any artist endorses mergetape. Contributors welcome.
 */
export type MusicianInput = {
  /** Shares are 0–1. */
  agentShare: number;
  peakAgents: number;
  soloShare: number;
  commits: number;
  reworkShare: number;
  nightShare: number;
  activeShare: number;
  /** Biggest day's commits over the average per active day. */
  surpriseRatio: number;
  /** Medians over top-level sessions; null with no sessions (or no prompt counts). */
  medianSessionMinutes: number | null;
  medianPrompts: number | null;
  /** Distinct recognised vendor models in co-author lines. */
  recognisedModels: number;
  /** Agents with at least 10 top-level sessions. */
  bandAgents: number;
  /** Shares of commits with a conventional prefix (feat:, fix:, …). */
  testShare: number;
  docsShare: number;
  commitsPerActiveDay: number;
  /** Share of counted commits on a Saturday or Sunday (the author's own date). */
  weekendShare: number;
};

export type Musician = {
  id: string;
  artist: string | null;
  archetype: string;
  why: string;
  /** How far past its threshold (value ÷ threshold, capped at 2, so 1–2 when it fires); 0 = no match. */
  test(s: MusicianInput): number;
};

/** No rule may dominate just because its number is unbounded: scores stop at 2× the threshold. */
export const MAX_SCORE = 2;
const past = (value: number | null, threshold: number) => (value !== null && value >= threshold ? Math.min(MAX_SCORE, value / threshold) : 0);
/** For "at most" rules: how far under the ceiling (ceiling ÷ value, capped). */
const under = (value: number | null, ceiling: number) =>
  value === null || value > ceiling ? 0 : value <= 0 ? MAX_SCORE : Math.min(MAX_SCORE, ceiling / value);

/** Rarest first: a tie at the same (capped) score goes to the earlier rule. */
export const MUSICIANS: Musician[] = [
  {
    id: 'surprise', artist: 'Beyoncé', archetype: 'The Surprise Drop', why: 'No warning. One day, the whole album.',
    test: (s) => past(s.surpriseRatio, 10),
  },
  {
    id: 'ambient', artist: 'Brian Eno', archetype: 'The Ambient Producer', why: 'Set the system running and let it play.',
    test: (s) => {
      const long = past(s.medianSessionMinutes, 180);
      const quiet = under(s.medianPrompts, 6);
      return long && quiet ? Math.min(long, quiet) : 0;
    },
  },
  {
    id: 'chameleon', artist: 'David Bowie', archetype: 'The Chameleon', why: 'A new sound every era.',
    test: (s) => Math.max(past(s.recognisedModels, 8), past(s.bandAgents, 3)),
  },
  {
    id: 'perfectionist', artist: 'Steely Dan', archetype: 'The Perfectionist', why: "Take after take until it's perfect.",
    test: (s) => past(s.testShare, 0.25),
  },
  {
    id: 'punk', artist: 'Ramones', archetype: 'The Three-Chord Punk', why: 'Fast, loud, and never longer than it needs to be.',
    test: (s) => past(s.commitsPerActiveDay, 40),
  },
  {
    id: 'looper', artist: 'Ed Sheeran', archetype: 'The Loop Pedal', why: 'Builds the whole song live, one loop at a time.',
    test: (s) => past(s.medianPrompts, 15),
  },
  {
    id: 'songwriter', artist: 'Bob Dylan', archetype: 'The Songwriter', why: 'The words matter as much as the music.',
    test: (s) => past(s.docsShare, 0.15),
  },
  {
    id: 'weekend', artist: 'Bruce Springsteen', archetype: 'The Weekend Warrior', why: 'Born to run, Saturdays included.',
    test: (s) => past(s.weekendShare, 0.35),
  },
  { id: 'duo', artist: 'Daft Punk', archetype: 'The Human-Robot Duo', why: 'Humans and robots, making the record together.', test: (s) => past(s.agentShare, 0.6) },
  { id: 'conductor', artist: 'Quincy Jones', archetype: 'The Conductor', why: "You don't play every part. You run the orchestra.", test: (s) => past(s.peakAgents, 10) },
  {
    id: 'prolific', artist: 'Prince', archetype: 'The One-Person Band', why: 'Wrote it, played it, produced it.',
    test: (s) => (s.commits >= 2000 ? past(s.soloShare, 0.7) : 0),
  },
  {
    id: 'rework', artist: 'Taylor Swift', archetype: 'The Re-recorder',
    why: "Taylor's Version: you keep making your own catalogue better.", test: (s) => past(s.reworkShare, 0.5),
  },
  { id: 'night', artist: 'The Weeknd', archetype: 'The Night Shift', why: 'After hours is when the hits happen.', test: (s) => past(s.nightShare, 0.25) },
  { id: 'steady', artist: 'Dolly Parton', archetype: 'The Steady Hand', why: 'Working 9 to 5, and then some.', test: (s) => past(s.activeShare, 0.8) },
  { id: 'fallback', artist: null, archetype: 'The Session Musician', why: 'Shows up, plays the part, makes the record better.', test: () => 0.01 },
];

/** Every rule that fired (the fallback aside), best first, scores to two decimals. */
export function musicianScores(s: MusicianInput): { id: string; score: number }[] {
  return MUSICIANS.map((m, i) => ({ id: m.id, score: m.test(s), i }))
    .filter((x) => x.score > 0 && x.id !== 'fallback')
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ id, score }) => ({ id, score: Math.round(score * 100) / 100 }));
}

/** The highest score wins (ties to the earlier rule); the runner-up is the next rule that really fired. */
export function matchMusician(s: MusicianInput): { id: string; runnerUp: string | null } {
  const scored = MUSICIANS.map((m, i) => ({ id: m.id, score: m.test(s), i }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const fired = scored.filter((x) => x.id !== 'fallback');
  if (fired.length === 0) return { id: 'fallback', runnerUp: null };
  return { id: fired[0]!.id, runnerUp: fired[1]?.id ?? null };
}
