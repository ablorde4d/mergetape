import type { AgentSessionEvent } from './events.js';
import { localDay } from './localTime.js';

/** Session timestamps are UTC; days are the reader's own (see localTime.ts). */
export { localDay };

/** A session's open-to-close time counts at most this long, so a session resumed days later isn't counted as days. */
export const MAX_SESSION_HOURS = 12;
const HOUR = 3_600_000;

export const isTopLevel = (s: AgentSessionEvent) => s.topLevel !== false;

/**
 * [start, end] in ms with the 12-hour cap, cut at the end of the year it started in (UTC, as sessions
 * are picked by year), so a session open on New Year's Eve adds none of the next year's time; null for a
 * session with no end or a bad timestamp.
 */
export function span(s: AgentSessionEvent): [number, number] | null {
  if (!s.endedAt) return null;
  const start = Date.parse(s.startedAt);
  const yearEnd = Date.UTC(new Date(start).getUTCFullYear() + 1, 0, 1);
  const end = Math.min(Date.parse(s.endedAt), start + MAX_SESSION_HOURS * HOUR, yearEnd);
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? [start, end] : null;
}

const round1 = (h: number) => Math.round(h * 10) / 10;


/** Most sessions open at the same moment, and the local date that peak was first reached. */
export function peakConcurrency(sessions: AgentSessionEvent[]): { peak: number; date: string } | null {
  const points: [number, number][] = [];
  for (const s of sessions) {
    const sp = span(s);
    if (sp) points.push([sp[0], 1], [sp[1], -1]);
  }
  if (points.length === 0) return null;
  // Ends sort before starts at the same instant: back-to-back sessions are not concurrent.
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let open = 0;
  let best = { peak: 0, at: 0 };
  for (const [t, d] of points) {
    open += d;
    if (open > best.peak) best = { peak: open, at: t };
  }
  return { peak: best.peak, date: localDay(best.at) };
}

/** Sum of session durations (each capped), in hours to one decimal: overlaps count twice. */
export function summedHours(sessions: AgentSessionEvent[]): number {
  let ms = 0;
  for (const s of sessions) {
    const sp = span(s);
    if (sp) ms += sp[1] - sp[0];
  }
  return round1(ms / HOUR);
}

/** Days of the year elapsed by `now` (at least 1). */
export function daysElapsed(year: number, now: Date): number {
  const start = Date.UTC(year, 0, 1);
  const end = Math.min(Math.max(now.getTime(), start), Date.UTC(year + 1, 0, 1));
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

/** Prompts you sent, summed over sessions that report a count; null when none does. */
export function promptStats(sessions: AgentSessionEvent[], year: number, now: Date): { total: number; perDay: number } | null {
  let total = 0;
  let seen = false;
  for (const s of sessions) {
    if (typeof s.prompts !== 'number') continue;
    total += s.prompts;
    seen = true;
  }
  return seen ? { total, perDay: Math.round(total / daysElapsed(year, now)) } : null;
}
