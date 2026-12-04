import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main } from '../src/cli.js';
import { makeRepo, type FixtureCommit } from './helpers/fixtureRepo.js';

/**
 * End to end through main(): every v0.2 free-text field gets a canary, and the page and terminal
 * output are scanned at minimal and standard. Ticket ids and custom agent names are allowed from
 * standard; nothing else here is ever shared below full.
 */
const ALWAYS_PRIVATE = [
  'canary-subject', 'canary-branch', 'canary-first-prompt', 'canary-pr-title', 'canary-model-x', 'canary-project', 'canary-path',
];
const STANDARD_OK = ['canarytix-77', 'canarytoolz'];

function capture() {
  let out = '';
  return { io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((out += s), true) } }, get out() { return out; } };
}

async function setup() {
  const base = mkdtempSync(join(tmpdir(), 'mergetape-leak-'));
  const parent = join(base, 'CANARY-PATH');
  mkdirSync(parent);
  const ada = { author: 'Ada Example', email: 'ada@example.com' };
  const commits: FixtureCommit[] = [
    { ...ada, date: '2026-01-02T01:00:00+00:00', message: 'feat: CANARY-SUBJECT opening CANARYTIX-77', files: { 'a.ts': '1\n2\n' } },
    ...Array.from({ length: 6 }, (_, i): FixtureCommit => ({
      ...ada, date: `2026-03-0${i + 1}T10:00:00+00:00`, message: `fix: CANARYTIX-77 CANARY-SUBJECT ${i}`, files: { [`b${i}.ts`]: 'x\n' },
    })),
    { ...ada, date: '2026-12-01T23:00:00+00:00', message: 'Revert "CANARY-SUBJECT closing"\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', files: { 'c.ts': '1' } },
  ];
  const made = await makeRepo(commits);
  const repo = join(parent, 'example-app');
  renameSync(made, repo);
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example-org/example-app.git'], { cwd: repo });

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
  const fetchImpl = async (_url: unknown, init?: RequestInit) => {
    const { query } = JSON.parse(String(init!.body)) as { query: string };
    if (query.includes('viewer')) return new Response(JSON.stringify({ data: { viewer: { login: 'ada-example' } } }), { status: 200 });
    if (query.includes('search')) {
      const nodes = query.includes('files(') ? [{ number: 1, title: 'CANARY-PR-TITLE', files: { totalCount: 1, nodes: [{ path: 'canary-path/x.ts', additions: 3, deletions: 1 }] } }] : [];
      return new Response(JSON.stringify({ data: { search: { issueCount: 2, pageInfo: { hasNextPage: false, endCursor: null }, nodes } } }), { status: 200 });
    }
    return new Response(JSON.stringify({ data: { repository: {} } }), { status: 200 });
  };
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
  };
  const run = async (share: string, extra: string[] = []) => {
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-leak-out-')), 'o');
    const c = capture();
    const code = await main(
      ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--share', share, '--cards', 'all', '--out', out, ...extra],
      { HOME: join(base, 'home'), GITHUB_TOKEN: 't' },
      c.io,
      deps,
    );
    expect(code).toBe(0);
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    return { text: (c.out.replaceAll(out, '<out>').replaceAll(repo, '<repo>') + html).toLowerCase(), html, stdout: c.out };
  };
  return { run };
}

describe('v0.2 leak test, end to end', () => {
  it('minimal: no subject, branch, ticket, prompt, PR title, model or project canary', async () => {
    const { run } = await setup();
    for (const extra of [[], ['--show-spend']]) {
      const r = await run('minimal', extra);
      expect([...ALWAYS_PRIVATE, ...STANDARD_OK].filter((x) => r.text.includes(x))).toEqual([]);
    }
  });

  it('standard: ticket ids and custom agent names may show, nothing else', async () => {
    const { run } = await setup();
    const r = await run('standard', ['--show-spend']);
    expect(ALWAYS_PRIVATE.filter((x) => r.text.includes(x))).toEqual([]);
    expect(r.text).toContain('canarytix-77');
    expect(r.text).not.toContain('login-2');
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
