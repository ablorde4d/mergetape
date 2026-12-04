import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export type FixtureCommit = {
  author: string;
  email: string;
  /** ISO 8601 with offset; used for both author and committer date. */
  date: string;
  message: string;
  files: Record<string, string>;
  /** Make this a merge commit: the files land on a side branch that is merged with --no-ff. */
  merge?: boolean;
};

export type FixtureOptions = { mailmap?: string };

function git(cwd: string, args: string[], env: Record<string, string> = {}): string {
  return execFileSync('git', args, {
    cwd,
    // Keep the machine's own git config (hooks, signing, identity) out of fixture repos.
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function writeFiles(dir: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
}

/** Builds a throwaway git repository with exactly these commits on `main`. Returns its path. */
export async function makeRepo(commits: FixtureCommit[], opts: FixtureOptions = {}): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'mergetape-fixture-'));
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.name', 'Fixture Builder']);
  git(dir, ['config', 'user.email', 'builder@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
  if (opts.mailmap !== undefined) writeFileSync(join(dir, '.mailmap'), opts.mailmap);

  commits.forEach((c, i) => {
    const env = {
      GIT_AUTHOR_NAME: c.author,
      GIT_AUTHOR_EMAIL: c.email,
      GIT_AUTHOR_DATE: c.date,
      GIT_COMMITTER_NAME: c.author,
      GIT_COMMITTER_EMAIL: c.email,
      GIT_COMMITTER_DATE: c.date,
    };
    if (c.merge) {
      const side = `side-${i}`;
      git(dir, ['checkout', '-q', '-b', side]);
      writeFiles(dir, c.files);
      git(dir, ['add', '-A']);
      git(dir, ['commit', '-q', '-m', `side work ${i}`], env);
      git(dir, ['checkout', '-q', 'main']);
      git(dir, ['merge', '-q', '--no-ff', '-m', c.message, side], env);
    } else {
      writeFiles(dir, c.files);
      git(dir, ['add', '-A']);
      git(dir, ['commit', '-q', '--allow-empty', '-m', c.message], env);
    }
  });
  return dir;
}

export function shallowClone(src: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'mergetape-shallow-'));
  git(dir, ['clone', '-q', '--depth', '1', `file://${src}`, 'clone']);
  return join(dir, 'clone');
}

/** A full clone of `src`, so it has `origin/HEAD` and `origin/main`. */
export function fullClone(src: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'mergetape-clone-'));
  git(dir, ['clone', '-q', `file://${src}`, 'clone']);
  return join(dir, 'clone');
}

/** Runs git in a fixture repo with the machine's own config kept out. */
export function gitIn(cwd: string, args: string[], env: Record<string, string> = {}): string {
  return git(cwd, args, env);
}
