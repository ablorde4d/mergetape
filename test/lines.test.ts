import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitIn, fullClone, makeRepo } from './helpers/fixtureRepo.js';
import { isExcludedPath, isPartialClone, linesFromFiles, localLines, numstatPath, parseNumstat, sumLines } from '../src/lines.js';

describe('isExcludedPath', () => {
  it.each([
    ['package-lock.json', true], ['web/pnpm-lock.yaml', true], ['yarn.lock', true], ['Cargo.lock', true], ['poetry.lock', true],
    ['uv.lock', true], ['go.sum', true], ['x/checksums.sum', true], ['Gemfile.lock', true],
    ['vendor/lib/a.go', true], ['web/node_modules/x/index.js', true], ['dist/app.js', true], ['packages/ui/build/out.js', true],
    ['static/app.min.js', true], ['static/app.min.css', true], ['test/__snapshots__/a.ts.snap', true], ['a.snap', true],
    ['logo.svg', true], ['app.js.map', true], ['src/generated/api.ts', true], ['api_generated.go', true], ['proto/user.pb.go', true],
    ['src/app.ts', false], ['docs/building.md', false], ['src/distance.py', false], ['rebuild.sh', false], ['README.md', false],
  ])('%s → %s', (path, excluded) => {
    expect(isExcludedPath(path)).toBe(excluded);
  });
});

describe('parseNumstat / linesFromFiles', () => {
  it('sums numstat rows, skipping binary rows and excluded paths', () => {
    const out = ['10\t2\tsrc/a.ts', '-\t-\timg.png', '500\t0\tpackage-lock.json', '3\t4\tsrc/b.py', ''].join('\n');
    expect(parseNumstat(out)).toEqual({ written: 13, deleted: 6 });
  });

  it('reads renamed paths as the new path, for exclusions too', () => {
    expect(numstatPath('src/{old.ts => new.ts}')).toBe('src/new.ts');
    expect(numstatPath('{lib => src}/a.ts')).toBe('src/a.ts');
    expect(numstatPath('src/{ => vendor}/a.ts')).toBe('src/vendor/a.ts');
    expect(numstatPath('src/{vendor => }/a.ts')).toBe('src/a.ts');
    expect(numstatPath('old.ts => vendor/new.ts')).toBe('vendor/new.ts');
    expect(numstatPath('src/plain.ts')).toBe('src/plain.ts');
    const out = ['4\t1\tsrc/{a.ts => b.ts}', '9\t0\t{src => vendor}/c.ts', '7\t0\told.ts => dist/old.js', ''].join('\n');
    expect(parseNumstat(out)).toEqual({ written: 4, deleted: 1 });
  });

  it('sums GitHub PR files the same way', () => {
    expect(linesFromFiles([{ path: 'src/a.ts', additions: 5, deletions: 1 }, { path: 'dist/a.js', additions: 99, deletions: 99 }])).toEqual({ written: 5, deleted: 1 });
  });
});

describe('localLines', () => {
  it('counts lines for exactly the given commits', async () => {
    const repo = await makeRepo([
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-02-01T10:00:00Z', message: 'feat: a', files: { 'src/a.ts': 'one\ntwo\nthree\n' } },
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-02-02T10:00:00Z', message: 'feat: b', files: { 'src/a.ts': 'one\n', 'yarn.lock': 'x\ny\n' } },
      { author: 'Bob Sample', email: 'bob@example.com', date: '2026-02-03T10:00:00Z', message: 'feat: c', files: { 'src/c.ts': '1\n2\n3\n4\n' } },
    ]);
    const shas = gitIn(repo, ['log', '--format=%H', '--author=ada@example.com']).trim().split('\n');
    const per = await localLines(repo, shas);
    expect([...per.keys()].sort()).toEqual([...shas].sort());
    expect(sumLines(per.values())).toEqual({ written: 3, deleted: 2 });
    expect(per.get(shas[0]!)).toEqual({ written: 0, deleted: 2 });
    expect((await localLines(repo, [])).size).toBe(0);
  });
});

describe('localLines with renames', () => {
  it('counts a moved 200-line file as moved, not as written plus deleted', async () => {
    const body = Array.from({ length: 200 }, (_, i) => `line ${i}`).join('\n') + '\n';
    const repo = await makeRepo([
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-02-01T10:00:00Z', message: 'feat: a', files: { 'src/big.ts': body } },
    ]);
    const env = { GIT_AUTHOR_NAME: 'Ada Example', GIT_AUTHOR_EMAIL: 'ada@example.com', GIT_COMMITTER_NAME: 'Ada Example', GIT_COMMITTER_EMAIL: 'ada@example.com' };
    mkdirSync(join(repo, 'lib'));
    gitIn(repo, ['mv', 'src/big.ts', 'lib/big.ts']);
    gitIn(repo, ['commit', '-q', '-m', 'refactor: move big.ts'], env);
    const sha = gitIn(repo, ['rev-parse', 'HEAD']).trim();
    expect((await localLines(repo, [sha])).get(sha)).toEqual({ written: 0, deleted: 0 });
  });
});

describe('isPartialClone', () => {
  it('reads remote.origin.promisor', async () => {
    const src = await makeRepo([{ author: 'Ada Example', email: 'ada@example.com', date: '2026-02-01T10:00:00Z', message: 'x', files: { a: '1' } }]);
    const clone = fullClone(src);
    expect(await isPartialClone(clone)).toBe(false);
    gitIn(clone, ['config', 'remote.origin.promisor', 'true']);
    expect(await isPartialClone(clone)).toBe(true);
  });
});
