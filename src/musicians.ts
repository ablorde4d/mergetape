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
  /** Share of known-launcher agent hours spawned by agents or automations (0–1). */
  factoryAutoShare?: number;
  /** Total agent hours with a known launcher (gates factory). */
  factoryKnownHours?: number;
  /** Count of top-level sessions (gates freestyle). */
  sessionCount?: number;
  /** Share of known first prompts classified as `plan` (0–1). */
  planRoleShare?: number;
  /** Sessions with a classified first prompt (gates arranger). */
  classifiedSessions?: number;
  /** Share of agent-credited commits belonging to the #1 agent (0–1). */
  topAgentShare?: number;
  /** Share of own-authored commits between 5 AM and 9 AM local time (0–1). */
  morningShare?: number;
  /** Longest consecutive-day commit streak. */
  longestStreak?: number;
  /** Share of commits in Oct–Dec (0–1). */
  q4Share?: number;
  /** Days elapsed in the year so far (gates encore until Q4). */
  daysElapsed?: number;
  /** Deleted / written lines ratio; null when lines weren't read. */
  deleteRatio?: number | null;
  /** Written + deleted lines (gates minimalist). */
  linesTouched?: number;
  /** Count of conventional-prefix commits (gates prefix-share rules). */
  prefixedCommits?: number;
  /** Share of prefixed commits that are `feat:` (0–1). */
  featShare?: number;
  /** Share of prefixed commits that are `chore:` + `ci:` + `build:` (0–1). */
  infraShare?: number;
  /** Share of prefixed commits that are `perf:` (0–1). */
  perfShare?: number;
  /** Revert commit count. */
  reverts?: number;
  /** Distinct languages each holding ≥ 5% of recognised-language commits. */
  meaningfulLanguages?: number;
  /** Distinct repositories with counted commits. */
  repoCount?: number;
  /** Share of commits in the #1 repository (0–1). */
  topRepoShare?: number;
  /** Weeks spanned by the magnum opus. */
  opusWeeks?: number;
  /** Share of commits belonging to the magnum opus (0–1). */
  opusShare?: number;
  /** Counted commits belonging to the magnum opus. */
  opusCommits?: number;
  /** Pull requests reviewed; null when reviews weren't read. */
  reviewsGiven?: number | null;
  /** Pull requests closed without merging; null when B-sides weren't read. */
  bSides?: number | null;
  /** Shipped tickets count; null when `--tickets` wasn't passed. */
  ticketsShipped?: number | null;
  /** Median days from ticket start to done; null when unknown. */
  ticketMedianDays?: number | null;
};

export type Musician = {
  id: string;
  artist: string | null;
  archetype: string;
  why: string;
  /** Short plain-words explanation of the rule, shown under runner-up bars on the musician card. */
  cue: string;
  /** Strength past the threshold on a smooth log2 scale (1 at threshold, up to MAX_SCORE); 0 = no match. */
  test(s: MusicianInput): number;
};

/**
 * Smooth logarithmic excess above threshold, capped at 4 (8× threshold). Keeps strong outliers
 * distinguishable instead of collapsing into a 2.00× tie, while still keeping unbounded counts
 * from drowning out bounded ratios.
 */
export const MAX_SCORE = 4;

const past = (value: number | null | undefined, threshold: number) =>
  value !== null && value !== undefined && value >= threshold
    ? Math.min(MAX_SCORE, 1 + Math.log2(value / threshold))
    : 0;

/** For "at most" rules: smooth log2 curve below the ceiling, capped at MAX_SCORE. */
const under = (value: number | null | undefined, ceiling: number) =>
  value === null || value === undefined || value > ceiling
    ? 0
    : value <= 0
      ? MAX_SCORE
      : Math.min(MAX_SCORE, 1 + Math.log2(ceiling / value));

/** Compound rule helper: requires both conditions and adds a small specificity bonus (+0.25). */
const both = (a: number, b: number) => (a > 0 && b > 0 ? Math.min(MAX_SCORE, Math.sqrt(a * b) + 0.25) : 0);

/** Rarest / most specific first: an exact tie goes to the earlier rule. */
export const MUSICIANS: Musician[] = [
  {
    id: 'surprise', artist: 'Beyoncé', archetype: 'The Surprise Drop', why: 'No warning. One day, the whole album.',
    cue: '10×+ average commits on your biggest day',
    test: (s) => past(s.surpriseRatio, 10),
  },
  {
    id: 'ambient', artist: 'Brian Eno', archetype: 'The Ambient Producer', why: 'Set the system running and let it play.',
    cue: '3 h+ median sessions with ≤ 6 prompts',
    test: (s) => both(past(s.medianSessionMinutes, 180), under(s.medianPrompts, 6)),
  },
  {
    id: 'freestyle', artist: 'The Notorious B.I.G.', archetype: 'The One-Take', why: 'One take, straight to tape, no second-guessing.',
    cue: '≤ 15 min sessions with ≤ 3 prompts',
    test: (s) => ((s.sessionCount ?? 0) >= 50 ? both(under(s.medianSessionMinutes, 15), under(s.medianPrompts, 3)) : 0),
  },
  {
    id: 'factory', artist: 'Max Martin', archetype: 'The Hit Factory', why: 'The studio keeps cutting tracks after you leave the room.',
    cue: '30%+ autonomous agent hours',
    test: (s) => ((s.factoryKnownHours ?? 0) >= 20 ? past(s.factoryAutoShare, 0.3) : 0),
  },
  {
    id: 'virtuoso', artist: 'Paganini', archetype: 'The Virtuoso', why: 'Shaves milliseconds off every bar just to see how fast it can go.',
    cue: '8%+ performance commits',
    test: (s) => ((s.prefixedCommits ?? 0) >= 20 ? past(s.perfShare, 0.08) : 0),
  },
  {
    id: 'minimalist', artist: 'Rick Rubin', archetype: 'The Minimalist', why: 'Knows the best note is the one you cut.',
    cue: '60%+ lines deleted vs. written',
    test: (s) => ((s.linesTouched ?? 0) >= 10_000 ? past(s.deleteRatio, 0.6) : 0),
  },
  {
    id: 'concept', artist: 'Pink Floyd', archetype: 'The Concept Album', why: 'Not singles — one sprawling masterpiece from track one to the fade-out.',
    cue: '12+ week magnum opus (10%+ of commits)',
    test: (s) => ((s.opusCommits ?? 0) >= 50 ? both(past(s.opusWeeks, 12), past(s.opusShare, 0.1)) : 0),
  },
  {
    id: 'mixtape', artist: 'Gucci Mane', archetype: 'The Mixtape Machine', why: 'Drops a full project before anyone else finishes a demo.',
    cue: '50+ tickets shipped, ≤ 1 day median',
    test: (s) => both(past(s.ticketsShipped, 50), under(s.ticketMedianDays, 1)),
  },
  {
    id: 'chameleon', artist: 'David Bowie', archetype: 'The Chameleon', why: 'A new sound every era.',
    cue: '8+ models or 3+ active agents',
    test: (s) => Math.max(past(s.recognisedModels, 8), past(s.bandAgents, 3)),
  },
  {
    id: 'arranger', artist: 'Hans Zimmer', archetype: 'The Arranger', why: 'Charts every bar before anyone picks up an instrument.',
    cue: '30%+ planning-led sessions',
    test: (s) => ((s.classifiedSessions ?? 0) >= 20 ? past(s.planRoleShare, 0.3) : 0),
  },
  {
    id: 'polyglot', artist: 'Stevie Wonder', archetype: 'The Multi-Instrumentalist', why: 'Plays every instrument in the studio and switches mid-track.',
    cue: '5+ languages with 5%+ share each',
    test: (s) => (s.commits >= 50 ? past(s.meaningfulLanguages, 5) : 0),
  },
  {
    id: 'touring', artist: 'Grateful Dead', archetype: 'The Touring Act', why: "Plays a different stage every week — features on everyone's album.",
    cue: '8+ repos, none over half your commits',
    test: (s) => ((s.topRepoShare ?? 1) < 0.5 ? past(s.repoCount, 8) : 0),
  },
  {
    id: 'perfectionist', artist: 'Steely Dan', archetype: 'The Perfectionist', why: "Take after take until it's perfect.",
    cue: '25%+ test commits',
    test: (s) => past(s.testShare, 0.25),
  },
  {
    id: 'punk', artist: 'Ramones', archetype: 'The Three-Chord Punk', why: 'Fast, loud, and never longer than it needs to be.',
    cue: '40+ commits per active day',
    test: (s) => past(s.commitsPerActiveDay, 40),
  },
  {
    id: 'marathon', artist: 'B.B. King', archetype: 'The Marathon Runner', why: 'Never broke the chain — day after day, no days off.',
    cue: '90+ day unbroken streak',
    test: (s) => past(s.longestStreak, 90),
  },
  {
    id: 'encore', artist: 'Queen', archetype: 'The Encore', why: 'Saved the fireworks for the final act.',
    cue: '55%+ commits in Oct–Dec',
    test: (s) => (s.commits >= 50 && (s.daysElapsed ?? 0) >= 270 ? past(s.q4Share, 0.55) : 0),
  },
  {
    id: 'looper', artist: 'Ed Sheeran', archetype: 'The Loop Pedal', why: 'Builds the whole song live, one loop at a time.',
    cue: '15+ median prompts per session',
    test: (s) => past(s.medianPrompts, 15),
  },
  {
    id: 'songwriter', artist: 'Bob Dylan', archetype: 'The Songwriter', why: 'The words matter as much as the music.',
    cue: '15%+ docs commits',
    test: (s) => past(s.docsShare, 0.15),
  },
  {
    id: 'vault', artist: 'Radiohead', archetype: 'The Vault Keeper', why: 'Half the genius is still sitting unreleased in the vault.',
    cue: '30+ unmerged closed pull requests',
    test: (s) => past(s.bSides, 30),
  },
  {
    id: 'mastering', artist: 'Questlove', archetype: 'The Mastering Engineer', why: "Makes everyone else's record sound better before it ships.",
    cue: '100+ pull requests reviewed',
    test: (s) => past(s.reviewsGiven, 100),
  },
  {
    id: 'remixer', artist: 'DJ Premier', archetype: 'The Remixer', why: 'Not afraid to pull the track back and run the drop again.',
    cue: '15+ reverts or 2%+ revert rate',
    test: (s) => {
      const byCount = past(s.reverts, 15);
      const byRate = s.commits >= 200 ? past((s.reverts ?? 0) / s.commits, 0.02) : 0;
      return Math.max(byCount, byRate);
    },
  },
  {
    id: 'houseband', artist: 'The Roots', archetype: 'The House Band', why: 'Lights, amps, CI — the show only happens because you built the rig.',
    cue: '30%+ chore, CI and build commits',
    test: (s) => ((s.prefixedCommits ?? 0) >= 20 ? past(s.infraShare, 0.3) : 0),
  },
  {
    id: 'hitmaker', artist: 'The Beatles', archetype: 'The Hit Machine', why: 'Always writing the next single, never looking back at the old mix.',
    cue: '55%+ new feature commits',
    test: (s) => ((s.prefixedCommits ?? 0) >= 20 ? past(s.featShare, 0.55) : 0),
  },
  {
    id: 'loyal', artist: 'Outkast', archetype: 'The Loyal Collaborator', why: 'Same producer, same chemistry, whole discography.',
    cue: '70%+ with agents, 90%+ with one',
    test: (s) => (s.commits >= 100 ? both(past(s.agentShare, 0.7), past(s.topAgentShare, 0.9)) : 0),
  },
  {
    id: 'earlybird', artist: 'Bill Withers', archetype: 'The Early Bird', why: "Half the record's cut before the studio even opens.",
    cue: '25%+ commits between 5–9 AM',
    test: (s) => past(s.morningShare, 0.25),
  },
  {
    id: 'weekend', artist: 'Bruce Springsteen', archetype: 'The Weekend Warrior', why: 'Born to run, Saturdays included.',
    cue: '35%+ weekend commits',
    test: (s) => past(s.weekendShare, 0.35),
  },
  {
    id: 'duo', artist: 'Daft Punk', archetype: 'The Human-Robot Duo', why: 'Humans and robots, making the record together.',
    cue: '60%+ commits with agents',
    test: (s) => past(s.agentShare, 0.6),
  },
  {
    id: 'conductor', artist: 'Quincy Jones', archetype: 'The Conductor', why: "You don't play every part. You run the orchestra.",
    cue: '10+ agents running at once',
    test: (s) => past(s.peakAgents, 10),
  },
  {
    id: 'prolific', artist: 'Prince', archetype: 'The One-Person Band', why: 'Wrote it, played it, produced it.',
    cue: '2,000+ commits, 70%+ solo',
    test: (s) => (s.commits >= 2000 ? past(s.soloShare, 0.7) : 0),
  },
  {
    id: 'rework', artist: 'Taylor Swift', archetype: 'The Re-recorder',
    why: 'The deluxe edition: you keep making your own catalogue better.',
    cue: '50%+ fix, refactor and revert commits',
    test: (s) => past(s.reworkShare, 0.5),
  },
  {
    id: 'night', artist: 'The Weeknd', archetype: 'The Night Shift', why: 'After hours is when the hits happen.',
    cue: '25%+ commits after midnight',
    test: (s) => past(s.nightShare, 0.25),
  },
  {
    id: 'steady', artist: 'Dolly Parton', archetype: 'The Steady Hand', why: 'Working 9 to 5, and then some.',
    cue: 'active 80%+ of days',
    test: (s) => past(s.activeShare, 0.8),
  },
  {
    id: 'fallback', artist: null, archetype: 'The Session Musician', why: 'Shows up, plays the part, makes the record better.',
    cue: 'steady all-rounder',
    test: () => 0.01,
  },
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
