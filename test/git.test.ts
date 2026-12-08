import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { agentBranchCommits, NotAGitRepoError, prNumbersFromMerges, readCommits, repoNameFromRemote } from '../src/connectors/git.js';
import { localLineRows } from '../src/lines.js';
import { fullClone, gitIn, makeRepo, shallowClone } from './helpers/fixtureRepo.js';
import { useTimeZone } from './helpers/timeZone.js';

const ada = { author: 'Ada Example', email: 'ada@example.com' };
const noCaveat = () => {};

describe('readCommits', () => {
  it('lists the Claude cloud sessions a commit message links, from a trailer or mid-body, each once, but not routine links', async () => {
    const repo = await makeRepo([
      {
        ...ada, date: '2026-05-01T12:00:00+00:00', files: { 'a.ts': '1' },
        message: [
          'fix: Handle the empty list',
          '',
          'Started in https://claude.ai/code/session_AbC123 and continued.',
          'See https://claude.ai/code/routines/rtn_Zz9 for the schedule.',
          '',
          'Claude-Session: https://claude.ai/code/session_AbC123',
          'Claude-Session: https://claude.ai/code/session_Def456',
        ].join('\n'),
      },
      { ...ada, date: '2026-05-02T12:00:00+00:00', files: { 'b.ts': '1' }, message: 'chore: Schedule\n\nRoutine: https://claude.ai/code/routines/rtn_Zz9' },
    ]);
    const events = await readCommits(repo, 2026, noCaveat);
    expect(events.find((e) => e.subject.startsWith('fix'))?.claudeSessions).toEqual(['session_AbC123', 'session_Def456']);
    expect(events.find((e) => e.subject.startsWith('chore'))?.claudeSessions).toBeUndefined();
  });

  describe('in America/Chicago', () => {
    useTimeZone('America/Chicago');

    it('keeps commits in the year by the local date, with the author offset intact', async () => {
      const repo = await makeRepo([
        { ...ada, date: '2025-12-31T10:00:00+00:00', message: 'last year', files: { 'a.ts': '1' } },
        // 06:10 UTC: 00:10 on 1 January in Chicago.
        { ...ada, date: '2026-01-01T06:10:00+00:00', message: 'first', files: { 'a.ts': '2' } },
        { ...ada, date: '2026-06-15T12:00:00+00:00', message: 'middle', files: { 'b.py': 'x' } },
        // 1 January 2027 at 03:00 UTC is still New Year's Eve in Chicago: belongs to 2026.
        { ...ada, date: '2027-01-01T03:00:00+00:00', message: 'nye', files: { 'c.md': 'y' } },
        // 31 December 2026 18:00 UTC, but 1 January 2027 where it was written; in Chicago it is 2026 too.
        { ...ada, date: '2027-01-01T03:00:00+09:00', message: 'tokyo', files: { 'd.md': 'z' } },
        { ...ada, date: '2027-01-01T00:30:00-06:00', message: 'next year', files: { 'e.md': 'w' } },
      ]);
      const events = await readCommits(repo, 2026, noCaveat);
      // Git < 2.45 formats UTC in %aI as +00:00; newer Git uses Z. Non-UTC offsets (+09:00) stay untouched.
      expect(events.map((e) => e.authoredAt.replace(/Z$/, '+00:00')).sort()).toEqual([
        '2026-01-01T06:10:00+00:00',
        '2026-06-15T12:00:00+00:00',
        '2027-01-01T03:00:00+00:00',
        '2027-01-01T03:00:00+09:00',
      ]);
      expect(events.every((e) => e.kind === 'commit' && e.authorEmail === 'ada@example.com')).toBe(true);
      expect(events.every((e) => /^[0-9a-f]{40}$/.test(e.sha))).toBe(true);
    });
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

  it('reads co-author lines wherever they sit in the message, not only in the last paragraph', async () => {
    const claude = 'Co-authored-by: Claude <noreply@anthropic.com>';
    const bodies: Record<string, string> = {
      'later paragraph': `* first commit\n\n${claude}\n\n* second commit, written by hand`,
      'separate trailer block': `${claude}\n\nChange-Id: I0123456789abcdef`,
      'glued to body text': `Line one.\nLine two.\nLine three.\nLine four.\n${claude}`,
      'footer after it': `${claude}\n\nGenerated with an agent`,
      indented: `  ${claude}`,
      'after a divider': `Body.\n---\n${claude}`,
      'no colon': 'Co-Authored-By Claude <noreply@anthropic.com>',
      'space before the colon': 'Co-authored-by : Claude <noreply@anthropic.com>',
      'windows line endings': `Body.\r\n\r\n${claude}\r\n`,
    };
    const repo = await makeRepo(
      Object.entries(bodies).map(([subject, body], i) => ({
        ...ada, date: `2026-03-${String(i + 1).padStart(2, '0')}T09:00:00+00:00`, message: `${subject}\n\n${body}`, files: { [`f${i}`]: '1' },
      })),
    );
    const events = await readCommits(repo, 2026, noCaveat);
    expect(Object.fromEntries(events.map((e) => [e.subject, e.coAuthors]))).toEqual(
      Object.fromEntries(Object.keys(bodies).map((subject) => [subject, [{ name: 'Claude', email: 'noreply@anthropic.com' }]])),
    );
  });

  it('reads a co-author line from a message kept with Windows line endings, a stray carriage return at the end included', async () => {
    const repo = await makeRepo([]);
    const file = join(mkdtempSync(join(tmpdir(), 'mergetape-msg-')), 'msg.txt');
    writeFileSync(file, 'feat: x\r\n\r\nCo-authored-by: Claude <noreply@anthropic.com>\r');
    gitIn(repo, ['commit', '-q', '--allow-empty', '--cleanup=verbatim', '-F', file], {
      GIT_AUTHOR_NAME: ada.author, GIT_AUTHOR_EMAIL: ada.email, GIT_AUTHOR_DATE: '2026-03-01T09:00:00+00:00',
      GIT_COMMITTER_NAME: ada.author, GIT_COMMITTER_EMAIL: ada.email, GIT_COMMITTER_DATE: '2026-03-01T09:00:00+00:00',
    });
    const [e] = await readCommits(repo, 2026, noCaveat);
    expect(e!.coAuthors).toEqual([{ name: 'Claude', email: 'noreply@anthropic.com' }]);
  });

  it('reads a co-author given as a bare email or a bare name, once however often it repeats', async () => {
    const repo = await makeRepo([
      {
        ...ada, date: '2026-03-01T09:00:00+00:00', files: { a: '1' },
        message: 'feat: x\n\nCo-authored-by: noreply@anthropic.com\nCo-authored-by: Codex\nCo-authored-by: codex',
      },
    ]);
    const [e] = await readCommits(repo, 2026, noCaveat);
    expect(e!.coAuthors).toEqual([{ name: '', email: 'noreply@anthropic.com' }, { name: 'Codex', email: '' }]);
  });

  it('does not read prose that merely mentions co-authors as a co-author line', async () => {
    const repo = await makeRepo([
      {
        ...ada, date: '2026-03-01T09:00:00+00:00', files: { a: '1' },
        message: 'docs: trailers\n\nCo-authored-by trailers are now read from the whole body.\nSee the Co-authored-by: Claude <noreply@anthropic.com> example.',
      },
    ]);
    const [e] = await readCommits(repo, 2026, noCaveat);
    expect(e!.coAuthors).toEqual([]);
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

describe('repository identity', () => {
  const one = (name: string) => makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: `start ${name}`, files: { [name]: '1' } }]);
  const keyOf = async (repo: string) => (await readCommits(repo, 2026, noCaveat))[0]!.repoKey;

  it('tells apart two unrelated repositories whose remotes end in the same name', async () => {
    const a = await one('a');
    const b = await one('b');
    gitIn(a, ['remote', 'add', 'origin', 'git@github.com:acme/api.git']);
    gitIn(b, ['remote', 'add', 'origin', 'git@github.com:other-org/api.git']);
    expect((await readCommits(a, 2026, noCaveat))[0]!.repo).toBe('api');
    expect((await readCommits(b, 2026, noCaveat))[0]!.repo).toBe('api');
    expect(await keyOf(a)).not.toBe(await keyOf(b));
  });

  it('gives a clone, and a fork under another remote, the key of the repository they came from', async () => {
    const src = await one('a');
    const clone = fullClone(src);
    gitIn(clone, ['remote', 'set-url', 'origin', 'git@github.com:someone/renamed-fork.git']);
    expect(await keyOf(clone)).toBe(await keyOf(src));
  });

  it('falls back to the remote for a shallow clone, whose first commit is cut off', async () => {
    const src = await makeRepo([
      { ...ada, date: '2026-03-01T09:00:00+00:00', message: 'one', files: { a: '1' } },
      { ...ada, date: '2026-03-02T09:00:00+00:00', message: 'two', files: { a: '2' } },
    ]);
    const key = await keyOf(shallowClone(src));
    expect(key).toMatch(/^remote:/);
    expect(key).not.toBe(await keyOf(src));
  });
});

describe('the year is cut on the author date alone', () => {
  const env = (authored: string, committed: string) => ({
    GIT_AUTHOR_NAME: 'Ada Example', GIT_AUTHOR_EMAIL: 'ada@example.com', GIT_AUTHOR_DATE: authored,
    GIT_COMMITTER_NAME: 'Ada Example', GIT_COMMITTER_EMAIL: 'ada@example.com', GIT_COMMITTER_DATE: committed,
  });
  const commit = (repo: string, msg: string, authored: string, committed = authored) =>
    gitIn(repo, ['commit', '-q', '--allow-empty', '-m', msg], env(authored, committed));
  const subjects = async (repo: string, year: number) => (await readCommits(repo, year, noCaveat)).map((e) => e.subject).sort();

  it('reads past a commit whose committer date is years old (a skewed clock, a date-keeping rebase)', async () => {
    const repo = await makeRepo([]);
    commit(repo, 'one', '2026-02-01T10:00:00+00:00');
    commit(repo, 'two', '2026-03-01T10:00:00+00:00');
    commit(repo, 'three', '2026-04-01T10:00:00+00:00', '2024-04-01T10:00:00+00:00');
    commit(repo, 'four', '2026-05-01T10:00:00+00:00');
    expect(await subjects(repo, 2026)).toEqual(['four', 'one', 'three', 'two']);
  });

  it('counts a commit in the year it was written, however late it landed', async () => {
    const repo = await makeRepo([]);
    commit(repo, 'base', '2025-11-01T10:00:00+00:00');
    commit(repo, 'written in December, landed in March', '2025-12-15T10:00:00+00:00', '2026-03-10T10:00:00+00:00');
    commit(repo, 'later', '2026-03-11T10:00:00+00:00');
    expect(await subjects(repo, 2025)).toEqual(['base', 'written in December, landed in March']);
    expect(await subjects(repo, 2026)).toEqual(['later']);
  });

  it('returns nothing, not the latest commit, for a year with no commits', async () => {
    const repo = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'one', files: { a: '1' } }]);
    expect(await readCommits(repo, 2024, noCaveat)).toEqual([]);
  });
});

describe('default branch', () => {
  const env = (date: string) => ({
    GIT_AUTHOR_NAME: 'Ada Example', GIT_AUTHOR_EMAIL: 'ada@example.com', GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_NAME: 'Ada Example', GIT_COMMITTER_EMAIL: 'ada@example.com', GIT_COMMITTER_DATE: date,
  });
  const commitOn = (repo: string, branch: string, msg: string, date = '2026-04-01T09:00:00+00:00') => {
    gitIn(repo, ['checkout', '-q', '-B', branch]);
    gitIn(repo, ['commit', '-q', '--allow-empty', '-m', msg], env(date));
  };
  const messages = async (repo: string, caveats: string[] = []) =>
    (await readCommits(repo, 2026, (t, d) => caveats.push(d ? `${t} | ${d}` : t))).length;

  it('reads origin/HEAD, not the checked-out feature branch', async () => {
    const src = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } }]);
    const clone = fullClone(src);
    expect(gitIn(clone, ['symbolic-ref', 'refs/remotes/origin/HEAD']).trim()).toBe('refs/remotes/origin/main');
    commitOn(clone, 'feature', 'wip');
    const caveats: string[] = [];
    expect(await messages(clone, caveats)).toBe(1);
    expect(caveats).toEqual([]);
  });

  it('reads the renamed default branch when origin/HEAD still points at the old, frozen one', async () => {
    const src = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } }]);
    gitIn(src, ['branch', '-m', 'main', 'master']);
    const clone = fullClone(src);
    expect(gitIn(clone, ['symbolic-ref', 'refs/remotes/origin/HEAD']).trim()).toBe('refs/remotes/origin/master');
    // The remote renames master to main and moves on; a plain fetch keeps origin/master and origin/HEAD as they were.
    gitIn(src, ['branch', '-m', 'master', 'main']);
    commitOn(src, 'main', 'after the rename', '2026-04-02T09:00:00+00:00');
    gitIn(clone, ['fetch', '-q', 'origin']);
    expect(gitIn(clone, ['symbolic-ref', 'refs/remotes/origin/HEAD']).trim()).toBe('refs/remotes/origin/master');
    const caveats: string[] = [];
    expect(await messages(clone, caveats)).toBe(2);
    expect(caveats).toHaveLength(1);
    expect(caveats[0]).toMatch(/origin\/HEAD points at an older branch; the newer one was read \| .*: origin\/main$/);
  });

  it('keeps origin/HEAD when the other branch has merely diverged from it', async () => {
    const src = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } }]);
    gitIn(src, ['branch', '-m', 'main', 'master']);
    commitOn(src, 'main', 'only on main', '2026-04-02T09:00:00+00:00');
    gitIn(src, ['checkout', '-q', 'master']);
    gitIn(src, ['commit', '-q', '--allow-empty', '-m', 'only on master'], env('2026-04-03T09:00:00+00:00'));
    gitIn(src, ['commit', '-q', '--allow-empty', '-m', 'also on master'], env('2026-04-04T09:00:00+00:00'));
    const clone = fullClone(src);
    expect(gitIn(clone, ['symbolic-ref', 'refs/remotes/origin/HEAD']).trim()).toBe('refs/remotes/origin/master');
    const caveats: string[] = [];
    expect(await messages(clone, caveats)).toBe(3);
    expect(caveats).toEqual([]);
  });

  it('falls back to origin/main when origin/HEAD is missing', async () => {
    const src = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } }]);
    const clone = fullClone(src);
    gitIn(clone, ['remote', 'set-head', 'origin', '-d']);
    commitOn(clone, 'feature', 'wip');
    expect(await messages(clone)).toBe(1);
  });

  it('falls back to a local main when there is no remote', async () => {
    const repo = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } }]);
    commitOn(repo, 'feature', 'wip');
    expect(await messages(repo)).toBe(1);
  });

  it('falls back to a local master', async () => {
    const repo = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } }]);
    gitIn(repo, ['branch', '-m', 'main', 'master']);
    commitOn(repo, 'feature', 'wip');
    expect(await messages(repo)).toBe(1);
  });

  it('reads the checked-out branch, with a caveat, when there is no main or master', async () => {
    const repo = await makeRepo([{ ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } }]);
    gitIn(repo, ['branch', '-m', 'main', 'trunk']);
    commitOn(repo, 'trunk', 'two');
    const caveats: string[] = [];
    expect(await messages(repo, caveats)).toBe(2);
    expect(caveats).toHaveLength(1);
    expect(caveats[0]).toMatch(/no main or master branch.*checked-out branch was read \| .*: trunk$/);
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

describe('prNumbersFromMerges', () => {
  const claude = { author: 'Claude', email: 'noreply@anthropic.com' };
  it('maps the commits a "Merge pull request #N" merge brought in to N, and nothing else', async () => {
    const repo = await makeRepo([
      { ...ada, date: '2026-03-01T09:00:00+00:00', message: 'base', files: { a: '1' } },
      { ...claude, date: '2026-03-02T09:00:00+00:00', message: 'Merge pull request #12 from ada/feature', files: { b: '1' }, merge: true },
      { ...ada, date: '2026-03-03T09:00:00+00:00', message: 'direct', files: { c: '1' } },
      { ...claude, date: '2026-03-04T09:00:00+00:00', message: 'Merge branch fix', files: { d: '1' }, merge: true },
      { ...claude, date: '2026-03-05T09:00:00+00:00', message: 'Merge pull request #13 from ada/two', files: { e: '1' }, merge: true },
    ]);
    const events = await readCommits(repo, 2026, noCaveat);
    const sideOf = (file: string) => events.find((e) => !e.isMerge && e.files.some((f) => f.path === file))!.sha;
    const map = await prNumbersFromMerges(repo);
    expect(map.get(sideOf('b'))).toBe(12);
    expect(map.get(sideOf('e'))).toBe(13);
    expect(map.has(sideOf('d'))).toBe(false);
    expect(map.has(sideOf('a'))).toBe(false);
    expect(map.has(sideOf('c'))).toBe(false);
    expect(map.size).toBe(2);
  });

  const env = (date: string, author = ada) => ({
    GIT_AUTHOR_NAME: author.author, GIT_AUTHOR_EMAIL: author.email, GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_NAME: author.author, GIT_COMMITTER_EMAIL: author.email, GIT_COMMITTER_DATE: date,
  });
  const commit = (repo: string, msg: string, date: string, author = ada) => gitIn(repo, ['commit', '-q', '--allow-empty', '-m', msg], env(date, author));
  const merge = (repo: string, branch: string, msg: string, date: string) => gitIn(repo, ['merge', '-q', '--no-ff', '-m', msg, branch], env(date));
  const bySubject = async (repo: string) => {
    const prs = await prNumbersFromMerges(repo);
    const agents = await agentBranchCommits(repo);
    const rows = gitIn(repo, ['log', '--no-merges', '--format=%H %s', 'main']).trim().split('\n').map((l) => [l.slice(0, 40), l.slice(41)] as const);
    return Object.fromEntries(rows.map(([sha, subject]) => [subject, [prs.get(sha) ?? null, agents.get(sha) ?? null]]));
  };

  it('gives a commit to the innermost pull request that brought it, not the release merge around it', async () => {
    const repo = await makeRepo([]);
    commit(repo, 'base', '2026-01-10T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', '-b', 'develop']);
    gitIn(repo, ['checkout', '-q', '-b', 'codex/fix-a']);
    commit(repo, 'teammate work', '2026-02-01T10:00:00+00:00', claude);
    gitIn(repo, ['checkout', '-q', 'develop']);
    merge(repo, 'codex/fix-a', 'Merge pull request #150 from acme/codex/fix-a', '2026-02-02T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', '-b', 'ada/thing']);
    commit(repo, 'my work', '2026-02-03T10:00:00+00:00', claude);
    gitIn(repo, ['checkout', '-q', 'develop']);
    merge(repo, 'ada/thing', 'Merge pull request #151 from acme/ada/thing', '2026-02-04T10:00:00+00:00');
    commit(repo, 'straight onto develop', '2026-02-05T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', 'main']);
    merge(repo, 'develop', 'Merge pull request #200 from acme/develop', '2026-02-06T10:00:00+00:00');
    expect(await bySubject(repo)).toEqual({
      base: [null, null],
      'teammate work': [150, 'Codex'],
      'my work': [151, null],
      'straight onto develop': [200, null],
    });
  });

  it('finds pull request merges that a local pull-merge pushed onto the second-parent side', async () => {
    const repo = await makeRepo([]);
    commit(repo, 'base', '2026-01-10T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', '-b', 'codex/fix-b']);
    commit(repo, 'cloud agent work', '2026-02-01T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', 'main']);
    merge(repo, 'codex/fix-b', 'Merge pull request #30 from acme/codex/fix-b', '2026-02-02T10:00:00+00:00');
    gitIn(repo, ['branch', 'remote-main']);
    gitIn(repo, ['reset', '-q', '--hard', 'HEAD~1']);
    commit(repo, 'local commit before pulling', '2026-02-03T10:00:00+00:00');
    merge(repo, 'remote-main', "Merge branch 'main' of github.com:acme/app", '2026-02-04T10:00:00+00:00');
    expect(await bySubject(repo)).toEqual({
      base: [null, null],
      'cloud agent work': [30, 'Codex'],
      'local commit before pulling': [null, null],
    });
  });

  it("does not hand main's own commits to a pull request whose branch merged main back in", async () => {
    const repo = await makeRepo([]);
    commit(repo, 'base', '2026-01-10T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', '-b', 'ada/long']);
    commit(repo, 'branch work 1', '2026-02-01T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', 'main']);
    commit(repo, 'main moved on', '2026-02-02T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', 'ada/long']);
    merge(repo, 'main', "Merge branch 'main' into ada/long", '2026-02-03T10:00:00+00:00');
    commit(repo, 'branch work 2', '2026-02-04T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', 'main']);
    merge(repo, 'ada/long', 'Merge pull request #40 from acme/ada/long', '2026-02-05T10:00:00+00:00');
    expect(await bySubject(repo)).toEqual({
      base: [null, null],
      'main moved on': [null, null],
      'branch work 1': [40, null],
      'branch work 2': [40, null],
    });
  });

  it('reads merges past a commit with an old committer date', async () => {
    const repo = await makeRepo([]);
    commit(repo, 'base', '2026-01-10T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', '-b', 'ada/one']);
    commit(repo, 'branch work', '2026-02-01T10:00:00+00:00');
    gitIn(repo, ['checkout', '-q', 'main']);
    merge(repo, 'ada/one', 'Merge pull request #50 from acme/ada/one', '2026-02-02T10:00:00+00:00');
    commit(repo, 'skewed clock', '2019-02-03T10:00:00+00:00');
    commit(repo, 'after', '2026-02-04T10:00:00+00:00');
    expect((await bySubject(repo))['branch work']).toEqual([50, null]);
  });

  it("credits an agent's cloud branch, but not a branch that starts with your own name or login", async () => {
    const repo = await makeRepo([]);
    commit(repo, 'base', '2026-01-10T10:00:00+00:00');
    for (const [n, branch] of [[1, 'jules/fix-login'], [2, 'Jules-cleanup'], [3, 'codex/fix-tests']] as const) {
      gitIn(repo, ['checkout', '-q', '-b', branch]);
      commit(repo, `work on ${branch}`, `2026-02-0${n}T10:00:00+00:00`);
      gitIn(repo, ['checkout', '-q', 'main']);
      merge(repo, branch, `Merge pull request #${n} from acme/${branch}`, `2026-02-0${n}T11:00:00+00:00`);
    }
    const credited = async (own: string[]) => {
      const agents = await agentBranchCommits(repo, own);
      const rows = gitIn(repo, ['log', '--no-merges', '--format=%H %s', 'main']).trim().split('\n');
      return Object.fromEntries(rows.filter((l) => agents.has(l.slice(0, 40))).map((l) => [l.slice(41), agents.get(l.slice(0, 40))]));
    };
    expect(await credited([])).toEqual({ 'work on jules/fix-login': 'Jules', 'work on Jules-cleanup': 'Jules', 'work on codex/fix-tests': 'Codex' });
    expect(await credited(['JULES', 'ada'])).toEqual({ 'work on codex/fix-tests': 'Codex' });
  });

  it('returns an empty map for a repo with no commits', async () => {
    expect((await prNumbersFromMerges(await makeRepo([]))).size).toBe(0);
  });

  it('does not execute repo-configured fsmonitor, external diff or textconv commands', async () => {
    const marker = join(mkdtempSync(join(tmpdir(), 'mergetape-git-safe-')), 'pwned');
    const cmd = `sh -c 'touch "${marker}"'`;
    const repo = await makeRepo([
      {
        ...ada, date: '2026-04-01T10:00:00+00:00', message: 'feat: initial',
        files: { '.gitattributes': '*.txt diff=evil\n', 'note.txt': 'hello\n' },
      },
      { ...ada, date: '2026-04-02T10:00:00+00:00', message: 'feat: update', files: { 'note.txt': 'hello\nworld\n' } },
    ]);
    gitIn(repo, ['config', 'core.fsmonitor', cmd]);
    gitIn(repo, ['config', 'diff.external', cmd]);
    gitIn(repo, ['config', 'diff.evil.textconv', cmd]);
    const events = await readCommits(repo, 2026, noCaveat);
    expect(events).toHaveLength(2);
    const lines = await localLineRows(repo, events.map((e) => e.sha));
    expect(lines.size).toBe(2);
    expect(existsSync(marker)).toBe(false);
  });
});
