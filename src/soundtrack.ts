import { GENRE_LABELS, type Genre } from './genres.js';
import type { Shareable } from './share.js';

/**
 * Your year as a short original song. Pure numbers in, a score out: the story page's synthesiser plays
 * it, so the same year always sounds the same and no audio or third-party music ships with mergetape.
 * Built only from the shared stats, so it reveals nothing the cards don't.
 */
export type Style = 'swing' | 'four' | 'punk' | 'ambient' | 'halftime' | 'backbeat' | 'boombap' | 'rnb' | 'jazz' | 'classical';
export type Voice = 'piano' | 'bass' | 'bells' | 'pluck' | 'pad';
/** One way to play the song: the genre sets the groove and the sounds, your pace sets the tempo within it. */
export type Arrangement = { genre: Genre; label: string; style: Style; bpm: number };
export type Score = {
  version: 2;
  /** The first is the default; the story page can switch between them. */
  arrangements: Arrangement[];
  /** MIDI note of the key's root, C3–B3. */
  root: number;
  mode: 'major' | 'minor';
  /** Late-night years get a warm, filtered, crackly mix. */
  lofi: boolean;
  seed: number;
  /** Two bars per month; `energy` 0–1 follows that month's commits; the busiest month drops. */
  bars: { chord: number; energy: number; drop: boolean }[];
  /** One instrument per credited agent, loudest first; `level` follows its share of commits. */
  voices: { agent: string; voice: Voice; level: number }[];
};

const STYLE_BY_MUSICIAN: Record<string, Style> = {
  conductor: 'swing', duo: 'four', surprise: 'four', punk: 'punk', ambient: 'ambient', night: 'halftime', looper: 'four',
};
const BPM_RANGE: Record<Style, [number, number]> = {
  swing: [96, 150], four: [112, 128], punk: [150, 184], ambient: [64, 84], halftime: [70, 90], backbeat: [84, 132],
  boombap: [84, 98], rnb: [66, 84], jazz: [112, 176], classical: [60, 100],
};
const STYLE_BY_GENRE: Partial<Record<Genre, Style>> = { hiphop: 'boombap', rnb: 'rnb', jazz: 'jazz', classical: 'classical', electronic: 'four' };
const VOICE_BY_AGENT: Record<string, Voice> = {
  Claude: 'piano', Codex: 'bass', Gemini: 'bells', Antigravity: 'bells', Copilot: 'pluck', Cursor: 'pluck', Jules: 'bells',
};
const VOICE_ORDER: Voice[] = ['piano', 'bells', 'pluck', 'pad', 'bass'];
/** Scale degrees (0 = the root chord): I–V–vi–IV in major, i–VI–III–VII in minor. */
const PROGRESSION = { major: [0, 4, 5, 3], minor: [0, 5, 2, 6] } as const;
const REWORK = new Set(['fix', 'refactor', 'revert', 'test']);

/** 32-bit FNV-1a: a stable seed from the year's headline numbers. */
function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function composeSoundtrack(s: Shareable, genres: Genre[] = []): Score | null {
  const total = s.commits.total;
  if (total <= 0) return null;
  const seed = seedOf(`${s.year}:${total}:${s.activeDays}:${s.musician.id}`);

  const own: Style = STYLE_BY_MUSICIAN[s.musician.id] ?? 'backbeat';
  const pace = clamp(Math.log2(1 + total / Math.max(1, s.activeDays)) / Math.log2(1 + 80), 0, 1);
  const arrangements = (genres.length ? genres : (['mixed'] as Genre[])).map((genre): Arrangement => {
    const style = genre === 'rock' ? (own === 'punk' ? 'punk' : 'backbeat') : (STYLE_BY_GENRE[genre] ?? own);
    const [lo, hi] = BPM_RANGE[style];
    return { genre, label: GENRE_LABELS[genre], style, bpm: Math.round(lo + (hi - lo) * pace) };
  });

  const rework = s.genre.filter((g) => REWORK.has(g.prefix)).reduce((a, g) => a + g.pct, 0);
  const feat = s.genre.find((g) => g.prefix === 'feat')?.pct ?? 0;
  const mode = rework > feat ? 'minor' : 'major';

  const peak = Math.max(...s.monthly, 1);
  const busiest = s.monthly.indexOf(Math.max(...s.monthly));
  const bars = s.monthly.flatMap((n, m) =>
    [0, 1].map((half) => ({
      chord: PROGRESSION[mode][(m * 2 + half) % 4]!,
      energy: Math.round((n / peak) * 100) / 100,
      drop: m === busiest && half === 0 && n > 0,
    })),
  );

  const named = s.agentCommits.filter((a) => a.commits > 0);
  const sum = named.reduce((a, b) => a + b.commits, 0);
  const used = new Set<Voice>();
  const voices = named.slice(0, 4).map((a) => {
    let voice = VOICE_BY_AGENT[a.agent] ?? 'pad';
    if (used.has(voice)) voice = VOICE_ORDER.find((v) => !used.has(v)) ?? 'pad';
    used.add(voice);
    return { agent: a.agent, voice, level: Math.round(clamp(Math.sqrt(a.commits / sum), 0.3, 1) * 100) / 100 };
  });

  return {
    version: 2, arrangements, root: 48 + (seed % 12), mode, lofi: (s.nightOwl?.pct ?? 0) >= 20, seed, bars,
    voices: voices.length ? voices : [{ agent: 'you', voice: 'piano', level: 1 }],
  };
}
