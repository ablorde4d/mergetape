/**
 * Every day, month and hour on the cards is in the local time zone of the machine running mergetape
 * (the TZ environment variable overrides it). Timestamps are read as instants and converted, never
 * sliced: agent and cloud commits are often stamped in UTC (+00:00) while yours carry your own offset,
 * so the text of a timestamp says nothing reliable about your day.
 */

const pad2 = (n: number) => String(n).padStart(2, '0');
const BARE_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A Date for a timestamp, or null when it doesn't parse. */
function at(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The local calendar day ("2026-03-02") of an instant in ms. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * The local calendar day of a timestamp. A bare date ("2026-03-02") is already a day and is kept as
 * written; an unparseable string falls back to its first ten characters.
 */
export function localDate(iso: string): string {
  if (BARE_DATE.test(iso)) return iso;
  const d = at(iso);
  return d ? localDay(d.getTime()) : iso.slice(0, 10);
}

/** The local year of a timestamp, as text ("2026"). */
export const localYear = (iso: string): string => localDate(iso).slice(0, 4);

/** The local month of a timestamp, 1–12. */
export const localMonth = (iso: string): number => Number(localDate(iso).slice(5, 7));

/** The local wall-clock time of a timestamp, "HH:MM". */
export function localTime(iso: string): string {
  const d = at(iso);
  return d ? `${pad2(d.getHours())}:${pad2(d.getMinutes())}` : iso.slice(11, 16);
}

/** The local hour of a timestamp, 0–23. */
export function localHour(iso: string): number {
  const d = at(iso);
  return d ? d.getHours() : Number(iso.slice(11, 13));
}
