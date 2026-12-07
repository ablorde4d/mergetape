import { n, type DataOf } from './frame.js';

/** Wording every kit shares, so a number reads true whichever genre says it. */
export const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const HOURS_A_YEAR = 8766;
/** Whole hours, but a few minutes are never "0". */
export const wholeHours = (h: number) => (h < 1 ? '<1' : n(Math.round(h)));
/** What to add when subagents' hours came to more: nothing if it would read the same. */
export const withSubagents = (d: { hours: number; all: number | null }) =>
  d.all === null || wholeHours(d.all) === wholeHours(d.hours) ? '' : ` ${wholeHours(d.all)} ${d.all < 1.5 ? 'hour' : 'hours'} counting subagents.`;
export const hourName = (h: number) => (h % 24 === 0 ? 'midnight' : h === 12 ? 'noon' : String(h % 12 || 12));

export const KIND: Record<string, string> = { feat: 'features', fix: 'fixes', test: 'tests', docs: 'docs', chore: 'chores', refactor: 'refactors', perf: 'speed-ups', style: 'style', ci: 'CI', build: 'builds', revert: 'reverts' };

/** A percentage in words that never rounds up to all or down to none. */
export const roundShare = (pct: number) => (pct < 1 ? 'under 1%' : pct >= 99.5 && pct < 100 ? `${Math.min(99.9, Math.floor(pct * 10) / 10)}%` : `${Math.round(pct)}%`);

/** Splits `of` steps between shares so they always add up to it (largest remainders first). */
export function shareOut(values: number[], of: number): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * of);
  const out = exact.map(Math.floor);
  const order = exact.map((v, i) => [v - out[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < of - exact.reduce((a, v) => a + Math.floor(v), 0); k++) out[order[k]![1]]!++;
  return out;
}

export function singleCaption(d: DataOf<'hero'>): string {
  if (d.commits === 1) return d.agentShare ? 'One take, feat. your agents.' : 'One take, on the record.';
  const pace = d.everyMinutes === null ? null : d.everyMinutes === 1 ? 'One every minute' : `One every ${n(d.everyMinutes)} minutes`;
  const share = d.agentShare && `${d.agentShare} of them feat. your agents.`;
  if (pace) return share ? `${pace}, ${share}` : `${pace}.`;
  return share ? share[0]!.toUpperCase() + share.slice(1) : 'Your year, on the record.';
}
