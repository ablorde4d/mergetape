import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { githubConnector, parseGithubRemote, resolveToken } from '../src/connectors/github.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import type { PullRequestEvent } from '../src/events.js';
import { makeRepo } from './helpers/fixtureRepo.js';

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

type PrNode = { number: number; login: string | null; mergedAt: string; updatedAt: string; shas: string[]; total?: number };

function page(nodes: PrNode[], hasNextPage: boolean, endCursor: string | null) {
  return {
    data: {
      repository: {
        pullRequests: {
          pageInfo: { hasNextPage, endCursor },
          nodes: nodes.map((n) => ({
            number: n.number,
            author: n.login === null ? null : { login: n.login },
            mergedAt: n.mergedAt,
            updatedAt: n.updatedAt,
            commits: { totalCount: n.total ?? n.shas.length, nodes: n.shas.map((oid) => ({ commit: { oid } })) },
          })),
        },
      },
    },
  };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

async function repoWithRemote(url: string | null): Promise<string> {
  const dir = await makeRepo([
    { author: 'Ada Example', email: 'ada@example.com', date: '2026-02-01T10:00:00+00:00', message: 'x', files: { a: '1' } },
  ]);
  if (url) execFileSync('git', ['remote', 'add', 'origin', url], { cwd: dir });
  return dir;
}

function ctx(repos: string[], env: Record<string, string | undefined>, caveats: string[]): ConnectorContext {
  return {
    year: 2026,
    repos,
    identity: { names: ['Ada Example'], emails: ['ada@example.com'], githubLogins: ['ada-example'] },
    home: '/nonexistent',
    env,
    caveat: (m) => caveats.push(m),
  };
}

const noGh = async () => null;

describe('githubConnector', () => {
  it('pages through merged PRs and stops once a page ends before the year', async () => {
    const repo = await repoWithRemote('git@github.com:example-org/example-app.git');
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json(
          page(
            [
              { number: 9, login: 'ada-example', mergedAt: '2027-01-02T00:00:00Z', updatedAt: '2027-01-02T00:00:00Z', shas: ['s9'] },
              { number: 8, login: 'ada-example', mergedAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z', shas: ['s8a', 's8b'] },
            ],
            true,
            'c1',
          ),
        ),
      )
      .mockResolvedValueOnce(
        json(
          page(
            [
              { number: 7, login: 'bob-sample', mergedAt: '2026-03-01T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z', shas: ['s7'] },
              { number: 6, login: 'ada-example', mergedAt: '2025-12-01T00:00:00Z', updatedAt: '2025-12-30T00:00:00Z', shas: ['s6'] },
            ],
            true,
            'c2',
          ),
        ),
      );
    const caveats: string[] = [];
    const events = (await githubConnector(fetchImpl, noGh).collect(ctx([repo], { GITHUB_TOKEN: 't' }, caveats))) as PullRequestEvent[];
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(events.map((e) => e.number)).toEqual([8, 7]);
    expect(events[0]).toMatchObject({ kind: 'pr', authorLogin: 'ada-example', commitShas: ['s8a', 's8b'] });
    const [, init] = fetchImpl.mock.calls[0]!;
    expect((init!.headers as Record<string, string>).Authorization).toBe('bearer t');
    const body = JSON.parse(String(init!.body));
    expect(body.variables).toMatchObject({ owner: 'example-org', name: 'example-app' });
    expect(JSON.parse(String(fetchImpl.mock.calls[1]![1]!.body)).variables.after).toBe('c1');
    expect(caveats).toEqual([]);
  });

  it('learns your login from the token when none was given', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ data: { viewer: { login: 'ada-example' } } }))
      .mockResolvedValueOnce(json(page([], false, null)));
    const c = ctx([repo], { GITHUB_TOKEN: 't' }, []);
    c.identity.githubLogins = [];
    await githubConnector(fetchImpl, noGh).collect(c);
    expect(c.identity.githubLogins).toEqual(['ada-example']);
  });

  it('stops when there are no more pages, and keeps PRs whose author account was deleted', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json(page([{ number: 3, login: null, mergedAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', shas: ['s3'] }], false, null)),
    );
    const events = (await githubConnector(fetchImpl, noGh).collect(ctx([repo], { GITHUB_TOKEN: 't' }, []))) as PullRequestEvent[];
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ kind: 'pr', repo: expect.any(String), number: 3, authorLogin: '', mergedAt: '2026-05-01T00:00:00Z', commitShas: ['s3'] }]);
  });

  it('caveats very large PRs that were only partly read', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json(page([{ number: 3, login: 'ada-example', mergedAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', shas: ['s3'], total: 140 }], false, null)),
    );
    const caveats: string[] = [];
    await githubConnector(fetchImpl, noGh).collect(ctx([repo], { GITHUB_TOKEN: 't' }, caveats));
    expect(caveats.join(' ')).toMatch(/very large pull requests were only partly read/);
  });

  it('without a token returns nothing and says agent commits will be unattributed', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const fetchImpl = vi.fn<typeof fetch>();
    const caveats: string[] = [];
    expect(await githubConnector(fetchImpl, noGh).collect(ctx([repo], {}, caveats))).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(caveats).toEqual(['GitHub not connected; agent-authored commits will show as unattributed']);
  });

  it('on a rate limit returns what it has so far, with a caveat, and does not throw', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json(page([{ number: 5, login: 'ada-example', mergedAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', shas: ['s5'] }], true, 'c1')),
      )
      .mockResolvedValueOnce(json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798761600' }));
    const caveats: string[] = [];
    const events = await githubConnector(fetchImpl, noGh).collect(ctx([repo], { GITHUB_TOKEN: 't' }, caveats));
    expect(events).toHaveLength(1);
    expect(caveats.join(' ')).toMatch(/rate limit/i);
  });

  it('turns network failures and GraphQL errors into caveats', async () => {
    const repo = await repoWithRemote('https://github.com/example-org/example-app');
    const caveats: string[] = [];
    const failing = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND'));
    expect(await githubConnector(failing, noGh).collect(ctx([repo], { GITHUB_TOKEN: 't' }, caveats))).toEqual([]);
    const gqlError = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ errors: [{ message: 'Could not resolve to a Repository' }] }));
    expect(await githubConnector(gqlError, noGh).collect(ctx([repo], { GITHUB_TOKEN: 't' }, caveats))).toEqual([]);
    expect(caveats).toHaveLength(2);
    expect(caveats.every((c) => /unattributed/.test(c))).toBe(true);
  });

  it('skips a repo whose remote is not on GitHub, or that has no remote', async () => {
    const gitlab = await repoWithRemote('git@gitlab.com:example-org/example-app.git');
    const none = await repoWithRemote(null);
    const fetchImpl = vi.fn<typeof fetch>();
    const caveats: string[] = [];
    expect(await githubConnector(fetchImpl, noGh).collect(ctx([gitlab, none], { GITHUB_TOKEN: 't' }, caveats))).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(caveats).toHaveLength(2);
    expect(caveats.every((c) => /not on GitHub/.test(c))).toBe(true);
  });
});
