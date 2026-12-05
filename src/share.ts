import { isKnownModelLabel, KNOWN_AGENTS, KNOWN_SESSION_AGENTS } from './agents.js';
import { canonicalModel } from './models.js';

export { isKnownModelLabel };
import type { ProjectRow } from './projects.js';
import type { LaunchKind, YearStats } from './stats.js';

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
  repoCount: number;
  longestStreak: YearStats['longestStreak'];
  busiestMonth: YearStats['busiestMonth'];
  latestNight: { localTime: string; date: string; repo?: string; sha?: string } | null;
  topLanguages: YearStats['topLanguages'];
  agentSessions: { count: number; hours: number; byAgent: Record<string, number>; outputTokens?: number | null } | null;
  minutesPerCommit: number | null;
  daysElapsed: number;
  biggestDay: YearStats['biggestDay'];
  goldenHour: YearStats['goldenHour'];
  nightOwl: YearStats['nightOwl'];
  weeklyGrid: number[][];
  genre: YearStats['genre'];
  remixes: number;
  openingClosing: { opening: { date: string; time: string; subject?: string }; closing: { date: string; time: string; subject?: string } } | null;
  modelDebuts: YearStats['modelDebuts'];
  orchestra: YearStats['orchestra'];
  studioTime: YearStats['studioTime'];
  factory: YearStats['factory'];
  prompts: YearStats['prompts'];
  lines: YearStats['lines'];
  bSides: number | null;
  spend?: YearStats['spend'];
  bandRoles: YearStats['bandRoles'];
  bandGuests: YearStats['bandGuests'];
  magnumOpus: Omit<NonNullable<YearStats['magnumOpus']>, 'key' | 'title' | 'project'> & { key?: string; title?: string; project?: string } | null;
  reviews: YearStats['reviews'];
  projects: YearStats['projects'];
  tickets: Omit<NonNullable<YearStats['tickets']>, 'projects'> & { projects?: NonNullable<YearStats['tickets']>['projects'] } | null;
  musician: YearStats['musician'];
  musicianScores: YearStats['musicianScores'];
  monthly: number[];
  hourly: number[];
  biggestWeek: YearStats['biggestWeek'];
  agentCommits: YearStats['agentCommits'];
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
 * Projects at `minimal`: a repository GitHub says is public keeps its name; any other repository is
 * "a private repo" (numbered when there are several), and folders and ticket projects are "project N".
 * Lead agents outside the built-in list are free text and are dropped.
 */
function minimalProjects(p: YearStats['projects']): YearStats['projects'] {
  if (!p) return null;
  const hidden = p.rows.filter((r) => !(p.source === 'repos' && r.public)).length;
  let n = 0;
  const rows = p.rows.map((r): ProjectRow => {
    const shown = p.source === 'repos' && r.public;
    if (!shown) n++;
    const name = shown ? r.name : p.source === 'repos' ? (hidden === 1 ? 'a private repo' : `private repo ${n}`) : `project ${n}`;
    return {
      name, public: shown, commits: r.commits, agentShare: r.agentShare, firstMonth: r.firstMonth, lastMonth: r.lastMonth,
      leadAgent: r.leadAgent && KNOWN_AGENTS.has(r.leadAgent) ? r.leadAgent : null,
    };
  });
  return { source: p.source, total: p.total, rows };
}

/** Session counts by agent, with agents outside the built-in list (free text) folded into "Other". */
function knownByAgent(byAgent: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [agent, n] of Object.entries(byAgent)) {
    const key = KNOWN_SESSION_AGENTS.has(agent) ? agent : 'Other';
    out[key] = (out[key] ?? 0) + n;
  }
  return out;
}

/** Who started your sessions: session counts, hours and prompt counts per kind, picked field by field. Safe at every level. */
function factoryCounts(f: YearStats['factory']): YearStats['factory'] {
  if (!f) return null;
  const kind = (k: LaunchKind) => ({ sessions: f[k].sessions, hours: f[k].hours });
  return { you: kind('you'), agent: kind('agent'), auto: kind('auto'), unknown: kind('unknown'), typedPrompts: f.typedPrompts, agentPrompts: f.agentPrompts };
}

export const ANOTHER_MODEL = 'another model';

/**
 * A known label as its public name only ("Claude Opus 5.5 @acme-gw" → "Claude Opus 5.5"): the check
 * reads past prefixes and suffixes, so the raw text may carry free text around a known name.
 */
const publicName = (label: string): string => (isKnownModelLabel(label) && canonicalModel(label)) || ANOTHER_MODEL;

/** Unknown labels become "another model", merged into one row; most commits first, then by name. */
function minimalTopModels(models: YearStats['topModels']): YearStats['topModels'] {
  const merged = new Map<string, number>();
  for (const m of models) {
    if (m.custom) continue;
    const key = publicName(m.model);
    merged.set(key, (merged.get(key) ?? 0) + m.commits);
  }
  return [...merged].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([model, commits]) => ({ model, commits }));
}

/**
 * Unknown labels are each renamed "another model" on their own date, so the card's count stays true
 * while their names wait for `standard`.
 */
function minimalDebuts(debuts: YearStats['modelDebuts']): YearStats['modelDebuts'] {
  return debuts
    .map((d) => ({ model: publicName(d.model), date: d.date }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.model.localeCompare(b.model));
}

/**
 * The privacy chokepoint (design §6, gate G0). Output is built by picking allowed fields,
 * never by deleting forbidden ones, so a field added to YearStats later stays private until allowed here.
 */
export function filterStats(s: YearStats, level: ShareLevel, opts: { showSpend?: boolean } = {}): Shareable {
  // Spend has its own gate on top of the level: it leaves only with --show-spend.
  const { spend, ...rest } = s;
  const spendPart = opts.showSpend && spend ? { spend: copy(spend) } : {};
  if (level === 'full') return copy({ level, ...rest, ...spendPart }) as unknown as Shareable;

  const out: FilteredStats = {
    level,
    year: s.year,
    commits: copy(s.commits),
    agentsCredited: s.agentsCredited.filter((a) => KNOWN_AGENTS.has(a)),
    topModels: minimalTopModels(s.topModels),
    activeDays: s.activeDays,
    repoCount: s.repoCount,
    longestStreak: copy(s.longestStreak),
    busiestMonth: copy(s.busiestMonth),
    latestNight: s.latestNight ? { localTime: s.latestNight.localTime, date: s.latestNight.date } : null,
    topLanguages: copy(s.topLanguages),
    agentSessions: s.agentSessions
      ? { count: s.agentSessions.count, hours: s.agentSessions.hours, byAgent: knownByAgent(s.agentSessions.byAgent) }
      : null,
    minutesPerCommit: s.minutesPerCommit,
    daysElapsed: s.daysElapsed,
    biggestDay: copy(s.biggestDay),
    goldenHour: copy(s.goldenHour),
    nightOwl: copy(s.nightOwl),
    weeklyGrid: copy(s.weeklyGrid),
    genre: copy(s.genre),
    remixes: s.remixes,
    // Commit subjects are free text: the moments keep their date and time only.
    openingClosing: s.openingClosing
      ? {
          opening: { date: s.openingClosing.opening.date, time: s.openingClosing.opening.time },
          closing: { date: s.openingClosing.closing.date, time: s.openingClosing.closing.time },
        }
      : null,
    modelDebuts: minimalDebuts(s.modelDebuts),
    orchestra: copy(s.orchestra),
    studioTime: copy(s.studioTime),
    factory: factoryCounts(s.factory),
    prompts: copy(s.prompts),
    lines: copy(s.lines),
    bSides: s.bSides,
    ...spendPart,
    // Agent names outside the built-in lists are free text: those rows wait for `standard`.
    bandRoles: copy(s.bandRoles.filter((r) => KNOWN_SESSION_AGENTS.has(r.agent))),
    bandGuests: copy(s.bandGuests.filter((g) => KNOWN_SESSION_AGENTS.has(g.agent))),
    magnumOpus: s.magnumOpus
      ? {
          commits: s.magnumOpus.commits, sessions: s.magnumOpus.sessions, first: s.magnumOpus.first, last: s.magnumOpus.last,
          weeks: s.magnumOpus.weeks, weekly: copy(s.magnumOpus.weekly),
          ...(s.magnumOpus.open ? { open: true } : {}),
        }
      : null,
    // Ticket counts, shares and medians only; project names wait for `standard`, titles for `full`.
    tickets: s.tickets
      ? {
          completed: s.tickets.completed, withAgents: s.tickets.withAgents, medianDays: s.tickets.medianDays, timed: s.tickets.timed,
          fromCreated: s.tickets.fromCreated, bugs: s.tickets.bugs, features: s.tickets.features,
        }
      : null,
    projects: minimalProjects(s.projects),
    // Counts, and agent names from the built-in reviewer list only.
    reviews: s.reviews
      ? { given: s.reviews.given, agentReviewedPrs: s.reviews.agentReviewedPrs.filter((r) => KNOWN_AGENTS.has(r.agent)).map((r) => ({ agent: r.agent, prs: r.prs })) }
      : null,
    musician: copy(s.musician),
    musicianScores: copy(s.musicianScores),
    monthly: copy(s.monthly),
    hourly: copy(s.hourly),
    biggestWeek: copy(s.biggestWeek),
    agentCommits: copy(s.agentCommits.filter((a) => KNOWN_AGENTS.has(a.agent))),
  };
  if (level === 'standard') {
    // Custom agent names and model labels are the user's own free text: shown from `standard` up.
    out.agentsCredited = copy(s.agentsCredited);
    out.agentCommits = copy(s.agentCommits);
    out.topModels = copy(s.topModels);
    out.modelDebuts = copy(s.modelDebuts);
    if (out.agentSessions && s.agentSessions) out.agentSessions.byAgent = copy(s.agentSessions.byAgent);
    out.repos = copy(s.repos);
    out.topAreas = copy(s.topAreas);
    if (out.latestNight && s.latestNight) out.latestNight.repo = s.latestNight.repo;
    out.bandRoles = copy(s.bandRoles);
    out.bandGuests = copy(s.bandGuests);
    // Picked, not copied: the ticket title is free text and waits for `full`.
    if (out.magnumOpus && s.magnumOpus) {
      out.magnumOpus.key = s.magnumOpus.key;
      if (s.magnumOpus.project) out.magnumOpus.project = s.magnumOpus.project;
    }
    if (out.tickets && s.tickets) out.tickets.projects = copy(s.tickets.projects);
    out.projects = copy(s.projects);
  }
  return out as Shareable;
}
