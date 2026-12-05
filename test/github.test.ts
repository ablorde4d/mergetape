import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { BATCH, githubConnector, parseGithubRemote, resolveToken } from '../src/connectors/github.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import type { PullRequestEvent } from '../src/events.js';
import { makeRepo } from './helpers/fixtureRepo.js';
import { readCommits } from '../src/connectors/git.js';

describe('parseGithubRemote', () => {
  it.each([
    ['git@github.com:example-org/example-app.git', { owner: 'example-org', repo: 'example-app' }],
    ['https://github.com/example-org/example-app', { owner: 'example-org', repo: 'example-app' }],
    ['https://github.com/example-org/example-app.git', { owner: 'example-org', repo: 'example-app' }],
    ['ssh://git@github.com/example-org/example-app.git', { owner: 'example-org', repo: 'example-app' }],
    ['https://x-access-token:abc@github.com/example-org/example-app.git', { owner: 'example-org', repo: 'example-app' }],
    ['https://gitlab.com/example-org/example-app.git', null],
    ['git@gitlab.com:example-org/example-app.git', null],
    ['/local/path/repo', null],
  ])('%s', (url, expected) => {
    expect(parseGithubRemote(url)).toEqual(expected);
  });
});

describe('resolveToken', () => {
  it('prefers GITHUB_TOKEN, then GH_TOKEN, then gh auth token', async () => {
    const gh = vi.fn(async () => 'from-gh');
    expect(await resolveToken({ GITHUB_TOKEN: 'a', GH_TOKEN: 'b' }, gh)).toBe('a');
    expect(await resolveToken({ GH_TOKEN: 'b' }, gh)).toBe('b');
    expect(await resolveToken({}, gh)).toBe('from-gh');
    expect(await resolveToken({}, async () => null)).toBeNull();
  });
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

type Pr = { number: number; login: string | null; merged?: boolean; type?: 'Bot' | 'User' };

/**
 * A fake GitHub GraphQL endpoint: answers the commit → PR and PR → author queries from tables,
 * and records each query it saw.
 */
function fakeGithub(byCommit: Record<string, Pr[]>, byNumber: Record<number, Pr> = {}) {
  const seen: { kind: 'commits' | 'authors' | 'viewer'; keys: string[]; vars: Record<string, unknown> }[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const impl = vi.fn<typeof fetch>(async (_url, init) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 1));
    inFlight--;
    const { query, variables } = JSON.parse(String(init!.body)) as { query: string; variables: Record<string, unknown> };
    if (query.includes('viewer')) {
      seen.push({ kind: 'viewer', keys: [], vars: {} });
      return json({ data: { viewer: { login: 'ada-example' } } });
    }
    const repository: Record<string, unknown> = {};
    if (query.includes('associatedPullRequests')) {
      const keys = [...query.matchAll(/(c\d+): object\(oid: "([0-9a-f]+)"\)/g)].map((m) => [m[1]!, m[2]!] as const);
      seen.push({ kind: 'commits', keys: keys.map((k) => k[1]), vars: variables });
      for (const [alias, sha] of keys) {
        const prs = byCommit[sha];
        repository[alias] = prs
          ? { associatedPullRequests: { nodes: prs.map((p) => ({ number: p.number, merged: p.merged ?? true, author: p.login === null ? null : { login: p.login, ...(p.type ? { __typename: p.type } : {}) } })) } }
          : null;
      }
    } else {
      const keys = [...query.matchAll(/(p\d+): pullRequest\(number: (\d+)\)/g)].map((m) => [m[1]!, Number(m[2])] as const);
      seen.push({ kind: 'authors', keys: keys.map((k) => String(k[1])), vars: variables });
      for (const [alias, n] of keys) {
        const p = byNumber[n];
        repository[alias] = p ? { number: n, author: p.login === null ? null : { login: p.login, ...(p.type ? { __typename: p.type } : {}) } } : null;
      }
    }
    return json({ data: { repository } });
  });
  return { impl, seen, maxInFlight: () => maxInFlight };
}

const claude = { author: 'Claude', email: 'noreply@anthropic.com' };
const ada = { author: 'Ada Example', email: 'ada@example.com' };

async function repoWithRemote(url: string | null, extra: Parameters<typeof makeRepo>[0] = []): Promise<string> {
  const dir = await makeRepo([{ ...ada, date: '2026-02-01T10:00:00+00:00', message: 'x', files: { a: '1' } }, ...extra]);
  if (url) execFileSync('git', ['remote', 'add', 'origin', url], { cwd: dir });
  return dir;
}

const agentShas = async (repo: string) =>
  (await readCommits(repo, 2026, () => {})).filter((c) => !c.isMerge && c.authorName === 'Claude').map((c) => c.sha);

function ctx(env: Record<string, string | undefined>, caveats: string[]): ConnectorContext {
  return {
    year: 2026,
    repos: [],
    identity: { names: ['Ada Example'], emails: ['ada@example.com'], githubLogins: ['ada-example'] },
    home: '/nonexistent',
    env,
    caveat: (t, d) => caveats.push(d ? `${t} | ${d}` : t),
  };
}

const noGh = async () => null;
const noSleep = async () => {};
const token = { GITHUB_TOKEN: 't' };
const fakeSha = (i: number) => i.toString(16).padStart(40, '0');

describe('githubConnector', () => {
  it('maps merge-commit PRs locally and asks GitHub only for their authors', async () => {
    const repo = await repoWithRemote('git@github.com:example-org/example-app.git', [
      { ...claude, date: '2026-03-02T09:00:00+00:00', message: 'Merge pull request #12 from ada/feature', files: { b: '1' }, merge: true },
    ]);
    const [sha] = await agentShas(repo);
    const gh = fakeGithub({}, { 12: { number: 12, login: 'ada-example' } });
    const caveats: string[] = [];
    const events = (await githubConnector([{ repoPath: repo, shas: [sha!] }], { fetch: gh.impl, runGh: noGh, sleep: noSleep }).collect(
      ctx(token, caveats),
    )) as PullRequestEvent[];
    expect(events).toEqual([{ kind: 'pr', repo: 'example-app', number: 12, authorLogin: 'ada-example', commitShas: [sha] }]);
    expect(gh.seen.map((q) => q.kind)).toEqual(['authors']);
    expect(gh.seen[0]!.vars).toEqual({ owner: 'example-org', name: 'example-app' });
    const [, init] = gh.impl.mock.calls[0]!;
    expect((init!.headers as Record<string, string>).Authorization).toBe('bearer t');
    expect(caveats).toEqual([]);
  });

  it("marks a pull request opened by an app's account, found either way; a person's, or an unknown kind, is left unmarked", async () => {
    const repo = await repoWithRemote('git@github.com:example-org/example-app.git', [
      { ...claude, date: '2026-03-02T09:00:00+00:00', message: 'Merge pull request #12 from example-org/agent-branch', files: { b: '1' }, merge: true },
      { ...claude, date: '2026-03-03T09:00:00+00:00', message: 'feat: squashed in', files: { c: '1' } },
      { ...claude, date: '2026-03-04T09:00:00+00:00', message: 'feat: by a person', files: { d: '1' } },
    ]);
    const shas = await agentShas(repo);
    const bySubject = Object.fromEntries((await readCommits(repo, 2026, () => {})).map((c) => [c.subject, c.sha]));
    const gh = fakeGithub(
      { [bySubject['feat: squashed in']!]: [{ number: 31, login: 'some-agent-app', type: 'Bot' }], [bySubject['feat: by a person']!]: [{ number: 32, login: 'ada-example', type: 'User' }] },
      { 12: { number: 12, login: 'some-agent-app', type: 'Bot' } },
    );
    const events = (await githubConnector([{ repoPath: repo, shas }], { fetch: gh.impl, runGh: noGh, sleep: noSleep }).collect(ctx(token, []))) as PullRequestEvent[];
    expect(events.map((e) => [e.number, e.authorLogin, e.authorIsBot])).toEqual([[12, 'some-agent-app', true], [31, 'some-agent-app', true], [32, 'ada-example', undefined]]);
    const queries = gh.impl.mock.calls.map(([, init]) => (JSON.parse(String(init!.body)) as { query: string }).query);
    expect(queries.every((q) => q.includes('author { __typename login }'))).toBe(true);
  });

  it('finds a rebase-merged commit through its associated pull requests', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app', [
      { ...claude, date: '2026-03-02T09:00:00+00:00', message: 'feat: rebased in', files: { b: '1' } },
    ]);
    const [sha] = await agentShas(repo);
    const gh = fakeGithub({ [sha!]: [{ number: 3, login: 'someone', merged: false }, { number: 7, login: 'ada-example' }] });
    const events = (await githubConnector([{ repoPath: repo, shas: [sha!] }], { fetch: gh.impl, runGh: noGh, sleep: noSleep }).collect(
      ctx(token, []),
    )) as PullRequestEvent[];
    expect(events).toEqual([{ kind: 'pr', repo: 'example-app', number: 7, authorLogin: 'ada-example', commitShas: [sha] }]);
    expect(gh.seen.map((q) => q.kind)).toEqual(['commits']);
  });

  it(`batches ${BATCH} commits per query and runs at most 4 queries at once`, async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const shas = Array.from({ length: BATCH * 5 + 1 }, (_, i) => fakeSha(i + 1));
    const gh = fakeGithub(Object.fromEntries(shas.map((s, i) => [s, [{ number: 100 + (i % 3), login: 'ada-example' }]])));
    const events = (await githubConnector([{ repoPath: repo, shas }], { fetch: gh.impl, runGh: noGh, sleep: noSleep }).collect(
      ctx(token, []),
    )) as PullRequestEvent[];
    expect(gh.seen).toHaveLength(6);
    expect(gh.seen.every((q) => q.keys.length <= BATCH)).toBe(true);
    expect(gh.maxInFlight()).toBeLessThanOrEqual(4);
    expect(gh.maxInFlight()).toBeGreaterThan(1);
    expect(events.map((e) => e.number)).toEqual([100, 101, 102]);
    expect(events.reduce((n, e) => n + e.commitShas.length, 0)).toBe(shas.length);
  });

  it('retries a 502 and a short rate limit with backoff', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const sha = fakeSha(1);
    const gh = fakeGithub({ [sha]: [{ number: 4, login: 'ada-example' }] });
    const flaky = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }))
      .mockResolvedValueOnce(json({ message: 'secondary rate limit' }, 403, { 'retry-after': '2' }))
      .mockImplementation(gh.impl);
    const sleeps: number[] = [];
    const events = await githubConnector([{ repoPath: repo, shas: [sha] }], {
      fetch: flaky,
      runGh: noGh,
      sleep: async (ms) => void sleeps.push(ms),
    }).collect(ctx(token, []));
    expect(events).toHaveLength(1);
    expect(sleeps).toEqual([1000, 2000]);
  });

  it('gives up on a long rate limit with a generic caveat and the detail apart', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const reset = Math.floor(Date.now() / 1000) + 3600;
    const limited = vi.fn<typeof fetch>(async () => json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }));
    const caveats: string[] = [];
    const sleeps: number[] = [];
    const events = await githubConnector([{ repoPath: repo, shas: [fakeSha(1), fakeSha(2)] }], {
      fetch: limited,
      runGh: noGh,
      sleep: async (ms) => void sleeps.push(ms),
    }).collect(ctx(token, caveats));
    expect(events).toEqual([]);
    expect(sleeps).toEqual([]);
    expect(caveats).toHaveLength(1);
    expect(caveats[0]).toMatch(/^GitHub rate limit or permission refusal; some agent-authored commits will show as unattributed \| example-app: HTTP 403 until/);
  });

  it('keeps partial data when a response carries errors too, and skips unknown commits', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const [a, b] = [fakeSha(1), fakeSha(2)];
    const impl = vi.fn<typeof fetch>(async () =>
      json({
        data: { repository: { c0: { associatedPullRequests: { nodes: [{ number: 9, merged: true, author: { login: 'bob-sample' } }] } }, c1: null } },
        errors: [{ message: 'Could not resolve to a commit' }],
      }),
    );
    const caveats: string[] = [];
    const events = await githubConnector([{ repoPath: repo, shas: [a, b] }], { fetch: impl, runGh: noGh, sleep: noSleep }).collect(ctx(token, caveats));
    expect(events).toEqual([{ kind: 'pr', repo: 'example-app', number: 9, authorLogin: 'bob-sample', commitShas: [a] }]);
    expect(caveats).toEqual([]);
  });

  it('turns network failures and GraphQL errors into generic caveats, raw text only in the detail', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const caveats: string[] = [];
    const failing = vi.fn<typeof fetch>().mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));
    expect(await githubConnector([{ repoPath: repo, shas: [fakeSha(1)] }], { fetch: failing, runGh: noGh, sleep: noSleep }).collect(ctx(token, caveats))).toEqual([]);
    expect(failing).toHaveBeenCalledTimes(4);
    const gqlError = vi.fn<typeof fetch>(async () => json({ data: { repository: null }, errors: [{ message: 'Could not resolve to a Repository' }] }));
    expect(await githubConnector([{ repoPath: repo, shas: [fakeSha(1)] }], { fetch: gqlError, runGh: noGh, sleep: noSleep }).collect(ctx(token, caveats))).toEqual([]);
    expect(caveats).toEqual([
      'GitHub could not be reached; some agent-authored commits will show as unattributed | example-app: getaddrinfo ENOTFOUND',
      'GitHub query failed; some agent-authored commits will show as unattributed | example-app: Could not resolve to a Repository',
    ]);
  });

  it('learns your login from the token when none was given', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const gh = fakeGithub({});
    const c = ctx(token, []);
    c.identity.githubLogins = [];
    await githubConnector([{ repoPath: repo, shas: [fakeSha(1)] }], { fetch: gh.impl, runGh: noGh, sleep: noSleep }).collect(c);
    expect(c.identity.githubLogins).toEqual(['ada-example']);
  });

  it('keeps PRs whose author account was deleted, with an empty login', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const gh = fakeGithub({ [fakeSha(1)]: [{ number: 3, login: null }] });
    const events = (await githubConnector([{ repoPath: repo, shas: [fakeSha(1)] }], { fetch: gh.impl, runGh: noGh, sleep: noSleep }).collect(
      ctx(token, []),
    )) as PullRequestEvent[];
    expect(events).toEqual([{ kind: 'pr', repo: 'example-app', number: 3, authorLogin: '', commitShas: [fakeSha(1)] }]);
  });

  it('without a token returns nothing and says agent commits will be unattributed', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const impl = vi.fn<typeof fetch>();
    const caveats: string[] = [];
    expect(await githubConnector([{ repoPath: repo, shas: [fakeSha(1)] }], { fetch: impl, runGh: noGh }).collect(ctx({}, caveats))).toEqual([]);
    expect(impl).not.toHaveBeenCalled();
    expect(caveats).toEqual(['GitHub not connected; agent-authored commits will show as unattributed']);
  });

  it('skips a repo whose remote is not on GitHub, or that has no remote, without calling GitHub', async () => {
    const gitlab = await repoWithRemote('git@gitlab.com:example-org/example-app.git');
    const none = await repoWithRemote(null);
    const impl = vi.fn<typeof fetch>();
    const caveats: string[] = [];
    const reqs = [gitlab, none].map((repoPath) => ({ repoPath, shas: [fakeSha(1)] }));
    expect(await githubConnector(reqs, { fetch: impl, runGh: noGh }).collect(ctx(token, caveats))).toEqual([]);
    expect(impl).not.toHaveBeenCalled();
    expect(caveats).toHaveLength(2);
    expect(caveats.every((c) => /^A repository's remote is not on GitHub/.test(c))).toBe(true);
  });
});
