import type { RoleClass } from './deckStats.js';

export type CommitEvent = {
  kind: 'commit';
  repo: string;
  /**
   * What the repository is, apart from what it is called: its first commit, so a clone, a worktree and a
   * fork share one key and two unrelated repositories with the same name do not. A shallow clone, whose
   * first commit is cut off, falls back to its remote or folder. Used to count repositories; never shown.
   */
  repoKey?: string;
  sha: string;
  /** First line of the commit message. Free text: shared only at `full`. */
  subject: string;
  authorName: string;
  authorEmail: string;
  /** ISO 8601 with the author's own UTC offset, e.g. 2026-12-31T23:30:00-05:00 */
  authoredAt: string;
  isMerge: boolean;
  coAuthors: { name: string; email: string }[];
  /**
   * Files the commit touched. Line counts are optional: the git connector leaves them out because
   * computing them (numstat) is ~40x slower than listing paths, and no card uses them yet.
   */
  files: { path: string; added?: number; deleted?: number }[];
  /**
   * Ids of the Claude cloud sessions linked anywhere in the message (`claude.ai/code/session_<id>`), each
   * once, as `session_<id>`. Never shown: used to credit the commit and to count those sessions.
   */
  claudeSessions?: string[];
  /**
   * Set on a squash commit whose pull request's own commits were read from GitHub: the pull request number.
   * It no longer counts as a commit (see countedCommits); its files and lines still count.
   */
  squashedInto?: number;
  /** Set on a commit read from inside a squash-merged pull request: the squash commit's ID. It has no files. */
  viaSquashOf?: string;
};

/**
 * The commits that count as commits, and for every number in time: squash commits whose pull request
 * was read are replaced by the commits inside it. Every commit count and commit time goes through this.
 */
export const countedCommits = <T extends CommitEvent>(commits: T[]): T[] => commits.filter((c) => c.squashedInto === undefined);

/** The commits that carry files, for languages, areas, genre and lines: a squash commit, never what it replaced. */
export const fileCommits = <T extends CommitEvent>(commits: T[]): T[] => commits.filter((c) => c.viaSquashOf === undefined);

export type PullRequestEvent = {
  kind: 'pr';
  repo: string;
  number: number;
  authorLogin: string;
  /** True when GitHub says the PR was opened by an app's account, not a person. Absent means unknown. */
  authorIsBot?: boolean;
  /** Only the commits mergetape asked about, not every commit in the PR. */
  commitShas: string[];
};

export type AgentSessionSource = 'claude-code' | 'codex' | 'agentsview' | 'file' | 'antigravity' | 'gemini' | 'commit-link';

/** Who started a session: you, another agent (a subagent or a session handed off), or nobody (schedules, hooks). */
export type Launch = 'you' | 'agent' | 'auto';

export type AgentSessionEvent = {
  kind: 'agent_session';
  source: AgentSessionSource;
  /** Display name of the agent, e.g. "Claude", "Codex", "Antigravity". */
  agent: string;
  sessionId: string;
  startedAt: string;
  endedAt: string | null;
  outputTokens: number | null;
  model: string | null;
  /**
   * Every model the session used, as the source spells it: its first timestamp and how many
   * messages or turns used it. Absent when the source only knows one model per session (`model`).
   */
  modelUses?: { model: string; first: string; uses: number }[];
  project: string | null;
  /**
   * False for subagent, spawned and automated sessions. They count only toward the "including
   * subagents" figures; every other session number uses top-level sessions. Missing means true.
   */
  topLevel?: boolean;
  /**
   * Who started the session, only as its source records it (see launch.ts). Absent means unknown.
   * Independent of `topLevel`, which keeps its own meaning.
   */
  launch?: Launch;
  /** Prompts you sent in the session. */
  prompts?: number | null;
  /**
   * Raw text of your first prompt and the session's git branch. Never leave the stats module.
   * Undefined (absent) means the source can't say, as opposed to null for "none".
   */
  firstMessage?: string | null;
  gitBranch?: string | null;
  /**
   * Subject keys of the `git commit` commands the session ran, when the source carries them inline
   * (Codex logs). Used only to credit commits; never leaves attribution.
   */
  commitSubjects?: string[];
  /**
   * Short commit IDs from the "[branch 1a2b3c4] subject" lines git printed in the session's tool output
   * (Codex and Claude Code logs, export files). Used only to credit commits; never leaves attribution.
   */
  commitShas?: string[];
  /**
   * Precomputed where the session ran, for sessions read from a `mergetape export` file: hashes of the
   * commit subject keys it ran (see subjectHash), the role classes of its first prompt, and the ticket
   * keys in its branch. Absent means unknown; an empty list means none.
   */
  commitSubjectHashes?: string[];
  roleClasses?: RoleClass[];
  branchTicketKeys?: string[];
};

export type MergetapeEvent = CommitEvent | PullRequestEvent | AgentSessionEvent;
