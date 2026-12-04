import type { YearStats } from './stats.js';

export const SHARE_LEVELS = ['minimal', 'standard', 'full'] as const;
export type ShareLevel = (typeof SHARE_LEVELS)[number];

export const isShareLevel = (s: string): s is ShareLevel => (SHARE_LEVELS as readonly string[]).includes(s);

type MinimalStats = {
  level: ShareLevel;
  year: number;
  commits: YearStats['commits'];
  agentsCredited: string[];
  topModels: YearStats['topModels'];
  activeDays: number;
  longestStreak: YearStats['longestStreak'];
  busiestMonth: YearStats['busiestMonth'];
  latestNight: { localTime: string; date: string; repo?: string; sha?: string } | null;
  topLanguages: YearStats['topLanguages'];
  agentSessions: { count: number; hours: number; byAgent: Record<string, number>; outputTokens?: number | null } | null;
};

export type FilteredStats = MinimalStats & {
  repos?: YearStats['repos'];
  topAreas?: YearStats['topAreas'];
  caveats?: string[];
};

declare const filtered: unique symbol;
/** Stats that went through filterStats. Renderers and exporters accept only this type. */
export type Shareable = FilteredStats & { readonly [filtered]: ShareLevel };

const copy = <T>(v: T): T => structuredClone(v);

/**
 * The privacy chokepoint (design §6, gate G0). Output is built by picking allowed fields,
 * never by deleting forbidden ones, so a field added to YearStats later stays private until allowed here.
 */
export function filterStats(s: YearStats, level: ShareLevel): Shareable {
  if (level === 'full') return copy({ level, ...s }) as Shareable;

  const out: FilteredStats = {
    level,
    year: s.year,
    commits: copy(s.commits),
    agentsCredited: copy(s.agentsCredited),
    topModels: copy(s.topModels),
    activeDays: s.activeDays,
    longestStreak: copy(s.longestStreak),
    busiestMonth: copy(s.busiestMonth),
    latestNight: s.latestNight ? { localTime: s.latestNight.localTime, date: s.latestNight.date } : null,
    topLanguages: copy(s.topLanguages),
    agentSessions: s.agentSessions
      ? { count: s.agentSessions.count, hours: s.agentSessions.hours, byAgent: copy(s.agentSessions.byAgent) }
      : null,
  };
  if (level === 'standard') {
    out.repos = copy(s.repos);
    out.topAreas = copy(s.topAreas);
    if (out.latestNight && s.latestNight) out.latestNight.repo = s.latestNight.repo;
  }
  return out as Shareable;
}
