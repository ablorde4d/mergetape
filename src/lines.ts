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
export function parseNumstat(out: string): Lines {
  const lines: Lines = { written: 0, deleted: 0 };
  for (const r of numstatRows(out)) {
    lines.written += r.added;
    lines.deleted += r.deleted;
  }
  return lines;
}

export function linesFromFiles(files: PrFile[]): Lines {
  const lines: Lines = { written: 0, deleted: 0 };
  for (const f of files) {
    if (isExcludedPath(f.path)) continue;
    lines.written += f.additions;
    lines.deleted += f.deletions;
  }
  return lines;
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
export async function localLines(repo: string, shas: string[]): Promise<Map<string, Lines>> {
  const out = new Map<string, Lines>();
  if (shas.length === 0) return out;
  const r = await runGit(
    repo,
    ['-c', 'core.quotepath=off', 'log', '--no-walk=unsorted', '--stdin', '--numstat', '-M', `--format=${RS}%H`, '--no-color'],
    shas.join('\n') + '\n',
  );
  if (r.code !== 0) throw new Error(`git log --numstat failed: ${r.stderr.trim()}`);
  for (const rec of r.stdout.split(RS)) {
    const nl = rec.indexOf('\n');
    const sha = (nl < 0 ? rec : rec.slice(0, nl)).trim();
    if (sha) out.set(sha, parseNumstat(nl < 0 ? '' : rec.slice(nl + 1)));
  }
  return out;
}

export function sumLines(parts: Iterable<Lines>): Lines {
  const total: Lines = { written: 0, deleted: 0 };
  for (const p of parts) {
    total.written += p.written;
    total.deleted += p.deleted;
  }
  return total;
}
