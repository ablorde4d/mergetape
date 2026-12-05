import type { AttributedCommit } from './attribute.js';
import { localDate } from './commitStats.js';
import { ticketKeys } from './deckStats.js';

export type ProjectRow = {
  /** A repo, ticket project or folder name: free text. Below `standard`, only a public repo keeps it. */
  name: string;
  /** True only for a repository GitHub says is public. */
  public: boolean;
  commits: number;
  /** Percent of these commits made with or by your agents. */
  agentShare: number;
  /** First and last month (1–12) with a commit. */
  firstMonth: number;
  lastMonth: number;
  /** The named agent credited on the most of these commits; null with none. */
  leadAgent: string | null;
};

export type ProjectStats = { source: 'repos' | 'tickets' | 'folders'; total: number; rows: ProjectRow[] };

const TOP = 5;

/** The top-level folders a commit touched: the same rule as the areas card. */
export function topFolders(c: AttributedCommit): Set<string> {
  const dirs = new Set<string>();
  for (const f of c.files) {
    const slash = f.path.indexOf('/');
    if (slash > 0) dirs.add(f.path.slice(0, slash));
  }
  return dirs;
}

function rowsOf(groups: Map<string, AttributedCommit[]>, isPublic: (name: string) => boolean): ProjectRow[] {
  const rows: ProjectRow[] = [];
  for (const [name, list] of groups) {
    let firstMonth = 12;
    let lastMonth = 1;
    const agents = new Map<string, number>();
    for (const c of list) {
      const m = Number(localDate(c.authoredAt).slice(5, 7));
      firstMonth = Math.min(firstMonth, m);
      lastMonth = Math.max(lastMonth, m);
      for (const a of c.agents) agents.set(a, (agents.get(a) ?? 0) + 1);
    }
    const [lead] = [...agents].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    rows.push({
      name, public: isPublic(name), commits: list.length,
      agentShare: Math.round((list.filter((c) => c.mode !== 'solo').length / list.length) * 100),
      firstMonth, lastMonth, leadAgent: lead?.[0] ?? null,
    });
  }
  return rows.sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));
}

function group(mine: AttributedCommit[], keysOf: (c: AttributedCommit) => Iterable<string>): Map<string, AttributedCommit[]> {
  const out = new Map<string, AttributedCommit[]>();
  for (const c of mine) for (const k of keysOf(c)) (out.get(k) ?? out.set(k, []).get(k)!).push(c);
  return out;
}

/** A repo with at least this share of your commits makes a by-repo view uninformative. */
export const DOMINANT = 0.9;

/**
 * Where your year went, from one source: your repositories when there are two or more and none holds
 * 90% of your commits; else the projects of the tickets your commits name (from `--tickets`; two or more
 * when they would replace a by-repo view); else your repositories; else the single repo's top-level folders.
 */
export function projectStats(
  mine: AttributedCommit[],
  opts: {
    publicRepos?: ReadonlySet<string>;
    ticketProjects?: ReadonlyMap<string, string>;
    /** Your commits that carry files, for folders: squash commits stand in for the commits inside them. */
    withFiles?: AttributedCommit[];
  } = {},
): ProjectStats | null {
  const pick = (source: ProjectStats['source'], groups: Map<string, AttributedCommit[]>, isPublic = (_: string) => false): ProjectStats => {
    const rows = rowsOf(groups, isPublic);
    return { source, total: rows.length, rows: rows.slice(0, TOP) };
  };
  const repos = group(mine, (c) => [c.repo]);
  const topShare = Math.max(0, ...[...repos.values()].map((cs) => cs.length)) / Math.max(1, mine.length);
  const byRepo = () => pick('repos', repos, (name) => opts.publicRepos?.has(name) ?? false);
  // Two or more repos tell the story, unless one holds nearly everything: then the projects inside it do.
  if (repos.size >= 2 && topShare < DOMINANT) return byRepo();
  const projects = opts.ticketProjects;
  if (projects?.size) {
    const byTicket = group(mine, (c) => {
      const named = ticketKeys(c.subject).map((k) => projects.get(k)).filter((p): p is string => !!p);
      return named.slice(0, 1);
    });
    // Replacing a by-repo view needs at least two projects; with one repo, one project still says more than folders.
    if (byTicket.size >= (repos.size >= 2 ? 2 : 1)) return pick('tickets', byTicket);
  }
  if (repos.size >= 2) return byRepo();
  const folders = group(opts.withFiles ?? mine, topFolders);
  return folders.size ? pick('folders', folders) : null;
}
