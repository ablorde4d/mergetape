import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { NotAGitRepoError, readCommits, repoNameFromRemote } from '../src/connectors/git.js';
import { makeRepo, shallowClone } from './helpers/fixtureRepo.js';

const ada = { author: 'Ada Example', email: 'ada@example.com' };
const noCaveat = () => {};

describe('readCommits', () => {
  it('keeps commits in the year by their own local date, with the author offset intact', async () => {
    const repo = await makeRepo([
      { ...ada, date: '2025-12-31T10:00:00+00:00', message: 'last year', files: { 'a.ts': '1' } },
      { ...ada, date: '2026-01-01T00:10:00+01:00', message: 'first', files: { 'a.ts': '2' } },
      { ...ada, date: '2026-06-15T12:00:00+00:00', message: 'middle', files: { 'b.py': 'x' } },
      { ...ada, date: '2026-12-31T23:30:00-05:00', message: 'nye', files: { 'c.md': 'y' } },
      // 2026-12-31 18:00 UTC, but 1 Jan 2027 where it was written: belongs to 2027.
      { ...ada, date: '2027-01-01T03:00:00+09:00', message: 'next year', files: { 'd.md': 'z' } },
    ]);
    const events = await readCommits(repo, 2026, noCaveat);
    expect(events.map((e) => e.authoredAt).sort()).toEqual([
      '2026-01-01T00:10:00+01:00',
      '2026-06-15T12:00:00+00:00',
      '2026-12-31T23:30:00-05:00',
    ]);
    expect(events.every((e) => e.kind === 'commit' && e.authorEmail === 'ada@example.com')).toBe(true);
    expect(events.every((e) => /^[0-9a-f]{40}$/.test(e.sha))).toBe(true);
  });

  it('reads Co-authored-by trailers', async () => {
    const repo = await makeRepo([
      {
        ...ada,
        date: '2026-03-01T09:00:00+00:00',
        message: 'feat: thing\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nCo-authored-by: Bob Sample <bob@example.com>',
        files: { 'x.ts': '1' },
      },
    ]);
    const [e] = await readCommits(repo, 2026, noCaveat);
    expect(e!.coAuthors).toEqual([
      { name: 'Claude Opus 5.5', email: 'noreply@anthropic.com' },
      { name: 'Bob Sample', email: 'bob@example.com' },
    ]);
  });

  it('marks merge commits', async () => {
    const repo = await makeRepo([
      { ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { 'x.ts': '1' } },
      { ...ada, date: '2026-03-02T09:00:00+00:00', message: 'Merge side', files: { 'y.ts': '1' }, merge: true },
    ]);
    const events = await readCommits(repo, 2026, noCaveat);
    expect(events.filter((e) => e.isMerge)).toHaveLength(1);
    expect(events.filter((e) => !e.isMerge)).toHaveLength(2);
  });

  it('lists the files each commit touched, binary files included', async () => {
    const repo = await makeRepo([
      {
        ...ada,
        date: '2026-03-01T09:00:00+00:00',
        message: 'files',
        files: { 'src/a.ts': 'one\ntwo\nthree\n', 'img.bin': '\u0000\u0001\u0002binary' },
      },
    ]);
    const [e] = await readCommits(repo, 2026, noCaveat);
    expect(e!.files).toEqual([{ path: 'img.bin' }, { path: 'src/a.ts' }]);
  });

  it('applies .mailmap', async () => {
    const repo = await makeRepo(
      [{ author: 'Ada E', email: 'old@example.com', date: '2026-03-01T09:00:00+00:00', message: 'm', files: { a: '1' } }],
      { mailmap: 'Ada Example <new@example.com> <old@example.com>\n' },
    );
    const [e] = await readCommits(repo, 2026, noCaveat);
    expect(e!.authorEmail).toBe('new@example.com');
    expect(e!.authorName).toBe('Ada Example');
  });

  it('throws NotAGitRepoError naming the path', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mergetape-notrepo-'));
    await expect(readCommits(dir, 2026, noCaveat)).rejects.toThrow(NotAGitRepoError);
    await expect(readCommits(dir, 2026, noCaveat)).rejects.toThrow(dir);
    await expect(readCommits(join(dir, 'missing'), 2026, noCaveat)).rejects.toThrow(NotAGitRepoError);
  });

  it('returns nothing for a repo with no commits', async () => {
    const repo = await makeRepo([]);
    expect(await readCommits(repo, 2026, noCaveat)).toEqual([]);
  });

  it('warns when history is shallow', async () => {
    const repo = await makeRepo([
      { ...ada, date: '2026-03-01T09:00:00+00:00', message: 'one', files: { a: '1' } },
      { ...ada, date: '2026-03-02T09:00:00+00:00', message: 'two', files: { a: '2' } },
    ]);
    const clone = shallowClone(repo);
    const caveats: string[] = [];
    const events = await readCommits(clone, 2026, (m) => caveats.push(m));
    expect(events).toHaveLength(1);
    expect(caveats.join(' ')).toMatch(/shallow/);
  });

  it('names the repo after its origin remote, falling back to the folder name', async () => {
    const repo = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'one', files: { a: '1' } }]);
    const [before] = await readCommits(repo, 2026, noCaveat);
    expect(before!.repo).toBe(repo.split('/').pop());
    execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:ada/example-app.git'], { cwd: repo });
    const [after] = await readCommits(repo, 2026, noCaveat);
    expect(after!.repo).toBe('example-app');
  });
});

describe('repoNameFromRemote', () => {
  it.each([
    ['git@github.com:ada/example-app.git', 'example-app'],
    ['https://github.com/ada/example-app', 'example-app'],
    ['https://gitlab.example.com/group/sub/example-app.git/', 'example-app'],
    ['ssh://git@host.example:2222/ada/example-app.git', 'example-app'],
    ['/srv/git/example-app.git', 'example-app'],
    ['', null],
  ])('%s → %s', (url, name) => {
    expect(repoNameFromRemote(url)).toBe(name);
  });
});
