import type { AttributedCommit } from './attribute.js';
import { caveatLines, type Caveat } from './caveats.js';
import {
  biggestDay, genreOf, goldenHour, hourly, isRevert, localDate, localHour, localTime, minutesPerCommit, monthly, nightOwl,
  openingClosing, trailerSightings, weekAround, weeklyGrid, type Moment, type Prefix,
} from './commitStats.js';
import { countedCommits, fileCommits, type AgentSessionEvent } from './events.js';
import { languageOf } from './languages.js';
import { bandGuests, bandRoles, magnumOpus, median, type BandRole, type MagnumOpus } from './deckStats.js';
import { isKnownModelLabel } from './agents.js';
import { mergeDebuts, type ModelSighting } from './models.js';
import { matchMusician, musicianScores, type MusicianInput } from './musicians.js';
import { projectStats, topFolders, type ProjectStats } from './projects.js';
import { ticketStats, type Ticket, type TicketStats } from './tickets.js';
import { daysElapsed, isTopLevel, peakConcurrency, promptStats, span, summedHours } from './sessionStats.js';

export type YearStats = {
  year: number;
  commits: {
    total: number; solo: number; withAgents: number; agentAuthored: number; unattributedAgent: number;
    /** Your agent-assisted commits no agent can be named for: several agents' sessions were open at the time. */
    unnamedAgent: number;
  };
  agentsCredited: string[];
  /** `custom`: the label only came from user `--agent` rules (free text, hidden at `minimal`). */
  topModels: { model: string; commits: number; custom?: true }[];
  activeDays: number;
  longestStreak: { days: number; start: string; end: string } | null;
  busiestMonth: { month: number; commits: number } | null;
  latestNight: { localTime: string; date: string; repo: string; sha: string } | null;
  topLanguages: { language: string; commits: number }[];
  topAreas: { path: string; commits: number }[];
  repos: { name: string; commits: number }[];
  /** How many repositories hold your counted commits: a count, shown at every level. */
  repoCount: number;
  agentSessions: { count: number; hours: number; byAgent: Record<string, number>; outputTokens: number | null } | null;
  /** "One commit every N minutes" over the year so far. */
  minutesPerCommit: number | null;
  /** Days of the year so far (the whole year once it's over): the base for "per day" comparisons. */
  daysElapsed: number;
  biggestDay: { date: string; commits: number } | null;
  goldenHour: { hour: number; commits: number } | null;
  nightOwl: { commits: number; pct: number } | null;
  /** Sunday-first weeks of 7 shades (0–4); [] with no commits. */
  weeklyGrid: number[][];
  genre: { prefix: Prefix; pct: number }[];
  remixes: number;
  /** Subjects are free text: `full` only. */
  openingClosing: { opening: Moment; closing: Moment } | null;
  /** The first day each model appeared in a commit trailer or an agent session, oldest first (see mergeDebuts). */
  modelDebuts: { model: string; date: string }[];
  /**
   * Peak concurrent sessions: top-level only, and including subagents and automated sessions. `all`
   * is null when no source can tell subagents apart (only sessions files written by hand).
   */
  orchestra: { top: Peak; all: Peak | null } | null;
  /** Summed session hours (each capped at 12 h), top-level and including subagents (null as above). */
  studioTime: { topHours: number; allHours: number | null } | null;
  /**
   * Who started your sessions (see launch.ts), over every session including subagents: sessions and summed
   * hours (each capped at 12 h) per kind, prompts typed in yours and prompts in sessions agents or
   * automations started. Counts only.
   */
  factory: Factory | null;
  /** Prompts you sent in top-level sessions. */
  prompts: { total: number; perDay: number } | null;
  lines: { written: number; deleted: number } | null;
  /** Your pull requests created in the year and closed without merging. */
  bSides: number | null;
  /** API list-price cost of your agents' tokens. Shown only with --show-spend, at any level. */
  spend: { usd: number; savedUsd: number; unpricedModels: number; priceDate: string } | null;
  /** Per agent: medians and keyword-class shares only; prompt text never leaves the stats module. */
  bandRoles: BandRole[];
  /** Agents with sessions but no band-role row (too few known first prompts): named, with a session count. */
  bandGuests: { agent: string; sessions: number }[];
  /** The ticket key is free text: `standard` and up. */
  magnumOpus: MagnumOpus | null;
  /** From `--tickets` files: your tickets completed in the year. Counts at `minimal`, project names from `standard`. */
  tickets: TicketStats | null;
  /** Where your year went: repos, ticket projects or folders. Names below `standard` only for public repos. */
  projects: ProjectStats | null;
  /** Pull requests you reviewed, and yours each agent reviewed (GitHub search counts). Agent names are built-in. */
  reviews: { given: number; agentReviewedPrs: { agent: string; prs: number }[] } | null;
  musician: { id: string; runnerUp: string | null };
  /** Every musician rule that fired, best first: the card draws the runners-up as bars. */
  musicianScores: { id: string; score: number }[];
  /** Chart data for the cards: counted commits per month, own-authored commits per local hour. */
  monthly: number[];
  hourly: number[];
  /** The seven days centred on the biggest day. */
  biggestWeek: { date: string; commits: number }[];
  /** Counted commits each agent was credited on, most first. */
  agentCommits: { agent: string; commits: number }[];
  caveats: string[];
};

export type Peak = { peak: number; date: string };

export const LAUNCH_KINDS = ['you', 'agent', 'auto', 'unknown'] as const;
export type LaunchKind = (typeof LAUNCH_KINDS)[number];
export type Factory = Record<LaunchKind, { sessions: number; hours: number }> & { typedPrompts: number; agentPrompts: number };

function factoryStats(sessions: AgentSessionEvent[]): Factory | null {
  if (sessions.length === 0) return null;
  const by = (k: LaunchKind) => sessions.filter((s) => (s.launch ?? 'unknown') === k);
  const prompts = (list: AgentSessionEvent[]) => list.reduce((n, s) => n + (typeof s.prompts === 'number' ? s.prompts : 0), 0);
  const kinds = Object.fromEntries(LAUNCH_KINDS.map((k) => [k, { sessions: by(k).length, hours: summedHours(by(k)) }])) as Record<LaunchKind, { sessions: number; hours: number }>;
  return { ...kinds, typedPrompts: prompts(by('you')), agentPrompts: prompts([...by('agent'), ...by('auto')]) };
}

const TOP = 5;


function bump(m: Map<string, number>, k: string, by = 1) {
  m.set(k, (m.get(k) ?? 0) + by);
}

/** Highest count first, then alphabetical, so the output is stable run to run. */
function ranked(m: Map<string, number>): [string, number][] {
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const modelKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function streakOf(days: string[]): YearStats['longestStreak'] {
  if (days.length === 0) return null;
  const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;
  let best = { days: 1, start: days[0]!, end: days[0]! };
  let start = days[0]!;
  let len = 1;
  for (let i = 1; i < days.length; i++) {
    if (dayNum(days[i]!) - dayNum(days[i - 1]!) === 1) len++;
    else {
      len = 1;
      start = days[i]!;
    }
    if (len > best.days) best = { days: len, start, end: days[i]! };
  }
  return best;
}

/** Hours with at least one session open: overlapping sessions are merged, not summed. */
function activeHours(sessions: AgentSessionEvent[]): number {
  const spans: [number, number][] = [];
  for (const s of sessions) {
    const sp = span(s);
    if (sp) spans.push(sp);
  }
  spans.sort((a, b) => a[0] - b[0]);
  let ms = 0;
  let open: [number, number] | null = null;
  for (const [start, end] of spans) {
    if (open && start <= open[1]) open[1] = Math.max(open[1], end);
    else {
      if (open) ms += open[1] - open[0];
      open = [start, end];
    }
  }
  if (open) ms += open[1] - open[0];
  return Math.round(ms / 360_000) / 10;
}

/**
 * Models the sessions used in the year: every one a source lists, or the session's one model, once, at
 * its start. A model first used after New Year in a session still open then is not this year's debut.
 */
function sessionSightings(sessions: AgentSessionEvent[], year: number): ModelSighting[] {
  return sessions
    .flatMap((s) => s.modelUses ?? (s.model ? [{ model: s.model, first: s.startedAt, uses: 1 }] : []))
    .filter((u) => u.first.startsWith(String(year)));
}

function sessionStats(sessions: AgentSessionEvent[]): YearStats['agentSessions'] {
  if (sessions.length === 0) return null;
  let tokens = 0;
  let sawTokens = false;
  const byAgent: Record<string, number> = {};
  for (const s of sessions) {
    byAgent[s.agent] = (byAgent[s.agent] ?? 0) + 1;
    if (s.outputTokens !== null) {
      tokens += s.outputTokens;
      sawTokens = true;
    }
  }
  return { count: sessions.length, hours: activeHours(sessions), byAgent, outputTokens: sawTokens ? tokens : null };
}

export function computeStats(input: {
  year: number;
  commits: AttributedCommit[];
  sessions: AgentSessionEvent[];
  caveats: Caveat[];
  /** The clock for "the year so far"; defaults to the end of the year so results are reproducible. */
  now?: Date;
  lines?: { written: number; deleted: number } | null;
  bSides?: number | null;
  spend?: YearStats['spend'];
  /** Every ticket read from `--tickets` files, and the ones that are yours. */
  tickets?: { all: Ticket[]; mine: Ticket[] } | null;
  reviews?: YearStats['reviews'];
  /** Repository names (as commits carry them) that GitHub says are public. */
  publicRepos?: ReadonlySet<string>;
  /** Per-model message counts from agentsview's archive, read only when the discography card is shown. */
  modelUses?: ModelSighting[] | null;
}): YearStats {
  // Commit counts and times: squash commits replaced by the commits inside them. Files: the squash commits.
  const mine = countedCommits(input.commits).filter((c) => c.owner === 'you');
  const withFiles = fileCommits(input.commits).filter((c) => c.owner === 'you');
  const now = input.now ?? new Date(Date.UTC(input.year + 1, 0, 1));
  const topSessions = input.sessions.filter(isTopLevel);
  const topPeak = peakConcurrency(topSessions);
  // Every reader marks subagents (agentsview, Claude Code sidechains, the Codex app's subagents, Gemini CLI,
  // Antigravity, export files). Only a sessions file written by hand says nothing about them, so the figures
  // with subagents are left out when it is the only source and flags none. Sessions found from commit links say nothing either.
  const subagentsKnown = input.sessions.some((s) => (s.source !== 'file' && s.source !== 'commit-link') || s.topLevel === false);
  const allPeak = subagentsKnown ? peakConcurrency(input.sessions) : null;
  const commits = {
    total: mine.length,
    solo: mine.filter((c) => c.mode === 'solo').length,
    withAgents: mine.filter((c) => c.mode === 'with-agent').length,
    agentAuthored: mine.filter((c) => c.mode === 'agent-authored').length,
    unattributedAgent: countedCommits(input.commits).filter((c) => c.owner === 'unattributed').length,
    unnamedAgent: mine.filter((c) => c.mode !== 'solo' && c.agents.length === 0).length,
  };

  const agents = new Map<string, number>();
  const models = new Map<string, number>();
  const knownModels = new Set<string>();
  const days = new Map<string, number>();
  const months = new Map<string, number>();
  const languages = new Map<string, number>();
  const areas = new Map<string, number>();
  const repos = new Map<string, number>();
  const repoKeys = new Set<string>();
  let latestNight: YearStats['latestNight'] = null;

  for (const c of mine) {
    for (const a of c.agents) bump(agents, a);

    for (const m of c.models) bump(models, m);
    for (const m of c.customModels) bump(models, m);
    for (const m of c.models) knownModels.add(m);

    const date = localDate(c.authoredAt);
    bump(days, date);
    bump(months, date.slice(5, 7));
    bump(repos, c.repo);
    repoKeys.add(c.repoKey ?? c.repo);

    // Agent-authored commits were written by the agent, so they can't say how late you worked.
    const hour = localHour(c.authoredAt);
    if (c.mode !== 'agent-authored' && hour >= 0 && hour < 5) {
      const t = localTime(c.authoredAt);
      if (!latestNight || t > latestNight.localTime) latestNight = { localTime: t, date, repo: c.repo, sha: c.sha };
    }
  }

  for (const c of withFiles) {
    const langs = new Set<string>();
    for (const f of c.files) {
      const l = languageOf(f.path);
      if (l) langs.add(l);
    }
    for (const l of langs) bump(languages, l);
    for (const d of topFolders(c)) bump(areas, d);
  }

  const sessionModels = new Map<string, number>();
  for (const s of topSessions) if (s.model) bump(sessionModels, modelKey(s.model));
  const topModels = [...models]
    .sort(
      (a, b) =>
        b[1] - a[1] ||
        (sessionModels.get(modelKey(b[0])) ?? 0) - (sessionModels.get(modelKey(a[0])) ?? 0) ||
        a[0].localeCompare(b[0]),
    )
    .slice(0, TOP)
    .map(([model, n]) => (knownModels.has(model) ? { model, commits: n } : { model, commits: n, custom: true as const }));

  const total = mine.length;
  const share = (n: number) => (total === 0 ? 0 : n / total);
  const genre = genreOf(withFiles);
  const prefixPct = (p: string) => genre.find((g) => g.prefix === p)?.pct ?? 0;
  const owl = nightOwl(mine);
  const peakDay = biggestDay(mine);
  const perActiveDay = days.size ? total / days.size : 0;
  const prefixed = 100 - prefixPct('other');
  const prefixedCommits = Math.round((withFiles.length * prefixed) / 100);
  const minutes = topSessions.map(span).filter((x): x is [number, number] => x !== null).map(([a, b]) => (b - a) / 60_000);
  const prompts = topSessions.map((s) => s.prompts).filter((p): p is number => typeof p === 'number');
  const perAgent = new Map<string, number>();
  for (const s of topSessions) bump(perAgent, s.agent);
  const weekend = mine.filter((c) => [0, 6].includes(new Date(`${localDate(c.authoredAt)}T00:00:00Z`).getUTCDay())).length;

  const roles = bandRoles(input.sessions);
  const opus = magnumOpus(mine, input.sessions);
  const opusTicket = opus ? input.tickets?.all.find((t) => t.key === opus.key) : undefined;
  if (opus && opusTicket?.title) opus.title = opusTicket.title;
  if (opus && opusTicket?.project) opus.project = opusTicket.project;
  if (opus && opusTicket && !opusTicket.completed) opus.open = true;

  const factory = factoryStats(input.sessions);
  const streak = streakOf([...days.keys()].sort());
  const elapsed = daysElapsed(input.year, now);
  const monthlyCounts = monthly(mine);
  const hourlyCounts = hourly(mine);
  const reverts = mine.filter((c) => isRevert(c.subject)).length;
  const rankedAgents = ranked(agents);
  const rankedRepos = ranked(repos);
  const tStats = input.tickets ? ticketStats(input.tickets.mine, input.year, mine, input.sessions) : null;

  const factoryKnownHours = factory ? factory.you.hours + factory.agent.hours + factory.auto.hours : 0;
  const factoryAutoShare = factory && factoryKnownHours > 0 ? (factory.agent.hours + factory.auto.hours) / factoryKnownHours : 0;
  const classifiedSessions = roles.reduce((n, r) => n + r.sessions, 0);
  const planRoleShare = classifiedSessions > 0 ? roles.reduce((n, r) => n + (r.shares.plan / 100) * r.sessions, 0) / classifiedSessions : 0;
  const agentCommitTotal = rankedAgents.reduce((n, [, c]) => n + c, 0);
  const topAgentShare = agentCommitTotal > 0 ? rankedAgents[0]![1] / agentCommitTotal : 0;
  const ownHourlyTotal = hourlyCounts.reduce((n, c) => n + c, 0);
  const morningShare = ownHourlyTotal > 0 ? (hourlyCounts[5]! + hourlyCounts[6]! + hourlyCounts[7]! + hourlyCounts[8]!) / ownHourlyTotal : 0;
  const q4Share = share((monthlyCounts[9] ?? 0) + (monthlyCounts[10] ?? 0) + (monthlyCounts[11] ?? 0));
  const langTotal = [...languages.values()].reduce((n, c) => n + c, 0);
  const meaningfulLanguages = langTotal > 0 ? [...languages.values()].filter((c) => c / langTotal >= 0.05).length : 0;

  const musicianInput: MusicianInput = {
    agentShare: share(commits.withAgents + commits.agentAuthored),
    peakAgents: topPeak?.peak ?? 0,
    soloShare: share(commits.solo),
    commits: total,
    reworkShare: (prefixPct('fix') + prefixPct('refactor') + prefixPct('revert')) / 100,
    nightShare: share(owl?.commits ?? 0),
    activeShare: days.size / elapsed,
    surpriseRatio: peakDay && perActiveDay ? peakDay.commits / perActiveDay : 0,
    medianSessionMinutes: median(minutes),
    medianPrompts: median(prompts),
    recognisedModels: [...knownModels].filter(isKnownModelLabel).length,
    bandAgents: [...perAgent.values()].filter((n) => n >= 10).length,
    testShare: prefixed > 0 ? prefixPct('test') / prefixed : 0,
    docsShare: prefixed > 0 ? prefixPct('docs') / prefixed : 0,
    commitsPerActiveDay: perActiveDay,
    weekendShare: share(weekend),
    factoryAutoShare,
    factoryKnownHours,
    sessionCount: topSessions.length,
    planRoleShare,
    classifiedSessions,
    topAgentShare,
    morningShare,
    longestStreak: streak?.days ?? 0,
    q4Share,
    daysElapsed: elapsed,
    deleteRatio: input.lines && input.lines.written > 0 ? input.lines.deleted / input.lines.written : null,
    linesTouched: input.lines ? input.lines.written + input.lines.deleted : 0,
    prefixedCommits,
    featShare: prefixed > 0 ? prefixPct('feat') / prefixed : 0,
    infraShare: prefixed > 0 ? (prefixPct('chore') + prefixPct('ci') + prefixPct('build')) / prefixed : 0,
    perfShare: prefixed > 0 ? prefixPct('perf') / prefixed : 0,
    reverts,
    meaningfulLanguages,
    repoCount: repoKeys.size,
    topRepoShare: total > 0 && rankedRepos.length ? rankedRepos[0]![1] / total : 1,
    opusWeeks: opus?.weeks ?? 0,
    opusShare: share(opus?.commits ?? 0),
    opusCommits: opus?.commits ?? 0,
    reviewsGiven: input.reviews?.given ?? null,
    bSides: input.bSides ?? null,
    ticketsShipped: tStats?.completed ?? null,
    ticketMedianDays: tStats?.medianDays ?? null,
  };
  const musician = matchMusician(musicianInput);

  const busiest = [...months].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

  return {
    year: input.year,
    commits,
    agentsCredited: rankedAgents.map(([a]) => a),
    topModels,
    activeDays: days.size,
    longestStreak: streak,
    busiestMonth: busiest ? { month: Number(busiest[0]), commits: busiest[1] } : null,
    latestNight,
    topLanguages: ranked(languages).slice(0, TOP).map(([language, n]) => ({ language, commits: n })),
    topAreas: ranked(areas).slice(0, TOP).map(([path, n]) => ({ path, commits: n })),
    repos: rankedRepos.map(([name, n]) => ({ name, commits: n })),
    repoCount: repoKeys.size,
    agentSessions: sessionStats(topSessions),
    minutesPerCommit: minutesPerCommit(input.year, mine.length, now),
    daysElapsed: elapsed,
    biggestDay: peakDay,
    goldenHour: goldenHour(mine),
    nightOwl: owl,
    weeklyGrid: weeklyGrid(input.year, days),
    genre,
    remixes: reverts,
    openingClosing: openingClosing(mine),
    // Sessions are kept by their UTC year, so one from the first hours of 1 January UTC can fall on 31 December locally: it debuts on 1 January.
    modelDebuts: mergeDebuts([...trailerSightings(mine), ...sessionSightings(input.sessions, input.year), ...(input.modelUses ?? [])]).map((d) =>
      d.date < `${input.year}-01-01` ? { ...d, date: `${input.year}-01-01` } : d,
    ),
    orchestra: topPeak ? { top: topPeak, all: allPeak } : null,
    studioTime: input.sessions.length
      ? { topHours: summedHours(topSessions), allHours: subagentsKnown ? summedHours(input.sessions) : null }
      : null,
    factory,
    prompts: promptStats(topSessions, input.year, now),
    lines: input.lines ?? null,
    bSides: input.bSides ?? null,
    spend: input.spend ?? null,
    bandRoles: roles,
    bandGuests: bandGuests(input.sessions, roles),
    magnumOpus: opus,
    tickets: tStats,
    reviews: input.reviews ?? null,
    projects: projectStats(mine, {
      withFiles,
      publicRepos: input.publicRepos,
      ticketProjects: new Map((input.tickets?.all ?? []).filter((t) => t.project).map((t) => [t.key, t.project!])),
    }),
    musician,
    musicianScores: musicianScores(musicianInput),
    monthly: monthlyCounts,
    hourly: hourlyCounts,
    biggestWeek: peakDay ? weekAround(mine, peakDay.date) : [],
    agentCommits: rankedAgents.map(([agent, n]) => ({ agent, commits: n })),
    caveats: caveatLines(input.caveats, 'full'),
  };
}
