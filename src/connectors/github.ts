import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import type { PullRequestEvent } from '../events.js';
import { runGit } from './git.js';
import type { Connector, ConnectorContext } from './types.js';

const API = 'https://api.github.com/graphql';
const UNATTRIBUTED = 'agent-authored commits will show as unattributed';

const QUERY = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: MERGED, first: 100, after: $after, orderBy: {field: UPDATED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        author { login }
        mergedAt
        updatedAt
        commits(first: 100) { totalCount nodes { commit { oid } } }
      }
    }
  }
}`;

type PrNode = {
  number: number;
  author: { login: string } | null;
  mergedAt: string | null;
  updatedAt: string;
  commits: { totalCount: number; nodes: { commit: { oid: string } }[] };
};
type PrPage = { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: PrNode[] };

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

class StopPaging extends Error {
  constructor(readonly text: string, readonly detail: string) {
    super(text);
  }
}

async function fetchPage(
  fetchImpl: typeof fetch,
  token: string,
  vars: { owner: string; name: string; after: string | null },
  label: string,
): Promise<PrPage> {
  let res: Response;
  try {
    res = await fetchImpl(API, {
      method: 'POST',
      headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'mergetape' },
      body: JSON.stringify({ query: QUERY, variables: vars }),
    });
  } catch (err) {
    throw new StopPaging(`GitHub could not be reached; ${UNATTRIBUTED}`, `${label}: ${(err as Error).message}`);
  }
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset'));
    const when = Number.isFinite(reset) && reset > 0 ? ` until ${new Date(reset * 1000).toISOString()}` : '';
    throw new StopPaging(
      `GitHub rate limit or permission refusal; pull requests were only partly read and some ${UNATTRIBUTED}`,
      `${label}${when}`,
    );
  }
  if (!res.ok) {
    throw new StopPaging(`GitHub returned an error; ${UNATTRIBUTED}`, `${label}: HTTP ${res.status}`);
  }
  const body = (await res.json()) as { data?: { repository?: { pullRequests?: PrPage } | null }; errors?: { message: string }[] };
  const prs = body.data?.repository?.pullRequests;
  if (body.errors?.length || !prs) {
    const msg = body.errors?.map((e) => e.message).join('; ') ?? 'no data';
    throw new StopPaging(`GitHub query failed; ${UNATTRIBUTED}`, `${label}: ${msg}`);
  }
  return prs;
}

async function readRepoPrs(
  fetchImpl: typeof fetch,
  token: string,
  repoPath: string,
  ctx: ConnectorContext,
): Promise<PullRequestEvent[]> {
  const label = basename(repoPath);
  const remote = await runGit(repoPath, ['remote', 'get-url', 'origin']);
  const gh = remote.code === 0 ? parseGithubRemote(remote.stdout) : null;
  if (!gh) {
    ctx.caveat(`A repository's remote is not on GitHub; ${UNATTRIBUTED}`, label);
    return [];
  }
  const startOfYear = `${ctx.year}-01-01`;
  const year = String(ctx.year);
  const out: PullRequestEvent[] = [];
  let partlyRead = false;
  let after: string | null = null;
  try {
    for (;;) {
      const page = await fetchPage(fetchImpl, token, { owner: gh.owner, name: gh.repo, after }, label);
      for (const n of page.nodes) {
        if (!n.mergedAt || n.mergedAt.slice(0, 4) !== year) continue;
        if (n.commits.totalCount > n.commits.nodes.length) partlyRead = true;
        out.push({
          kind: 'pr',
          repo: label,
          number: n.number,
          authorLogin: n.author?.login ?? '',
          mergedAt: n.mergedAt,
          commitShas: n.commits.nodes.map((c) => c.commit.oid),
        });
      }
      const last = page.nodes[page.nodes.length - 1];
      if (!page.pageInfo.hasNextPage || !page.pageInfo.endCursor || !last || last.updatedAt < startOfYear) break;
      after = page.pageInfo.endCursor;
    }
  } catch (err) {
    if (!(err instanceof StopPaging)) throw err;
    ctx.caveat(err.text, err.detail);
  }
  if (partlyRead) ctx.caveat('Some very large pull requests were only partly read', label);
  return out;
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

/** Merged pull requests for each repo, so agent-authored commits can be credited to the PR author. */
export function githubConnector(
  fetchImpl: typeof fetch = fetch,
  runGh: () => Promise<string | null> = ghAuthToken,
): Connector {
  return {
    id: 'github',
    async collect(ctx) {
      const token = await resolveToken(ctx.env, runGh);
      if (!token) {
        ctx.caveat(`GitHub not connected; ${UNATTRIBUTED}`);
        return [];
      }
      if (ctx.identity.githubLogins.length === 0) {
        const login = await viewerLogin(fetchImpl, token);
        if (login) ctx.identity.githubLogins.push(login);
        else ctx.caveat('Could not tell your GitHub login; pass --github-login so agent commits in your pull requests count as yours');
      }
      const all: PullRequestEvent[] = [];
      for (const repo of ctx.repos) all.push(...(await readRepoPrs(fetchImpl, token, repo, ctx)));
      return all;
    },
  };
}
