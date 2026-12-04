import { describe, expect, it, vi } from 'vitest';
import { countBSides, mergedPrFiles, PR_FILES_LIMIT } from '../src/connectors/githubExtras.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const noSleep = async () => {};
const repos = [{ owner: 'example-org', name: 'example-app' }];

type Call = { query: string; variables: Record<string, unknown> };
function fake(answer: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const impl = vi.fn<typeof fetch>(async (_url, init) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 1));
    inFlight--;
    const c = JSON.parse(String(init!.body)) as Call;
    calls.push(c);
    return answer(c);
  });
  return { impl, calls, get maxInFlight() { return maxInFlight; } };
}

describe('countBSides', () => {
  it('counts your PRs created in the year and closed unmerged, per repo, from the search count', async () => {
    const f = fake((c) => json({ data: { search: { issueCount: String(c.variables.q).includes('example-app') ? 7 : 2 } } }));
    const n = await countBSides({ repos: [...repos, { owner: 'example-org', name: 'example-api' }], login: 'ada-example', year: 2026, token: 't' }, { fetch: f.impl, sleep: noSleep });
    expect(n).toBe(9);
    expect(f.calls.map((c) => c.variables.q)).toEqual([
      'repo:example-org/example-app is:pr author:ada-example is:closed is:unmerged created:2026-01-01..2026-12-31',
      'repo:example-org/example-api is:pr author:ada-example is:closed is:unmerged created:2026-01-01..2026-12-31',
    ]);
  });

  it('retries a 502 like the PR lookup does, and throws a generic error once retries run out', async () => {
    let n = 0;
    const f = fake(() => (++n < 3 ? json({}, 502) : json({ data: { search: { issueCount: 1 } } })));
    expect(await countBSides({ repos, login: 'ada-example', year: 2026, token: 't' }, { fetch: f.impl, sleep: noSleep })).toBe(1);
    const down = fake(() => json({}, 503));
    await expect(countBSides({ repos, login: 'ada-example', year: 2026, token: 't' }, { fetch: down.impl, sleep: noSleep })).rejects.toThrow('GitHub returned an error');
  });
});

describe('mergedPrFiles', () => {
  const pr = (number: number, files: { path: string; additions: number; deletions: number }[], totalCount = files.length) => ({
    number, files: { totalCount, nodes: files },
  });

  it('windows the search by month, follows pages, and runs at most 4 queries at once', async () => {
    const f = fake((c) => {
      const q = String(c.variables.q);
      if (q.includes('merged:2026-03-01..2026-03-31')) {
        if (!c.variables.after) return json({ data: { search: { issueCount: 2, pageInfo: { hasNextPage: true, endCursor: 'p2' }, nodes: [pr(1, [{ path: 'src/a.ts', additions: 10, deletions: 2 }])] } } });
        return json({ data: { search: { issueCount: 2, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [pr(2, [{ path: 'package-lock.json', additions: 900, deletions: 0 }])] } } });
      }
      return json({ data: { search: { issueCount: 0, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } });
    });
    const out = await mergedPrFiles({ repos, login: 'ada-example', year: 2026, token: 't' }, { fetch: f.impl, sleep: noSleep });
    expect(out.files).toEqual([
      { path: 'src/a.ts', additions: 10, deletions: 2 },
      { path: 'package-lock.json', additions: 900, deletions: 0 },
    ]);
    expect(out.prs).toBe(2);
    expect(out.truncatedPrs).toBe(0);
    expect(f.calls.filter((c) => String(c.variables.q).includes('2026-02-01..2026-02-28'))).toHaveLength(1);
    expect(f.calls[0]!.variables.q).toContain('is:pr author:ada-example is:merged');
    expect(f.maxInFlight).toBeLessThanOrEqual(4);
    expect(f.calls).toHaveLength(13);
  });

  it(`counts PRs with more than ${PR_FILES_LIMIT} files as truncated`, async () => {
    const f = fake((c) =>
      json({ data: { search: { issueCount: 1, pageInfo: { hasNextPage: false, endCursor: null }, nodes: String(c.variables.q).includes('-01-01') ? [pr(5, [{ path: 'a.py', additions: 1, deletions: 1 }], 250)] : [] } } }),
    );
    const out = await mergedPrFiles({ repos, login: 'ada-example', year: 2026, token: 't' }, { fetch: f.impl, sleep: noSleep });
    expect(out.truncatedPrs).toBe(1);
  });

  it('counts months that hit the search cap of 1,000 results', async () => {
    const f = fake(() => json({ data: { search: { issueCount: 1500, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } }));
    const out = await mergedPrFiles({ repos, login: 'ada-example', year: 2026, token: 't' }, { fetch: f.impl, sleep: noSleep });
    expect(out.cappedMonths).toBe(12);
  });
});
