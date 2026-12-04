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
};

export type Musician = {
  id: string;
  artist: string | null;
  archetype: string;
  why: string;
  /** How far past its threshold (value ÷ threshold, so ≥ 1 when it fires); 0 = no match. */
  test(s: MusicianInput): number;
};

const past = (value: number, threshold: number) => (value >= threshold ? value / threshold : 0);

export const MUSICIANS: Musician[] = [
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
