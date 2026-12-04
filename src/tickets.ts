import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import type { AttributedCommit } from './attribute.js';
import type { Caveat } from './caveats.js';
import { branchTickets, median, ticketKeys } from './deckStats.js';
import type { AgentSessionEvent } from './events.js';

/** A date as written, read without guessing: its own calendar year, and an instant for durations. */
export type When = { year: number; ms: number };

export type Ticket = {
  key: string;
  /** Free text: shared only at `full`, and only for the magnum opus. */
  title: string | null;
  status: string | null;
  resolution: string | null;
  /** Labels and issue types together: they say bug or feature. */
  labels: string[];
  /** Undefined when the source has no assignee for the ticket at all (column or field missing). */
  assignee?: string | null;
  created: When | null;
  started: When | null;
  completed: When | null;
  /** A project or team name: shared from `standard`. */
  project: string | null;
};

export class TicketsFileError extends Error {}

/**
 * RFC 4180 CSV: quoted fields with "" escapes, commas and line breaks inside quotes, CRLF or LF, and a
 * leading byte-order mark. An unclosed quote is an error rather than a guess.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let quoteLine = 0;
  let line = 1;
  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    endField();
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };
  for (; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else {
        if (ch === '\n') line++;
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      quoted = true;
      quoteLine = line;
    } else if (ch === ',') endField();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      line++;
      endRow();
    } else field += ch;
  }
  if (quoted) throw new TicketsFileError(`a quoted field opened on line ${quoteLine} is never closed`);
  if (field !== '' || row.length > 0) endRow();
  return rows;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
const JIRA = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2}|\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?)?$/;

function at(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number | null {
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const t = new Date(ms);
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && h < 24 && mi < 60 && s < 60 ? ms : null;
}

/**
 * ISO 8601 (`2026-11-03`, `2026-11-03T14:05:00Z`, `2026-11-03 14:05`) or Jira's `03/Nov/26 2:05 PM`.
 * Undefined for an empty cell, null for one that can't be read. The year is the one written down.
 */
export function parseDate(raw: string | null | undefined): When | null | undefined {
  const s = raw?.trim();
  if (!s) return undefined;
  const iso = ISO.exec(s);
  if (iso) {
    const [, y, mo, d, h, mi, sec, zone] = iso;
    const local = at(+y!, +mo!, +d!, +(h ?? 0), +(mi ?? 0), +(sec ?? 0));
    if (local === null) return null;
    if (!zone || /^z$/i.test(zone)) return { year: +y!, ms: local };
    const sign = zone[0] === '-' ? -1 : 1;
    const digits = zone.slice(1).replace(':', '');
    return { year: +y!, ms: local - sign * (+digits.slice(0, 2) * 60 + +digits.slice(2)) * 60_000 };
  }
  const jira = JIRA.exec(s);
  if (jira) {
    const [, d, mon, yy, h, mi, ampm] = jira;
    const mo = MONTHS.indexOf(mon!.toLowerCase()) + 1;
    const y = yy!.length === 2 ? 2000 + +yy! : +yy!;
    let hour = +(h ?? 0);
    if (ampm) {
      if (hour < 1 || hour > 12) return null;
      hour = (hour % 12) + (/^p/i.test(ampm) ? 12 : 0);
    }
    const ms = mo > 0 ? at(y, mo, +d!, hour, +(mi ?? 0)) : null;
    return ms === null ? null : { year: y, ms };
  }
  return null;
}

type Field = 'key' | 'title' | 'status' | 'resolution' | 'labels' | 'assignee' | 'created' | 'started' | 'done' | 'project';

/**
 * Header names per field, matched ignoring case, best first. These are guesses from Linear's and Jira's
 * documentation; neither publishes its CSV headers as a stable format.
 */
export const COLUMNS: Record<Field, string[]> = {
  key: ['issue key', 'key', 'identifier', 'id'],
  title: ['title', 'summary'],
  status: ['status'],
  resolution: ['resolution'],
  labels: ['labels', 'label', 'issue type', 'type'],
  assignee: ['assignee'],
  created: ['created', 'created at'],
  started: ['started', 'started at'],
  done: ['completed', 'completed at', 'resolved', 'resolution date', 'done'],
  project: ['project', 'project name', 'team'],
};

/** Statuses and resolutions that close a ticket without shipping it. */
const NOT_SHIPPED = /\b(cancel+ed|won'?t (do|fix)|duplicate|declined|invalid|obsolete|rejected)\b/i;

export type Parsed = { tickets: Ticket[]; badDates: number; skipped: number };

function fromCsv(text: string, name: string): Parsed {
  let rows: string[][];
  try {
    rows = parseCsv(text);
  } catch (err) {
    throw new TicketsFileError(`${name}: ${(err as Error).message}`);
  }
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (f: Field) => {
    for (const alias of COLUMNS[f]) {
      const i = header.indexOf(alias);
      if (i >= 0) return i;
    }
    return -1;
  };
  const missing = (['key', 'done'] as const).filter((f) => col(f) < 0);
  if (missing.length) {
    throw new TicketsFileError(
      `${name} has no ${missing.map((f) => (f === 'key' ? 'ticket key' : 'completion date')).join(' or ')} column. ` +
        `Found: ${(rows[0] ?? []).map((h) => `"${h.trim()}"`).join(', ') || 'nothing'}. ` +
        `Expected one of ${missing.map((f) => COLUMNS[f].map((c) => `"${c}"`).join(', ')).join('; and one of ')} (any case).`,
    );
  }
  // Jira repeats a column once per value (several "Labels" columns): read them all.
  const labelCols = header.flatMap((h, i) => (COLUMNS.labels.includes(h) ? [i] : []));
  const idx = Object.fromEntries((Object.keys(COLUMNS) as Field[]).map((f) => [f, col(f)])) as Record<Field, number>;
  let badDates = 0;
  let skipped = 0;
  const tickets: Ticket[] = [];
  const cell = (r: string[], i: number) => (i >= 0 ? r[i]?.trim() || null : null);
  const date = (r: string[], i: number) => {
    const d = parseDate(cell(r, i));
    if (d === null) badDates++;
    return d ?? null;
  };
  for (const r of rows.slice(1)) {
    const key = cell(r, idx.key);
    if (!key) {
      skipped++;
      continue;
    }
    tickets.push({
      key: key.toUpperCase(), title: cell(r, idx.title), status: cell(r, idx.status), resolution: cell(r, idx.resolution),
      labels: labelCols.flatMap((i) => (cell(r, i) ?? '').split(',').map((x) => x.trim()).filter(Boolean)),
      ...(idx.assignee >= 0 ? { assignee: cell(r, idx.assignee) } : {}),
      created: date(r, idx.created), started: date(r, idx.started), completed: date(r, idx.done), project: cell(r, idx.project),
    });
  }
  return { tickets, badDates, skipped };
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/**
 * The neutral tickets file a coding agent can write from any tracker it can reach, one JSON object a line:
 * {"key","title","status","type","labels","assignee","createdAt","startedAt","completedAt","project"}.
 * `key` is required; a ticket with no `completedAt` is still open: it can name your magnum opus but never
 * counts as shipped. Dates are ISO 8601; `labels` is a list or a comma-separated string.
 */
function fromJsonl(body: string): Parsed {
  let badDates = 0;
  let skipped = 0;
  const tickets: Ticket[] = [];
  for (const line of body.replace(/^﻿/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row: Record<string, unknown>;
    try {
      const v: unknown = JSON.parse(line);
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
      row = v as Record<string, unknown>;
    } catch {
      skipped++;
      continue;
    }
    const key = text(row.key);
    if (!key) {
      skipped++;
      continue;
    }
    const date = (v: unknown) => {
      const d = parseDate(text(v));
      if (d === null) badDates++;
      return d ?? null;
    };
    const labels = [
      ...(Array.isArray(row.labels) ? row.labels.map(text) : (text(row.labels) ?? '').split(',').map(text)),
      text(row.type),
    ].filter((x): x is string => !!x);
    const assignee = text(row.assignee);
    tickets.push({
      key: key.toUpperCase(), title: text(row.title), status: text(row.status), resolution: null, labels,
      ...(assignee === null ? {} : { assignee }),
      created: date(row.createdAt), started: date(row.startedAt), completed: date(row.completedAt), project: text(row.project),
    });
  }
  return { tickets, badDates, skipped };
}

/** A JSON-lines file by its name (`.jsonl`, `.ndjson`) or a first line that opens an object; CSV otherwise. */
export function parseTickets(body: string, name: string): Parsed {
  const first = body.replace(/^﻿/, '').trimStart();
  return /\.(jsonl|ndjson)$/i.test(name) || first.startsWith('{') ? fromJsonl(body) : fromCsv(body, name);
}

/** Every file's tickets, the first copy of each key kept; problems become generic caveats. */
export async function readTickets(paths: string[]): Promise<{ tickets: Ticket[]; caveats: Caveat[] }> {
  const byKey = new Map<string, Ticket>();
  let badDates = 0;
  let skipped = 0;
  for (const path of paths) {
    let body: string;
    try {
      body = await readFile(path, 'utf8');
    } catch (err) {
      throw new TicketsFileError(`Could not read tickets file ${basename(path)}: ${(err as NodeJS.ErrnoException).code ?? (err as Error).message}`);
    }
    const p = parseTickets(body, basename(path));
    badDates += p.badDates;
    skipped += p.skipped;
    for (const t of p.tickets) if (!byKey.has(t.key)) byKey.set(t.key, t);
  }
  const caveats: Caveat[] = [];
  if (badDates) caveats.push({ text: `Tickets: ${badDates === 1 ? '1 date' : `${badDates} dates`} could not be read and ${badDates === 1 ? 'was' : 'were'} left out` });
  if (skipped) caveats.push({ text: `Tickets: skipped ${skipped} ${skipped === 1 ? 'row' : 'rows'} without a ticket key` });
  return { tickets: [...byKey.values()], caveats };
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Yours: the assignee is one of your names or emails, or a `--tracker-name`. A ticket whose source
 * has no assignee at all counts as yours; an empty assignee means unassigned and doesn't.
 */
export function isMine(t: Ticket, who: string[]): boolean {
  if (t.assignee === undefined) return true;
  if (!t.assignee) return false;
  const a = norm(t.assignee);
  return who.some((w) => norm(w) === a);
}

export type TicketStats = {
  completed: number;
  /** Completed tickets named by an agent-assisted commit of yours or an agent session's branch. */
  withAgents: number;
  /** Median days to done, from the start date, else the created date; null with neither. */
  medianDays: number | null;
  /** Tickets the median is over, and how many of them had to fall back to their created date. */
  timed: number;
  fromCreated: number;
  bugs: number;
  features: number;
  /** Project or team names by completed tickets: free text, from `standard`. */
  projects: { name: string; tickets: number }[];
};

const BUG = /\b(bugs?|defects?|incidents?)\b/i;
const FEATURE = /\b(features?|stor(y|ies)|enhancements?)\b/i;

/** Ticket stats for the year from your tickets: shipped means completed in the year and not canceled. */
export function ticketStats(
  mine: Ticket[],
  year: number,
  commits: AttributedCommit[],
  sessions: AgentSessionEvent[],
): TicketStats | null {
  const shipped = mine.filter((t) => t.completed?.year === year && !NOT_SHIPPED.test(`${t.status ?? ''} ${t.resolution ?? ''}`));
  if (shipped.length === 0) return null;
  const linked = new Set<string>();
  for (const c of commits) if (c.owner === 'you' && c.mode !== 'solo') for (const k of ticketKeys(c.subject)) linked.add(k);
  for (const s of sessions) for (const k of branchTickets(s) ?? []) linked.add(k);
  const days: number[] = [];
  let fromCreated = 0;
  const projects = new Map<string, number>();
  for (const t of shipped) {
    const from = t.started ?? t.created;
    if (from && t.completed && t.completed.ms >= from.ms) {
      days.push((t.completed.ms - from.ms) / 86_400_000);
      if (!t.started) fromCreated++;
    }
    if (t.project) projects.set(t.project, (projects.get(t.project) ?? 0) + 1);
  }
  const med = median(days);
  const kinds = shipped.map((t) => t.labels.join(' '));
  return {
    completed: shipped.length,
    withAgents: shipped.filter((t) => linked.has(t.key)).length,
    medianDays: med === null ? null : Math.round(med * 10) / 10,
    timed: days.length,
    fromCreated,
    bugs: kinds.filter((k) => BUG.test(k)).length,
    features: kinds.filter((k) => !BUG.test(k) && FEATURE.test(k)).length,
    projects: [...projects].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([name, tickets]) => ({ name, tickets })),
  };
}
