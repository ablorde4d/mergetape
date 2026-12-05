import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import type { PullRequestEvent } from '../events.js';
import { prNumbersFromMerges, repoNameFromRemote, runGit } from './git.js';
import type { Connector, ConnectorContext } from './types.js';

const API = 'https://api.github.com/graphql';
const UNATTRIBUTED = 'agent-authored commits will show as unattributed';
const SOME_UNATTRIBUTED = `some ${UNATTRIBUTED}`;

/** Commits per GraphQL query (aliases), queries in flight at once, and retries per query. */
export const BATCH = 50;
export const CONCURRENCY = 4;
const RETRIES = 3;
/** A rate-limit reset further away than this is not waited for. */
const MAX_WAIT_MS = 60_000;

/** The agent-authored commits of one repo that still need an owner. */
export type PrLookup = { repoPath: string; shas: string[] };

export type GithubDeps = {
  fetch?: typeof fetch;
  runGh?: () => Promise<string | null>;
  sleep?: (ms: number) => Promise<void>;
};

export function parseGithubRemote(url: string): { owner: string; repo: string } | null {
  const m =
    /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return m ? { owner: m[1]!, repo: m[2]! } : null;
}

function ghAuthToken(): Promise<string | null> {
  return new Promise((resolve) => {
    let out = '';
    try {
      const child = spawn('gh', ['auth', 'token'], { stdio: ['ignore', 'pipe', 'ignore'] });
      child.stdout.on('data', (b: Buffer) => (out += b.toString('utf8')));
      child.on('error', () => resolve(null));
      child.on('close', (code) => resolve(code === 0 && out.trim() ? out.trim() : null));
    } catch {
      resolve(null);
    }
  });
}

export async function resolveToken(
  env: Record<string, string | undefined>,
  runGh: () => Promise<string | null> = ghAuthToken,
): Promise<string | null> {
  return env.GITHUB_TOKEN?.trim() || env.GH_TOKEN?.trim() || (await runGh());
}

export class GithubError extends Error {
  constructor(readonly text: string, readonly detail: string) {
    super(text);
  }
}

export type GqlBody = { data?: Record<string, unknown> | null; errors?: { message: string }[] };
type RepoBody = { data?: { repository?: Record<string, unknown> | null } | null };

/**
 * One GraphQL call with retries on 502/503/504, network errors and short rate-limit waits.
 * `root` is the top-level field the answer must carry (`repository`, `search`).
 */
export async function gql(
  fetchImpl: typeof fetch,
  sleep: (ms: number) => Promise<void>,
  token: string,
  query: string,
  variables: Record<string, unknown>,
  root = 'repository',
): Promise<GqlBody> {
  for (let attempt = 0; ; attempt++) {
    const backoff = 1000 * 2 ** attempt;
    const last = attempt >= RETRIES;
    let res: Response;
    try {
      res = await fetchImpl(API, {
        method: 'POST',
        headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'mergetape' },
        body: JSON.stringify({ query, variables }),
      });
    } catch (err) {
      if (last) throw new GithubError('GitHub could not be reached', (err as Error).message);
      await sleep(backoff);
      continue;
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      if (last) throw new GithubError('GitHub returned an error', `HTTP ${res.status}`);
      await sleep(backoff);
      continue;
    }
    if (res.status === 403 || res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const reset = Number(res.headers.get('x-ratelimit-reset'));
      const wait =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Number.isFinite(reset) && reset > 0
            ? reset * 1000 - Date.now()
            : backoff;
      if (last || wait > MAX_WAIT_MS) {
        const until = Number.isFinite(reset) && reset > 0 ? ` until ${new Date(reset * 1000).toISOString()}` : '';
        throw new GithubError('GitHub rate limit or permission refusal', `HTTP ${res.status}${until}`);
      }
      await sleep(Math.max(wait, 0));
      continue;
    }
    if (!res.ok) throw new GithubError('GitHub returned an error', `HTTP ${res.status}`);
    const body = (await res.json()) as GqlBody;
    // Aliased queries can carry data and errors together; keep whatever data came back.
    if (!body.data?.[root]) {
      throw new GithubError('GitHub query failed', body.errors?.map((e) => e.message).join('; ') ?? 'no data');
    }
    return body;
  }
}

/** Runs `fn` over `items`, at most `limit` at once, keeping input order in the result. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

const SHA = /^[0-9a-f]{40}$/;
const REPO_VARS = 'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {';

const commitsQuery = (shas: string[]) =>
  `${REPO_VARS}\n${shas
    .map(
      (sha, i) =>
        `  c${i}: object(oid: "${sha}") { ... on Commit { associatedPullRequests(first: 5) { nodes { number merged author { __typename login } } } } }`,
    )
    .join('\n')}\n} }`;

const authorsQuery = (numbers: number[]) =>
  `${REPO_VARS}\n${numbers.map((n, i) => `  p${i}: pullRequest(number: ${n}) { number author { __typename login } }`).join('\n')}\n} }`;

type PrNode = { number: number; merged?: boolean; author: { login: string; __typename?: string } | null };
type Found = { number: number; login: string; isBot: boolean };
const isBotAccount = (pr: PrNode) => pr.author?.__typename === 'Bot';

async function lookupRepo(
  ctx: ConnectorContext,
  req: PrLookup,
  call: (query: string, vars: Record<string, unknown>) => Promise<GqlBody & RepoBody>,
): Promise<PullRequestEvent[]> {
  const remote = await runGit(req.repoPath, ['remote', 'get-url', 'origin']);
  const label = (remote.code === 0 && repoNameFromRemote(remote.stdout)) || basename(req.repoPath);
  const gh = remote.code === 0 ? parseGithubRemote(remote.stdout) : null;
  if (!gh) {
    ctx.caveat(`A repository's remote is not on GitHub; ${UNATTRIBUTED}`, label);
    return [];
  }
  const vars = { owner: gh.owner, name: gh.repo };
  let failed: GithubError | null = null;
  const guarded = async <R>(fn: () => Promise<R>): Promise<R | null> => {
    if (failed) return null;
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof GithubError)) throw err;
      failed ??= err;
      return null;
    }
  };

  // 1. Locally, from "Merge pull request #N" merge commits.
  const local = await prNumbersFromMerges(req.repoPath);
  const shasByNumber = new Map<number, string[]>();
  const remaining: string[] = [];
  for (const sha of req.shas) {
    const n = local.get(sha);
    if (n === undefined) remaining.push(sha);
    else shasByNumber.set(n, [...(shasByNumber.get(n) ?? []), sha]);
  }

  // 2. The rest (squash and rebase merges, merges outside the window) by commit, batched.
  const found = new Map<number, Found & { shas: string[] }>();
  await mapLimit(chunks(remaining.filter((s) => SHA.test(s)), BATCH), CONCURRENCY, (batch) =>
    guarded(async () => {
      const repo = (await call(commitsQuery(batch), vars)).data!.repository!;
      batch.forEach((sha, i) => {
        const nodes = ((repo[`c${i}`] as { associatedPullRequests?: { nodes?: PrNode[] } } | null)?.associatedPullRequests?.nodes ?? []).filter(Boolean);
        const pr = nodes.find((n) => n.merged) ?? nodes[0];
        if (!pr) return;
        const f = found.get(pr.number) ?? { number: pr.number, login: pr.author?.login ?? '', isBot: isBotAccount(pr), shas: [] };
        f.shas.push(sha);
        found.set(pr.number, f);
      });
    }),
  );

  // 3. Authors only for the PR numbers found locally, batched.
  const authors = new Map<number, { login: string; isBot: boolean }>();
  await mapLimit(chunks([...shasByNumber.keys()], BATCH), CONCURRENCY, (batch) =>
    guarded(async () => {
      const repo = (await call(authorsQuery(batch), vars)).data!.repository!;
      batch.forEach((n, i) => {
        const pr = repo[`p${i}`] as PrNode | null;
        if (pr) authors.set(n, { login: pr.author?.login ?? '', isBot: isBotAccount(pr) });
      });
    }),
  );

  if (failed) {
    const f = failed as GithubError;
    ctx.caveat(`${f.text}; ${SOME_UNATTRIBUTED}`, `${label}: ${f.detail}`);
  }

  const out: PullRequestEvent[] = [];
  for (const [number, shas] of shasByNumber) {
    const author = authors.get(number);
    if (author) out.push({ kind: 'pr', repo: label, number, authorLogin: author.login, ...(author.isBot ? { authorIsBot: true } : {}), commitShas: shas });
  }
  for (const f of found.values()) {
    const prior = out.find((p) => p.number === f.number);
    if (prior) prior.commitShas.push(...f.shas);
    else out.push({ kind: 'pr', repo: label, number: f.number, authorLogin: f.login, ...(f.isBot ? { authorIsBot: true } : {}), commitShas: f.shas });
  }
  return out.sort((a, b) => a.number - b.number);
}

/** The login that owns `token`, used as your GitHub identity when --github-login isn't given. */
export async function viewerLogin(fetchImpl: typeof fetch, token: string): Promise<string | null> {
  try {
    const res = await fetchImpl(API, {
      method: 'POST',
      headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'mergetape' },
      body: JSON.stringify({ query: 'query { viewer { login } }' }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { viewer?: { login?: string } } };
    return body.data?.viewer?.login ?? null;
  } catch {
    return null;
  }
}

/**
 * Finds the pull request each still-unowned agent-authored commit landed in, so it can be credited
 * to the PR's author. Local merge commits first, then GitHub's commit → PR lookup, then PR authors.
 */
export function githubConnector(requests: PrLookup[], deps: GithubDeps = {}): Connector {
  const fetchImpl = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  return {
    id: 'github',
    async collect(ctx) {
      const token = await resolveToken(ctx.env, deps.runGh ?? ghAuthToken);
      if (!token) {
        ctx.caveat(`GitHub not connected; ${UNATTRIBUTED}`);
        return [];
      }
      if (ctx.identity.githubLogins.length === 0) {
        const login = await viewerLogin(fetchImpl, token);
        if (login) ctx.identity.githubLogins.push(login);
        else ctx.caveat('Could not tell your GitHub login; pass --github-login so agent commits in your pull requests count as yours');
      }
      const call = (query: string, vars: Record<string, unknown>) => gql(fetchImpl, sleep, token, query, vars) as Promise<GqlBody & RepoBody>;
      const all: PullRequestEvent[] = [];
      for (const req of requests) if (req.shas.length) all.push(...(await lookupRepo(ctx, req, call)));
      return all;
    },
  };
}
