import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { main, type Deps } from '../src/cli.js';
import { makeRepo, shallowClone } from './helpers/fixtureRepo.js';
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';

const HOME = fileURLToPath(new URL('./fixtures/home', import.meta.url));
const deps = { agentsview: async () => null };

function capture() {
  let out = '';
  let err = '';
  return {
    io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((err += s), true) } },
    get out() { return out; },
    get err() { return err; },
  };
}

const ada = { author: 'Ada Example', email: 'ada@example.com' };
const outDir = () => join(mkdtempSync(join(tmpdir(), 'mergetape-out-')), 'out');

async function fixture() {
  return makeRepo([
    { ...ada, date: '2026-03-01T10:00:00+00:00', message: 'feat: one', files: { 'customer-x/a.py': '1' } },
    {
      ...ada,
      date: '2026-03-02T02:30:00+00:00',
      message: 'feat: two\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>',
      files: { 'customer-x/b.py': '1', 'web/x.ts': '1' },
    },
    { ...ada, date: '2026-03-03T10:00:00+00:00', message: 'feat: three', files: { 'web/y.ts': '1' } },
    { author: 'Bob Sample', email: 'bob@example.com', date: '2026-03-04T10:00:00+00:00', message: 'x', files: { z: '1' } },
  ]);
}

describe('main', () => {
  it('writes the page and PNG cards and prints a summary with caveats', async () => {
    const repo = await fixture();
    const out = outDir();
    const c = capture();
    const code = await main(
      ['--repo', repo, '--year', '2026', '--name', 'Ada Example', '--email', 'ada@example.com', '--no-github', '--out', out],
      { HOME },
      c.io,
      deps,
    );
    expect(c.err).toBe('');
    expect(code).toBe(0);
    expect(existsSync(join(out, 'index.html'))).toBe(true);
    expect(existsSync(join(out, 'cards', 'hero-square.png'))).toBe(true);
    expect(existsSync(join(out, 'cards', 'hero-story.png'))).toBe(true);
    expect(c.out).toMatch(/3 commits/);
    expect(c.out).toMatch(/Sharing level: minimal/);
    expect(c.out).toMatch(/Caveats:/);
    expect(c.out).toMatch(/skipped 1 unreadable line/);
    expect(c.out).toMatch(/hero/);
  });

  it('keeps repo names and code areas out of a minimal page', async () => {
    const repo = await fixture();
    const out = outDir();
    const code = await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', out], {}, capture().io, deps);
    expect(code).toBe(0);
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    // Cards set some names in capitals, so privacy checks ignore case.
    expect(html.toLowerCase()).not.toContain('customer-x');
    expect(html.toLowerCase()).not.toContain(repo.split('/').pop()!.toLowerCase());
    expect(html).toContain('AFTER HOURS');
  });

  it('--drop removes cards from the page and the PNGs', async () => {
    const repo = await fixture();
    const out = outDir();
    await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--drop', 'night-owl,credits', '--out', out], {}, capture().io, deps);
    const files = readdirSync(join(out, 'cards'));
    expect(files.some((f) => f.startsWith('night-owl'))).toBe(false);
    expect(files.some((f) => f.startsWith('credits'))).toBe(false);
    expect(files).toContain('hero-square.png');
  });

  it('a second run into the same folder leaves only its own cards, and keeps files it did not write', async () => {
    const repo = await fixture();
    const out = outDir();
    const args = ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', out];
    await main([...args, '--share', 'full', '--cards', 'all'], {}, capture().io, deps);
    expect(readdirSync(join(out, 'cards'))).toContain('areas-square.png');
    writeFileSync(join(out, 'cards', 'my-notes.txt'), 'keep me');
    writeFileSync(join(out, 'cards', 'late-night-square.png'), 'a v0.1 card');
    await main([...args, '--share', 'minimal', '--drop', 'night-owl'], {}, capture().io, deps);
    const files = readdirSync(join(out, 'cards'));
    expect(files.some((f) => f.startsWith('areas-'))).toBe(false);
    expect(files.some((f) => f.startsWith('night-owl-'))).toBe(false);
    expect(files.some((f) => f.startsWith('late-night-'))).toBe(false);
    expect(files).toContain('hero-square.png');
    expect(files).toContain('my-notes.txt');
  });

  it('credits a rebase-merged agent commit to you through the GitHub commit lookup', async () => {
    const repo = await makeRepo([
      { ...ada, date: '2026-03-01T10:00:00+00:00', message: 'one', files: { a: '1' } },
      { author: 'Claude', email: 'noreply@anthropic.com', date: '2026-03-02T10:00:00+00:00', message: 'feat: by agent', files: { b: '1' } },
    ]);
    execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example-org/example-app.git'], { cwd: repo });
    const queries: string[] = [];
    const fetchImpl = async (_url: unknown, init?: RequestInit) => {
      const { query } = JSON.parse(String(init!.body)) as { query: string };
      queries.push(query);
      const alias = /(c0): object/.exec(query);
      const data = alias
        ? { repository: { c0: { associatedPullRequests: { nodes: [{ number: 5, merged: true, author: { login: 'ada-example' } }] } } } }
        : { repository: {} };
      return new Response(JSON.stringify({ data }), { status: 200 });
    };
    const c = capture();
    const code = await main(
      ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--github-login', 'ada-example', '--no-agents', '--out', outDir()],
      { GITHUB_TOKEN: 't' },
      c.io,
      { ...deps, fetch: fetchImpl as typeof fetch, runGh: async () => null },
    );
    expect(code).toBe(0);
    expect(c.out).toMatch(/^2 commits: 0 with your agents, 1 by your agents, 1 with no agent on record/m);
    expect(queries.some((q) => q.includes('associatedPullRequests'))).toBe(true);
  });

  describe('commits with no agent on record', () => {
    // Ada's three commits: Mar 1 unsigned, Mar 2 signed by Claude, Mar 3 unsigned.
    const run = async (args: string[], env: Record<string, string>, more: Deps = {}) => {
      const repo = await fixture();
      const c = capture();
      const code = await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-video', '--out', outDir(), ...args], env, c.io, { ...deps, ...more });
      expect(code).toBe(0);
      return { out: c.out, repo };
    };
    const lateRow = { id: 'av-late', agent: 'claude', started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z' };

    it('agentsview logs that start late: a summary line and a caveat at minimal, with dates and shares only', async () => {
      const { out, repo } = await run([], { HOME }, { agentsview: async () => JSON.stringify(lateRow) });
      expect(out).toMatch(/^3 commits: 1 with your agents, 0 by your agents, 2 with no agent on record$/m);
      // The Codex fixture's session (Mar 2, 08:00) is not in agentsview, so it is read too.
      expect(out).toMatch(/^Agent logs start: Codex Mar 2 · agentsview Mar 2; 50% of your commits with no agent on record predate them$/m);
      expect(out).toMatch(/^ {2}- 50% of commits with no agent on record predate your earliest agent log \(Mar 2\)\. Older agent logs were removed or are on another machine/m);
      expect(out).not.toMatch(/cleanupPeriodDays/);
      expect(out).not.toContain(repo.split('/').pop()!);
      expect(out).not.toContain('ada@example.com');
    });

    it('Claude Code logs read directly: the hint names its 30-day retention', async () => {
      const home = mkdtempSync(join(tmpdir(), 'mergetape-home-'));
      const dir = join(home, '.claude', 'projects', '-work-example-app');
      mkdirSync(dir, { recursive: true });
      const row = (ts: string) => JSON.stringify({ type: 'assistant', timestamp: ts, sessionId: 'cc-1', cwd: '/work/example-app', message: { model: 'claude-opus-5-5' } });
      writeFileSync(join(dir, 'cc-1.jsonl'), `${row('2026-03-02T10:00:00Z')}\n${row('2026-03-02T11:00:00Z')}\n`);
      const { out } = await run([], { HOME: home });
      expect(out).toMatch(/Agent logs start: Claude Code Mar 2;/);
      expect(out).toMatch(/Claude Code keeps 30 days of logs by default; agentsview or Claude Code's `cleanupPeriodDays` setting keep a full year/);
    });

    it('--no-agents: says agent sessions were not read', async () => {
      const { out } = await run(['--no-agents'], {});
      expect(out).toContain('  - Agent sessions were not read (--no-agents), so agent work without a co-author line could not be credited');
      expect(out).not.toMatch(/Agent logs start/);
      expect(out).not.toMatch(/of your commits have no agent on record/);
    });
  });

  it('still reads the Claude Code and Codex sessions agentsview does not hold', async () => {
    const repo = await fixture();
    const at = { started_at: '2026-06-01T10:00:00Z', ended_at: '2026-06-01T11:00:00Z' };
    const rows = [
      { id: 'av-1', agent: 'claude', ...at },
      // The Codex fixture's session, under agentsview's prefixed id.
      { id: 'codex:22222222-aaaa-4bbb-8ccc-000000000001', agent: 'codex', ...at },
    ];
    const c = capture();
    await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--out', outDir()], { HOME }, c.io, {
      agentsview: async () => rows.map((r) => JSON.stringify(r)).join('\n'),
    });
    expect(c.out).toMatch(/agentsview: 2 · claude-code: 1 · codex: 1, 1 already in agentsview/);
  });

  it('takes a local session with another id but the same agent and start time as already in agentsview', async () => {
    const repo = await fixture();
    // The Claude Code fixture's session opens at 09:59:00.
    const row = { id: 'av-1', agent: 'claude', started_at: '2026-03-02T09:59:20Z', ended_at: '2026-03-02T11:00:00Z' };
    const c = capture();
    await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--out', outDir()], { HOME }, c.io, {
      agentsview: async () => JSON.stringify(row),
    });
    expect(c.out).toMatch(/agentsview: 1 · claude-code: 1, 1 already in agentsview · codex: 1/);
  });

  it("reads agentsview's per-model message counts only when the discography card is shown", async () => {
    const repo = await fixture();
    const homes: string[] = [];
    const modelUses = async (home: string) => {
      homes.push(home);
      return [
        { model: 'claude-opus-5-5', first: '2026-02-01T09:00:00Z', uses: 100 },
        { model: 'gpt-5.5', first: '2026-04-01T09:00:00Z', uses: 30 },
        { model: 'gpt-5.6', first: '2026-07-11T04:07:26Z', uses: 1 },
      ];
    };
    const args = ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--out', outDir()];
    await main(args, { HOME }, capture().io, { ...deps, modelUses });
    await main([...args, '--cards', 'hero,credits'], { HOME }, capture().io, { ...deps, modelUses });
    await main([...args, '--cards', 'discography', '--no-agentsview'], { HOME }, capture().io, { ...deps, modelUses });
    await main([...args, '--cards', 'discography', '--no-agents'], { HOME }, capture().io, { ...deps, modelUses });
    expect(homes).toEqual([]);

    const c = capture();
    let disco: { big: string; lines?: { accent?: string; text: string }[] } | undefined;
    await main([...args, '--cards', 'discography'], { HOME }, c.io, { ...deps, modelUses, onCards: (cs) => (disco = cs.find((x) => x.id === 'discography')) });
    expect(homes).toEqual([HOME]);
    expect(c.out).toMatch(/models: agentsview messages \(\d+\.\d s\)/);
    // The trailer (Mar 2) and the archive (Feb 1) spell Claude Opus 5.5 differently: one model, the earlier date.
    // The Claude Code fixture adds Claude Sonnet 5.5 (one message) and the Codex one gpt-5-codex (one turn): too few uses.
    expect(disco!.big).toBe('2 models');
    expect(disco!.lines).toEqual([{ accent: 'Apr 1', text: 'GPT-5.5' }, { accent: 'Feb 1', text: 'Claude Opus 5.5' }]);
  });

  it('--no-agentsview reads the local agent logs without touching agentsview at all', async () => {
    // Commit falls inside the fixture Claude Code session (2026-03-02T09:59–10:01Z), so without the
    // --no-agentsview guard sessionsToSearch would open the archive for commit commands and IDs.
    const repo = await makeRepo([
      { ...ada, date: '2026-03-02T10:00:30+00:00', message: 'feat: unsigned during session', files: { 'a.ts': '1' } },
    ]);
    const called: string[] = [];
    const c = capture();
    const code = await main(
      ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agentsview', '--no-video', '--cards', 'all', '--show-spend', '--out', outDir()],
      { HOME },
      c.io,
      {
        agentsview: async () => (called.push('agentsview'), null),
        agentsviewDb: async () => (called.push('agentsviewDb'), null),
        commitMessages: async () => (called.push('commitMessages'), new Map()),
        commitShas: async () => (called.push('commitShas'), new Map()),
        modelUses: async () => (called.push('modelUses'), null),
        usageCache: async () => (called.push('usageCache'), null),
      },
    );
    expect(code).toBe(0);
    expect(called).toEqual([]);
    expect(c.out).toMatch(/agentsview: off · claude-code: 1 · codex: 1/);
    expect(c.out).not.toContain("can't tell subagents apart");
  });

  it('runs the GitHub lookup and the agent readers at the same time', async () => {
    const repo = await makeRepo([
      { author: 'Claude', email: 'noreply@anthropic.com', date: '2026-03-02T10:00:00+00:00', message: 'by agent', files: { b: '1' } },
    ]);
    execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example-org/example-app.git'], { cwd: repo });
    let agentsviewStarted!: () => void;
    const started = new Promise<void>((r) => (agentsviewStarted = r));
    let overlapped = false;
    const fetchImpl = async () => {
      overlapped = await Promise.race([started.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 500))]);
      return new Response(JSON.stringify({ data: { repository: {} } }), { status: 200 });
    };
    await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--github-login', 'ada-example', '--out', outDir()], { HOME, GITHUB_TOKEN: 't' }, capture().io, {
      fetch: fetchImpl as typeof fetch,
      runGh: async () => null,
      agentsview: async () => (agentsviewStarted(), null),
    });
    expect(overlapped).toBe(true);
  });

  it('counts lines locally and times that source on its own', async () => {
    const repo = await fixture();
    const c = capture();
    await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--cards', 'all', '--out', outDir()], {}, c.io, deps);
    expect(c.out).toMatch(/lines: git \(\d+\.\d s\)/);
  });

  it('at full, lists the top folders and extensions behind "lines written"; below full, never', async () => {
    const repo = await makeRepo([
      { ...ada, date: '2026-03-01T10:00:00+00:00', message: 'feat: one', files: { 'web/a.ts': '1\n2\n3\n', 'web/b.ts': '1\n', 'README.md': 'x\ny\n', 'tools/run': '1\n' } },
      { ...ada, date: '2026-03-02T10:00:00+00:00', message: 'feat: two', files: { 'api/x.py': '1\n2\n3\n4\n5\n' } },
    ]);
    const args = ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--cards', 'all', '--out', outDir()];
    const full = capture();
    await main([...args, '--share', 'full'], {}, full.io, deps);
    expect(full.out).toContain('Lines written by folder: api/ 5 · web/ 4 · (root) 2 · tools/ 1');
    expect(full.out).toContain('Lines written by extension: .py 5 · .ts 4 · .md 2 · (none) 1');
    for (const share of ['minimal', 'standard']) {
      const c = capture();
      await main([...args, '--share', share], {}, c.io, deps);
      expect(c.out).not.toContain('Lines written by');
    }
  });

  it("doesn't count lines when the lines card isn't shown (the default deck)", async () => {
    const repo = await fixture();
    const c = capture();
    await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', outDir()], {}, c.io, deps);
    expect(c.out).toMatch(/lines: not shown/);
  });

  it('skips the lines card on a blob-less clone with no GitHub, with a generic caveat', async () => {
    const repo = await fixture();
    execFileSync('git', ['config', 'remote.origin.promisor', 'true'], { cwd: repo });
    const c = capture();
    await main(['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--cards', 'all', '--out', outDir()], {}, c.io, deps);
    expect(c.out).toMatch(/lines: skipped/);
    expect(c.out).toMatch(/Lines of code need full file history or GitHub/);
  });

  it('reads spend only with --show-spend', async () => {
    const repo = await fixture();
    let read = 0;
    const usageCache = async () => (read++, [{ model: 'claude-opus-5-5', input: 1_000_000, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false }, { model: 'gpt-5-codex', input: 5, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false }]);
    const args = ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--out', outDir()];
    const off = capture();
    await main(args, { HOME }, off.io, { ...deps, usageCache });
    expect(read).toBe(0);
    expect(off.out).not.toMatch(/spend/i);
    const on = capture();
    await main([...args, '--show-spend'], { HOME }, on.io, { ...deps, usageCache });
    expect(read).toBe(1);
    expect(on.out).toMatch(/spend: agentsview usage cache/);
    expect(on.out).toMatch(/Spend excludes 1 unpriced model/);
  });

  it('--show-spend with no priced usage says so with a generic caveat', async () => {
    const repo = await fixture();
    const args = ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--out', outDir(), '--show-spend'];
    for (const rows of [[], [{ model: 'deepseek-v3.2', input: 5, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false }]]) {
      const c = capture();
      await main(args, { HOME }, c.io, { ...deps, usageCache: async () => rows });
      expect(c.out).toContain('No priced token usage found');
    }
  });

  it('counts a commit once when the same repo is passed twice', async () => {
    const repo = await fixture();
    const c = capture();
    await main(['--repo', repo, '--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', outDir()], {}, c.io, deps);
    expect(c.out).toMatch(/^3 commits/m);
  });

  it('exits 1 with a one-line message for a folder that is not a git repo', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'not-a-repo-'));
    const c = capture();
    const code = await main(['--repo', dir, '--email', 'ada@example.com', '--no-github', '--no-agents'], {}, c.io, deps);
    expect(code).toBe(1);
    expect(c.err).toBe(`Not a git repository: ${dir}\n`);
  });

  it('with zero commits for you, still succeeds without a hero card and says so', async () => {
    const repo = await fixture();
    const out = outDir();
    const c = capture();
    const code = await main(['--repo', repo, '--year', '2026', '--email', 'nobody@example.com', '--no-github', '--out', out], { HOME }, c.io, deps);
    expect(code).toBe(0);
    expect(existsSync(join(out, 'index.html'))).toBe(true);
    expect(existsSync(join(out, 'cards', 'hero-square.png'))).toBe(false);
    expect(c.out).toMatch(/No commits by you in 2026/);
  });

  it.each([
    [['--share', 'bogus'], /minimal, standard, full/],
    [['--share', 'minimal,bogus'], /Invalid --share "bogus"/],
    [['--share', 'minimal,'], /Invalid --share "minimal,"/],
    [['--share', 'minimal,standard,minimal'], /--share lists "minimal" twice/],
    [['--share', 'full, full'], /--share lists "full" twice/],
    [['--year', '20x6'], /--year/],
    [['--drop', 'nope'], /Unknown card "nope".*hero/],
    [['--agent', 'broken'], /Name=regex/],
    [['--genre', 'polka'], /Unknown genre "polka"/],
    [['--genre', 'hiphop,jazz'], /--genre takes one genre/],
    [['--frobnicate'], /Unknown option/],
  ])('exits 2 on bad input %j', async (args, message) => {
    const c = capture();
    const code = await main([...args, '--no-github', '--no-agents'], {}, c.io, deps);
    expect(code).toBe(2);
    expect(c.err).toMatch(message);
    expect(c.err).not.toMatch(/\n\s+at /);
  });

  it('keeps repo names, paths and emails out of the terminal at minimal and standard', async () => {
    const base = mkdtempSync(join(tmpdir(), 'mergetape-leak-'));
    const parent = join(base, 'CANARY-PATH-SEGMENT');
    mkdirSync(parent);
    const shallow = shallowClone(await fixture());
    const repo = join(parent, 'CANARY-REPO-NAME');
    renameSync(shallow, repo);
    execFileSync('git', ['remote', 'set-url', 'origin', 'git@github.com:CANARY-OWNER/CANARY-REPO-NAME.git'], { cwd: repo });
    const home = join(base, 'CANARY-HOME');
    const proj = join(home, '.claude', 'projects', 'p');
    mkdirSync(proj, { recursive: true });
    writeFileSync(join(proj, 's.jsonl'), '{"type":"assistant", broken\n');
    const canaries = ['CANARY-OWNER', 'CANARY-PATH-SEGMENT', 'CANARY-REPO-NAME', 'CANARY-HOME', 'ada@example.com', 'canary-alias@example.com'];
    for (const share of ['minimal', 'standard']) {
      const c = capture();
      const code = await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--email', 'canary-alias@example.com', '--no-github', '--share', share, '--out', join(base, `out-${share}`)],
        { HOME: home },
        c.io,
        { agentsview: async () => { throw new Error('boom at /CANARY-HOME/x'); } },
      );
      expect(code).toBe(0);
      expect(c.out).toMatch(/Caveats:/);
      expect(c.out).toMatch(/shallow/);
      const text = (c.out + c.err).replaceAll(join(base, `out-${share}`), '<out>');
      expect(canaries.filter((x) => text.includes(x))).toEqual([]);
    }
    const full = capture();
    await main(
      ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--share', 'full', '--out', join(base, 'out-full')],
      { HOME: home },
      full.io,
      { agentsview: async () => { throw new Error('boom'); } },
    );
    expect(full.out).toContain('CANARY-REPO-NAME');
    // Several levels in one run: the one summary follows the strictest of them.
    for (const [share, strictest] of [['minimal,full', 'minimal'], ['full,standard', 'standard']] as const) {
      const c = capture();
      const out = join(base, `out-${share}`);
      const code = await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--email', 'canary-alias@example.com', '--no-github', '--share', share, '--out', out],
        { HOME: home },
        c.io,
        { agentsview: async () => { throw new Error('boom at /CANARY-HOME/x'); } },
      );
      expect(code).toBe(0);
      expect(c.out).toContain(`(this summary follows ${strictest})`);
      expect(c.out).not.toContain('Lines written by');
      expect(c.out).toMatch(/shallow/);
      const text = (c.out + c.err).replaceAll(out, '<out>');
      expect(canaries.filter((x) => text.includes(x))).toEqual([]);
      // The same run did write a full deck; the one-level full run above shows these flags do reach the canary.
      expect(existsSync(join(out, 'full', 'index.html'))).toBe(true);
    }
  });

  it('end to end at minimal: no canary from co-authors, custom agents, agent names, paths or API errors leaks', async () => {
    const base = mkdtempSync(join(tmpdir(), 'mergetape-e2e-'));
    const parent = join(base, 'CANARY-PATH-SEGMENT');
    mkdirSync(parent);
    const made = await makeRepo([
      {
        ...ada,
        date: '2026-03-01T10:00:00+00:00',
        message: 'CANARY-COMMIT-TITLE\n\nCo-authored-by: CANARY-COAUTHOR Model 7 <bot@canary-agent.example>\nCo-authored-by: CANARY-PERSON <canary.person@example.com>',
        files: { 'canary-area/a.ts': '1' },
      },
      {
        ...ada,
        date: '2026-03-02T02:30:00+00:00',
        message: 'two\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>',
        files: { 'canary-area/b.ts': '1' },
      },
      { author: 'Claude', email: 'noreply@anthropic.com', date: '2026-03-03T10:00:00+00:00', message: 'by agent', files: { 'canary-area/c.ts': '1' } },
    ]);
    const repo = join(parent, 'CANARY-REPO-NAME');
    renameSync(made, repo);
    execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:CANARY-OWNER/CANARY-REPO-NAME.git'], { cwd: repo });
    const rows = [
      { id: 's1', agent: 'claude', started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z', project: '/CANARY-PROJECT/x', user_message_count: 3 },
      { id: 's2', agent: 'canarytoolz', started_at: '2026-03-03T10:00:00Z', ended_at: '2026-03-03T11:00:00Z', project: '/CANARY-PROJECT/y', model_usage: { 'canary-model-q': 5 }, user_message_count: 3 },
    ];
    const fetchImpl = async () =>
      new Response(JSON.stringify({ data: { repository: null }, errors: [{ message: 'CANARY-API-ERROR for CANARY-OWNER' }] }), { status: 200 });
    const canaries = [
      'canary-path-segment', 'canary-repo-name', 'canary-owner', 'canary-commit-title', 'canary-coauthor', 'canary-person',
      'canary-agent', 'canary-custom-agent', 'canarytoolz', 'canary-project', 'canary-model', 'canary-api-error', 'canary-area',
      'ada@example.com',
    ];
    const run = async (share: string) => {
      const out = join(mkdtempSync(join(tmpdir(), 'mergetape-out-')), 'o');
      const c = capture();
      const code = await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--github-login', 'ada-example', '--share', share, '--cards', 'all', '--out', out,
          '--agent', 'CANARY-CUSTOM-AGENT=canary-agent\\.example'],
        { HOME: join(base, 'empty-home'), GITHUB_TOKEN: 't' },
        c.io,
        { fetch: fetchImpl as unknown as typeof fetch, runGh: async () => null, sleep: async () => {}, agentsview: async () => rows.map((r) => JSON.stringify(r)).join('\n') },
      );
      expect(code).toBe(0);
      const html = readFileSync(join(out, 'index.html'), 'utf8');
      return { text: (c.out + c.err).replaceAll(out, '<out>') + html, html, stdout: c.out };
    };
    const minimal = await run('minimal');
    expect(canaries.filter((x) => minimal.text.toLowerCase().includes(x))).toEqual([]);
    expect(minimal.html).toContain('CLAUDE OPUS 5.5');
    expect(minimal.html).toContain('>OTHER<');
    expect(minimal.stdout).toMatch(/GitHub query failed/);
    const full = await run('full');
    expect(full.html).toContain('CANARY-CUSTOM-AGENT');
    expect(full.html.toLowerCase()).toContain('canarytoolz');
    expect(full.stdout).toContain('CANARY-API-ERROR');
  });

  it('names your emails in "Matched as you" only at full', async () => {
    const repo = await fixture();
    for (const [share, shown] of [['minimal', false], ['full', true]] as const) {
      const c = capture();
      await main(['--repo', repo, '--year', '2026', '--email', 'nobody@example.com', '--no-github', '--no-agents', '--share', share, '--out', outDir()], {}, c.io, deps);
      expect(c.out).toMatch(/Matched as you/);
      expect(c.out.includes('nobody@example.com')).toBe(shown);
    }
  });

  it('rejects unknown card ids in --cards and --drop', async () => {
    for (const flag of ['--cards', '--drop']) {
      const c = capture();
      expect(await main([flag, 'hero,bogus'], {}, c.io)).toBe(2);
      expect(c.err).toMatch(new RegExp(`Unknown card "bogus" in ${flag}`));
    }
  });

  it('prints help', async () => {
    const c = capture();
    expect(await main(['--help'], {}, c.io)).toBe(0);
    expect(c.out).toMatch(/--share minimal\|standard\|full/);
  });

  it('asks GitHub for your login once when a commit under a GitHub noreply address is not matched yet, whatever cards are shown', async () => {
    // Three edits made on github.com: your login in the address, your profile name rather than your git name.
    const web = { author: 'Ada E.', email: '12345+ada-example@users.noreply.github.com' };
    const repo = await makeRepo([
      { ...ada, date: '2026-03-01T10:00:00+00:00', message: 'feat: local', files: { a: '1' } },
      ...[2, 3, 4].map((d) => ({ ...web, date: `2026-03-0${d}T10:00:00+00:00`, message: `docs: web edit ${d}`, files: { [`d${d}`]: '1' } })),
    ]);
    let calls: string[] = [];
    const fetchImpl = async (_url: unknown, init?: RequestInit) => {
      const { query } = JSON.parse(String(init!.body)) as { query: string };
      calls.push(query.includes('viewer') ? 'viewer' : 'other');
      return new Response(JSON.stringify({ data: query.includes('viewer') ? { viewer: { login: 'ada-example' } } : {} }), { status: 200 });
    };
    const run = async (target: string, extra: string[]) => {
      calls = [];
      const c = capture();
      const code = await main(
        ['--repo', target, '--year', '2026', '--email', 'ada@example.com', '--no-agents', '--no-video', '--cards', 'hero', '--out', outDir(), ...extra],
        { GITHUB_TOKEN: 't' }, c.io, { ...deps, fetch: fetchImpl as unknown as typeof fetch, runGh: async () => null, sleep: async () => {} },
      );
      expect(code).toBe(0);
      return c.out;
    };
    expect(await run(repo, [])).toContain('4 commits:');
    expect(calls).toEqual(['viewer']);
    // With the login given, or GitHub off, nothing is asked.
    expect(await run(repo, ['--github-login', 'Ada-Example'])).toContain('4 commits:');
    expect(calls).toEqual([]);
    expect(await run(repo, ['--no-github'])).toContain('1 commits:');
    expect(calls).toEqual([]);
    // A repo with no such commit never calls GitHub for a login.
    expect(await run(await fixture(), [])).toContain('3 commits:');
    expect(calls).toEqual([]);
  });

  it('a person named like an agent is not that agent: their private GitHub address, their own branches', async () => {
    const jules = { author: 'Jules Verne', email: 'jules.verne@acme.example' };
    const env = (date: string) => ({
      GIT_AUTHOR_NAME: jules.author, GIT_AUTHOR_EMAIL: jules.email, GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_NAME: jules.author, GIT_COMMITTER_EMAIL: jules.email, GIT_COMMITTER_DATE: date,
    });
    const git = (repo: string, args: string[], date: string) =>
      execFileSync('git', args, { cwd: repo, env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', ...env(date) } });
    const branched = await makeRepo([{ ...jules, date: '2026-01-10T10:00:00+00:00', message: 'base', files: { a: '1' } }]);
    git(branched, ['checkout', '-q', '-b', 'jules/fix-login'], '2026-02-01T10:00:00+00:00');
    git(branched, ['commit', '-q', '--allow-empty', '-m', 'by hand 1'], '2026-02-01T10:00:00+00:00');
    git(branched, ['commit', '-q', '--allow-empty', '-m', 'by hand 2'], '2026-02-02T10:00:00+00:00');
    git(branched, ['checkout', '-q', 'main'], '2026-02-03T10:00:00+00:00');
    git(branched, ['merge', '-q', '--no-ff', '-m', 'Merge pull request #7 from acme/jules/fix-login', 'jules/fix-login'], '2026-02-03T10:00:00+00:00');
    const run = async (repo: string, who: string[]) => {
      const c = capture();
      expect(await main(['--repo', repo, '--year', '2026', ...who, '--no-github', '--no-agents', '--no-video', '--cards', 'hero', '--out', outDir()], { HOME }, c.io, deps)).toBe(0);
      return c.out;
    };
    expect(await run(branched, ['--name', 'Jules Verne', '--email', jules.email])).toContain('3 commits: 0 with your agents, 0 by your agents, 3 with no agent on record');

    const claude = { author: 'Claude Martin', email: '4242+cmartin@users.noreply.github.com' };
    const privateEmail = await makeRepo([1, 2, 3].map((d) => ({ ...claude, date: `2026-02-0${d}T10:00:00+01:00`, message: `by hand ${d}`, files: { [`f${d}`]: '1' } })));
    expect(await run(privateEmail, ['--name', 'Claude Martin', '--email', claude.email])).toContain('3 commits: 0 with your agents, 0 by your agents, 3 with no agent on record');
  });

  it('reviews: searched for the reviews card or the musician match, at most six searches; --no-github skips both', async () => {
    const repo = await fixture();
    const queries: string[] = [];
    const fetchImpl = async (_url: unknown, init?: RequestInit) => {
      const { query, variables } = JSON.parse(String(init!.body)) as { query: string; variables: { q?: string } };
      if (query.includes('viewer')) return new Response(JSON.stringify({ data: { viewer: { login: 'ada-example' } } }), { status: 200 });
      if (variables.q?.includes('reviewed-by:')) queries.push(variables.q);
      return new Response(JSON.stringify({ data: { search: { issueCount: variables.q?.includes('reviewed-by:ada-example') ? 1500 : 3 } } }), { status: 200 });
    };
    const run = async (extra: string[]) => {
      const out = outDir();
      const c = capture();
      const code = await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-agents', '--out', out, ...extra],
        { GITHUB_TOKEN: 't' }, c.io, { ...deps, fetch: fetchImpl as unknown as typeof fetch, runGh: async () => null, sleep: async () => {} },
      );
      expect(code).toBe(0);
      return readFileSync(join(out, 'index.html'), 'utf8');
    };
    expect(await run(['--cards', 'hero,credits'])).not.toContain('card-reviews');
    expect(queries).toEqual([]);
    expect(await run([])).not.toContain('card-reviews');
    expect(queries).toHaveLength(6);
    queries.length = 0;
    const all = await run(['--cards', 'all']);
    expect(all).toContain('card-reviews');
    expect(all).toContain('1,500');
    expect(queries).toHaveLength(6);
    queries.length = 0;
    expect(await run(['--cards', 'all', '--no-github'])).not.toContain('card-reviews');
    expect(queries).toEqual([]);
  });
});

describe('the musician match', () => {
  it('is the same whichever cards are shown', async () => {
    const repo = await fixture();
    execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/example-org/example-repo.git'], { cwd: repo });
    // 300 pull requests reviewed and 240 closed without merging: each is what one style is matched on.
    const fetchImpl = async (_url: unknown, init?: RequestInit) => {
      const { query, variables } = JSON.parse(String(init!.body)) as { query: string; variables: { q?: string } };
      if (query.includes('viewer')) return new Response(JSON.stringify({ data: { viewer: { login: 'ada-example' } } }), { status: 200 });
      return new Response(JSON.stringify({ data: { search: { issueCount: variables.q?.includes('reviewed-by:') ? 300 : 240, nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } } }), { status: 200 });
    };
    const match = async (extra: string[]) => {
      let seen: unknown;
      const code = await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-agents', '--no-video', '--out', outDir(), ...extra],
        { GITHUB_TOKEN: 't' }, capture().io,
        { ...deps, fetch: fetchImpl as unknown as typeof fetch, runGh: async () => null, sleep: async () => {}, onStats: (s) => { seen = { musician: s.musician, scores: s.musicianScores }; } },
      );
      expect(code).toBe(0);
      return seen;
    };
    const all = await match(['--cards', 'all']);
    expect((all as { scores: { id: string }[] }).scores.map((x) => x.id)).toEqual(expect.arrayContaining(['vault', 'mastering']));
    for (const cards of [[], ['--cards', 'musician'], ['--cards', 'hero,liner-sheet'], ['--cards', 'all', '--drop', 'b-sides,reviews,lines']]) expect(await match(cards), cards.join(' ')).toEqual(all);
  });
});

describe('several sharing levels in one run', () => {
  const session = { id: 'av-1', agent: 'claude', started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z' };
  /** Every slow source, counted: a run with several levels must read each as often as a one-level run. */
  function countedDeps() {
    const calls = { agentsview: 0, modelUses: 0, usageCache: 0, commitMessages: 0, fetch: 0 };
    const fetchImpl = async (_url: unknown, init?: RequestInit) => {
      calls.fetch++;
      const { query } = JSON.parse(String(init!.body)) as { query: string };
      if (query.includes('viewer')) return new Response(JSON.stringify({ data: { viewer: { login: 'ada-example' } } }), { status: 200 });
      if (query.includes('search')) return new Response(JSON.stringify({ data: { search: { issueCount: 3, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } }), { status: 200 });
      return new Response(JSON.stringify({ data: { repository: {} } }), { status: 200 });
    };
    const d: Deps = {
      agentsview: async () => (calls.agentsview++, JSON.stringify(session)),
      modelUses: async () => (calls.modelUses++, [{ model: 'claude-opus-5-5', first: '2026-02-01T10:00:00Z', uses: 50 }]),
      usageCache: async () => (calls.usageCache++, [{ model: 'claude-opus-5-5', input: 1_000_000, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false }]),
      commitMessages: async () => (calls.commitMessages++, new Map()),
      fetch: fetchImpl as typeof fetch,
      runGh: async () => null,
      sleep: async () => {},
      now: () => new Date('2026-12-04T00:00:00Z'),
    };
    return { calls, d };
  }
  const flags = ['--year', '2026', '--email', 'ada@example.com', '--cards', 'all', '--drop', 'night-owl', '--show-spend', '--opus-title', 'The Example Saga', '--genre', 'jazz'];
  async function run(repo: string, share: string) {
    const out = outDir();
    const byLevel: Record<string, string> = {};
    const { calls, d } = countedDeps();
    const c = capture();
    const code = await main(['--repo', repo, ...flags, '--share', share, '--out', out], { HOME, GITHUB_TOKEN: 't' }, c.io, {
      ...d,
      onCards: (cards, level) => (byLevel[level] = JSON.stringify(cards)),
    });
    expect(c.err).not.toMatch(/failed/);
    expect(code).toBe(0);
    return { out, byLevel, calls, stdout: c.out };
  }
  const ids = (json: string) => (JSON.parse(json) as { id: string }[]).map((k) => k.id);

  it('writes one folder per level, each the same as a one-level run at that level', async () => {
    const repo = await fixture();
    const min = await run(repo, 'minimal');
    const std = await run(repo, 'standard');
    // Positive control: the two levels do build different cards from this repo.
    expect(min.byLevel.minimal).not.toBe(std.byLevel.standard);
    expect(std.byLevel.standard).toContain('customer-x');
    const png = (out: string, f: string) => readFileSync(join(out, 'cards', f));
    expect(readdirSync(join(min.out, 'cards')).some((f) => !png(min.out, f).equals(png(std.out, f)))).toBe(true);
    for (const share of ['minimal,standard', 'standard,minimal']) {
      const both = await run(repo, share);
      expect(Object.keys(both.byLevel)).toEqual(['minimal', 'standard']);
      expect(both.byLevel.minimal).toBe(min.byLevel.minimal);
      expect(both.byLevel.standard).toBe(std.byLevel.standard);
      for (const [level, one] of [['minimal', min], ['standard', std]] as const) {
        expect(readFileSync(join(both.out, level, 'index.html'), 'utf8')).toBe(readFileSync(join(one.out, 'index.html'), 'utf8'));
        expect(readdirSync(join(both.out, level, 'cards')).sort()).toEqual(readdirSync(join(one.out, 'cards')).sort());
        for (const f of readdirSync(join(one.out, 'cards'))) expect(png(join(both.out, level), f).equals(png(one.out, f)), f).toBe(true);
        expect(ids(both.byLevel[level]!)).not.toContain('night-owl');
        expect(ids(both.byLevel[level]!)).toContain('spend');
      }
      expect(readFileSync(join(both.out, 'standard', 'index.html'), 'utf8').toLowerCase()).toContain('customer-x');
      expect(readFileSync(join(both.out, 'minimal', 'index.html'), 'utf8').toLowerCase()).not.toContain('customer-x');
      expect(existsSync(join(both.out, 'index.html'))).toBe(false);
      expect(existsSync(join(both.out, 'cards'))).toBe(false);
      expect(both.stdout).toContain(`Wrote one folder per level, each with index.html and PNG cards in cards/: minimal ${join(both.out, 'minimal')} · standard ${join(both.out, 'standard')}`);
      expect(both.stdout).toContain('Sharing levels: minimal, standard (this summary follows minimal)');
    }
  });

  it('reads every source as often as a one-level run does', async () => {
    const repo = await fixture();
    const one = await run(repo, 'minimal');
    const all = await run(repo, 'minimal,standard,full');
    expect(Object.keys(all.byLevel)).toEqual(['minimal', 'standard', 'full']);
    expect(all.calls).toEqual(one.calls);
    expect(one.calls).toMatchObject({ agentsview: 1, modelUses: 1, usageCache: 1 });
    expect(one.calls.fetch).toBeGreaterThan(0);
  });

  it('cleans each folder on its own; a one-level run leaves the level folders alone', async () => {
    const repo = await fixture();
    const out = outDir();
    const base = ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', out];
    // An earlier one-level run left a full deck at the top; the skill keeps its tickets file there too.
    expect(await main([...base, '--share', 'full', '--cards', 'all'], {}, capture().io, deps)).toBe(0);
    writeFileSync(join(out, 'tickets.jsonl'), '{}\n');
    writeFileSync(join(out, 'mergetape-2026.mp4'), 'an old video');
    writeFileSync(join(out, 'cards', 'my-notes.txt'), 'keep me');
    expect(await main([...base, '--share', 'minimal,full', '--cards', 'all'], {}, capture().io, deps)).toBe(0);
    expect(existsSync(join(out, 'index.html'))).toBe(false);
    expect(existsSync(join(out, 'mergetape-2026.mp4'))).toBe(false);
    expect(readdirSync(join(out, 'cards'))).toEqual(['my-notes.txt']);
    expect(existsSync(join(out, 'tickets.jsonl'))).toBe(true);
    expect(readdirSync(join(out, 'full', 'cards'))).toContain('areas-square.png');

    // A level folder removes only the cards and video it didn't make this time.
    writeFileSync(join(out, 'minimal', 'mergetape-2026.mp4'), 'an old video');
    writeFileSync(join(out, 'full', 'cards', 'late-night-square.png'), 'a v0.1 card');
    writeFileSync(join(out, 'full', 'cards', 'my-notes.txt'), 'keep me');
    expect(await main([...base, '--share', 'minimal,full', '--drop', 'night-owl'], {}, capture().io, deps)).toBe(0);
    const fullCards = readdirSync(join(out, 'full', 'cards'));
    for (const gone of ['areas-', 'night-owl-', 'late-night-']) expect(fullCards.some((f) => f.startsWith(gone))).toBe(false);
    expect(fullCards).toContain('hero-square.png');
    expect(fullCards).toContain('my-notes.txt');
    expect(existsSync(join(out, 'minimal', 'mergetape-2026.mp4'))).toBe(false);

    // Level folders this run doesn't write stay as they are.
    expect(await main([...base, '--share', 'minimal,standard'], {}, capture().io, deps)).toBe(0);
    expect(readdirSync(join(out, 'full', 'cards'))).toContain('hero-square.png');

    // A one-level run writes at the top and leaves every level folder alone.
    expect(await main([...base, '--share', 'minimal'], {}, capture().io, deps)).toBe(0);
    expect(existsSync(join(out, 'index.html'))).toBe(true);
    for (const level of ['minimal', 'standard', 'full']) {
      expect(existsSync(join(out, level, 'index.html'))).toBe(true);
      expect(readdirSync(join(out, level, 'cards'))).toContain('hero-square.png');
    }
  });
});
