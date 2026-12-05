import { mkdirSync, mkdtempSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.js';
import { main } from '../src/cli.js';
import { discoverRepos, findRepos, hasYourCommits, remoteKey } from '../src/repos.js';
import { fullClone, gitIn, makeRepo, type FixtureCommit } from './helpers/fixtureRepo.js';
import { useTimeZone } from './helpers/timeZone.js';

const ada = { author: 'Ada Example', email: 'ada@example.com' };
const mine = (date: string, message = 'feat: x'): FixtureCommit => ({ ...ada, date, message, files: { [`${message.length}-${date}.txt`]: '1' } });

/**
 * root/
 *   app/                 yours, origin github.com/example-org/app
 *     nested/inner/      a repo inside a repo, yours
 *   work/x/app-clone/    a second clone of app (https remote): collapsed into app
 *   group/lib/           yours, no remote
 *   group/lib-wt/        a linked worktree of lib: collapsed into lib
 *   old/                 yours, but only last year
 *   bob/                 someone else's
 *   node_modules/pkg/    yours, never searched
 *   .hidden/r/           yours, never searched
 *   d1/d2/d3/d4/deep/    yours, five levels down: past the limit
 */
async function tree() {
  const root = mkdtempSync(join(tmpdir(), 'mt-repos-'));
  const place = (src: string, rel: string) => {
    const to = join(root, rel);
    mkdirSync(dirname(to), { recursive: true });
    renameSync(src, to);
    return to;
  };
  const app = place(await makeRepo([mine('2026-03-01T10:00:00+00:00')]), 'app');
  gitIn(app, ['remote', 'add', 'origin', 'git@github.com:example-org/app.git']);
  place(await makeRepo([mine('2026-04-01T10:00:00+00:00', 'feat: inner')]), 'app/nested/inner');
  const clone = place(fullClone(app), 'work/x/app-clone');
  gitIn(clone, ['remote', 'set-url', 'origin', 'https://github.com/Example-Org/app.git/']);
  const lib = place(await makeRepo([mine('2026-05-01T10:00:00+00:00', 'feat: lib')]), 'group/lib');
  gitIn(lib, ['worktree', 'add', '-q', '-b', 'wt', join(root, 'group', 'lib-wt')]);
  place(await makeRepo([mine('2025-06-01T10:00:00+00:00')]), 'old');
  place(await makeRepo([{ author: 'Bob Sample', email: 'bob@example.com', date: '2026-03-01T10:00:00+00:00', message: 'x', files: { b: '1' } }]), 'bob');
  place(await makeRepo([mine('2026-03-01T10:00:00+00:00')]), 'node_modules/pkg');
  place(await makeRepo([mine('2026-03-01T10:00:00+00:00')]), '.hidden/r');
  place(await makeRepo([mine('2026-03-01T10:00:00+00:00')]), 'd1/d2/d3/d4/deep');
  return root;
}

describe('remoteKey', () => {
  it.each([
    ['git@github.com:Example-Org/app.git', 'github.com/example-org/app'],
    ['https://github.com/example-org/app.git/', 'github.com/example-org/app'],
    ['ssh://git@github.com/example-org/app', 'github.com/example-org/app'],
    ['https://user:secret@gitlab.example.com/team/app.git', 'gitlab.example.com/team/app'],
  ])('%s', (url, key) => expect(remoteKey(url)).toBe(key));

  it('is null for an empty remote', () => expect(remoteKey('  ')).toBeNull());
});

describe('repository discovery', () => {
  it('finds repos four levels down, worktrees included, skipping dependency, hidden and deeper folders', async () => {
    const root = await tree();
    const rel = (await findRepos(root)).map((p) => p.slice(root.length + 1));
    expect(rel).toEqual(['app', 'app/nested/inner', 'bob', 'group/lib', 'group/lib-wt', 'old', 'work/x/app-clone']);
  });

  it('keeps repos with a commit of yours this year, one checkout per repository', async () => {
    const root = await tree();
    const d = await discoverRepos([], [root], 2026, ['ada@example.com']);
    expect(d.repos.map((p) => p.slice(root.length + 1))).toEqual(['app', 'app/nested/inner', 'group/lib']);
    expect(d).toMatchObject({ scanned: 7, withYours: 3 });
    expect((await discoverRepos([], [root], 2025, ['ADA@example.com'])).repos.map((p) => p.slice(root.length + 1))).toEqual(['old']);
    expect((await discoverRepos([], [root], 2026, [])).repos).toEqual([]);
  });

  it('finds a repo by the author date, past a commit with an old committer date', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mt-repos-'));
    const repo = join(root, 'skewed');
    renameSync(await makeRepo([mine('2026-03-01T10:00:00+00:00')]), repo);
    const env = (committed: string) => ({
      GIT_AUTHOR_NAME: 'Bob Sample', GIT_AUTHOR_EMAIL: 'bob@example.com', GIT_AUTHOR_DATE: '2026-04-01T10:00:00+00:00',
      GIT_COMMITTER_NAME: 'Bob Sample', GIT_COMMITTER_EMAIL: 'bob@example.com', GIT_COMMITTER_DATE: committed,
    });
    gitIn(repo, ['commit', '-q', '--allow-empty', '-m', 'skewed clock'], env('2024-04-01T10:00:00+00:00'));
    expect((await discoverRepos([], [root], 2026, ['ada@example.com'])).repos).toEqual([repo]);
  });

  it('of several clones of one repository, reads the one whose default branch is furthest along', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mt-repos-'));
    const origin = await makeRepo([mine('2026-02-01T10:00:00+00:00', 'feat: early')]);
    // Cloned once and never fetched again; its folder sorts first.
    const stale = join(root, 'app-old-checkout');
    renameSync(fullClone(origin), stale);
    gitIn(origin, ['commit', '-q', '--allow-empty', '-m', 'feat: later'], {
      GIT_AUTHOR_NAME: ada.author, GIT_AUTHOR_EMAIL: ada.email, GIT_AUTHOR_DATE: '2026-06-01T10:00:00+00:00',
      GIT_COMMITTER_NAME: ada.author, GIT_COMMITTER_EMAIL: ada.email, GIT_COMMITTER_DATE: '2026-06-01T10:00:00+00:00',
    });
    const fresh = join(root, 'zapp');
    renameSync(fullClone(origin), fresh);
    for (const clone of [stale, fresh]) gitIn(clone, ['remote', 'set-url', 'origin', 'git@github.com:example-org/app.git']);
    const d = await discoverRepos([], [root], 2026, ['ada@example.com']);
    expect(d.repos).toEqual([fresh]);
    expect(d).toMatchObject({ scanned: 2, withYours: 1 });
  });

  it('skips, without reading its history, a repo whose every tip was written and committed over a year before', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mt-repos-'));
    const repo = join(root, 'idle');
    renameSync(await makeRepo([mine('2026-03-01T10:00:00+00:00')]), repo);
    const old = '2024-06-01T10:00:00+00:00';
    gitIn(repo, ['commit', '-q', '--allow-empty', '-m', 'tip from long ago'], {
      GIT_AUTHOR_NAME: 'Bob Sample', GIT_AUTHOR_EMAIL: 'bob@example.com', GIT_AUTHOR_DATE: old,
      GIT_COMMITTER_NAME: 'Bob Sample', GIT_COMMITTER_EMAIL: 'bob@example.com', GIT_COMMITTER_DATE: old,
    });
    expect((await discoverRepos([], [root], 2026, ['ada@example.com'])).repos).toEqual([]);
    gitIn(repo, ['branch', 'recent', 'HEAD~1']);
    expect((await discoverRepos([], [root], 2026, ['ada@example.com'])).repos).toEqual([repo]);
  });

  it('finds a repo whose only commit of yours was written in the year and landed months into the next', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mt-repos-'));
    const repo = join(root, 'late');
    renameSync(await makeRepo([]), repo);
    gitIn(repo, ['commit', '-q', '--allow-empty', '-m', 'written in December, landed in March'], {
      GIT_AUTHOR_NAME: ada.author, GIT_AUTHOR_EMAIL: ada.email, GIT_AUTHOR_DATE: '2025-12-15T10:00:00+00:00',
      GIT_COMMITTER_NAME: ada.author, GIT_COMMITTER_EMAIL: ada.email, GIT_COMMITTER_DATE: '2026-03-10T10:00:00+00:00',
    });
    expect((await discoverRepos([], [root], 2025, ['ada@example.com'])).repos).toEqual([repo]);
    expect((await discoverRepos([], [root], 2026, ['ada@example.com'])).repos).toEqual([]);
  });

  it('keeps every --repo path first, and drops a found checkout of the same repository', async () => {
    const root = await tree();
    const explicit = [join(root, 'work/x/app-clone'), join(root, 'bob')];
    const d = await discoverRepos(explicit, [root], 2026, ['Ada Example']);
    expect(d.repos.map((p) => p.slice(root.length + 1))).toEqual(['work/x/app-clone', 'bob', 'app/nested/inner', 'group/lib']);
    expect(d.withYours).toBe(2);
  });
});

describe('mergetape --repos, end to end', () => {
  const capture = () => {
    let out = '';
    let err = '';
    return {
      io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((err += s), true) } },
      get out() { return out; },
      get err() { return err; },
    };
  };

  it('reads what it finds, says how many in one log line, and adds the repo count to the hero footer', async () => {
    const root = await tree();
    let cards: Card[] = [];
    const run = async (share: string) => {
      const c = capture();
      const code = await main(
        ['--repos', root, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--share', share, '--out', join(mkdtempSync(join(tmpdir(), 'mt-repos-out-')), 'o')],
        {}, c.io, { cwd: join(root, 'app'), onCards: (k: Card[]) => (cards = k) },
      );
      expect(code).toBe(0);
      return c.out;
    };
    const out = await run('minimal');
    expect(out).toMatch(/repos: 3 with your commits in 1 folder \(7 scanned\)/);
    expect(out).toMatch(/git: \d+ commits in 3 repos/);
    expect(out).toContain('3 commits:');
    expect(out).not.toContain(root);
    expect(cards.find((k) => k.id === 'hero')!.footer).toBe('0 with agents · 3 with no agent on record · across 3 repos');
    expect(await run('full')).toContain(`repos: 3 with your commits in ${root} (7 scanned)`);
  });

  it('knows you by one identity for finding and counting: yours, plus each repo\'s own configured email', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mt-repos-'));
    const place = (src: string, rel: string) => {
      renameSync(src, join(root, rel));
      return join(root, rel);
    };
    const as = (email: string, date: string, message: string): FixtureCommit => ({ author: 'Ada Example', email, date, message, files: { [`${message}.txt`]: '1' } });
    const identity = (repo: string, name: string, email: string) => {
      gitIn(repo, ['config', 'user.name', name]);
      gitIn(repo, ['config', 'user.email', email]);
    };
    // Where mergetape is run from: stands in for the global git identity, the work one.
    const home = await makeRepo([]);
    identity(home, 'Ada Example', 'ada@work.example');
    // Sorts first, and has its own identity: a personal email set in this repo only.
    const oss = place(await makeRepo([1, 2, 3].map((d) => as('ada@personal.example', `2026-02-0${d}T10:00:00+00:00`, `oss ${d}`))), 'a-oss');
    identity(oss, 'Ada Example', 'ada@personal.example');
    const work = place(await makeRepo([1, 2, 3, 4, 5].map((d) => as('ada@work.example', `2026-03-0${d}T10:00:00+00:00`, `work ${d}`))), 'b-work');
    identity(work, 'Ada Example', 'ada@work.example');
    // A checkout an agent works in, configured as the agent: its identity must not become yours.
    const claude = { author: 'Claude', email: 'noreply@anthropic.com', files: {} };
    const agent = place(
      await makeRepo([
        as('ada@work.example', '2026-04-01T10:00:00+00:00', 'by hand'),
        { ...claude, date: '2026-04-02T10:00:00+00:00', message: 'by the agent 1' },
        { ...claude, date: '2026-04-03T10:00:00+00:00', message: 'by the agent 2' },
      ]),
      'c-agent',
    );
    identity(agent, 'Claude', 'noreply@anthropic.com');

    const c = capture();
    const code = await main(
      ['--repos', root, '--year', '2026', '--no-github', '--no-agents', '--no-video', '--out', join(mkdtempSync(join(tmpdir(), 'mt-repos-out-')), 'o')],
      {}, c.io, { cwd: home },
    );
    expect(code).toBe(0);
    expect(c.out).toContain('9 commits: 0 with your agents, 0 by your agents, 9 with no agent on record');
    expect(c.out).toContain('2 unattributed agent commits');
  });

  it('finds a repo where you committed only through github.com, by your login or your own noreply email', async () => {
    const root = mkdtempSync(join(tmpdir(), 'mt-repos-'));
    const web = (d: number): FixtureCommit => ({
      author: 'Ada E.', email: '12345+ada-example@users.noreply.github.com', date: `2026-02-0${d}T10:00:00+00:00`, message: `docs: web edit ${d}`, files: { [`d${d}`]: '1' },
    });
    renameSync(await makeRepo([1, 2, 3].map(web)), join(root, 'web-edits'));
    renameSync(await makeRepo([mine('2026-03-01T10:00:00+00:00')]), join(root, 'local'));
    const run = async (extra: string[]) => {
      const c = capture();
      await main(
        ['--repos', root, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--no-video', '--out', join(mkdtempSync(join(tmpdir(), 'mt-repos-out-')), 'o'), ...extra],
        {}, c.io, { cwd: join(root, 'local') },
      );
      return c.out;
    };
    expect(await run([])).toContain('1 commits:');
    expect(await run(['--github-login', 'Ada-Example'])).toContain('4 commits:');
    expect(await run(['--email', 'ada-example@users.noreply.github.com'])).toContain('4 commits:');
  });

  it('a single repo keeps the old footer, and a folder with nothing of yours is a usage error', async () => {
    const root = await tree();
    let cards: Card[] = [];
    const c = capture();
    await main(['--repo', join(root, 'app'), '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', join(mkdtempSync(join(tmpdir(), 'mt-repos-out-')), 'o')], {}, c.io, { onCards: (k: Card[]) => (cards = k) });
    expect(cards.find((k) => k.id === 'hero')!.footer).toBe('0 with agents · 1 with no agent on record');
    const none = capture();
    expect(await main(['--repos', root, '--year', '2026', '--email', 'nobody@example.com', '--name', 'Nobody', '--no-github', '--no-agents'], {}, none.io, { cwd: join(root, 'app') })).toBe(2);
    expect(none.err).toMatch(/No repository under the --repos folder has a commit of yours in 2026 \(7 repositories found\)/);
    expect(none.err).not.toContain(root);
  });
});

describe('hasYourCommits in the local time zone', () => {
  useTimeZone('America/Chicago');

  it('finds a commit stamped 2027 in UTC that is New Year\'s Eve locally', async () => {
    const repo = await makeRepo([mine('2027-01-01T03:00:00+00:00')]);
    expect(await hasYourCommits(repo, 2026, ['ada@example.com'])).toBe(true);
    expect(await hasYourCommits(repo, 2027, ['ada@example.com'])).toBe(false);
  });
});
