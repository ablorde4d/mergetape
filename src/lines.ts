import { runGit } from './connectors/git.js';
import type { PrFile } from './connectors/githubExtras.js';

/**
 * Paths that don't count as lines you wrote: lock files, vendored and built output, minified and
 * generated files, snapshots, SVGs and source maps. Contributors: add patterns here.
 */
export const EXCLUDED_PATHS: RegExp[] = [
  /\.lock$/i,
  /(^|\/)package-lock\.json$/i,
  /(^|\/)pnpm-lock\.yaml$/i,
  /\.sum$/i,
  /(^|\/)(vendor|node_modules|dist|build|__snapshots__)\//i,
  /\.min\.[^/]+$/i,
  /\.snap$/i,
  /\.svg$/i,
  /\.map$/i,
  /generated[^/]*$/i,
  /(^|\/)[^/]*generated[^/]*\//i,
  /\.pb\.[^/]+$/i,
];

export const isExcludedPath = (path: string) => EXCLUDED_PATHS.some((r) => r.test(path));

export type Lines = { written: number; deleted: number };

/**
 * The path a numstat row now refers to. With rename detection git writes moves as
 * `src/{old.ts => new.ts}` or `old.ts => new.ts`; an empty side (`src/{ => lib}/a.ts`) leaves a
 * doubled slash, which is collapsed.
 */
export function numstatPath(raw: string): string {
  const braced = /^(.*)\{(.*) => (.*)\}(.*)$/.exec(raw);
  if (braced) return `${braced[1]}${braced[3]}${braced[4]}`.replace(/\/{2,}/g, '/').replace(/^\//, '');
  const i = raw.indexOf(' => ');
  return i < 0 ? raw : raw.slice(i + 4);
}

export type NumstatRow = { path: string; added: number; deleted: number };

/** Counted `git log --numstat` rows: binary files (`-  -`) and excluded paths are left out. */
export function numstatRows(out: string): NumstatRow[] {
  const rows: NumstatRow[] = [];
  for (const row of out.split('\n')) {
    const m = /^(\d+)\t(\d+)\t(.+)$/.exec(row);
    if (!m) continue;
    const path = numstatPath(m[3]!);
    if (!isExcludedPath(path)) rows.push({ path, added: Number(m[1]), deleted: Number(m[2]) });
  }
  return rows;
}

/** Sums `git log --numstat` rows; binary files (`-  -`) and excluded paths don't count. */
export const parseNumstat = (out: string): Lines => sumRows(numstatRows(out));

/** GitHub pull-request files as counted rows: excluded paths are left out. */
export const rowsFromFiles = (files: PrFile[]): NumstatRow[] =>
  files.filter((f) => !isExcludedPath(f.path)).map((f) => ({ path: f.path, added: f.additions, deleted: f.deletions }));

export const sumRows = (rows: Iterable<NumstatRow>): Lines => {
  const lines: Lines = { written: 0, deleted: 0 };
  for (const r of rows) {
    lines.written += r.added;
    lines.deleted += r.deleted;
  }
  return lines;
};

export const linesFromFiles = (files: PrFile[]): Lines => sumRows(rowsFromFiles(files));

export type Contributors = { folders: [string, number][]; extensions: [string, number][] };

const TOP_CONTRIBUTORS = 5;

/**
 * The first folders and file extensions with the most lines written, so a surprising total can be
 * traced to what inflated it. Paths: shown at `full` only.
 */
export function topContributors(rows: Iterable<NumstatRow>): Contributors {
  const folders = new Map<string, number>();
  const extensions = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const r of rows) {
    if (r.added === 0) continue;
    const slash = r.path.indexOf('/');
    bump(folders, slash > 0 ? r.path.slice(0, slash + 1) : '(root)', r.added);
    const name = r.path.slice(r.path.lastIndexOf('/') + 1);
    const dot = name.lastIndexOf('.');
    bump(extensions, dot > 0 ? name.slice(dot).toLowerCase() : '(none)', r.added);
  }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, TOP_CONTRIBUTORS);
  return { folders: top(folders), extensions: top(extensions) };
}

/** A blob-less (partial) clone: line counts would make git download every file's history. */
export async function isPartialClone(repo: string): Promise<boolean> {
  const r = await runGit(repo, ['config', '--get', 'remote.origin.promisor']);
  return r.code === 0 && r.stdout.trim().toLowerCase() === 'true';
}

const RS = '\x1e';

/**
 * Line counts per commit for exactly these commits, each against its first parent, with renames
 * detected so a moved file isn't counted as written and deleted. Shas go in on stdin. Per commit,
 * because which commits count is only settled once GitHub has answered.
 */
export async function localLineRows(repo: string, shas: string[]): Promise<Map<string, NumstatRow[]>> {
  const out = new Map<string, NumstatRow[]>();
  if (shas.length === 0) return out;
  const r = await runGit(
    repo,
    ['-c', 'core.quotepath=off', 'log', '--no-walk=unsorted', '--stdin', '--numstat', '-M', '--no-ext-diff', '--no-textconv', `--format=${RS}%H`, '--no-color'],
    shas.join('\n') + '\n',
  );
  if (r.code !== 0) throw new Error(`git log --numstat failed: ${r.stderr.trim()}`);
  for (const rec of r.stdout.split(RS)) {
    const nl = rec.indexOf('\n');
    const sha = (nl < 0 ? rec : rec.slice(0, nl)).trim();
    if (sha) out.set(sha, numstatRows(nl < 0 ? '' : rec.slice(nl + 1)));
  }
  return out;
}

/** Per-commit totals of `localLineRows`. */
export async function localLines(repo: string, shas: string[]): Promise<Map<string, Lines>> {
  return new Map([...(await localLineRows(repo, shas))].map(([sha, rows]) => [sha, sumRows(rows)]));
}

export function sumLines(parts: Iterable<Lines>): Lines {
  const total: Lines = { written: 0, deleted: 0 };
  for (const p of parts) {
    total.written += p.written;
    total.deleted += p.deleted;
  }
  return total;
}
