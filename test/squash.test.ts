import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main } from '../src/cli.js';
import { readCommits } from '../src/connectors/git.js';
import { fetchSquashes, SQUASH_BATCH } from '../src/connectors/squash.js';
import { subjectHash, subjectKey } from '../src/sessionCredit.js';
import type { YearStats } from '../src/stats.js';
import { makeRepo, type FixtureCommit } from './helpers/fixtureRepo.js';

const ada = { author: 'Ada Example', email: 'ada@example.com' };
const bob = { name: 'Bob Sample', email: 'bob@example.com' };
const claude = { name: 'Claude', email: 'noreply@anthropic.com' };
const outDir = () => join(mkdtempSync(join(tmpdir(), 'mergetape-out-')), 'out');

type Inner = { oid?: string; date: string; message: string; name?: string; email?: string; parents?: number };
type MockPr = { merge: string; head?: string; author?: string; commits: Inner[] };

let oids = 0;
const oid = () => (++oids).toString(16).padStart(40, 'a');

/** GitHub's GraphQL API for pullRequest(number:) aliases, with 100-commit pages; records every query. */
function mockGithub(prs: Record<number, MockPr | null>, fail: (query: string) => boolean = () => false) {
  const queries: string[] = [];
  let inFlight = 0;
  let peak = 0;
  const node = (c: Inner) => ({
    commit: {
      oid: c.oid ?? oid(), authoredDate: c.date, message: c.message, parents: { totalCount: c.parents ?? 1 },
      author: { name: c.name ?? ada.author, email: c.email ?? ada.email, user: null },
    },
  });
  for (const pr of Object.values(prs)) for (const c of pr?.commits ?? []) c.oid ??= oid();
  const page = (pr: MockPr, from: number) => ({
    pageInfo: { hasNextPage: pr.commits.length > from + 100, endCursor: String(from + 100) },
    nodes: pr.commits.slice(from, from + 100).map(node),
  });
  const fetchImpl = async (_url: unknown, init?: RequestInit) => {
    const { query } = JSON.parse(String(init!.body)) as { query: string };
    queries.push(query);
    inFlight++;
    peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, 1));
    inFlight--;
    if (fail(query)) return new Response('{}', { status: 500 });
    const repository: Record<string, unknown> = {};
    for (const m of query.matchAll(/(p\d+): pullRequest\(number: (\d+)\) \{ (commits\(first: 100, after: "(\d+)"\))?/g)) {
      const pr = prs[Number(m[2])];
      if (!pr) repository[m[1]!] = null;
      else if (m[4]) repository[m[1]!] = { commits: page(pr, Number(m[4])) };
      else {
        repository[m[1]!] = {
          number: Number(m[2]), headRefName: pr.head ?? 'ada/topic', author: { __typename: 'User', login: pr.author ?? 'ada-example' },
          mergeCommit: { oid: pr.merge }, commits: page(pr, 0),
        };
      }
    }
    return new Response(JSON.stringify({ data: { repository } }), { status: 200 });
  };
  return { fetch: fetchImpl as unknown as typeof fetch, queries, peak: () => peak };
}

/** A first commit has no parent, so it is never a squash commit; the fixtures start after it. */
const root: FixtureCommit = { author: 'Ada Example', email: 'ada@example.com', date: '2025-06-01T10:00:00+00:00', message: 'init', files: { 'README.md': 'x' } };

async function repoWith(commits: FixtureCommit[]): Promise<{ repo: string; sha: (subject: string) => string }> {
  const repo = await makeRepo([root, ...commits]);
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example-org/app.git'], { cwd: repo });
  const log = execFileSync('git', ['log', '--format=%H %s', 'main'], { cwd: repo, encoding: 'utf8' });
  const sha = (subject: string) => log.split('\n').find((l) => l.slice(41) === subject)!.slice(0, 40);
  return { repo, sha };
}

async function run(repo: string, fetchImpl: typeof fetch | undefined, args: string[] = [], env: Record<string, string> = { GITHUB_TOKEN: 't' }) {
  let stats: YearStats | null = null;
  let out = '';
  const io = { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((out += s), true) } };
  const code = await main(
    ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--github-login', 'ada-example', '--no-video', '--out', outDir(),
      '--cards', 'hero,lines,biggest-day', ...(args.includes('--agents') ? [] : ['--no-agents']), ...args.filter((a) => a !== '--agents')],
    { HOME: mkdtempSync(join(tmpdir(), 'mergetape-home-')), ...env },
    io,
    { agentsview: async () => null, fetch: fetchImpl, runGh: async () => null, sleep: async () => {}, onStats: (s) => (stats = s) },
  );
  expect(code).toBe(0);
  return { out, stats: stats! };
}

/** Ada's squash commit of pull request #12 on 10 March, and a plain commit on 20 March. */
const base: FixtureCommit[] = [
  { ...ada, date: '2026-03-10T10:00:00+00:00', message: 'feat: login page (#12)', files: { 'src/login.ts': 'a\nb\nc\n' } },
  { ...ada, date: '2026-03-20T10:00:00+00:00', message: 'chore: tidy', files: { 'lib/x.py': 'x\n' } },
];
const three = (): Inner[] => [
  { date: '2026-03-01T09:00:00Z', message: 'feat: start login' },
  { date: '2026-03-02T22:00:00Z', message: 'feat: form' },
  { date: '2026-03-02T23:30:00Z', message: 'feat: validation' },
];

describe('squash commits: detection', () => {
  it('takes your single-parent first-parent commits whose subject ends in (#N), not merges or other subjects', async () => {
    const repo = await makeRepo([
      root,
      { ...ada, date: '2026-03-01T10:00:00+00:00', message: 'feat: one (#12)', files: { a: '1' } },
      { ...ada, date: '2026-03-02T10:00:00+00:00', message: 'Merge branch topic (#13)', files: { b: '1' }, merge: true },
      { ...ada, date: '2026-03-03T10:00:00+00:00', message: 'feat: no number', files: { c: '1' } },
      { ...ada, date: '2026-03-04T10:00:00+00:00', message: 'feat: number in the middle (#14) here', files: { d: '1' } },
    ]);
    const found = new Map<string, number>();
    await readCommits(repo, 2026, () => {}, found);
    expect([...found.values()]).toEqual([12]);
  });

  it('asks GitHub only about your own squash commits, not a teammate\'s', async () => {
    const { repo, sha } = await repoWith([...base, { author: bob.name, email: bob.email, date: '2026-03-11T10:00:00+00:00', message: 'fix: theirs (#13)', files: { t: '1' } }]);
    const gh = mockGithub({ 12: { merge: sha('feat: login page (#12)'), commits: three() }, 13: { merge: sha('fix: theirs (#13)'), commits: three() } });
    await run(repo, gh.fetch);
    const asked = gh.queries.flatMap((q) => [...q.matchAll(/pullRequest\(number: (\d+)\)/g)].map((m) => Number(m[1])));
    expect(asked).toEqual([12]);
  });
});

describe('squash commits: replacement', () => {
  it('replaces the squash commit by its three commits: +2 commits, days and hours from theirs, lines and languages unchanged', async () => {
    const { repo, sha } = await repoWith(base);
    const before = (await run(repo, undefined, ['--no-github'])).stats;
    const gh = mockGithub({ 12: { merge: sha('feat: login page (#12)'), commits: three() } });
    const { stats, out } = await run(repo, gh.fetch);
    expect(stats.commits.total).toBe(before.commits.total + 2);
    expect(stats.biggestDay).toEqual({ date: '2026-03-02', commits: 2 });
    expect(stats.hourly[22]).toBe(1);
    expect(stats.hourly[23]).toBe(1);
    expect(stats.hourly[10]).toBe(1); // the plain commit; the squash commit's hour is gone
    expect(stats.lines).toEqual(before.lines);
    expect(stats.lines).not.toBeNull();
    expect(stats.topLanguages).toEqual(before.topLanguages);
    expect(stats.genre).toEqual(before.genre);
    // One repo: the projects card shows folders, which come from the squash commit's files.
    expect(stats.projects?.source).toBe('folders');
    expect(stats.projects).toEqual(before.projects);
    expect(out).toMatch(/github: 1 squash-merged pull request → 3 commits/);
  });

  it('leaves the squash commit counted when the pull request\'s merge commit is another commit', async () => {
    const { repo } = await repoWith(base);
    const gh = mockGithub({ 12: { merge: 'f'.repeat(40), commits: three() } });
    const { stats } = await run(repo, gh.fetch);
    expect(stats.commits.total).toBe(2);
    expect(stats.biggestDay?.date).toBe('2026-03-10');
  });

  it('leaves a rebase merge alone: one of its commits has the squash commit\'s author time and subject', async () => {
    const { repo, sha } = await repoWith(base);
    const gh = mockGithub({ 12: { merge: sha('feat: login page (#12)'), commits: [...three(), { date: '2026-03-10T10:00:00Z', message: 'feat: login page (#12)' }] } });
    expect((await run(repo, gh.fetch)).stats.commits.total).toBe(2);
  });

  it('keeps only inner commits from the year, once each, drops teammates and merges, and credits agents through the pull request', async () => {
    const { repo, sha } = await repoWith(base);
    const plain = sha('chore: tidy');
    const gh = mockGithub({
      12: {
        merge: sha('feat: login page (#12)'),
        commits: [
          { date: '2025-12-30T10:00:00Z', message: 'feat: last year' },
          { oid: plain, date: '2026-03-20T10:00:00Z', message: 'chore: tidy' },
          { date: '2026-03-03T10:00:00Z', message: 'feat: by the agent', ...claude },
          { date: '2026-03-04T10:00:00Z', message: 'fix: by a teammate', ...bob },
          { date: '2026-03-05T10:00:00Z', message: "Merge branch 'main' into topic", parents: 2 },
          { date: '2026-03-06T10:00:00Z', message: 'feat: mine' },
        ],
      },
    });
    const { stats } = await run(repo, gh.fetch);
    // The plain commit, the agent's commit and "feat: mine".
    expect(stats.commits.total).toBe(3);
    expect(stats.commits.agentAuthored).toBe(1);
    expect(stats.commits.unattributedAgent).toBe(0);
    expect(stats.monthly[11]).toBe(0);
  });

  it('leaves the squash commit counted when every commit inside is a teammate\'s', async () => {
    const { repo, sha } = await repoWith(base);
    const gh = mockGithub({ 12: { merge: sha('feat: login page (#12)'), commits: [{ date: '2026-03-04T10:00:00Z', message: 'fix: theirs', ...bob }] } });
    const { stats, out } = await run(repo, gh.fetch);
    expect(stats.commits.total).toBe(2);
    expect(out).toMatch(/github: 0 squash-merged pull requests → 0 commits/);
  });
});

describe('squash commits: agent credit', () => {
  it('credits a Co-Authored-By trailer, a claude/ branch, and counts 9 of 10 trailered commits with agents', async () => {
    const { repo, sha } = await repoWith([
      ...base,
      { ...ada, date: '2026-04-10T10:00:00+00:00', message: 'feat: cloud work (#13)', files: { 'src/c.ts': '1' } },
    ]);
    const signed = (i: number): Inner => ({ date: `2026-03-0${(i % 9) + 1}T10:00:00Z`, message: `feat: step ${i}\n\nCo-Authored-By: Claude <noreply@anthropic.com>` });
    const gh = mockGithub({
      12: { merge: sha('feat: login page (#12)'), commits: [...Array.from({ length: 9 }, (_, i) => signed(i)), { date: '2026-03-09T12:00:00Z', message: 'feat: by hand' }] },
      13: { merge: sha('feat: cloud work (#13)'), head: 'claude/cloud-work-x1', commits: [{ date: '2026-04-09T10:00:00Z', message: 'feat: unsigned on an agent branch' }] },
    });
    const { stats } = await run(repo, gh.fetch);
    expect(stats.commits.total).toBe(12);
    expect(stats.commits.withAgents).toBe(10);
    expect(stats.agentCommits).toEqual([{ agent: 'Claude', commits: 10 }]);
  });

  it('credits an inner commit whose subject an agent session committed, and counts an inner session link once', async () => {
    const { repo, sha } = await repoWith([
      { ...ada, date: '2026-03-10T10:00:00+00:00', message: 'feat: login page (#12)\n\n* feat: linked\n\nClaude-Session: https://claude.ai/code/session_abc123', files: { 'src/login.ts': 'a\n' } },
    ]);
    const dir = mkdtempSync(join(tmpdir(), 'mergetape-sessions-'));
    const file = join(dir, 'sessions.jsonl');
    writeFileSync(file, `${JSON.stringify({ agent: 'Codex', id: 'cx-1', startedAt: '2026-03-01T08:00:00Z', endedAt: '2026-03-01T11:00:00Z', commitSubjectHashes: [subjectHash(subjectKey('feat: start login'))] })}\n`);
    const gh = mockGithub({
      12: {
        merge: sha('feat: login page (#12)'),
        commits: [
          { date: '2026-03-01T09:00:00Z', message: 'feat: start login' },
          { date: '2026-03-05T09:00:00Z', message: 'feat: linked\n\nClaude-Session: https://claude.ai/code/session_abc123' },
        ],
      },
    });
    const { stats, out } = await run(repo, gh.fetch, ['--agents', '--no-agentsview', '--sessions-file', file]);
    // The squash commit's body links the same session: it is not credited a second time.
    expect(out).toMatch(/2 commits with no agent signature credited/);
    expect(stats.commits.total).toBe(2);
    expect(stats.agentCommits).toEqual([{ agent: 'Claude', commits: 1 }, { agent: 'Codex', commits: 1 }]);
    expect(stats.agentSessions?.byAgent.Claude).toBe(1);
    // The linked session runs from its inner commit only, not to the squash commit days later: 3 h of Codex, 0 of Claude.
    expect(stats.agentSessions?.hours).toBe(3);
  });
});

describe('squash commits: GitHub limits and failures', () => {
  it('pages past 100 commits', async () => {
    const { repo, sha } = await repoWith(base);
    const commits = Array.from({ length: 150 }, (_, i): Inner => ({ date: `2026-02-${String((i % 28) + 1).padStart(2, '0')}T10:00:00Z`, message: `feat: step ${i}` }));
    const gh = mockGithub({ 12: { merge: sha('feat: login page (#12)'), commits } });
    const { stats } = await run(repo, gh.fetch);
    expect(stats.commits.total).toBe(151);
    expect(gh.queries.filter((q) => q.includes('after:'))).toHaveLength(1);
  });

  it('expands what GitHub answered and caveats the rest', async () => {
    const fixture: FixtureCommit[] = Array.from({ length: SQUASH_BATCH + 1 }, (_, i) => ({
      ...ada, date: `2026-05-${String(i + 1).padStart(2, '0')}T10:00:00+00:00`, message: `feat: part ${i} (#${100 + i})`, files: { [`f${i}`]: '1' },
    }));
    const { repo, sha } = await repoWith(fixture);
    const prs: Record<number, MockPr> = {};
    fixture.forEach((f, i) => {
      prs[100 + i] = { merge: sha(f.message), commits: [{ date: `2026-04-${String(i + 1).padStart(2, '0')}T08:00:00Z`, message: 'a' }, { date: `2026-04-${String(i + 1).padStart(2, '0')}T09:00:00Z`, message: 'b' }] };
    });
    // The batch of one fails; the batch of 20 is answered.
    const gh = mockGithub(prs, (q) => !q.includes('p1:'));
    const { stats, out } = await run(repo, gh.fetch);
    expect(stats.commits.total).toBe(SQUASH_BATCH * 2 + 1);
    expect(out).toMatch(/1 pull request was squash-merged; each counts as one commit \(GitHub not read\)/);
  });

  it('--no-github keeps today\'s numbers, with a caveat', async () => {
    const { repo } = await repoWith(base);
    const { stats, out } = await run(repo, undefined, ['--no-github']);
    expect(stats.commits.total).toBe(2);
    expect(stats.biggestDay?.date).toBe('2026-03-10');
    expect(out).toMatch(/1 pull request was squash-merged; each counts as one commit \(GitHub not read\)/);
  });

  it('reads 1,000 squash commits in 50 queries, at most 4 at once', async () => {
    const candidates = Array.from({ length: 1000 }, (_, i) => ({ repoPath: '', sha: oid(), number: i + 1, subject: `feat: ${i} (#${i + 1})`, authoredAt: '2026-03-01T10:00:00Z' }));
    const { repo } = await repoWith(base);
    const prs: Record<number, MockPr> = {};
    candidates.forEach((c) => (prs[c.number] = { merge: c.sha, commits: Array.from({ length: 5 }, (_, j) => ({ date: '2026-02-01T10:00:00Z', message: `x ${j}` })) }));
    const gh = mockGithub(prs);
    const got = await fetchSquashes(candidates.map((c) => ({ ...c, repoPath: repo })), 't', { fetch: gh.fetch, sleep: async () => {} });
    expect(got.prs).toHaveLength(1000);
    expect(got.queries).toBe(50);
    expect(gh.peak()).toBeLessThanOrEqual(4);
  });
});

describe('squash commits: sharing', () => {
  it('never puts an inner commit\'s subject, email or name on a card below full', async () => {
    const { repo, sha } = await repoWith(base);
    const gh = mockGithub({
      12: {
        merge: sha('feat: login page (#12)'),
        commits: [
          { date: '2026-03-01T01:00:00Z', message: 'feat: CANARY-INNER-SUBJECT', name: 'Canary Innername', email: 'ada@example.com' },
          { date: '2026-12-30T23:00:00Z', message: 'feat: CANARY-INNER-LAST', name: 'Claude', email: 'canary-inner@anthropic.com' },
        ],
      },
    });
    for (const level of ['minimal', 'standard']) {
      let seen = '';
      const out = outDir();
      await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--github-login', 'ada-example', '--no-agents', '--no-video', '--out', out, '--share', level, '--cards', 'all'],
        { GITHUB_TOKEN: 't', HOME: mkdtempSync(join(tmpdir(), 'mergetape-home-')) },
        { stdout: { write: (s: string) => ((seen += s), true) }, stderr: { write: (s: string) => ((seen += s), true) } },
        { agentsview: async () => null, fetch: gh.fetch, runGh: async () => null, sleep: async () => {}, onCards: (cards) => (seen += JSON.stringify(cards)) },
      );
      seen += readFileSync(join(out, 'index.html'), 'utf8');
      expect(seen).toMatch(/squash-merged pull request/);
      for (const canary of ['CANARY-INNER', 'Canary Innername', 'canary-inner@']) expect(seen.toLowerCase()).not.toContain(canary.toLowerCase());
    }
  });
});
