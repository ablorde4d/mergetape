import type { AttributedCommit } from './attribute.js';
import { localDate } from './commitStats.js';
import type { AgentSessionEvent } from './events.js';
import { isTopLevel, localDay, span } from './sessionStats.js';

/**
 * Keyword classes for a session's first prompt. Only the class shares leave this module; the prompt
 * text never does. Contributors: extend the patterns, keeping word boundaries.
 */
export const ROLE_CLASSES = {
  plan: /\b(plan|planning|design|spec|architect\w*|outline|approach|brainstorm\w*|proposal|roadmap|think through)\b/i,
  build: /\b(build|implement\w*|add|create|write|make|scaffold|feature|set up|setup|port|migrate)\b/i,
  fix: /\b(fix|fixes|fixed|fixing|bug|bugs|error|errors|broken|crash\w*|fail\w*|debug\w*|regression)\b/i,
  review: /\b(review\w*|audit\w*|critique|feedback|look over|pr \d+|pr #\d+)\b/i,
  test: /\b(tests?|testing|qa|verify|e2e|coverage)\b/i,
} as const;
export type RoleClass = keyof typeof ROLE_CLASSES;
const CLASSES = Object.keys(ROLE_CLASSES) as RoleClass[];

export function classify(text: string): RoleClass[] {
  return CLASSES.filter((c) => ROLE_CLASSES[c].test(text));
}

/**
 * The role classes of a session's first prompt, or those an export file carries; null when unknown, and
 * when the session had no first prompt (null), so it is left out of band roles rather than read as matching none.
 */
export function sessionRoles(s: AgentSessionEvent): RoleClass[] | null {
  if (s.firstMessage === null) return null;
  if (s.firstMessage !== undefined) return classify(s.firstMessage);
  return s.roleClasses ?? null;
}

export type BandRole = {
  agent: string;
  sessions: number;
  medianMinutes: number;
  medianPrompts: number | null;
  /** Percent of sessions whose first prompt matched each class. */
  shares: Record<RoleClass, number>;
  role: RoleClass | 'lead' | 'session player';
};

const MIN_SESSIONS = 10;

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const a = [...xs].sort((x, y) => x - y);
  const mid = a.length >> 1;
  return a.length % 2 ? a[mid]! : (a[mid - 1]! + a[mid]!) / 2;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/**
 * How you use each agent with at least 10 top-level sessions. The role is the class most first prompts
 * fall in (ties to the earlier class); an agent with no matches is the "lead" if its median session is
 * the longest of the band, else a "session player".
 */
export function bandRoles(sessions: AgentSessionEvent[]): BandRole[] {
  const byAgent = new Map<string, AgentSessionEvent[]>();
  const roles = new Map<AgentSessionEvent, RoleClass[]>();
  // Sessions whose source can't say what the first prompt was (neither a prompt nor exported roles) are left out.
  for (const s of sessions) {
    const r = isTopLevel(s) ? sessionRoles(s) : null;
    if (r === null) continue;
    roles.set(s, r);
    byAgent.set(s.agent, [...(byAgent.get(s.agent) ?? []), s]);
  }
  const rows: BandRole[] = [];
  for (const [agent, list] of byAgent) {
    if (list.length < MIN_SESSIONS) continue;
    const minutes = list.map(span).filter((x): x is [number, number] => x !== null).map(([a, b]) => (b - a) / 60_000);
    const prompts = list.map((s) => s.prompts).filter((p): p is number => typeof p === 'number');
    const counts = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<RoleClass, number>;
    for (const s of list) for (const c of roles.get(s)!) counts[c]++;
    const shares = Object.fromEntries(CLASSES.map((c) => [c, Math.round((counts[c] / list.length) * 100)])) as Record<RoleClass, number>;
    const top = CLASSES.reduce<RoleClass | null>((best, c) => (counts[c] > 0 && (!best || counts[c] > counts[best]) ? c : best), null);
    const med = median(prompts);
    rows.push({
      agent,
      sessions: list.length,
      medianMinutes: round1(median(minutes) ?? 0),
      medianPrompts: med === null ? null : round1(med),
      shares,
      role: top ?? 'session player',
    });
  }
  const longest = rows.reduce<BandRole | null>((a, r) => (!a || r.medianMinutes > a.medianMinutes ? r : a), null);
  for (const r of rows) if (r === longest && r.role === 'session player') r.role = 'lead';
  return rows.sort((a, b) => b.sessions - a.sessions || a.agent.localeCompare(b.agent));
}

/**
 * Agents on the record without a band-role row: fewer than 10 top-level sessions whose first prompt is
 * known. Each with its count of top-level sessions, most first, so light users still get a credit.
 */
export function bandGuests(sessions: AgentSessionEvent[], rows: BandRole[]): { agent: string; sessions: number }[] {
  const full = new Set(rows.map((r) => r.agent));
  const counts = new Map<string, number>();
  for (const s of sessions) if (isTopLevel(s) && !full.has(s.agent)) counts.set(s.agent, (counts.get(s.agent) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([agent, n]) => ({ agent, sessions: n }));
}

/**
 * Ticket keys in uppercase: a project key of up to 10 letters and digits with at least one letter
 * (`EX-12`, `9X-1234`). A lowercase pair such as `http-proxy-3` in a subject is usually a package name.
 */
const TICKET = /\b(?=[A-Z0-9]*[A-Z])([A-Z0-9]{1,10})-(\d+)\b/g;
/** Branches are usually lowercase (`ada/ex-7-settings`), so there any case counts. */
const TICKET_ANY_CASE = new RegExp(TICKET.source, 'gi');
/** Look-alikes that are versions and standards, not tickets. */
const NOT_TICKETS = new Set(['UTF', 'SHA', 'ISO', 'RFC', 'GPT', 'CVE', 'COVID', 'ES', 'IPV', 'HTTP', 'TLS', 'SSL', 'MD', 'PY', 'H', 'X']);

export function ticketKeys(text: string, { anyCase = false } = {}): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(anyCase ? TICKET_ANY_CASE : TICKET)) {
    const project = m[1]!.toUpperCase();
    if (!NOT_TICKETS.has(project)) out.add(`${project}-${m[2]}`);
  }
  return [...out];
}

/** Ticket keys in a session's branch (any case), or those an export file carries; null when unknown. */
export function branchTickets(s: AgentSessionEvent): string[] | null {
  if (s.gitBranch !== undefined) return ticketKeys(s.gitBranch ?? '', { anyCase: true });
  return s.branchTicketKeys ?? null;
}

/**
 * `sessions` is null when no session says what branch it was on (or there were no sessions).
 * `weekly`: commits plus sessions per week, counted from the first day.
 */
export type MagnumOpus = {
  key: string; commits: number; sessions: number | null; first: string; last: string; weeks: number; weekly: number[];
  /** From a `--tickets` file when the key is in it: the title is free text (`full`), the project shows from `standard`. */
  title?: string; project?: string;
  /** True when the tickets file has this ticket and it isn't done yet: safe at every level. */
  open?: boolean;
};

/**
 * The ticket with the highest commits + 10 × sessions, from commit subjects and session branches. A
 * branch key counts only when some commit subject names the same ticket, so branch names such as
 * `fix-login-2`, `release-2026` or `lodash-4` never become tickets. One-prompt sessions are left out: a
 * branch where an automation ran hundreds of one-shot sessions would otherwise outrank sustained work.
 */
export function magnumOpus(commits: AttributedCommit[], sessions: AgentSessionEvent[]): MagnumOpus | null {
  const acc = new Map<string, { commits: number; sessions: number; first: string; last: string }>();
  const dates = new Map<string, string[]>();
  const hit = (key: string, date: string, kind: 'commits' | 'sessions') => {
    const a = acc.get(key) ?? { commits: 0, sessions: 0, first: date, last: date };
    a[kind]++;
    dates.set(key, [...(dates.get(key) ?? []), date]);
    if (date < a.first) a.first = date;
    if (date > a.last) a.last = date;
    acc.set(key, a);
  };
  for (const c of commits) for (const k of ticketKeys(c.subject)) hit(k, localDate(c.authoredAt), 'commits');
  const named = new Set(acc.keys());
  const withBranch = sessions.filter((s) => isTopLevel(s) && s.prompts !== 1 && branchTickets(s) !== null);
  for (const s of withBranch) {
    for (const k of branchTickets(s)!) if (named.has(k)) hit(k, localDay(Date.parse(s.startedAt)), 'sessions');
  }
  const best = [...acc].sort(
    (a, b) => b[1].commits + 10 * b[1].sessions - (a[1].commits + 10 * a[1].sessions) || b[1].commits - a[1].commits || a[0].localeCompare(b[0]),
  )[0];
  if (!best) return null;
  const [key, a] = best;
  const days = (Date.parse(a.last) - Date.parse(a.first)) / 86_400_000 + 1;
  const weeks = Math.ceil(days / 7);
  const weekly = Array<number>(weeks).fill(0);
  for (const d of dates.get(key)!) weekly[Math.floor((Date.parse(d) - Date.parse(a.first)) / (7 * 86_400_000))]!++;
  return { key, ...a, sessions: withBranch.length ? a.sessions : null, weeks, weekly };
}
