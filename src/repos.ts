import { readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { mapLimit } from './connectors/github.js';
import { defaultBranch, gitHasLine, runGit } from './connectors/git.js';
import { localYear } from './localTime.js';

/** Folders never searched for repositories: dependencies and build output. Hidden folders are skipped too. */
const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build']);
export const MAX_DEPTH = 4;

/**
 * Git repositories under `root`, down to `maxDepth` folders below it: any folder with a `.git` folder
 * or file (linked worktrees and submodules have a file). Symlinks aren't followed, so loops can't happen.
 */
export async function findRepos(root: string, maxDepth = MAX_DEPTH): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string, depth: number) => {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    if (entries.some((e) => e.name === '.git' && (e.isDirectory() || e.isFile()))) out.push(dir);
    if (depth >= maxDepth) return;
    for (const e of entries) {
      if (e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name)) await walk(join(dir, e.name), depth + 1);
    }
  };
  await walk(resolve(root), 0);
  return out.sort();
}

/** One key per repository: its origin remote, normalized (`git@github.com:a/b.git` = `https://github.com/a/b`). */
export function remoteKey(url: string): string | null {
  const u = url.trim().toLowerCase().replace(/\/+$/, '').replace(/\.git$/, '');
  if (!u) return null;
  const scp = /^(?:[^@/]+@)?([^:/]+):(?!\/)(.+)$/.exec(u);
  if (scp) return `${scp[1]}/${scp[2]}`;
  try {
    const p = new URL(u);
    return `${p.hostname}${p.pathname}`.replace(/\/+$/, '');
  } catch {
    return u;
  }
}

/** Checkouts of one repository (clones of the same origin, or worktrees sharing one git folder) get one key. */
export async function repoKey(repo: string): Promise<string | null> {
  const origin = await runGit(repo, ['remote', 'get-url', 'origin']);
  const key = origin.code === 0 ? remoteKey(origin.stdout) : null;
  if (key) return `remote:${key}`;
  const common = await runGit(repo, ['rev-parse', '--git-common-dir']);
  return common.code === 0 && common.stdout.trim() ? `dir:${resolve(repo, common.stdout.trim())}` : null;
}

const IDLE_SLACK_MS = 366 * 24 * 3600_000;

/**
 * Whether every branch, tag and stash tip was both written and committed more than a year before the
 * year starts. Such a repository can't hold a commit written in the year short of a deliberately skewed
 * clock, and this saves walking its whole history, which the author-date check below would otherwise do
 * for every idle repository in a folder.
 */
async function idleBefore(repo: string, year: number): Promise<boolean> {
  const r = await runGit(repo, ['for-each-ref', '--format=%(authordate:unix) %(committerdate:unix)']);
  if (r.code !== 0) return false;
  const stamps = r.stdout.split(/\s+/).filter(Boolean).map((s) => Number(s) * 1000);
  return stamps.length > 0 && stamps.every((t) => Number.isFinite(t) && t < Date.UTC(year, 0, 1) - IDLE_SLACK_MS);
}

/**
 * Whether any of your names or emails authored a commit in the year, on any branch. A cheap first pass:
 * `--author` matches a substring, so it can let in a repo the full count later finds nothing in.
 *
 * The author date of each commit of yours is read, newest first, and git is stopped at the first one in
 * the year. No `--since`: that reads the committer date and stops git's walk at the first older commit,
 * so one commit with a skewed clock would hide the repository, and a commit can land long after it was
 * written.
 */
export async function hasYourCommits(repo: string, year: number, who: string[]): Promise<boolean> {
  if (who.length === 0) return false;
  if (await idleBefore(repo, year)) return false;
  const prefix = String(year);
  return gitHasLine(
    repo,
    ['log', '--all', '--format=%aI', '--fixed-strings', '--regexp-ignore-case', ...who.map((w) => `--author=${w}`)],
    (authoredAt) => localYear(authoredAt) === prefix,
  );
}

export type Discovered = { repos: string[]; scanned: number; withYours: number };

/** How many commits a checkout's default branch holds: of two clones of one remote, the one fetched last has more. */
async function branchLength(repo: string): Promise<number> {
  const branch = await defaultBranch(repo, '', () => {});
  const r = await runGit(repo, ['rev-list', '--count', branch]);
  return r.code === 0 ? Number(r.stdout.trim()) || 0 : 0;
}

/**
 * The repositories to read: the ones named with --repo, then those found under each --repos folder that
 * hold a commit of yours this year, one checkout per repository. Of several clones of one remote, the one
 * whose default branch is furthest along is read: a clone that was never fetched again would miss
 * everything since. Ties (worktrees, clones at the same commit) go to the first by path.
 */
export async function discoverRepos(explicit: string[], roots: string[], year: number, who: string[]): Promise<Discovered> {
  const found = [...new Set((await Promise.all(roots.map((r) => findRepos(r)))).flat())].filter((p) => !explicit.includes(p));
  const keep = await mapLimit(found, 4, (p) => hasYourCommits(p, year, who));
  const candidates = found.filter((_, i) => keep[i]);
  const keys = await mapLimit([...explicit, ...candidates], 4, repoKey);
  const keyOf = new Map([...explicit, ...candidates].map((p, i) => [p, keys[i] ?? `path:${p}`]));
  const taken = new Set(explicit.map((p) => keyOf.get(p)!));
  const groups = new Map<string, string[]>();
  for (const p of candidates) {
    const key = keyOf.get(p)!;
    if (!taken.has(key)) groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const chosen = await mapLimit([...groups.values()], 4, async (paths) => {
    if (paths.length === 1) return paths[0]!;
    const lengths = await mapLimit(paths, 4, branchLength);
    return paths[lengths.indexOf(Math.max(...lengths))]!;
  });
  const picked = new Set(chosen);
  const repos = [...explicit, ...candidates.filter((p) => picked.has(p))];
  return { repos, scanned: found.length, withYours: repos.length - explicit.length };
}
