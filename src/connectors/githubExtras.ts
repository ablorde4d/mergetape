import { AGENT_REVIEWERS } from '../agents.js';
import { CONCURRENCY, gql, mapLimit, type GithubDeps } from './github.js';

export type RepoRef = { owner: string; name: string };
export type ExtrasInput = { repos: RepoRef[]; login: string; year: number; token: string };
type Deps = Pick<GithubDeps, 'fetch' | 'sleep'>;

/** GitHub returns at most this many files per pull request in one query; bigger PRs are counted as truncated. */
export const PR_FILES_LIMIT = 100;
/** GitHub search returns at most this many results per query, so merged PRs are searched a month at a time. */
const SEARCH_CAP = 1000;
const PAGE = 25;

const caller = (deps: Deps, token: string) => {
  const fetchImpl = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  return (query: string, variables: Record<string, unknown>) => gql(fetchImpl, sleep, token, query, variables, 'search');
};

const COUNT_QUERY = 'query($q: String!) { search(query: $q, type: ISSUE, first: 1) { issueCount } }';

/** B-sides: your pull requests created in the year and closed without merging, in the repos read. */
export async function countBSides(input: ExtrasInput, deps: Deps = {}): Promise<number> {
  const call = caller(deps, input.token);
  const window = `created:${input.year}-01-01..${input.year}-12-31`;
  const counts = await mapLimit(input.repos, CONCURRENCY, async (r) => {
    const q = `repo:${r.owner}/${r.name} is:pr author:${input.login} is:closed is:unmerged ${window}`;
    const body = await call(COUNT_QUERY, { q });
    return Number((body.data!.search as { issueCount?: number }).issueCount ?? 0);
  });
  return counts.reduce((a, b) => a + b, 0);
}

const FILES_QUERY = `query($q: String!, $after: String) {
  search(query: $q, type: ISSUE, first: ${PAGE}, after: $after) {
    issueCount
    pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest { number files(first: ${PR_FILES_LIMIT}) { totalCount nodes { path additions deletions } } } }
  }
}`;

export type PrFile = { path: string; additions: number; deletions: number };
type SearchPage = {
  issueCount: number;
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: ({ number?: number; files?: { totalCount: number; nodes: PrFile[] } } | null)[];
};

function months(year: number): [string, string][] {
  return Array.from({ length: 12 }, (_, m) => {
    const last = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const mm = String(m + 1).padStart(2, '0');
    return [`${year}-${mm}-01`, `${year}-${mm}-${String(last).padStart(2, '0')}`];
  });
}

/**
 * Files changed by your pull requests merged in the year, for line counts on clones without file
 * contents. Searched per repo per month, at most 4 queries in flight.
 */
export async function mergedPrFiles(
  input: ExtrasInput,
  deps: Deps = {},
): Promise<{ files: PrFile[]; prs: number; truncatedPrs: number; cappedMonths: number }> {
  const call = caller(deps, input.token);
  const windows = input.repos.flatMap((r) => months(input.year).map(([from, to]) => ({ r, from, to })));
  const results = await mapLimit(windows, CONCURRENCY, async ({ r, from, to }) => {
    const q = `repo:${r.owner}/${r.name} is:pr author:${input.login} is:merged merged:${from}..${to}`;
    const files: PrFile[] = [];
    let prs = 0;
    let truncated = 0;
    let capped = false;
    let after: string | null = null;
    for (;;) {
      const page = (await call(FILES_QUERY, { q, after })).data!.search as SearchPage;
      if (page.issueCount > SEARCH_CAP) capped = true;
      for (const node of page.nodes) {
        if (!node?.files) continue;
        prs++;
        if (node.files.totalCount > node.files.nodes.length) truncated++;
        files.push(...node.files.nodes);
      }
      if (!page.pageInfo.hasNextPage || !page.pageInfo.endCursor) break;
      after = page.pageInfo.endCursor;
    }
    return { files, prs, truncated, capped };
  });
  return {
    files: results.flatMap((x) => x.files),
    prs: results.reduce((a, x) => a + x.prs, 0),
    truncatedPrs: results.reduce((a, x) => a + x.truncated, 0),
    cappedMonths: results.filter((x) => x.capped).length,
  };
}

export type Reviews = { given: number; agentReviewedPrs: { agent: string; prs: number }[] };

/**
 * Reviews across GitHub, by search count only (exact even past the 1,000-result cap): pull requests
 * created in the year that you reviewed and didn't open, and for each known agent reviewer, your pull
 * requests it reviewed. One search for yours plus one per agent. A failed agent search is skipped and
 * named in `failed`; a failed search for yours throws.
 */
export async function countReviews(
  input: { login: string; year: number; token: string },
  deps: Deps = {},
): Promise<Reviews & { failed: string[] }> {
  const call = caller(deps, input.token);
  const window = `created:${input.year}-01-01..${input.year}-12-31`;
  const count = async (q: string) => Number(((await call(COUNT_QUERY, { q })).data!.search as { issueCount?: number }).issueCount ?? 0);
  const given = await count(`is:pr reviewed-by:${input.login} -author:${input.login} ${window}`);
  const failed: string[] = [];
  const byAgent = new Map<string, number>();
  await mapLimit([...AGENT_REVIEWERS], CONCURRENCY, async (r) => {
    try {
      const n = await count(`is:pr author:${input.login} reviewed-by:${r.login} ${window}`);
      if (n > 0) byAgent.set(r.agent, (byAgent.get(r.agent) ?? 0) + n);
    } catch {
      failed.push(r.login);
    }
  });
  const agentReviewedPrs = [...byAgent].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([agent, prs]) => ({ agent, prs }));
  return { given, agentReviewedPrs, failed: failed.sort() };
}

const VISIBILITY_QUERY = 'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { isPrivate } }';

/**
 * Which of these repositories GitHub says are public, one small query each. Anything GitHub doesn't
 * answer for (no access, not found, an error) counts as private.
 */
export async function publicRepoRefs(repos: RepoRef[], token: string, deps: Deps = {}): Promise<boolean[]> {
  const fetchImpl = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  return mapLimit(repos, CONCURRENCY, async (r) => {
    try {
      const body = await gql(fetchImpl, sleep, token, VISIBILITY_QUERY, { owner: r.owner, name: r.name });
      return (body.data!.repository as { isPrivate?: unknown }).isPrivate === false;
    } catch {
      return false;
    }
  });
}
