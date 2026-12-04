import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.js';
import { main } from '../src/cli.js';
import { subjectHash, subjectKey } from '../src/sessionCredit.js';
import { makeRepo, type FixtureCommit } from './helpers/fixtureRepo.js';

/**
 * End to end through main(): every free-text field gets a canary, and the page, the terminal output
 * and the built cards are scanned at minimal and standard. Nothing is masked before scanning.
 */
/** Never shared below full. */
const ALWAYS_PRIVATE = [
  'canary-subject', 'canary-branch', 'canary-first-prompt', 'canary-pr-title', 'canary-model-x', 'canary-project',
  'canary-parent', 'canary-repo-dir', 'canary-trunk', 'canary-prfile',
];
/** Shared from standard: repo and folder names, and model labels from co-author lines. */
const MINIMAL_ONLY = ['canary-remote-repo', 'canary-local-dir', 'canary-coauthor-model', 'canary-area'];
/** Ticket ids and custom agent names are allowed from standard. */
const STANDARD_OK = ['canarytix-77', 'canarytoolz'];

function capture() {
  let out = '';
  return { io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((out += s), true) } }, get out() { return out; } };
}

const git = (cwd: string, args: string[]) => execFileSync('git', args, { cwd, stdio: 'ignore' });

/**
 * `partial`: the main repo is a blob-less clone, so lines of code come from your merged pull
 * requests' files on GitHub (with a canary title and file path) instead of local numstat.
 */
async function setup({ partial = false } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'mergetape-leak-'));
  const parent = join(base, 'CANARY-PARENT');
  mkdirSync(parent);
  const ada = { author: 'Ada Example', email: 'ada@example.com' };
  const commits: FixtureCommit[] = [
    { ...ada, date: '2026-01-02T01:00:00+00:00', message: OPENING, files: { 'a.ts': '1\n2\n' } },
    ...Array.from({ length: 6 }, (_, i): FixtureCommit => ({
      ...ada, date: `2026-03-0${i + 1}T10:00:00+00:00`, message: `fix: CANARYTIX-77 CANARY-SUBJECT ${i}`, files: { [`canary-area/b${i}.ts`]: 'x\n' },
    })),
    {
      ...ada, date: '2026-04-01T10:00:00+00:00', message: 'feat: proxy work\n\nCo-Authored-By: Claude (canary-coauthor-model) <noreply@anthropic.com>',
      files: { 'canary-area/p.ts': '1\n' },
    },
    { ...ada, date: '2026-12-01T23:00:00+00:00', message: 'Revert "CANARY-SUBJECT closing"\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', files: { 'c.ts': '1' } },
  ];
  const made = await makeRepo(commits);
  const repo = join(parent, 'canary-repo-dir');
  renameSync(made, repo);
  // A trunk not called main or master puts the repo's name and branch in a caveat's detail (full only).
  git(repo, ['branch', '-m', 'main', 'canary-trunk']);
  git(repo, ['remote', 'add', 'origin', 'git@github.com:example-org/canary-remote-repo.git']);
  if (partial) git(repo, ['config', 'remote.origin.promisor', 'true']);

  // A second repo with no remote and an agent-authored commit: its folder name lands in a caveat's detail.
  const second = join(base, 'canary-local-dir');
  renameSync(await makeRepo([{ author: 'Claude', email: 'noreply@anthropic.com', date: '2026-05-01T10:00:00+00:00', message: 'chore: x', files: { 'd.ts': '1' } }]), second);

  const rows = Array.from({ length: 24 }, (_, i) => ({
    id: `s${i}`,
    agent: i % 2 ? 'claude' : 'canarytoolz',
    started_at: `2026-03-${String(1 + (i % 9)).padStart(2, '0')}T10:00:00Z`,
    ended_at: `2026-03-${String(1 + (i % 9)).padStart(2, '0')}T11:00:00Z`,
    project: '/CANARY-PROJECT/x',
    user_message_count: 4,
    first_message: 'CANARY-FIRST-PROMPT please fix the bug',
    git_branch: 'canary-branch/CANARYTIX-77-thing',
    parent_session_id: i === 0 ? 's1' : null,
  }));
  // More sessions on a branch whose "key" no commit names: it must never become the magnum opus.
  rows.push(...Array.from({ length: 30 }, (_, i) => ({ ...rows[1]!, id: `f${i}`, git_branch: 'ada/fix-login-2', parent_session_id: null })));
  let prFilesRead = 0;
  const fetchImpl = async (_url: unknown, init?: RequestInit) => {
    const { query } = JSON.parse(String(init!.body)) as { query: string };
    if (query.includes('viewer')) return new Response(JSON.stringify({ data: { viewer: { login: 'ada-example' } } }), { status: 200 });
    if (query.includes('search')) {
      const files = query.includes('files(');
      if (files) prFilesRead++;
      const nodes = files ? [{ number: 1, title: 'CANARY-PR-TITLE', files: { totalCount: 1, nodes: [{ path: 'canary-prfile/x.ts', additions: 3, deletions: 1 }] } }] : [];
      return new Response(JSON.stringify({ data: { search: { issueCount: 2, pageInfo: { hasNextPage: false, endCursor: null }, nodes } } }), { status: 200 });
    }
    return new Response(JSON.stringify({ data: { repository: {} } }), { status: 200 });
  };
  let cards: Card[] = [];
  const deps = {
    fetch: fetchImpl as unknown as typeof fetch,
    runGh: async () => null,
    sleep: async () => {},
    agentsview: async () => rows.map((r) => JSON.stringify(r)).join('\n'),
    usageCache: async () => [
      { model: 'claude-opus-5-5', input: 1_000_000, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false },
      { model: 'canary-model-x', input: 5, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false },
    ],
    now: () => new Date('2026-12-04T00:00:00Z'),
    onCards: (c: Card[]) => (cards = c),
  };
  const run = async (share: string, extra: string[] = []) => {
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-leak-out-')), 'o');
    const c = capture();
    const code = await main(
      ['--repo', repo, '--repo', second, '--year', '2026', '--email', 'ada@example.com', '--share', share, '--cards', 'all', '--out', out, ...extra],
      { HOME: join(base, 'home'), GITHUB_TOKEN: 't' },
      c.io,
      deps,
    );
    expect(code).toBe(0);
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    return { text: (c.out + html + JSON.stringify(cards)).toLowerCase(), html, stdout: c.out };
  };
  // `mergetape export` on the same machine; the archive says session s1 ran the opening commit.
  const exportFile = async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'mergetape-leak-export-')), 'sessions.jsonl');
    const commitMessages = async (_home: string, ids: string[]) =>
      new Map(ids.filter((id) => id === 's1').map((id) => [id, new Set([subjectKey(OPENING)])]));
    expect(await main(['export', '--year', '2026', '--out', file], { HOME: join(base, 'home') }, capture().io, { ...deps, commitMessages })).toBe(0);
    return readFileSync(file, 'utf8');
  };
  return { run, prFilesRead: () => prFilesRead, exportFile, base };
}

const OPENING = 'feat: CANARY-SUBJECT opening CANARYTIX-77';

describe('v0.2 leak test, end to end', () => {
  it.each([false, true])('minimal (partial clone: %s): no free-text canary of any kind', async (partial) => {
    const { run, prFilesRead } = await setup({ partial });
    for (const extra of [[], ['--show-spend']]) {
      const r = await run('minimal', extra);
      expect([...ALWAYS_PRIVATE, ...MINIMAL_ONLY, ...STANDARD_OK].filter((x) => r.text.includes(x))).toEqual([]);
    }
    expect(prFilesRead() > 0).toBe(partial);
  });

  it.each([false, true])('standard (partial clone: %s): ticket ids, names and labels may show, nothing else', async (partial) => {
    const { run } = await setup({ partial });
    const r = await run('standard', ['--show-spend']);
    expect(ALWAYS_PRIVATE.filter((x) => r.text.includes(x))).toEqual([]);
    expect(r.text).toContain('canarytix-77');
    expect(r.text).not.toContain('login-2');
  });

  it.each([false, true])('full (partial clone: %s): the canaries do reach the output, so the scan can see them', async (partial) => {
    const { run } = await setup({ partial });
    const r = await run('full');
    for (const x of ['canary-subject', 'canary-trunk', 'canary-remote-repo', 'canary-local-dir', 'canary-coauthor-model']) expect(r.text).toContain(x);
    expect(r.text).toContain(partial ? 'canary-prfile/' : 'canary-area/');
  });

  it.each(['minimal', 'standard', 'full'])('%s: no spend without --show-spend; with it, the bill', async (share) => {
    const { run } = await setup();
    const off = await run(share);
    expect(off.stdout).not.toMatch(/spend/i);
    expect(off.html).not.toContain('card-spend');
    expect(off.html).not.toContain('STUDIO BILL');
    const on = await run(share, ['--show-spend']);
    expect(on.html).toContain('card-spend');
    expect(on.html).toContain('would have cost $4.');
  });

  it('--opus-title is shown even at minimal; --no-artists names the archetype', async () => {
    const { run } = await setup();
    const r = await run('minimal', ['--opus-title', 'The Settings Saga', '--no-artists']);
    expect(r.html).toContain('The Settings Saga');
    expect(r.html).not.toMatch(/Daft Punk|Quincy Jones|Prince|Taylor Swift|The Weeknd|Dolly Parton/);
  });
});

describe('export file leak scan', () => {
  it('holds no prompt text, branch name, folder path, hostname or commit subject, but does hold ticket keys and subject hashes', async () => {
    const { exportFile, base } = await setup();
    const text = await exportFile();
    const lower = text.toLowerCase();
    expect(['canary-subject', 'canary-branch', 'canary-first-prompt', 'canary-project', 'canary-parent', 'please fix the bug'].filter((x) => lower.includes(x))).toEqual([]);
    expect(text).not.toContain(base);
    expect(lower).not.toContain(hostname().toLowerCase());
    // Positive control: the scan reads a file that did get the session data.
    expect(text).toContain('CANARYTIX-77');
    expect(text).toContain(subjectHash(subjectKey(OPENING)));
    expect(text.trim().split('\n')).toHaveLength(54);
  });
});
