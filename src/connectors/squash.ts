import { basename } from 'node:path';
import { agentOf, isBot, type AgentRule } from '../agents.js';
import type { CommitEvent, PullRequestEvent } from '../events.js';
import { isMe, type Identity } from '../identity.js';
import { localYear } from '../localTime.js';
import { branchAgent, claudeSessionsIn, coAuthorsIn, repoNameFromRemote, runGit } from './git.js';
import { CONCURRENCY, gql, mapLimit, parseGithubRemote, type GithubDeps, type GqlBody } from './github.js';

/** Pull requests per GraphQL query (aliases); each alias reads up to 100 of its commits. */
export const SQUASH_BATCH = 20;
const PAGE = 100;

/** One of your commits on the default branch that looks like a squash merge: one parent, subject ending "(#N)". */
export type SquashCandidate = { repoPath: string; sha: string; number: number; subject: string; authoredAt: string };

export type InnerCommit = {
  oid: string;
  authoredDate: string;
  message: string;
  parents: number;
  authorName: string;
  authorEmail: string;
};

/** A confirmed squash merge: the pull request GitHub says produced the candidate commit, with its own commits. */
export type SquashPr = {
  sha: string;
  number: number;
  repo: string;
  authorLogin: string;
  authorIsBot: boolean;
  headRefName: string | null;
  commits: InnerCommit[];
};

export type SquashFetch = {
  prs: SquashPr[];
  /** Candidates GitHub could not be asked about (an error, a remote not on GitHub); they count as today. */
  unread: number;
  /** What went wrong, for the caveat's detail (shown only at `full`). */
  detail: string | null;
  queries: number;
};

type CommitNode = {
  commit: {
    oid: string;
    authoredDate: string;
    message: string;
    parents?: { totalCount: number } | null;
    author?: { name?: string | null; email?: string | null; user?: { login: string } | null } | null;
  };
};
type CommitPage = { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: (CommitNode | null)[] | null };
type PrNode = {
  number: number;
  headRefName?: string | null;
  author?: { __typename?: string; login: string } | null;
  mergeCommit?: { oid: string } | null;
  commits: CommitPage;
};

const COMMIT_FIELDS =
  'pageInfo { hasNextPage endCursor } nodes { commit { oid authoredDate message parents { totalCount } author { name email user { login } } } }';
const REPO_VARS = 'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {';

const prQuery = (numbers: number[]) =>
  `${REPO_VARS}\n${numbers
    .map((n, i) => `  p${i}: pullRequest(number: ${n}) { number headRefName author { __typename login } mergeCommit { oid } commits(first: ${PAGE}) { ${COMMIT_FIELDS} } }`)
    .join('\n')}\n} }`;

const pageQuery = (pages: { number: number; after: string }[]) =>
  `${REPO_VARS}\n${pages
    .map((p, i) => `  p${i}: pullRequest(number: ${p.number}) { commits(first: ${PAGE}, after: ${JSON.stringify(p.after)}) { ${COMMIT_FIELDS} } }`)
    .join('\n')}\n} }`;

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

const inner = (nodes: CommitPage['nodes']): InnerCommit[] =>
  (nodes ?? []).filter((n): n is CommitNode => !!n?.commit).map(({ commit: c }) => ({
    oid: c.oid,
    authoredDate: c.authoredDate,
    message: c.message,
    parents: c.parents?.totalCount ?? 1,
    authorName: c.author?.name ?? '',
    authorEmail: c.author?.email ?? '',
  }));

const firstLine = (message: string) => message.split('\n', 1)[0]!.trim();

/**
 * Reads each candidate's pull request from GitHub: 20 per query, at most CONCURRENCY queries at once,
 * paging past 100 commits. A candidate is a squash merge only when the pull request's merge commit is
 * the candidate itself and none of its commits has the candidate's author time and subject (that is a
 * rebase merge, or a one-commit pull request). The first failure stops further queries; never throws.
 */
export async function fetchSquashes(candidates: SquashCandidate[], token: string, deps: GithubDeps = {}): Promise<SquashFetch> {
  const fetchImpl = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const out: SquashFetch = { prs: [], unread: 0, detail: null, queries: 0 };
  const byRepo = new Map<string, SquashCandidate[]>();
  for (const c of candidates) byRepo.set(c.repoPath, [...(byRepo.get(c.repoPath) ?? []), c]);

  type Job = { vars: { owner: string; name: string }; repo: string; batch: SquashCandidate[] };
  const jobs: Job[] = [];
  for (const [repoPath, cands] of byRepo) {
    const remote = await runGit(repoPath, ['remote', 'get-url', 'origin']);
    const repo = (remote.code === 0 && repoNameFromRemote(remote.stdout)) || basename(repoPath);
    const gh = remote.code === 0 ? parseGithubRemote(remote.stdout) : null;
    if (!gh) {
      out.unread += cands.length;
      out.detail ??= `${repo}: not on GitHub`;
      continue;
    }
    for (const batch of chunks(cands, SQUASH_BATCH)) jobs.push({ vars: { owner: gh.owner, name: gh.repo }, repo, batch });
  }

  let failed = false;
  const call = async (query: string, vars: Record<string, unknown>, repo: string): Promise<Record<string, unknown> | null> => {
    if (failed) return null;
    out.queries++;
    try {
      return (await gql(fetchImpl, sleep, token, query, vars)).data!.repository as Record<string, unknown>;
    } catch (err) {
      failed = true;
      out.detail ??= `${repo}: ${(err as { detail?: string }).detail ?? (err as Error).message}`;
      return null;
    }
  };

  type Open = { pr: SquashPr; candidate: SquashCandidate; next: string | null; vars: Job['vars'] };
  const open: Open[] = [];
  await mapLimit(jobs, CONCURRENCY, async (job) => {
    const repo = await call(prQuery(job.batch.map((c) => c.number)), job.vars, job.repo);
    if (!repo) {
      out.unread += job.batch.length;
      return;
    }
    job.batch.forEach((candidate, i) => {
      const node = repo[`p${i}`] as PrNode | null | undefined;
      if (!node?.commits || node.mergeCommit?.oid !== candidate.sha) return;
      const pr: SquashPr = {
        sha: candidate.sha,
        number: candidate.number,
        repo: job.repo,
        authorLogin: node.author?.login ?? '',
        authorIsBot: node.author?.__typename === 'Bot',
        headRefName: node.headRefName ?? null,
        commits: inner(node.commits.nodes),
      };
      open.push({ pr, candidate, next: node.commits.pageInfo?.hasNextPage ? node.commits.pageInfo.endCursor : null, vars: job.vars });
    });
  });

  // Pull requests with more than 100 commits: the next page of each, 20 per query, until none is left.
  for (let paging = open.filter((o) => o.next); paging.length; paging = paging.filter((o) => o.next)) {
    const groups = new Map<string, Open[]>();
    for (const o of paging) groups.set(`${o.vars.owner}/${o.vars.name}`, [...(groups.get(`${o.vars.owner}/${o.vars.name}`) ?? []), o]);
    await mapLimit([...groups.values()].flatMap((g) => chunks(g, SQUASH_BATCH)), CONCURRENCY, async (batch) => {
      const repo = await call(pageQuery(batch.map((o) => ({ number: o.pr.number, after: o.next! }))), batch[0]!.vars, batch[0]!.pr.repo);
      batch.forEach((o, i) => {
        const page = (repo?.[`p${i}`] as { commits?: CommitPage } | null | undefined)?.commits;
        if (!page) {
          o.next = null;
          o.pr.commits = [];
          if (repo) return; // GitHub answered, without this pull request: not confirmed.
          out.unread++;
          return;
        }
        o.pr.commits.push(...inner(page.nodes));
        o.next = page.pageInfo?.hasNextPage ? page.pageInfo.endCursor : null;
      });
    });
  }

  for (const { pr, candidate } of open) {
    if (pr.commits.length === 0) continue;
    const at = Date.parse(candidate.authoredAt);
    const subject = firstLine(candidate.subject);
    if (pr.commits.some((c) => Date.parse(c.authoredDate) === at && firstLine(c.message) === subject)) continue;
    out.prs.push(pr);
  }
  return out;
}

export type Expansion = {
  /** The commits read, with each expanded squash commit marked and the commits inside it added. */
  commits: CommitEvent[];
  /** The pull requests behind expanded squash commits, so agent-authored commits inside them find their owner. */
  prs: PullRequestEvent[];
  /** Commits inside a pull request whose branch an agent's cloud product created: commit → agent. */
  branches: Map<string, string>;
  /** Pull requests expanded, and the commits added in their place. */
  expanded: number;
  added: number;
};

/**
 * Replaces each confirmed squash commit by the commits inside its pull request: yours and your agents',
 * each at its own author time and kept only when that falls in `year`, never twice (by commit ID).
 * Teammates' commits are dropped. A squash commit with none of yours or your agents' inside is left as it was.
 */
export function expandSquashes(
  commits: CommitEvent[],
  prs: SquashPr[],
  opts: { year: number; identity: Identity; extraAgents?: AgentRule[]; ownNames?: string[] },
): Expansion {
  const extra = opts.extraAgents ?? [];
  const seen = new Set(commits.map((c) => c.sha));
  const bySha = new Map(commits.map((c) => [c.sha, c]));
  const out: Expansion = { commits: [], prs: [], branches: new Map(), expanded: 0, added: 0 };
  const marked = new Map<string, number>();
  const added: CommitEvent[] = [];
  for (const pr of prs) {
    const squash = bySha.get(pr.sha);
    if (!squash || marked.has(pr.sha)) continue;
    const agent = pr.headRefName ? branchAgent(pr.headRefName, opts.ownNames) : null;
    const agentShas: string[] = [];
    let ours = 0;
    for (const c of pr.commits) {
      if (isBot(c.authorName, c.authorEmail, extra)) continue;
      const mine = isMe(opts.identity, c.authorName, c.authorEmail);
      const byAgent = !mine && agentOf(c.authorName, c.authorEmail, extra) !== null;
      if (!mine && !byAgent) continue;
      ours++;
      if (seen.has(c.oid) || localYear(c.authoredDate) !== String(opts.year)) continue;
      seen.add(c.oid);
      const [subject = '', ...rest] = c.message.split('\n');
      const body = rest.join('\n');
      const sessions = claudeSessionsIn(c.message);
      added.push({
        kind: 'commit',
        repo: squash.repo,
        ...(squash.repoKey === undefined ? {} : { repoKey: squash.repoKey }),
        sha: c.oid,
        subject: subject.trim(),
        authorName: c.authorName,
        authorEmail: c.authorEmail,
        authoredAt: c.authoredDate,
        isMerge: c.parents > 1,
        coAuthors: coAuthorsIn(body),
        files: [],
        ...(sessions.length ? { claudeSessions: sessions } : {}),
        viaSquashOf: pr.sha,
      });
      if (byAgent) agentShas.push(c.oid);
      if (agent) out.branches.set(c.oid, agent);
    }
    if (ours === 0) continue;
    marked.set(pr.sha, pr.number);
    out.expanded++;
    if (agentShas.length) {
      out.prs.push({ kind: 'pr', repo: pr.repo, number: pr.number, authorLogin: pr.authorLogin, ...(pr.authorIsBot ? { authorIsBot: true } : {}), commitShas: agentShas });
    }
  }
  out.added = added.filter((c) => !c.isMerge).length;
  out.commits = [...commits.map((c) => (marked.has(c.sha) ? { ...c, squashedInto: marked.get(c.sha)! } : c)), ...added];
  return out;
}
