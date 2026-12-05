/**
 * Times reading 1,000 squash-merged pull requests from GitHub with a mocked fetch that answers each query
 * after LATENCY_MS (default 1,340 ms: one measured serial run took 67 s for 50 queries). Reports the
 * query count, the most queries in flight at once and the time taken. Run:
 * npx vitest run --config scripts/vitest.bench.config.ts scripts/benchSquash.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { fetchSquashes } from '../src/connectors/squash.js';

const PRS = 1000;
const COMMITS_PER_PR = 5;
const LATENCY_MS = Number(process.env.LATENCY_MS ?? 1340);

it(`reads ${PRS} squash-merged pull requests within 25 s`, async () => {
  const repo = mkdtempSync(join(tmpdir(), 'mergetape-bench-'));
  execFileSync('git', ['init', '-q'], { cwd: repo });
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example-org/app.git'], { cwd: repo });
  const sha = (i: number) => i.toString(16).padStart(40, '0');
  const candidates = Array.from({ length: PRS }, (_, i) => ({ repoPath: repo, sha: sha(i + 1), number: i + 1, subject: `feat: ${i} (#${i + 1})`, authoredAt: '2026-03-01T10:00:00Z' }));
  let queries = 0;
  let inFlight = 0;
  let peak = 0;
  const fetchImpl = async (_url: unknown, init?: RequestInit) => {
    const { query } = JSON.parse(String(init!.body)) as { query: string };
    queries++;
    peak = Math.max(peak, ++inFlight);
    await new Promise((r) => setTimeout(r, LATENCY_MS));
    inFlight--;
    const repository: Record<string, unknown> = {};
    for (const m of query.matchAll(/(p\d+): pullRequest\(number: (\d+)\)/g)) {
      const n = Number(m[2]);
      repository[m[1]!] = {
        number: n, headRefName: 'ada/topic', author: { __typename: 'User', login: 'ada-example' }, mergeCommit: { oid: sha(n) },
        commits: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: Array.from({ length: COMMITS_PER_PR }, (_, j) => ({
            commit: { oid: sha(PRS * 10 + n * 10 + j), authoredDate: '2026-02-01T10:00:00Z', message: `feat: step ${j}`, parents: { totalCount: 1 }, author: { name: 'Ada Example', email: 'ada@example.com', user: null } },
          })),
        },
      };
    }
    return new Response(JSON.stringify({ data: { repository } }), { status: 200 });
  };
  const t0 = Date.now();
  const got = await fetchSquashes(candidates, 't', { fetch: fetchImpl as unknown as typeof fetch });
  const seconds = (Date.now() - t0) / 1000;
  console.log(`${PRS} pull requests: ${queries} queries, at most ${peak} in flight, ${seconds.toFixed(1)} s at ${LATENCY_MS} ms a query`);
  expect(got.prs).toHaveLength(PRS);
  expect(seconds).toBeLessThan(25);
});
