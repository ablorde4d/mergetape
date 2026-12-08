import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import type { CommitEvent } from '../events.js';
import { localYear } from '../localTime.js';
import type { Connector } from './types.js';

export class NotAGitRepoError extends Error {
  constructor(readonly path: string) {
    super(`Not a git repository: ${path}`);
    this.name = 'NotAGitRepoError';
  }
}

export type GitResult = { code: number; stdout: string; stderr: string };

/**
 * Safe git overrides applied to every invocation so a crafted `.git/config` in a scanned repo
 * cannot spawn external commands via fsmonitor, pagers or external diff drivers.
 */
const SAFE_GIT_CONFIG = ['-c', 'core.fsmonitor=false', '-c', 'core.pager=cat', '-c', 'diff.external='] as const;

/** Runs git; `input`, when given, is written to its stdin. */
export function runGit(cwd: string, args: string[], input?: string): Promise<GitResult> {
  return new Promise((resolve) => {
    const child = spawn('git', [...SAFE_GIT_CONFIG, ...args], { cwd, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    if (input !== undefined) {
      child.stdin!.on('error', () => {});
      child.stdin!.end(input);
    }
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout!.on('data', (b: Buffer) => out.push(b));
    child.stderr!.on('data', (b: Buffer) => err.push(b));
    child.on('error', (e) => resolve({ code: -1, stdout: '', stderr: e.message }));
    child.on('close', (code) =>
      resolve({ code: code ?? -1, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }),
    );
  });
}

/** Runs git and stops it at the first line of output that `match` accepts. True when there was one. */
export function gitHasLine(cwd: string, args: string[], match: (line: string) => boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn('git', [...SAFE_GIT_CONFIG, ...args], { cwd, stdio: ['ignore', 'pipe', 'ignore'] });
    let rest = '';
    let found = false;
    child.stdout!.setEncoding('utf8');
    child.stdout!.on('data', (chunk: string) => {
      if (found) return;
      const lines = (rest + chunk).split('\n');
      rest = lines.pop() ?? '';
      if (lines.some(match)) {
        found = true;
        child.kill();
      }
    });
    child.on('error', () => resolve(false));
    child.on('close', () => resolve(found || (rest !== '' && match(rest))));
  });
}

const RS = '\x1e';
const US = '\x1f';
const FORMAT = `${RS}%H${US}%s${US}%aN${US}%aE${US}%aI${US}%P${US}%b${US}`;

const verify = async (repo: string, ref: string) => (await runGit(repo, ['rev-parse', '-q', '--verify', `${ref}^{commit}`])).code === 0;

/** True when `ref` holds everything `base` does and more: `base` is one of its ancestors, and not the same commit. */
async function strictlyAhead(repo: string, ref: string, base: string): Promise<boolean> {
  const tips = (await runGit(repo, ['rev-parse', `${ref}^{commit}`, `${base}^{commit}`])).stdout.trim().split('\n');
  if (tips.length !== 2 || tips[0] === tips[1]) return false;
  return (await runGit(repo, ['merge-base', '--is-ancestor', base, ref])).code === 0;
}

/**
 * The branch to read: origin/HEAD, then origin/main, origin/master, then a local main or master.
 * Failing all of those, the checked-out branch, with a caveat naming it (detail only: branch names are free text).
 * When origin/HEAD points at a branch that origin/main or origin/master has left behind, that newer
 * branch is read instead, with a caveat.
 */
export async function defaultBranch(repo: string, repoName: string, caveat: (text: string, detail?: string) => void): Promise<string> {
  const r = await runGit(repo, ['symbolic-ref', '-q', 'refs/remotes/origin/HEAD']);
  const head = r.stdout.trim();
  if (r.code === 0 && head && (await verify(repo, head))) {
    // origin/HEAD is written when the repo is cloned and a plain fetch never moves it. When the remote's
    // default branch is renamed (master to main), it keeps pointing at the old branch, frozen in place.
    for (const ref of ['refs/remotes/origin/main', 'refs/remotes/origin/master']) {
      if (ref !== head && (await verify(repo, ref)) && (await strictlyAhead(repo, ref, head))) {
        caveat("A repository's origin/HEAD points at an older branch; the newer one was read", `${repoName}: ${ref.replace('refs/remotes/', '')}`);
        return ref;
      }
    }
    return head;
  }
  for (const ref of ['refs/remotes/origin/main', 'refs/remotes/origin/master', 'refs/heads/main', 'refs/heads/master']) {
    if (await verify(repo, ref)) return ref;
  }
  const current = (await runGit(repo, ['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim() || 'HEAD';
  caveat('A repository has no main or master branch; its checked-out branch was read', `${repoName}: ${current}`);
  return 'HEAD';
}

/** The repository name in a remote URL (`git@github.com:ada/example-app.git` → `example-app`). */
export function repoNameFromRemote(url: string): string | null {
  const last = url.trim().replace(/\/+$/, '').split(/[/:]/).pop() ?? '';
  const name = last.replace(/\.git$/i, '');
  return name || null;
}

function parseCoAuthor(raw: string): { name: string; email: string } | null {
  const m = /^\s*(.*?)\s*<([^>]*)>\s*$/.exec(raw);
  if (m) return { name: m[1]!, email: m[2]!.trim() };
  const name = raw.trim();
  if (/^[^\s<>@]+@[^\s<>@]+$/.test(name)) return { name: '', email: name };
  return name ? { name, email: '' } : null;
}

/** "Co-authored-by", in any letter case, at the start of a line (indented or not), then what follows it. */
const CO_AUTHOR_LINE = /^[ \t]*co-authored-by[ \t]*(:?)[ \t]*(.*?)[ \t]*$/i;

/**
 * The co-authors named anywhere in a commit message body, each once. Git's own trailer parser reads only
 * the last paragraph, and only when most of it is trailers, so it misses a line followed by a note, a
 * squash-merge body that strings several commit messages together, and a line glued to the text above.
 * A line with no colon counts only when it ends in an <email>, so prose about co-authors does not.
 */
export function coAuthorsIn(body: string): { name: string; email: string }[] {
  const seen = new Set<string>();
  const out: { name: string; email: string }[] = [];
  // Either kind of line ending, and a lone carriage return left at the very end.
  for (const line of body.split(/[\r\n]+/)) {
    const m = CO_AUTHOR_LINE.exec(line);
    if (!m || (m[1] === '' && !/<[^>]*>$/.test(m[2]!))) continue;
    const who = parseCoAuthor(m[2]!);
    const key = who && `${who.name}\n${who.email}`.toLowerCase();
    if (!who || !key || seen.has(key)) continue;
    seen.add(key);
    out.push(who);
  }
  return out;
}

/** A Claude cloud session's link; routine links (`claude.ai/code/routines/…`) don't match. */
const SESSION_LINK = /claude\.ai\/code\/session_([A-Za-z0-9]+)/g;

/** The Claude cloud sessions linked anywhere in a commit message, each once, as `session_<id>`. */
export function claudeSessionsIn(message: string): string[] {
  return [...new Set([...message.matchAll(SESSION_LINK)].map((m) => `session_${m[1]}`))];
}

function parseRecord(repo: string, repoKey: string, rec: string): CommitEvent | null {
  const parts = rec.split(US);
  if (parts.length < 8) return null;
  const [sha, subject, authorName, authorEmail, authoredAt, parents, body, rest] = parts as [
    string, string, string, string, string, string, string, string,
  ];
  const coAuthors = coAuthorsIn(body);
  const claudeSessions = claudeSessionsIn(`${subject}\n${body}`);
  const files: CommitEvent['files'] = rest
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((path) => ({ path }));
  return {
    kind: 'commit',
    repo,
    repoKey,
    sha,
    subject,
    authorName,
    authorEmail,
    authoredAt,
    isMerge: parents.trim().split(/\s+/).filter(Boolean).length > 1,
    coAuthors,
    files,
    ...(claudeSessions.length ? { claudeSessions } : {}),
  };
}

/**
 * Commits on the default branch whose author date, in the local time zone (see localTime.ts), falls in `year`.
 * Two `git log` passes: every commit's author date with no diffs (cheap, even over a long history),
 * then the file lists of the year's commits only. Merges are included (flagged) so later steps decide
 * what to count.
 *
 * The committer date is never used: `--since` stops git's walk at the first commit older than the date
 * (one skewed clock would hide everything beneath it), and a commit can land months after it was written.
 */
export async function readCommits(
  repoPath: string,
  year: number,
  caveat: (text: string, detail?: string) => void,
  squashes?: Map<string, number>,
): Promise<CommitEvent[]> {
  const inside = await runGit(repoPath, ['rev-parse', '--is-inside-work-tree']);
  if (inside.code !== 0 || inside.stdout.trim() !== 'true') throw new NotAGitRepoError(repoPath);

  const top = (await runGit(repoPath, ['rev-parse', '--show-toplevel'])).stdout.trim();
  const remote = await runGit(repoPath, ['remote', 'get-url', 'origin']);
  const repoName = (remote.code === 0 && repoNameFromRemote(remote.stdout)) || basename(top || repoPath);

  const head = await runGit(repoPath, ['rev-parse', '-q', '--verify', 'HEAD']);
  if (head.code !== 0) return [];

  const isShallow = (await runGit(repoPath, ['rev-parse', '--is-shallow-repository'])).stdout.trim() === 'true';
  if (isShallow) {
    caveat('A repository has shallow history; counts may be low (run `git fetch --unshallow` for full history)', repoName);
  }

  const branch = await defaultBranch(repoPath, repoName, caveat);
  const dates = await runGit(repoPath, ['log', branch, `--format=%H${US}%aI${US}%P`]);
  if (dates.code !== 0) throw new Error(`git log failed in ${repoPath}: ${dates.stderr.trim()}`);
  const prefix = String(year);
  const inYear: string[] = [];
  const roots: string[] = [];
  const parentsOf = new Map<string, string[]>();
  for (const line of dates.stdout.split('\n')) {
    const [sha, authoredAt, parents] = line.split(US);
    if (!sha) continue;
    parentsOf.set(sha, parents?.trim() ? parents.trim().split(/\s+/) : []);
    if (authoredAt && localYear(authoredAt) === prefix) inYear.push(sha);
    if (!parents?.trim()) roots.push(sha);
  }
  // A shallow clone's oldest commit only looks like a first commit, so it says nothing about which repo this is.
  const repoKey =
    isShallow || roots.length === 0
      ? `remote:${(remote.code === 0 && remote.stdout.trim().toLowerCase().replace(/\/+$/, '').replace(/\.git$/, '')) || top || repoPath}`
      : `root:${roots.sort()[0]}`;
  // With no commit named on stdin, git log would fall back to HEAD.
  if (inYear.length === 0) return [];

  const log = await runGit(
    repoPath,
    [
      '-c', 'core.quotepath=off',
      'log', '--no-walk=unsorted', '--stdin',
      // --name-only, not --numstat: a tree diff is ~40x faster than line counts (perf budget G5).
      '--use-mailmap', '--name-only', '--no-renames', '--no-ext-diff', '--no-textconv', '--no-color',
      `--format=${FORMAT}`,
    ],
    `${inYear.join('\n')}\n`,
  );
  if (log.code !== 0) throw new Error(`git log failed in ${repoPath}: ${log.stderr.trim()}`);

  const events: CommitEvent[] = [];
  for (const rec of log.stdout.split(RS)) {
    if (!rec.trim()) continue;
    const ev = parseRecord(repoName, repoKey, rec);
    if (ev && localYear(ev.authoredAt) === prefix) events.push(ev);
  }
  if (squashes) {
    const line = firstParentLine(dates.stdout.split('\n', 1)[0]!.split(US)[0]!, parentsOf);
    for (const ev of events) {
      const n = squashNumber(ev.subject);
      if (n !== null && line.has(ev.sha) && parentsOf.get(ev.sha)?.length === 1) squashes.set(ev.sha, n);
    }
  }
  return events;
}

/** The commits on a branch's first-parent line, from its tip. */
export function firstParentLine(tip: string, parentsOf: Map<string, string[]>): Set<string> {
  const out = new Set<string>();
  for (let c: string | undefined = tip; c && !out.has(c); c = parentsOf.get(c)?.[0]) out.add(c);
  return out;
}

/** The pull request number GitHub appends to a squash-merge subject ("Add login (#12)"), or null. */
export function squashNumber(subject: string): number | null {
  const m = /\(#(\d+)\)\s*$/.exec(subject);
  return m ? Number(m[1]) : null;
}

const PR_MERGE = /^Merge pull request #(\d+)\b(?: from [^/\s]+\/(\S+))?/;

type PullRequestMerge = { pr: number; branch: string | null; commits: string[] };

/**
 * Each "Merge pull request #N from owner/branch" merge reachable from the default branch, with the
 * commits it brought in. One `git log` pass with no diffs and no date limit (`--since` would stop the
 * walk at the first older commit, cutting every line beneath it short); the walk is in memory.
 *
 * History is read as lines: a line is a first-parent chain, the default branch first, then each merged
 * branch as it stood when it was merged. A line's commits belong to the pull request whose merge brought
 * the line in. The merges on a line are then followed, oldest first, into the lines they brought. So a
 * commit belongs to the innermost pull request around it (a feature pull request merged into `develop`,
 * not the release merge that later carried `develop` into `main`), a pull request found behind a plain
 * "Merge branch 'main' of ..." pull-merge is still read, and a branch that merged `main` back in claims
 * none of `main`'s commits, because those were on a line read earlier.
 */
async function pullRequestMerges(repoPath: string): Promise<PullRequestMerge[]> {
  const out: PullRequestMerge[] = [];
  const branch = await defaultBranch(repoPath, '', () => {});
  const tip = await runGit(repoPath, ['rev-parse', '-q', '--verify', `${branch}^{commit}`]);
  if (tip.code !== 0) return out;
  const log = await runGit(repoPath, ['log', branch, `--format=%H %P${US}%s`]);
  if (log.code !== 0) return out;

  const parents = new Map<string, string[]>();
  const subject = new Map<string, string>();
  for (const line of log.stdout.split('\n')) {
    if (!line) continue;
    const [shas = '', subj = ''] = line.split(US);
    const [sha, ...ps] = shas.trim().split(' ');
    if (!sha) continue;
    parents.set(sha, ps);
    subject.set(sha, subj);
  }

  const claimed = new Set<string>();
  const lines: { tip: string; owner: PullRequestMerge | null }[] = [{ tip: tip.stdout.trim(), owner: null }];
  while (lines.length) {
    const line = lines.pop()!;
    const chain: string[] = [];
    for (let c: string | undefined = line.tip; c && parents.has(c) && !claimed.has(c); c = parents.get(c)![0]) {
      claimed.add(c);
      chain.push(c);
    }
    if (line.owner) line.owner.commits.push(...chain);
    // The stack pops last-in first: pushing the newest merge's side lines first leaves the oldest on top.
    for (const c of chain) {
      const ps = parents.get(c)!;
      if (ps.length < 2) continue;
      const m = PR_MERGE.exec(subject.get(c) ?? '');
      const owner = m ? { pr: Number(m[1]), branch: m[2] ?? null, commits: [] } : line.owner;
      if (m) out.push(owner!);
      for (const side of ps.slice(1).reverse()) lines.push({ tip: side, owner });
    }
  }
  return out;
}

/** Commit → pull request number, from GitHub's merge commits reachable from the default branch, with no network. */
export async function prNumbersFromMerges(repoPath: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const m of await pullRequestMerges(repoPath)) for (const c of m.commits) out.set(c, m.pr);
  return out;
}

/** Branch prefixes agents' cloud products push to, e.g. Codex's "codex/…". */
const AGENT_BRANCHES: [RegExp, string][] = [
  [/^codex[/-]/i, 'Codex'],
  [/^claude\//i, 'Claude'],
  [/^copilot\//i, 'Copilot'],
  [/^cursor\//i, 'Cursor'],
  [/^jules[/-]/i, 'Jules'],
];

/**
 * Commit → agent, for commits merged from a branch an agent's cloud product created. `ownNames` are your
 * own logins and first names: a branch that starts with one of them ("jules/fix-login", pushed by a
 * person called Jules) follows the common `<you>/<topic>` habit and is no evidence of an agent.
 */
export async function agentBranchCommits(repoPath: string, ownNames: string[] = []): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const m of await pullRequestMerges(repoPath)) {
    const agent = m.branch ? branchAgent(m.branch, ownNames) : null;
    if (agent) for (const c of m.commits) out.set(c, agent);
  }
  return out;
}

/** The agent whose cloud product created a branch (`codex/…`), or null; see agentBranchCommits for `ownNames`. */
export function branchAgent(branch: string, ownNames: string[] = []): string | null {
  if (ownNames.some((n) => n.toLowerCase() === branch.split(/[/-]/)[0]!.toLowerCase())) return null;
  return AGENT_BRANCHES.find(([re]) => re.test(branch))?.[1] ?? null;
}

export const gitConnector: Connector = {
  id: 'git',
  async collect(ctx) {
    const all: CommitEvent[] = [];
    for (const repo of ctx.repos) all.push(...(await readCommits(repo, ctx.year, (t, d) => ctx.caveat(t, d))));
    return all;
  },
};
