import { createHash } from 'node:crypto';
import { ROLE_CLASSES, type RoleClass } from './deckStats.js';
import { archetypeFor, ARTISTS, type Genre } from './genres.js';
import { MAKERS, makerOf } from './models.js';
import { MUSICIANS } from './musicians.js';
import { kitFor } from './render/coverArt/kit.js';
import { themeFor, type EmblemData } from './render/theme.js';
import type { Shareable } from './share.js';

/** Every card, in story order. Side A is you, side B the band; the back cover closes the record. */
export const CARD_IDS = [
  'hero', 'credits', 'biggest-day', 'golden-hour', 'night-owl', 'streak', 'genre', 'areas', 'projects', 'lines', 'opening-closing',
  'remixes', 'b-sides', 'tickets', 'cycle', 'bug-feature', 'reviews',
  'orchestra', 'hours-with', 'studio-time', 'factory', 'discography', 'prompts', 'band-roles', 'spend',
  'magnum-opus', 'musician', 'liner-sheet', 'back-cover',
] as const;
export type CardId = (typeof CARD_IDS)[number];

/** The eleven shown by default. */
export const DEFAULT_CARDS: readonly CardId[] = [
  'hero', 'credits', 'biggest-day', 'night-owl', 'orchestra', 'studio-time', 'band-roles', 'magnum-opus', 'musician', 'liner-sheet', 'back-cover',
];

export type Side = 'A' | 'B' | 'bonus';
const SIDE: Record<CardId, Side> = {
  hero: 'A', credits: 'A', 'biggest-day': 'A', 'golden-hour': 'A', 'night-owl': 'A', streak: 'A', genre: 'A', areas: 'A', projects: 'A',
  lines: 'A', 'opening-closing': 'A', remixes: 'A', 'b-sides': 'A', tickets: 'A', cycle: 'A', 'bug-feature': 'A', reviews: 'A',
  orchestra: 'B', 'hours-with': 'B', 'studio-time': 'B', factory: 'B', discography: 'B', prompts: 'B', 'band-roles': 'B', spend: 'B',
  'magnum-opus': 'bonus', musician: 'bonus', 'liner-sheet': 'bonus', 'back-cover': 'bonus',
};

/** A list row: mono text left, an optional value right; `accent` is drawn in the label red. */
export type CardLine = { accent?: string; text: string; value?: string };

/**
 * A small data-driven chart under the numbers, in the A×C style. Renderer-neutral: values only,
 * built from shareable stats, and part of the card's fingerprint.
 * - bars: columns (months, days, hours, weeks); `accent` bars are drawn in the label red.
 * - dots: one dot per agent at the peak, then faded dots up to the peak with subagents.
 * - split: one horizontal bar in parts (top-level vs subagent hours); a part's `tone` picks a distinct
 *   colour, `faded` draws it grey.
 * - stacked: one bar per row, split into `legend` classes (percent each); `note` at the right;
 *   `footnote` a small line under the rows.
 * - meters: one bar per row, `value` 0–1, with a mono label and note.
 * - notes: a boxed list of label · value pairs ("liner notes"); `footnote` a small line under them.
 * - timeline: points along the year, `at` 0–1 from 1 January. With `groups`, each point's `tone`
 *   (0–4) picks its group's colour, and the groups are listed with their counts.
 */
export type PosterTile = {
  label: string;
  big: string;
  sub: string[];
};

export type Visual =
  | { kind: 'bars'; bars: { value: number; label?: string; accent?: boolean }[] }
  | { kind: 'dots'; solid: number; faded: number }
  /**
   * `hours` labels parts in years of round-the-clock work with a tick per year; `count` labels plain
   * counts; `plain-hours` labels plain hours ("1,234 h").
   */
  | { kind: 'split'; unit: 'hours' | 'count' | 'plain-hours'; parts: { label: string; value: number; faded?: boolean; tone?: number }[]; footnote?: string }
  | { kind: 'stacked'; legend: string[]; rows: { label: string; accent?: string; note?: string; parts: number[] }[]; footnote?: string }
  /** `note` sits right of the label; `meta`, when given, goes in small text under the bar and the label is cut to one line. */
  | { kind: 'meters'; title?: string; rows: { label: string; value: number; note?: string; meta?: string }[] }
  | { kind: 'notes'; title: string; rows: { label: string; value: string }[]; footnote?: string }
  | {
      kind: 'timeline';
      points: { at: number; label: string; tone?: number }[];
      groups?: { label: string; count: number; tone: number }[];
    }
  /** Radial 24-hour vinyl clock: 24 rays around a spindle, highlighting after-hours or peak hour. */
  | { kind: 'clock'; hours: number[]; accentHours: number[]; peakHour: number; legend: { label: string; tone: 'accent' | 'peak' | 'muted' }[] }
  /** Studio invoice receipt table with optional tilted rubber-stamp punchline. */
  | { kind: 'invoice'; rows: { label: string; value: string; tone?: 'ink' | 'scope' | 'total' }[]; stamp?: string }
  /** All-in-one 2×2 "Liner Sheet" bento summary poster built for single-image sharing. */
  | {
      kind: 'poster';
      commits: PosterTile;
      highlight: PosterTile;
      streak: { label: string; grid: number[][]; catalog: string; edition: string };
      band: PosterTile & { parts?: number[] };
    };

/**
 * The numbers and names a Cover Art scene draws, for the cards that have one. Built from the same
 * share-filtered stats as the rest of the card. Part of the fingerprint only where it is what's drawn.
 */
export type CardData =
  | { id: 'hero'; commits: number; everyMinutes: number | null; agentShare: string | null; monthly: number[] }
  | { id: 'credits'; agents: string[]; shares: { name: string; share: number; label: string }[] }
  | { id: 'biggest-day'; date: string; commits: number; week: { day: string; commits: number; peak: boolean }[] }
  | { id: 'golden-hour'; hour: number; commits: number; hourly: number[] }
  | { id: 'night-owl'; commits: number; share: string; hourly: number[] }
  | { id: 'streak'; days: number; start: string; end: string; activeDays: number; grid: number[][] }
  | { id: 'genre'; top: string; pct: number; rows: { prefix: string; pct: number }[]; language: string | null }
  | { id: 'areas'; rows: { name: string }[] }
  | { id: 'projects'; total: number; rows: { name: string; about: string; share?: string }[] }
  | { id: 'lines'; written: number; deleted: number }
  | { id: 'opening-closing'; opening: { date: string; time: string; subject?: string }; closing: { date: string; time: string; subject?: string } }
  | { id: 'remixes'; count: number }
  | { id: 'b-sides'; count: number }
  | { id: 'tickets'; completed: number; agentShare: string | null; projects: { name: string; tickets: number }[] }
  | { id: 'cycle'; days: number }
  | { id: 'bug-feature'; bugs: number; features: number; bugShare: string | null }
  | { id: 'reviews'; given: number; topReviewer: { agent: string; prs: number } | null }
  | { id: 'orchestra'; peak: number; all: number | null; date: string }
  | { id: 'hours-with'; hours: number; perDay: number; daily: string; agents: { name: string; sessions: number }[] }
  | { id: 'studio-time'; hours: number; all: number | null }
  | { id: 'factory'; share: string | null; alone: boolean; hours: { you: number; agent: number; auto: number; unknown: number }; typed: number; sent: number }
  | { id: 'discography'; models: { name: string; date: string; maker: string }[]; makers: { name: string; count: number }[] }
  | { id: 'prompts'; total: number; perDay: number }
  | { id: 'band-roles'; players: { agent: string; role: string; about: string; shares: { role: string; pct: number }[] }[]; total: number; guests: string | null }
  | { id: 'spend'; rows: { label: string; value: string }[]; total: string; saved: string | null; savedShare: string | null }
  | { id: 'magnum-opus'; title: string | null; commits: number; weeks: number; sessions: number | null; open: boolean; weekly: number[]; first: string; last: string; note: string }
  | { id: 'back-cover'; tracks: string[] }
  | { id: 'musician'; archetype: string | null; touch: string | null; runnersUp: { name: string; match: number; archetype: string | null }[] }
  | { id: 'liner-sheet'; tiles: { big: string; label: string }[]; host: string };

export type HypeBadge = { top: string; big: string; sub: string };

export type Card = {
  id: CardId;
  side: Side;
  /** Top rule row: mono label left, tag right ("SIDE A · 2026"). */
  label: string;
  tag: string;
  /** How the number was counted, as a command line. Never names a person, path or repo. */
  command: string;
  big: string;
  caption: string;
  lines?: CardLine[];
  /** Weekly contribution grid: columns of 7 shades (0–4). */
  grid?: number[][];
  visual?: Visual;
  /** True on climax cards that invert to full-bleed accent paper. */
  flip?: boolean;
  /** Subtle oversized numeral watermark behind the card (e.g. streak days). */
  ghost?: string;
  /** RIAA-style tilted hype sticker on the hero pressing. */
  badge?: HypeBadge;
  /** Data-driven personalisation for the corner emblem (the record label's accents, the synth's 12-month EQ). */
  emblem?: Omit<EmblemData, 'progress'>;
  footer: string;
  /** First 7 hex of SHA-256 over the card's id and displayed values: a fingerprint, not a commit id. */
  hash: string;
  /** This card's line on the back cover. */
  track?: string;
  data?: CardData;
  /** Where the card sits in its deck: its number from 1, and the deck's year. */
  place?: { no: number; year: number };
};

export type CardSelection = 'default' | 'all' | CardId[];
export type CardOptions = {
  displayName: string;
  drop: string[];
  cards?: CardSelection;
  /** Your own name for the magnum opus; shown at every level because you typed it. */
  opusTitle?: string | null;
  /** False swaps every artist for the archetype (--no-artists). */
  artists?: boolean;
  /** Names each archetype's artist from this genre (--genre, first one given); `mixed` by default. */
  genre?: Genre;
  /** --show-spend adds the spend card to the default set. */
  showSpend?: boolean;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Compact count for tight labels: 4,207,297 → "4.21M", 28,600 → "28.6K", 850 → "850". */
function compact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return fmt(n);
}

/** RIAA-style hype sticker earned by total commits on the hero pressing. */
export function certificationBadge(commits: number): HypeBadge | undefined {
  if (commits >= 25_000) return { top: 'CERTIFIED', big: 'DIAMOND', sub: '25K+ COMMITS' };
  if (commits >= 10_000) return { top: 'CERTIFIED', big: 'PLATINUM', sub: '10K+ COMMITS' };
  if (commits >= 5_000) return { top: 'CERTIFIED', big: 'GOLD', sub: '5K+ COMMITS' };
  if (commits >= 1_000) return { top: 'CERTIFIED', big: 'SILVER', sub: '1K+ COMMITS' };
  if (commits >= 100) return { top: 'LIMITED', big: 'PRESSING', sub: `${fmt(commits)} COMMITS` };
  return undefined;
}

/** Data-driven emblem profile shared by the cover, hero and back cover. */
function emblemProfile(s: Shareable): Omit<EmblemData, 'progress'> | undefined {
  const agentShares = s.commits.total > 0
    ? s.agentCommits.filter((a) => a.commits > 0).slice(0, 3).map((a) => a.commits / s.commits.total)
    : [];
  const maxM = Math.max(0, ...s.monthly);
  const monthly = s.monthly.length === 12 && maxM > 0 ? s.monthly.map((v) => v / maxM) : undefined;
  if (!agentShares.length && !monthly) return undefined;
  return { ...(agentShares.length ? { agentShares } : {}), ...(monthly ? { monthly } : {}) };
}

/** Downsamples a 53×7 weekly grid to a crisp 20×5 poster strip (columns × 5 rows) preserving peak activity. */
function miniGrid(grid: number[][]): number[][] {
  if (!grid.length) return [];
  const cols = 20;
  const out: number[][] = [];
  for (let c = 0; c < cols; c++) {
    const srcCol = grid[Math.min(grid.length - 1, Math.floor((c / cols) * grid.length))]!;
    out.push([srcCol[1] ?? 0, srcCol[2] ?? 0, srcCol[3] ?? 0, srcCol[4] ?? 0, srcCol[5] ?? 0]);
  }
  return out;
}

/** Bars with the tallest one in red (the first, on a tie). */
function peakBars(values: number[], label: (i: number) => string | undefined = () => undefined): Visual {
  const top = values.indexOf(Math.max(...values));
  return {
    kind: 'bars',
    bars: values.map((value, i) => {
      const l = label(i);
      return { value, ...(l === undefined ? {} : { label: l }), ...(i === top ? { accent: true } : {}) };
    }),
  };
}

/** Day of the year (0 = 1 January) as a fraction of the year. */
function yearFraction(date: string): number {
  const y = Number(date.slice(0, 4));
  const days = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86_400_000;
  return (Date.UTC(y, Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) - Date.UTC(y, 0, 1)) / 86_400_000 / days;
}

/** What the credits card's "no agent on record" row means, under its liner notes. */
export const NO_AGENT_NOTE = 'no agent on record = no co-author line, agent branch or agent session at commit time';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MAX_TRACKS = 8;
/** The discography lists only the newest debuts; the timeline above it shows every one. */
const MAX_RECENT_DEBUTS = 5;
/** Light users named under the band-roles rows; more would crowd the card. */
const MAX_GUESTS = 3;
const ROLE_ORDER = Object.keys(ROLE_CLASSES) as RoleClass[];

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const plural = (n: number, w: string) => `${fmt(n)} ${w}${Math.round(n) === 1 ? '' : 's'}`;
const shortDate = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]!.slice(0, 3)} ${Number(d.slice(8, 10))}`;
const usd = (n: number) => `$${fmt(n)}`;
/** Minutes as "37 m", "2 h" or "2 h 46 m". */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} m`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${m / 60} h`;
}

function hourLabel(h: number): string {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${h < 12 ? 'AM' : 'PM'}`;
}

function clock(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  return `${h % 12 === 0 ? 12 : h % 12}:${hhmm.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Years of round-the-clock work (8,766 hours a year), to one decimal, or two under one year. */
function years(hours: number): string {
  const y = hours / 8766;
  return y >= 1 ? y.toFixed(1) : y.toFixed(2);
}

/** Hours over the year as an everyday picture: "about 18 hours of every day", or minutes when under an hour. */
export function dailyShare(hours: number, days: number): string {
  const perDay = hours / Math.max(1, days);
  if (perDay >= 1) return `about ${Math.min(24, Math.round(perDay))} hours of every day`;
  const minutes = Math.max(1, Math.round(perDay * 60));
  return `about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} a day`;
}

/** A share for display; a credited agent with a sliver of the commits shows "<1%", never "0%". */
export function sharePct(part: number, whole: number): string {
  if (whole <= 0 || part <= 0) return '0%';
  const pct = (part / whole) * 100;
  return pct < 1 ? '<1%' : `${Math.round(pct)}%`;
}

export function fingerprint(id: string, values: unknown[]): string {
  return createHash('sha256').update(JSON.stringify([id, ...values])).digest('hex').slice(0, 7);
}

/** A share that only says 100% when it is all of them: 9,960 of 10,000 is "99.6%". Null when there are none. */
export function exactShare(part: number, total: number): string | null {
  if (part <= 0 || total <= 0) return null;
  const pct = (part / total) * 100;
  if (part < total && pct >= 99.5) return `${Math.min(99.9, Math.floor(pct * 10) / 10)}%`;
  return pct < 1 ? 'under 1%' : `${Math.round(pct)}%`;
}

type Draft = Omit<Card, 'side' | 'tag' | 'hash' | 'place'>;

function draftCards(s: Shareable, opts: CardOptions): Draft[] {
  const out: Draft[] = [];
  const c = s.commits;
  const since = `--since=${s.year}-01-01`;

  const genre = opts.genre ?? 'mixed';
  const emblem = emblemProfile(s);

  if (c.total > 0) {
    const pct = Math.round(((c.withAgents + c.agentAuthored) / c.total) * 100);
    const every = s.minutesPerCommit === null ? null : s.minutesPerCommit === 1 ? 'one every minute' : `one every ${fmt(s.minutesPerCommit)} minutes`;
    const badge = certificationBadge(c.total);
    out.push({
      id: 'hero', label: 'THE SINGLE', command: `$ git log --author=me ${since} | wc -l`,
      big: fmt(c.total), caption: ['commits', every, pct > 0 ? `${pct}% feat. your agents` : null].filter(Boolean).join(' · '),
      footer: `${fmt(c.withAgents + c.agentAuthored)} with agents · ${fmt(c.solo)} with no agent on record${s.repoCount > 1 ? ` · across ${fmt(s.repoCount)} repos` : ''}`, track: `${plural(c.total, 'commit')}`,
      data: { id: 'hero', commits: c.total, everyMinutes: s.minutesPerCommit, agentShare: exactShare(c.withAgents + c.agentAuthored, c.total), monthly: s.monthly },
      ...(badge ? { badge } : {}),
      ...(emblem ? { emblem } : {}),
      ...(s.monthly.some((n) => n > 0) ? { visual: peakBars(s.monthly, (i) => 'JFMAMJJASOND'[i]) } : {}),
    });
  }

  if (s.agentsCredited.length > 0) {
    out.push({
      id: 'credits', label: 'THE CREDITS', command: "$ git log --format='%(trailers:key=Co-authored-by)'",
      big: opts.displayName, caption: `feat. ${s.agentsCredited.join(', ')}`,
      visual: {
        kind: 'notes', title: 'LINER NOTES',
        rows: [
          ...s.agentCommits.filter((a) => a.commits > 0).slice(0, 5).map((a) => ({
            label: `feat(${a.agent.toLowerCase().replace(/\s+/g, '-')})`, value: sharePct(a.commits, c.total),
          })),
          ...(c.unnamedAgent > 0 ? [{ label: 'feat(an agent)', value: sharePct(c.unnamedAgent, c.total) }] : []),
          ...(c.solo > 0 ? [{ label: 'no agent on record', value: sharePct(c.solo, c.total) }] : []),
        ],
        ...(c.solo > 0 ? { footnote: NO_AGENT_NOTE } : {}),
      },
      footer: `${plural(s.agentsCredited.length, 'guest')} on the record`, track: `feat. ${s.agentsCredited.slice(0, 3).join(', ')}`,
      data: {
        id: 'credits', agents: s.agentsCredited,
        shares: [
          ...s.agentCommits.filter((a) => a.commits > 0).slice(0, 5).map((a) => ({ name: a.agent, commits: a.commits })),
          ...(c.unnamedAgent > 0 ? [{ name: 'An agent', commits: c.unnamedAgent }] : []),
          ...(c.solo > 0 ? [{ name: 'No agent on record', commits: c.solo }] : []),
        ].map((r) => ({ name: r.name, share: c.total > 0 ? r.commits / c.total : 0, label: exactShare(r.commits, c.total)!.replace('under ', '<') })),
      },
    });
  }

  if (s.biggestDay) {
    out.push({
      id: 'biggest-day', label: 'YOUR HIT SINGLE', command: `$ git log --author=me ${since} --format=%ad --date=short | uniq -c | sort -rn | head -1`,
      big: shortDate(s.biggestDay.date), caption: `${plural(s.biggestDay.commits, 'commit')} in one day`,
      footer: 'your biggest day of the year', track: `Hit single: ${shortDate(s.biggestDay.date)}, ${plural(s.biggestDay.commits, 'commit')}`,
      data: {
        id: 'biggest-day', date: s.biggestDay.date, commits: s.biggestDay.commits,
        week: s.biggestWeek.length === 7 ? s.biggestWeek.map((d, i) => ({ day: WEEKDAYS[new Date(`${d.date}T00:00:00Z`).getUTCDay()]!, commits: d.commits, peak: i === 3 })) : [],
      },
      ...(s.biggestWeek.length === 7
        ? {
            visual: {
              kind: 'bars' as const,
              bars: s.biggestWeek.map((d, i) => ({
                value: d.commits, label: WEEKDAYS[new Date(`${d.date}T00:00:00Z`).getUTCDay()]!, ...(i === 3 ? { accent: true } : {}),
              })),
            },
          }
        : {}),
    });
  }

  if (s.goldenHour) {
    out.push({
      id: 'golden-hour', label: 'WHEN YOU PEAK', command: `$ git log --author=me ${since} --format=%ad --date=format:%H | sort | uniq -c`,
      big: hourLabel(s.goldenHour.hour), caption: `${plural(s.goldenHour.commits, 'commit')} landed in this hour`,
      footer: 'by your own clock', track: `Golden hour: ${hourLabel(s.goldenHour.hour)}`,
      data: { id: 'golden-hour', hour: s.goldenHour.hour, commits: s.goldenHour.commits, hourly: s.hourly },
      ...(s.hourly.length === 24
        ? {
            visual: {
              kind: 'clock' as const,
              hours: s.hourly,
              accentHours: [s.goldenHour.hour],
              peakHour: s.goldenHour.hour,
              legend: [
                { label: `peak hour (${hourLabel(s.goldenHour.hour)})`, tone: 'accent' as const },
                { label: '24-hour local rhythm', tone: 'muted' as const },
              ],
            },
          }
        : {}),
    });
  }

  if (s.nightOwl && s.nightOwl.commits > 0) {
    const peakHour = s.goldenHour?.hour ?? (s.hourly.length === 24 ? s.hourly.indexOf(Math.max(...s.hourly)) : 0);
    out.push({
      id: 'night-owl', label: 'AFTER HOURS', command: `$ git log --author=me ${since} --format=%ad --date=format:%H | awk '$1 < 5'`,
      big: fmt(s.nightOwl.commits), caption: `commits between midnight and 5 AM · ${s.nightOwl.pct}% of the year`,
      footer: 'by your own clock, agents excluded', track: `After hours: ${plural(s.nightOwl.commits, 'commit')}`,
      data: { id: 'night-owl', commits: s.nightOwl.commits, share: exactShare(s.nightOwl.commits, c.total) ?? '0%', hourly: s.hourly },
      ...(s.hourly.length === 24
        ? {
            visual: {
              kind: 'clock' as const,
              hours: s.hourly,
              accentHours: [0, 1, 2, 3, 4],
              peakHour,
              legend: [
                { label: 'after hours (12A–5A)', tone: 'accent' as const },
                { label: `peak hour (${hourLabel(peakHour)})`, tone: 'peak' as const },
              ],
            },
          }
        : {}),
    });
  }

  if (s.longestStreak) {
    const st = s.longestStreak;
    const darkSleeve = themeFor(opts.genre).darkOverride === null;
    out.push({
      id: 'streak', label: 'LONGEST STREAK', command: `$ git log --author=me ${since} --format=%ad --date=short | uniq`,
      big: plural(st.days, 'day'), caption: `${shortDate(st.start)} → ${shortDate(st.end)} · ${fmt(s.activeDays)} active days in all`,
      ghost: String(st.days),
      ...(s.weeklyGrid.length ? { grid: s.weeklyGrid } : {}),
      footer: `one square a day, ${darkSleeve ? 'brighter' : 'darker'} is busier`, track: `Longest streak: ${plural(st.days, 'day')}`,
      data: { id: 'streak', days: st.days, start: shortDate(st.start), end: shortDate(st.end), activeDays: s.activeDays, grid: s.weeklyGrid },
    });
  }

  const other = s.genre.find((g) => g.prefix === 'other')?.pct ?? 0;
  const [topGenre] = s.genre.filter((g) => g.prefix !== 'other');
  if (topGenre && other <= 50) {
    out.push({
      id: 'genre', label: 'YOUR GENRE', command: `$ git log --author=me ${since} --format=%s | cut -d: -f1 | sort | uniq -c`,
      big: topGenre.prefix, caption: s.genre.slice(0, 4).map((g) => `${Math.round(g.pct)}% ${g.prefix}`).join(' · '),
      footer: s.topLanguages[0] ? `top language: ${s.topLanguages[0].language}` : 'conventional commits',
      track: `Genre: ${topGenre.prefix}`,
      data: { id: 'genre', top: topGenre.prefix, pct: topGenre.pct, rows: s.genre.filter((g) => g.prefix !== 'other').slice(0, 4), language: s.topLanguages[0]?.language ?? null },
    });
  }

  const [topArea, ...otherAreas] = s.topAreas ?? [];
  if (topArea) {
    out.push({
      id: 'areas', label: 'WHERE YOU LIVED', command: `$ git log --author=me ${since} --name-only | cut -d/ -f1 | sort | uniq -c`,
      big: `${topArea.path}/`, caption: otherAreas.map((x) => `${x.path}/`).join(' · '), footer: 'top-level folders by commits',
      // Names only: folders are counted on merged commits, a squash merge once, so a share of all commits would be wrong.
      data: { id: 'areas', rows: (s.topAreas ?? []).map((x) => ({ name: `${x.path}/` })) },
    });
  }

  const pr = s.projects;
  if (pr && pr.rows.length > 0) {
    const span = (r: { firstMonth: number; lastMonth: number }) =>
      r.firstMonth === r.lastMonth ? MONTHS[r.firstMonth - 1]!.slice(0, 3) : `${MONTHS[r.firstMonth - 1]!.slice(0, 3)}–${MONTHS[r.lastMonth - 1]!.slice(0, 3)}`;
    const unit = pr.source === 'repos' ? 'repos' : pr.source === 'tickets' ? 'ticket projects' : 'top-level folders';
    // One agent share for every row is said once, in the footer, instead of on each row.
    const shares = new Set(pr.rows.map((r) => r.agentShare));
    const sameShare = shares.size === 1 ? pr.rows[0]!.agentShare : null;
    const together = sameShare === null ? null : sameShare === 100 ? 'all made with your agents' : sameShare === 0 ? 'none with your agents' : `${sameShare}% with your agents`;
    out.push({
      id: 'projects', label: 'YOUR ALBUMS', command: `$ git log --author=me ${since} | group --by=${pr.source === 'repos' ? 'repo' : pr.source === 'tickets' ? 'ticket-project' : 'folder'}`,
      // Always the count: a project name can be long enough to wrap the headline over several lines.
      big: plural(pr.total, 'album'), caption: 'where your year went',
      visual: {
        kind: 'meters',
        rows: pr.rows.map((r) => ({
          label: r.name, value: c.total > 0 ? r.commits / c.total : 0, note: sharePct(r.commits, c.total),
          meta: [span(r), together ? null : `${r.agentShare}% agents`, r.leadAgent ? `feat. ${r.leadAgent}` : null].filter(Boolean).join(' · '),
        })),
      },
      // With the agent share added, the source stays in the command line (--by=…) so the footer fits a story card.
      footer: together ? `by commits · ${together}` : `by your commits, from ${unit}`, track: `${plural(pr.total, 'album')}`,
      data: {
        id: 'projects', total: pr.total,
        rows: pr.rows.map((r) => ({ name: r.name, ...(pr.source === 'folders' ? {} : { share: sharePct(r.commits, c.total) }), about: [span(r), r.leadAgent ? `feat. ${r.leadAgent}` : null].filter(Boolean).join(' · ') })),
      },
    });
  }

  if (s.lines) {
    out.push({
      id: 'lines', label: 'LINES ON THE RECORD', command: `$ git log --author=me ${since} --numstat`,
      big: fmt(s.lines.written), caption: `lines written · ${fmt(s.lines.deleted)} deleted`,
      ...(s.lines.written + s.lines.deleted > 0
        ? {
            visual: {
              kind: 'split' as const, unit: 'count' as const,
              parts: [{ label: 'written', value: s.lines.written }, { label: 'deleted', value: s.lines.deleted, tone: 2 }],
              ...(s.lines.written > 0 && s.lines.deleted > 0
                ? { footnote: `${(s.lines.written / s.lines.deleted).toFixed(1)} written for every 1 deleted` }
                : {}),
            },
          }
        : {}),
      footer: 'lock files, vendored, built and generated files excluded', track: `${plural(s.lines.written, 'line')} written`,
      data: { id: 'lines', written: s.lines.written, deleted: s.lines.deleted },
    });
  }

  if (s.openingClosing) {
    const { opening, closing } = s.openingClosing;
    const row = (accent: string, m: { date: string; time: string; subject?: string }): CardLine => ({
      accent, text: `${shortDate(m.date)} · ${clock(m.time)}`, ...(m.subject ? { value: m.subject } : {}),
    });
    out.push({
      id: 'opening-closing', label: 'OPENING & CLOSING TRACK', command: `$ git log --author=me ${since} --reverse | sed -n '1p;$p'`,
      big: `${shortDate(opening.date)} → ${shortDate(closing.date)}`, caption: 'your first and last commits of the year',
      lines: [row('opening', opening), row('closing', closing)], footer: 'local time of each commit',
      data: {
        id: 'opening-closing',
        opening: { ...opening, date: shortDate(opening.date), time: clock(opening.time) },
        closing: { ...closing, date: shortDate(closing.date), time: clock(closing.time) },
      },
    });
  }

  if (s.remixes > 0) {
    out.push({
      id: 'remixes', label: 'REMIXES', command: `$ git log --author=me ${since} --format=%s | grep -E '^(Revert |revert:)'`,
      big: fmt(s.remixes), caption: `${s.remixes === 1 ? 'revert' : 'reverts'}: takes you sent back to the studio`,
      footer: 'commits starting "Revert " or "revert:"', track: `${fmt(s.remixes)} ${s.remixes === 1 ? 'remix' : 'remixes'}`,
      data: { id: 'remixes', count: s.remixes },
    });
  }

  if (s.bSides !== null && s.bSides > 0) {
    out.push({
      id: 'b-sides', label: 'B-SIDES', command: `$ gh search prs --author=@me --state=closed --unmerged --created=${s.year}`,
      big: fmt(s.bSides), caption: `pull ${s.bSides === 1 ? 'request' : 'requests'} closed without merging`,
      footer: 'not every song makes the album', track: `${plural(s.bSides, 'B-side')}`,
      data: { id: 'b-sides', count: s.bSides },
    });
  }

  const t = s.tickets;
  if (t && t.completed > 0) {
    out.push({
      id: 'tickets', label: 'TICKETS SHIPPED', command: '$ mergetape --tickets <export> | grep --assignee=me --done',
      big: fmt(t.completed), caption: `tickets shipped · ${sharePct(t.withAgents, t.completed)} with your agents`,
      ...(t.projects?.length ? { lines: t.projects.map((p) => ({ text: p.name, value: plural(p.tickets, 'ticket') })) } : {}),
      footer: 'done this year; with agents: named by an agent commit or session', track: `${plural(t.completed, 'ticket')} shipped`,
      data: { id: 'tickets', completed: t.completed, agentShare: exactShare(t.withAgents, t.completed), projects: t.projects ?? [] },
    });
  }

  if (t && t.medianDays !== null) {
    const from = t.fromCreated === 0 ? 'started' : t.fromCreated === t.timed ? 'created' : 'started (or created)';
    out.push({
      id: 'cycle', label: 'FROM TICKET TO MERGE', command: '$ mergetape --tickets <export> | median --done-minus-start',
      big: t.medianDays === 1 ? '1 day' : `${t.medianDays.toLocaleString('en-US')} days`, caption: `median from ${from} to done`,
      footer: `over ${plural(t.timed, 'ticket')}`, track: `Ticket to merge: ${t.medianDays} days`,
      data: { id: 'cycle', days: t.medianDays },
    });
  }

  if (t && t.bugs + t.features > 0) {
    out.push({
      id: 'bug-feature', label: 'BUGS VS. FEATURES', command: '$ mergetape --tickets <export> | grep -c --label=bug,feature',
      big: `${fmt(t.bugs)} : ${fmt(t.features)}`, caption: `bugs fixed : features shipped · ${sharePct(t.bugs, t.bugs + t.features)} bugs`,
      visual: {
        kind: 'split', unit: 'count',
        parts: [
          ...(t.bugs ? [{ label: 'bugs', value: t.bugs }] : []),
          ...(t.features ? [{ label: 'features', value: t.features, faded: true }] : []),
        ],
      },
      footer: 'from ticket labels and types', track: `${plural(t.bugs, 'bug')}, ${plural(t.features, 'feature')}`,
      data: { id: 'bug-feature', bugs: t.bugs, features: t.features, bugShare: exactShare(t.bugs, t.bugs + t.features) },
    });
  }

  const rv = s.reviews;
  if (rv && (rv.given > 0 || rv.agentReviewedPrs.length > 0)) {
    const [topReviewer] = rv.agentReviewedPrs;
    out.push({
      id: 'reviews', label: 'REVIEWS', command: `$ gh search prs --reviewed-by=@me --created=${s.year} | wc -l`,
      big: fmt(rv.given),
      caption: [`pull ${rv.given === 1 ? 'request' : 'requests'} you reviewed`, topReviewer ? `${topReviewer.agent} reviewed ${fmt(topReviewer.prs)} of yours` : null]
        .filter(Boolean).join(' · '),
      ...(rv.agentReviewedPrs.length ? { lines: rv.agentReviewedPrs.slice(0, 5).map((r) => ({ text: r.agent, value: `${plural(r.prs, 'pull request')} of yours` })) } : {}),
      footer: 'pull requests opened this year, by GitHub search', track: `${plural(rv.given, 'review')} given`,
      data: { id: 'reviews', given: rv.given, topReviewer: topReviewer ?? null },
    });
  }

  if (s.orchestra) {
    const { top, all } = s.orchestra;
    out.push({
      id: 'orchestra', label: 'MOST AGENTS AT ONCE', command: '$ agentsview sessions | sweep --max-concurrent',
      big: fmt(top.peak), caption: `agents at once on ${shortDate(top.date)}${all ? ` · ${fmt(all.peak)} counting subagents` : ''}`,
      footer: 'sessions capped at 12 hours', track: `Orchestra: ${plural(top.peak, 'agent')} at once`,
      data: { id: 'orchestra', peak: top.peak, all: all?.peak ?? null, date: shortDate(top.date) },
      visual: { kind: 'dots', solid: top.peak, faded: all ? Math.max(0, all.peak - top.peak) : 0 },
    });
  }

  const a = s.agentSessions;
  if (a && a.count > 0) {
    const agents = Object.entries(a.byAgent).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
    out.push({
      id: 'hours-with', label: 'HOURS WITH YOUR AGENTS', command: '$ agentsview sessions | union --hours',
      big: fmt(a.hours), caption: `hours with at least one agent open · ${dailyShare(a.hours, s.daysElapsed)}`,
      lines: agents.slice(0, 5).map(([name, n]) => ({ text: name, value: plural(n, 'session') })),
      footer: `overlapping sessions counted once · ${plural(a.count, 'session')}`, track: `${plural(a.hours, 'hour')} with your agents`,
      data: {
        id: 'hours-with', hours: a.hours, perDay: Math.min(24, a.hours / Math.max(1, s.daysElapsed)), daily: dailyShare(a.hours, s.daysElapsed).replace(/^about 1 hours /, 'about 1 hour '),
        agents: agents.slice(0, 5).map(([name, sessions]) => ({ name, sessions })),
      },
    });
  }

  if (s.studioTime && s.studioTime.topHours > 0) {
    const st = s.studioTime;
    out.push({
      id: 'studio-time', label: 'TOTAL AGENT HOURS', command: '$ agentsview sessions | sum --duration',
      big: fmt(st.topHours),
      caption: `agent hours: ${years(st.topHours)} years of round-the-clock work${st.allHours === null ? '' : ` · ${fmt(st.allHours)} with subagents`}`,
      footer: 'every session added up, each capped at 12 hours', track: `Studio time: ${plural(st.topHours, 'agent hour')}`,
      data: { id: 'studio-time', hours: st.topHours, all: st.allHours !== null && st.allHours > st.topHours ? st.allHours : null },
      visual: {
        kind: 'split', unit: 'hours',
        parts: [
          { label: 'top-level', value: st.topHours },
          ...(st.allHours !== null && st.allHours > st.topHours ? [{ label: 'subagents', value: st.allHours - st.topHours, faded: true }] : []),
        ],
      },
    });
  }

  const f = s.factory;
  const known = f ? f.you.hours + f.agent.hours + f.auto.hours : 0;
  if (f && known > 0) {
    const total = known + f.unknown.hours;
    const parts = [
      { label: 'by you', value: f.you.hours, tone: 0 },
      { label: 'spawned by your agents', value: f.agent.hours, tone: 1 },
      { label: 'automatic (schedules and hooks)', value: f.auto.hours, tone: 2 },
      { label: 'unknown', value: f.unknown.hours, faded: true },
    ].filter((p) => p.value > 0);
    out.push({
      id: 'factory', label: 'THE FACTORY', command: '$ agentsview sessions | group --launched-by',
      big: sharePct(f.agent.hours + f.auto.hours, total), caption: 'of your agent hours ran without you typing a word',
      // Under the bar in small type, where the whole sentence fits on one line.
      visual: { kind: 'split', unit: 'plain-hours', parts, footnote: `${plural(f.typedPrompts, 'prompt')} you typed · ${fmt(f.agentPrompts)} sent by your agents and automations` },
      footer: "unknown = the source doesn't say who started it",
      data: {
        id: 'factory', share: exactShare(f.agent.hours + f.auto.hours, total), alone: f.agent.sessions + f.auto.sessions + f.agentPrompts === 0 && f.unknown.hours === 0, typed: f.typedPrompts, sent: f.agentPrompts,
        hours: { you: f.you.hours, agent: f.agent.hours, auto: f.auto.hours, unknown: f.unknown.hours },
      },
    });
  }

  if (s.modelDebuts.length > 0) {
    // Makers come from the filtered labels, so a model renamed "another model" counts as "other".
    const debuts = s.modelDebuts.map((d) => ({ ...d, tone: MAKERS.indexOf(makerOf(d.model)) }));
    const groups = MAKERS.map((label, tone) => ({ label, count: debuts.filter((d) => d.tone === tone).length, tone }))
      .filter((g) => g.count > 0)
      .sort((a, b) => Number(a.label === 'other') - Number(b.label === 'other') || b.count - a.count || a.tone - b.tone);
    out.push({
      id: 'discography', label: 'MODELS RELEASED ON YOUR RECORD', command: '$ git log --format=%(trailers) + sessions | first-seen',
      big: plural(debuts.length, 'model'), caption: 'debuted on your record this year',
      lines: debuts.slice(-MAX_RECENT_DEBUTS).reverse().map((d) => ({ accent: shortDate(d.date), text: d.model })),
      footer: 'first commit or session per model', track: `Discography: ${plural(debuts.length, 'model')}`,
      data: { id: 'discography', models: debuts.map((d) => ({ name: d.model, date: shortDate(d.date), maker: MAKERS[d.tone]! })), makers: groups.map((g) => ({ name: g.label, count: g.count })) },
      visual: { kind: 'timeline', points: debuts.map((d) => ({ at: yearFraction(d.date), label: d.model, tone: d.tone })), groups },
    });
  }

  if (s.prompts && s.prompts.total > 0) {
    out.push({
      id: 'prompts', label: 'PROMPTS SENT', command: '$ agentsview sessions | sum --user-messages',
      big: fmt(s.prompts.total), caption: `prompts sent · ${fmt(s.prompts.perDay)} a day`,
      footer: 'top-level sessions', track: `${plural(s.prompts.total, 'prompt')} sent`,
      data: { id: 'prompts', total: s.prompts.total, perDay: s.prompts.perDay },
    });
  }

  if (s.bandRoles.length > 0) {
    const [lead] = s.bandRoles;
    out.push({
      id: 'band-roles', label: 'HOW YOU USE EACH AGENT', command: '$ agentsview sessions | classify --first-prompt',
      big: `${lead!.agent} on ${lead!.role}`, caption: `${plural(s.bandRoles.length, 'player')} in the band`,
      visual: {
        kind: 'stacked',
        legend: [...ROLE_ORDER],
        rows: s.bandRoles.slice(0, 5).map((r) => ({
          label: r.agent, accent: r.role,
          note: `typical session ${duration(r.medianMinutes)}${r.medianPrompts === null ? '' : ` · ${plural(r.medianPrompts, 'prompt')}`}`,
          parts: ROLE_ORDER.map((k) => r.shares[k]),
        })),
        ...(s.bandGuests.length
          ? { footnote: `also on the record: ${s.bandGuests.slice(0, MAX_GUESTS).map((g) => `${g.agent} (${plural(g.sessions, 'session')})`).join(', ')}` }
          : {}),
      },
      footer: 'typical = median session; roles from first-prompt keywords', track: `${lead!.agent} on ${lead!.role}`,
      data: {
        id: 'band-roles', total: s.bandRoles.length,
        players: s.bandRoles.slice(0, 5).map((r) => ({
          agent: r.agent, role: r.role, about: `typical session ${duration(r.medianMinutes)}${r.medianPrompts === null ? '' : ` · ${plural(r.medianPrompts, 'prompt')}`}`,
          shares: ROLE_ORDER.map((role) => ({ role, pct: r.shares[role] })),
        })),
        guests: s.bandGuests.length ? s.bandGuests.slice(0, MAX_GUESTS).map((g) => `${g.agent} (${plural(g.sessions, 'session')})`).join(', ') : null,
      },
    });
  }

  if (s.spend && s.spend.usd > 0) {
    const sp = s.spend;
    const gross = sp.usd + sp.savedUsd;
    const savedPct = gross > 0 && sp.savedUsd > 0 ? Math.round((sp.savedUsd / gross) * 100) : 0;
    out.push({
      id: 'spend', label: 'STUDIO BILL AT API PRICES', command: '$ agentsview usage | price --list',
      big: usd(sp.usd),
      caption: `At API list prices, your band's studio time would have cost ${usd(sp.usd)}. Caching saved ${usd(sp.savedUsd)}.`,
      visual: {
        kind: 'invoice',
        rows: [
          ...(sp.savedUsd > 0
            ? [
                { label: 'Uncached API list value', value: usd(gross), tone: 'ink' as const },
                { label: 'Prompt cache discount', value: `−${usd(sp.savedUsd)}`, tone: 'scope' as const },
              ]
            : []),
          { label: 'Net studio bill (list)', value: usd(sp.usd), tone: 'total' as const },
        ],
        ...(savedPct > 0 ? { stamp: `${savedPct}% SAVED BY CACHING` } : {}),
      },
      footer: `list prices of ${sp.priceDate}${sp.unpricedModels ? ` · excludes ${plural(sp.unpricedModels, 'unpriced model')}` : ''}`,
      track: `Studio bill: ${usd(sp.usd)}`,
      data: {
        id: 'spend', total: sp.usd < 0.5 ? '<$1' : usd(sp.usd), saved: sp.savedUsd >= 0.5 ? usd(sp.savedUsd) : null, savedShare: sp.savedUsd >= 0.5 ? exactShare(sp.savedUsd, gross) : null,
        rows: sp.savedUsd >= 0.5 ? [{ label: 'Without caching', value: usd(gross) }, { label: 'Cache discount', value: `−${usd(sp.savedUsd)}` }] : [],
      },
    });
  }

  if (s.magnumOpus) {
    const m = s.magnumOpus;
    // At full the ticket's real name leads (the share filter only passes it at full); below that, your
    // own --opus-title, else from standard the ticket key; with none, the commit count is the headline.
    const title = m.title || opts.opusTitle?.trim() || m.key || null;
    const rest = [plural(m.weeks, 'week'), m.sessions === null ? null : plural(m.sessions, 'agent session'), m.open ? 'still in progress' : null];
    const big = title ?? plural(m.commits, 'commit');
    out.push({
      id: 'magnum-opus', label: 'YOUR MAGNUM OPUS', command: '$ git log --grep=<ticket> | agentsview sessions --branch=<ticket>',
      big, caption: [title ? plural(m.commits, 'commit') : 'one project', ...rest].filter(Boolean).join(' · '),
      ...(m.title && m.key ? { lines: [{ accent: 'ticket', text: m.key }] } : {}),
      footer: `${shortDate(m.first)} → ${shortDate(m.last)}${m.project ? ` · ${m.project}` : ''}`, track: `Magnum opus: ${big}`,
      data: {
        id: 'magnum-opus', title, commits: m.commits, weeks: m.weeks, sessions: m.sessions, open: !!m.open, weekly: m.weekly, first: shortDate(m.first), last: shortDate(m.last),
        note: [m.title && m.key ? m.key : null, `${shortDate(m.first)} to ${shortDate(m.last)}`, m.project ?? null].filter(Boolean).join(' · '),
      },
      ...(m.weekly.length > 1 ? { visual: peakBars(m.weekly) } : {}),
    });
  }

  const who = (id: string | null) => {
    const m = MUSICIANS.find((x) => x.id === id);
    if (!m) return null;
    const artist = genre === 'mixed' ? m.artist : (ARTISTS[genre][m.id] ?? m.artist);
    return opts.artists === false || !artist ? archetypeFor(m.id, genre) : artist;
  };
  /** The archetype beside a name, or null when the name already is the archetype (no artists, or none for this style). */
  const styleOf = (id: string) => (who(id) === archetypeFor(id, genre) ? null : archetypeFor(id, genre));
  const winner = MUSICIANS.find((m) => m.id === s.musician.id);
  if (winner && c.total > 0) {
    const runnerUp = who(s.musician.runnerUp);
    const best = s.musicianScores[0]?.score ?? 0;
    const runnersUp = s.musicianScores.filter((x) => x.id !== winner.id).slice(0, 2);
    out.push({
      id: 'musician', label: "THE MUSICIAN YOU'RE MOST LIKE", command: '$ mergetape --match musician',
      big: who(winner.id)!, caption: winner.why,
      flip: true,
      lines: [
        ...(styleOf(winner.id) ? [{ accent: 'archetype', text: styleOf(winner.id)! }] : []),
        ...(runnerUp ? [{ accent: 'with a touch of', text: runnerUp }] : []),
      ],
      ...(runnersUp.length && best > 0
        ? {
            visual: {
              kind: 'meters' as const,
              title: 'RUNNERS-UP · OTHER STYLES YOUR YEAR MATCHED',
              rows: runnersUp.map((x) => {
                const m = MUSICIANS.find((u) => u.id === x.id)!;
                const arch = styleOf(x.id);
                return {
                  label: who(x.id)!,
                  value: x.score / best,
                  note: `${Math.round((x.score / best) * 100)}% match`,
                  meta: arch ? `${arch} · ${m.cue}` : m.cue,
                };
              }),
            },
          }
        : {}),
      data: {
        id: 'musician',
        archetype: styleOf(winner.id),
        touch: runnerUp,
        runnersUp: best > 0
          ? runnersUp.map((x) => ({ name: who(x.id)!, match: Math.round((x.score / best) * 100), archetype: styleOf(x.id) }))
          : [],
      },
      footer: 'names only; no artist endorses mergetape', track: `Most like: ${who(winner.id)}`,
    });
  }

  if (c.total > 0) {
    const th = themeFor(genre);
    const yy = String(s.year).slice(-2);
    const badge = certificationBadge(c.total);
    const pace = s.minutesPerCommit === null ? null : s.minutesPerCommit === 1 ? '1 every min' : `1 every ${fmt(s.minutesPerCommit)} min`;
    const subCommits = [
      ['commits', pace].filter(Boolean).join(' · '),
      [
        s.tickets?.completed ? `${fmt(s.tickets.completed)} tickets` : null,
        s.lines ? `${compact(s.lines.written)} lines` : null,
      ].filter(Boolean).join(' · '),
    ].filter(Boolean);
    const highlight: PosterTile = winner
      ? {
          label: 'MOST LIKE',
          big: who(winner.id)!,
          sub: [
            archetypeFor(winner.id, genre),
            ...(who(s.musician.runnerUp) ? [`touch of ${who(s.musician.runnerUp)}`] : []),
          ],
        }
      : {
          label: 'YOUR HIT SINGLE',
          big: s.biggestDay ? shortDate(s.biggestDay.date) : String(s.year),
          sub: s.biggestDay ? [`${plural(s.biggestDay.commits, 'commit')} in one day`] : ['year in code'],
        };
    const streakLabel = s.longestStreak
      ? `${fmt(s.longestStreak.days)}-DAY STREAK · ${fmt(s.activeDays)} ACTIVE`
      : `${fmt(s.activeDays)} ACTIVE DAYS`;
    const topAgents = s.agentCommits.filter((x) => x.commits > 0).slice(0, 2)
      .map((x) => `${sharePct(x.commits, c.total)} ${x.agent}`).join(' · ');
    const topAgent = s.agentCommits.find((x) => x.commits > 0);
    const dropped = new Set(opts.drop);
    const bandHours = s.studioTime?.topHours ?? s.agentSessions?.hours ?? 0;
    const factoryKnown = s.factory ? s.factory.you.hours + s.factory.agent.hours + s.factory.auto.hours : 0;
    const factoryLine = s.factory && factoryKnown > 0
      ? `${sharePct(s.factory.agent.hours + s.factory.auto.hours, factoryKnown + s.factory.unknown.hours)} factory autonomous`
      : s.agentSessions ? `${fmt(s.agentSessions.count)} sessions` : null;
    const bandParts = s.factory && factoryKnown > 0
      ? [s.factory.you.hours, s.factory.agent.hours, s.factory.auto.hours].filter((x) => x > 0)
      : s.agentCommits.filter((x) => x.commits > 0).slice(0, 3).map((x) => x.commits);
    const bandTile: PosterTile & { parts?: number[] } = bandHours > 0
      ? {
          label: `THE BAND${s.orchestra ? ` · ${fmt(s.orchestra.top.peak)} PEAK` : ''}`,
          big: `${compact(bandHours)} h`,
          ...(bandParts.length > 0 ? { parts: bandParts } : {}),
          sub: [topAgents || null, factoryLine].filter((x): x is string => Boolean(x)),
        }
      : {
          label: 'RHYTHM & PEAK',
          big: s.goldenHour ? hourLabel(s.goldenHour.hour) : `${fmt(s.activeDays)} d`,
          sub: [
            s.nightOwl && s.nightOwl.commits > 0 ? `${fmt(s.nightOwl.commits)} after-hours commits` : null,
            s.repoCount > 1 ? `across ${fmt(s.repoCount)} repos` : null,
          ].filter((x): x is string => Boolean(x)),
        };

    out.push({
      id: 'liner-sheet',
      label: 'THE LINER SHEET',
      command: `$ mergetape --year ${s.year} --liner-sheet`,
      big: `MERGETAPE '${yy}`,
      caption: `${opts.displayName} · ${s.year} summary`,
      visual: {
        kind: 'poster',
        commits: { label: 'THE SINGLE', big: fmt(c.total), sub: subCommits },
        highlight,
        streak: {
          label: streakLabel,
          grid: miniGrid(s.weeklyGrid),
          catalog: `CAT. MT-${yy}-${th.catalogCode}`,
          edition: `${badge ? badge.big : 'FIRST'} PRESS`,
        },
        band: bandTile,
      },
      data: {
        id: 'liner-sheet',
        host: opts.displayName,
        // A card you dropped is left off the summary too.
        tiles: [
          dropped.has('hero') ? null : { big: fmt(c.total), label: c.total === 1 ? 'commit' : 'commits' },
          s.longestStreak && !dropped.has('streak') ? { big: fmt(s.longestStreak.days), label: 'day streak' } : null,
          s.orchestra && !dropped.has('orchestra') ? { big: fmt(s.orchestra.top.peak), label: s.orchestra.top.peak === 1 ? 'agent at once' : 'agents at once' } : null,
          bandHours > 0 && !dropped.has('studio-time') ? { big: bandHours < 1 ? '<1' : compact(bandHours), label: bandHours < 1.5 ? 'agent hour' : 'agent hours' } : null,
          topAgent && !dropped.has('credits') ? { big: exactShare(topAgent.commits, c.total)!.replace('under ', '<'), label: `feat. ${topAgent.agent}` } : null,
          s.tickets?.completed && !dropped.has('tickets') ? { big: fmt(s.tickets.completed), label: s.tickets.completed === 1 ? 'ticket shipped' : 'tickets shipped' } : null,
          s.biggestDay && !dropped.has('biggest-day') ? { big: shortDate(s.biggestDay.date), label: `hit single · ${fmt(s.biggestDay.commits)}` } : null,
          winner && !dropped.has('musician') ? { big: who(winner.id)!, label: 'most like' } : null,
        ].filter((x) => x !== null),
      },
      footer: opts.displayName,
    });
  }

  return out;
}

/** The cards a run will show; the CLI also uses it to skip sources no shown card needs. */
export function selectedCards(opts: Pick<CardOptions, 'cards' | 'drop' | 'showSpend'>): Set<CardId> {
  const sel = opts.cards ?? 'default';
  const ids = new Set<CardId>(sel === 'all' ? CARD_IDS : sel === 'default' ? DEFAULT_CARDS : sel);
  if (opts.showSpend && sel === 'default') ids.add('spend');
  for (const d of opts.drop) ids.delete(d as CardId);
  return ids;
}

const SIDE_TAG: Record<Side, string> = { A: 'SIDE A', B: 'SIDE B', bonus: 'BONUS' };

/** The deck, in story order. Every card is omitted when its data is missing, empty or filtered out. */
export function buildCards(s: Shareable, opts: CardOptions): Card[] {
  const want = selectedCards(opts);
  const kit = kitFor(opts.genre ?? 'mixed');
  // A Cover Art flyer is only its tiles: with everything it sums up dropped, there is no card.
  const drafts = draftCards(s, opts).filter((d) => want.has(d.id) && !(kit && d.data?.id === 'liner-sheet' && d.data.tiles.length === 0));
  if (want.has('back-cover') && drafts.length > 0) {
    const all = drafts.map((d) => ({ id: d.id, track: d.track })).filter((t): t is { id: CardId; track: string } => !!t.track);
    const finale = all.find((t) => t.id === 'musician');
    const rest = all.filter((t) => t !== finale);
    const tracks = (finale ? [...rest.slice(0, MAX_TRACKS - 1), finale] : rest.slice(0, MAX_TRACKS)).map((t) => t.track);
    const emblem = emblemProfile(s);
    drafts.push({
      id: 'back-cover', label: 'THE TRACKLIST', command: '$ mergetape --tracklist',
      big: `MERGETAPE '${String(s.year).slice(-2)}`, caption: `${opts.displayName}, feat. your agents`,
      lines: tracks.map((t, i) => ({ accent: String(i + 1).padStart(2, '0'), text: t })),
      ...(emblem ? { emblem } : {}),
      footer: plural(tracks.length, 'track'),
      data: { id: 'back-cover', tracks },
    });
  }
  return drafts.map((d, i) => {
    const side = SIDE[d.id];
    const card: Card = { ...d, side, tag: `${SIDE_TAG[side]} · ${s.year}`, hash: '', place: { no: i + 1, year: s.year } };
    card.hash = fingerprint(d.id, [d.big, d.caption, d.lines ?? [], d.grid ?? [], d.footer, d.visual ?? null, ...(kit ? [d.data] : [])]);
    return card;
  });
}
