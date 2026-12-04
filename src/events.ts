export type CommitEvent = {
  kind: 'commit';
  repo: string;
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
};

export type PullRequestEvent = {
  kind: 'pr';
  repo: string;
  number: number;
  authorLogin: string;
  /** Only the commits mergetape asked about, not every commit in the PR. */
  commitShas: string[];
};

export type AgentSessionSource = 'claude-code' | 'codex' | 'agentsview';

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
  project: string | null;
};

export type MergetapeEvent = CommitEvent | PullRequestEvent | AgentSessionEvent;
