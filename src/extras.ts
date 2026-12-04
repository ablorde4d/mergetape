import { runGit } from './connectors/git.js';
import { parseGithubRemote, resolveToken, viewerLogin, type GithubDeps } from './connectors/github.js';
import { countBSides, countReviews, mergedPrFiles, publicRepoRefs, type RepoRef, type Reviews } from './connectors/githubExtras.js';
import type { Identity } from './identity.js';
import { isPartialClone, localLineRows, rowsFromFiles, sumRows, topContributors, type Contributors, type Lines, type NumstatRow } from './lines.js';

export type GithubAccess = { token: string; login: string | null };
type Caveat = (text: string, detail?: string) => void;

/**
 * The GitHub token and your login, looked up once and shared by every GitHub reader.
 * A login found from the token is added to `identity`, as the PR lookup does.
 */
export function githubAccess(
  env: Record<string, string | undefined>,
  identity: Identity,
  deps: GithubDeps,
): () => Promise<GithubAccess | null> {
  let pending: Promise<GithubAccess | null> | null = null;
  return () =>
    (pending ??= (async () => {
      const token = await resolveToken(env, deps.runGh);
      if (!token) return null;
      let login = identity.githubLogins[0] ?? null;
      if (!login) {
        login = await viewerLogin(deps.fetch ?? fetch, token);
        if (login && !identity.githubLogins.includes(login)) identity.githubLogins.push(login);
      }
      return { token, login };
    })());
}

export async function repoRef(repoPath: string): Promise<RepoRef | null> {
  const r = await runGit(repoPath, ['remote', 'get-url', 'origin']);
  const gh = r.code === 0 ? parseGithubRemote(r.stdout) : null;
  return gh && { owner: gh.owner, name: gh.repo };
}

async function refsOf(paths: string[]): Promise<RepoRef[]> {
  const seen = new Map<string, RepoRef>();
  for (const p of paths) {
    const ref = await repoRef(p);
    if (ref) seen.set(`${ref.owner}/${ref.name}`.toLowerCase(), ref);
  }
  return [...seen.values()];
}

/** B-sides across the GitHub repos read; null when GitHub isn't available or the repos aren't on it. */
export async function readBSides(
  repoPaths: string[],
  year: number,
  access: () => Promise<GithubAccess | null>,
  deps: GithubDeps,
  caveat: Caveat,
): Promise<number | null> {
  const repos = await refsOf(repoPaths);
  if (repos.length === 0) return null;
  const a = await access();
  if (!a?.login) return null;
  try {
    return await countBSides({ repos, login: a.login, year, token: a.token }, deps);
  } catch (err) {
    caveat('Closed pull requests could not be counted; the B-sides card is skipped', (err as Error).message);
    return null;
  }
}

/**
 * The repository paths GitHub says are public, looked up once per run. Repos not on GitHub, no token,
 * or any error: private.
 */
export async function readPublicRepos(repoPaths: string[], access: () => Promise<GithubAccess | null>, deps: GithubDeps): Promise<Set<string>> {
  const refs = await Promise.all(repoPaths.map(repoRef));
  const onGithub = repoPaths.flatMap((p, i) => (refs[i] ? [{ path: p, ref: refs[i]! }] : []));
  if (onGithub.length === 0) return new Set();
  const a = await access();
  if (!a) return new Set();
  const open = await publicRepoRefs(onGithub.map((x) => x.ref), a.token, deps);
  return new Set(onGithub.filter((_, i) => open[i]).map((x) => x.path));
}

/** Reviews you gave and your agents gave you; null when GitHub isn't available or your search fails. */
export async function readReviews(
  year: number,
  access: () => Promise<GithubAccess | null>,
  deps: GithubDeps,
  caveat: Caveat,
): Promise<Reviews | null> {
  const a = await access();
  if (!a?.login) return null;
  try {
    const r = await countReviews({ login: a.login, year, token: a.token }, deps);
    if (r.failed.length) caveat('Some agent reviewers could not be searched and are left off the reviews card', r.failed.join(', '));
    return { given: r.given, agentReviewedPrs: r.agentReviewedPrs };
  } catch (err) {
    caveat('Reviews could not be counted; the reviews card is skipped', (err as Error).message);
    return null;
  }
}

export type LinesSource = {
  /** Per-commit counted file rows for repos with file history; summed over your counted commits later. */
  perSha: Map<string, NumstatRow[]>;
  /** Your merged pull requests' file rows, for blob-less clones. */
  fromGithub: NumstatRow[] | null;
};

const SKIPPED = 'Lines of code need full file history or GitHub; the lines card is skipped';

/**
 * Lines written and deleted. Repos with file history: `git log --numstat` over the candidate commits.
 * Blob-less (partial) clones: your merged pull requests' files on GitHub. If a partial clone can't be
 * read either way, the card is skipped rather than shown low.
 */
export async function readLinesOfCode(
  shasByRepo: Map<string, string[]>,
  year: number,
  access: () => Promise<GithubAccess | null>,
  deps: GithubDeps,
  caveat: Caveat,
): Promise<LinesSource | null> {
  const perSha = new Map<string, NumstatRow[]>();
  const partial: string[] = [];
  for (const [repo, shas] of shasByRepo) {
    if (await isPartialClone(repo)) {
      partial.push(repo);
      continue;
    }
    try {
      for (const [sha, rows] of await localLineRows(repo, shas)) perSha.set(sha, rows);
    } catch (err) {
      caveat(SKIPPED, (err as Error).message);
      return null;
    }
  }
  if (partial.length === 0) return { perSha, fromGithub: null };

  const repos = await refsOf(partial);
  const a = await access();
  if (repos.length < partial.length || !a?.login) {
    caveat(SKIPPED);
    return null;
  }
  try {
    const got = await mergedPrFiles({ repos, login: a.login, year, token: a.token }, deps);
    if (got.truncatedPrs > 0) caveat('Lines of code leave out files past the first 100 of very large pull requests');
    if (got.cappedMonths > 0) caveat('Lines of code may be low: GitHub search returns at most 1,000 pull requests a month');
    return { perSha, fromGithub: rowsFromFiles(got.files) };
  } catch (err) {
    caveat(SKIPPED, (err as Error).message);
    return null;
  }
}

/** The counted rows behind your total: local rows for your counted commits, plus the GitHub part. */
function countedRows(src: LinesSource, countedShas: Iterable<string>): NumstatRow[] {
  const rows: NumstatRow[] = [];
  for (const sha of countedShas) rows.push(...(src.perSha.get(sha) ?? []));
  return src.fromGithub ? [...rows, ...src.fromGithub] : rows;
}

/** Your total: local counts for your counted commits, plus the GitHub part. */
export function totalLines(src: LinesSource | null, countedShas: Iterable<string>): Lines | null {
  return src ? sumRows(countedRows(src, countedShas)) : null;
}

/** What contributes most to your "lines written": for the terminal at `full` only. */
export function linesContributors(src: LinesSource | null, countedShas: Iterable<string>): Contributors | null {
  return src ? topContributors(countedRows(src, countedShas)) : null;
}
