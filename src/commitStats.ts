import type { AttributedCommit } from './attribute.js';

/** Conventional-commit prefixes the genre card knows; anything else is "other". */
export const PREFIXES = ['feat', 'fix', 'test', 'docs', 'refactor', 'perf', 'chore', 'ci', 'build', 'style', 'revert'] as const;
export type Prefix = (typeof PREFIXES)[number] | 'other';

const PREFIX_RE = /^([a-z]+)(\([^)]*\))?!?:/i;
const KNOWN_PREFIXES: ReadonlySet<string> = new Set(PREFIXES);

export function prefixOf(subject: string): Prefix {
  const m = PREFIX_RE.exec(subject.trim());
  const p = m?.[1]?.toLowerCase();
  return p && KNOWN_PREFIXES.has(p) ? (p as Prefix) : 'other';
}

/** A remix: git's own revert subject ("Revert …") or a conventional `revert:` commit. */
export const isRevert = (subject: string): boolean => subject.startsWith('Revert ') || subject.startsWith('revert:');

export const localDate = (iso: string) => iso.slice(0, 10);
export const localTime = (iso: string) => iso.slice(11, 16);
export const localHour = (iso: string) => Number(iso.slice(11, 13));

/** Agent-authored commits carry the agent's clock (usually UTC), not yours, so they say nothing about your hours. */
const ownAuthored = (commits: AttributedCommit[]) => commits.filter((c) => c.mode !== 'agent-authored');

const pct = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100));
const pct1 = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10);

/** Most commits first; ties go to the smallest key, so the earliest date or hour wins. */
function top<K extends string | number>(counts: Map<K, number>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const [k, n] of counts) if (!best || n > best[1] || (n === best[1] && k < best[0])) best = [k, n];
  return best;
}

function count<K>(items: AttributedCommit[], key: (c: AttributedCommit) => K): Map<K, number> {
  const m = new Map<K, number>();
  for (const c of items) {
    const k = key(c);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function biggestDay(commits: AttributedCommit[]): { date: string; commits: number } | null {
  const t = top(count(commits, (c) => localDate(c.authoredAt)));
  return t && { date: t[0], commits: t[1] };
}

/** Counted commits per calendar month (local date), January first. */
export function monthly(commits: AttributedCommit[]): number[] {
  const out = Array<number>(12).fill(0);
  for (const c of commits) out[Number(localDate(c.authoredAt).slice(5, 7)) - 1]!++;
  return out;
}

/** Commits you wrote yourself per local hour of the day, midnight first. */
export function hourly(commits: AttributedCommit[]): number[] {
  const out = Array<number>(24).fill(0);
  for (const c of ownAuthored(commits)) out[localHour(c.authoredAt)]!++;
  return out;
}

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The seven days centred on a day, with each day's commits. */
export function weekAround(commits: AttributedCommit[], date: string): { date: string; commits: number }[] {
  const perDay = count(commits, (c) => localDate(c.authoredAt));
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(date, i - 3);
    return { date: d, commits: perDay.get(d) ?? 0 };
  });
}

export function goldenHour(commits: AttributedCommit[]): { hour: number; commits: number } | null {
  const t = top(count(ownAuthored(commits), (c) => localHour(c.authoredAt)));
  return t && { hour: t[0], commits: t[1] };
}

/** Own-authored commits between midnight and 5 AM local time, and their share of every counted commit. */
export function nightOwl(commits: AttributedCommit[]): { commits: number; pct: number } | null {
  if (commits.length === 0) return null;
  const n = ownAuthored(commits).filter((c) => localHour(c.authoredAt) < 5).length;
  return { commits: n, pct: pct(n, commits.length) };
}

export type Moment = { date: string; time: string; subject: string };

export function openingClosing(commits: AttributedCommit[]): { opening: Moment; closing: Moment } | null {
  if (commits.length === 0) return null;
  const sorted = [...commits].sort((a, b) => Date.parse(a.authoredAt) - Date.parse(b.authoredAt) || a.sha.localeCompare(b.sha));
  const moment = (c: AttributedCommit): Moment => ({ date: localDate(c.authoredAt), time: localTime(c.authoredAt), subject: c.subject });
  return { opening: moment(sorted[0]!), closing: moment(sorted[sorted.length - 1]!) };
}

/** Share of counted commits per prefix (one decimal), largest first, then alphabetical. */
export function genreOf(commits: AttributedCommit[]): { prefix: Prefix; pct: number }[] {
  return [...count(commits, (c) => prefixOf(c.subject))]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([prefix, n]) => ({ prefix, pct: pct1(n, commits.length) }));
}

const MAX_DEBUTS = 12;

/** The first day each built-in model label appeared on one of your commits, oldest first. */
export function modelDebuts(commits: AttributedCommit[]): { model: string; date: string }[] {
  const first = new Map<string, string>();
  for (const c of commits) {
    const d = localDate(c.authoredAt);
    for (const m of c.models) if (!first.has(m) || d < first.get(m)!) first.set(m, d);
  }
  return [...first]
    .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))
    .slice(0, MAX_DEBUTS)
    .map(([model, date]) => ({ model, date }));
}

/** "One commit every N minutes": minutes of the year elapsed by `now` (UTC), over the total. */
export function minutesPerCommit(year: number, total: number, now: Date): number | null {
  if (total <= 0) return null;
  const start = Date.UTC(year, 0, 1);
  const end = Math.min(Math.max(now.getTime(), start), Date.UTC(year + 1, 0, 1));
  const minutes = (end - start) / 60_000;
  return minutes > 0 ? Math.max(1, Math.round(minutes / total)) : null;
}

const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;

const MAX_WEEKS = 53;

/**
 * The contribution grid: Sunday-first weeks (columns) of 7 days, each a shade 0–4.
 * 0 is no commits; otherwise the count's share of the busiest day, in quarters. At most 53 columns:
 * a leap year starting on a Saturday spills one day into a 54th week, which folds into the 53rd.
 */
export function weeklyGrid(year: number, perDay: Map<string, number>): number[][] {
  const max = Math.max(0, ...perDay.values());
  if (max === 0) return [];
  const jan1 = Date.UTC(year, 0, 1);
  const offset = new Date(jan1).getUTCDay();
  const days = (Date.UTC(year + 1, 0, 1) - jan1) / 86_400_000;
  const grid = Array.from({ length: Math.min(MAX_WEEKS, Math.ceil((days + offset) / 7)) }, () => Array<number>(7).fill(0));
  const base = jan1 / 86_400_000;
  for (const [date, n] of perDay) {
    const i = dayNum(date) - base;
    if (i < 0 || i >= days || n <= 0) continue;
    const week = grid[Math.min(MAX_WEEKS - 1, Math.floor((i + offset) / 7))]!;
    const row = (i + offset) % 7;
    week[row] = Math.max(week[row]!, Math.min(4, Math.ceil((4 * n) / max)));
  }
  return grid;
}
