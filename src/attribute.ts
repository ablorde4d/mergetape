import { agentOf, isBot, isKnownAgent, modelOf, type AgentRule } from './agents.js';
import type { CommitEvent, PullRequestEvent } from './events.js';
import { isMe, type Identity } from './identity.js';

export type AttributedCommit = CommitEvent & {
  owner: 'you' | 'other' | 'unattributed';
  mode: 'solo' | 'with-agent' | 'agent-authored';
  agents: string[];
  /** Model labels carried by a built-in agent author or co-author, e.g. "Claude Opus 5.5". */
  models: string[];
  /** Model labels carried by authors matched only by a user `--agent` rule: free text, shared from `standard` up. */
  customModels: string[];
};

/**
 * Decides whose each commit is and whether an agent was involved (design §5.1).
 * Merges and bots are dropped. Agent-authored commits belong to whoever opened the PR they landed in.
 */
export function attribute(
  commits: CommitEvent[],
  prs: PullRequestEvent[],
  id: Identity,
  extraAgents: AgentRule[] = [],
): AttributedCommit[] {
  const prBySha = new Map<string, PullRequestEvent>();
  for (const pr of prs) for (const sha of pr.commitShas) prBySha.set(sha, pr);
  const myLogins = new Set(id.githubLogins.map((l) => l.toLowerCase()));

  const out: AttributedCommit[] = [];
  for (const c of commits) {
    if (c.isMerge || isBot(c.authorName, c.authorEmail, extraAgents)) continue;
    const authorAgent = agentOf(c.authorName, c.authorEmail, extraAgents);
    const agents = new Set<string>();
    const models = new Set<string>();
    const customModels = new Set<string>();
    for (const p of [{ name: c.authorName, email: c.authorEmail }, ...c.coAuthors]) {
      const a = agentOf(p.name, p.email, extraAgents);
      if (!a) continue;
      agents.add(a);
      const m = modelOf(p.name);
      if (m) (isKnownAgent(p.name, p.email, extraAgents) ? models : customModels).add(m);
    }
    const agentList = [...agents];
    const base = { ...c, models: [...models], customModels: [...customModels].filter((m) => !models.has(m)) };

    if (isMe(id, c.authorName, c.authorEmail)) {
      out.push({ ...base, owner: 'you', mode: agentList.length ? 'with-agent' : 'solo', agents: agentList });
    } else if (authorAgent) {
      const login = prBySha.get(c.sha)?.authorLogin.toLowerCase() ?? '';
      const owner = login === '' ? 'unattributed' : myLogins.has(login) ? 'you' : 'other';
      out.push({ ...base, owner, mode: 'agent-authored', agents: agentList });
    } else {
      out.push({ ...base, owner: 'other', mode: agentList.length ? 'with-agent' : 'solo', agents: agentList });
    }
  }
  return out;
}
