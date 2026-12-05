import { isKnownModelLabel } from './models.js';

/**
 * The one place agents and models are recognised. Contributors: add a rule here (with a real
 * commit sample in the PR) and flip `verified` once it has been seen in a real repository.
 *
 * - `emails`: exact agent addresses. An email match always counts.
 * - `names`: only count when there is no real email to go by (empty or a GitHub noreply
 *   address), the same guard `isMe` uses. For names people carry too, see `agentNames`.
 * - `markers`: name patterns no person would carry (aider's "<you> (aider)" author name); they
 *   count with any email.
 * - `unguarded`: user `--agent` rules, matched against name or email with no guard.
 */
export type AgentRule = {
  agent: string;
  emails: RegExp[];
  names: RegExp[];
  markers?: RegExp[];
  verified: boolean;
  unguarded?: boolean;
};

/**
 * Name patterns for an agent whose name people carry too. The bare name, its bot account, a product
 * ("Claude Code") or a model-shaped name with a digit ("Claude Opus 5.5") is the agent. "Claude Martin"
 * is a person, whatever the email: GitHub's private noreply address is what many people commit under.
 */
const agentNames = (name: string, products: string[] = []): RegExp[] => [
  new RegExp(`^${name}(\\[bot\\])?$`, 'i'),
  new RegExp(`^${name}\\b.*\\d`, 'i'),
  ...products.map((p) => new RegExp(`^${name} ${p}\\b`, 'i')),
];

export const AGENT_RULES: AgentRule[] = [
  { agent: 'Claude', emails: [/^noreply@anthropic\.com$/i], names: agentNames('claude', ['code']), verified: true },
  {
    agent: 'Codex',
    emails: [/^codex@openai\.com$/i, /^noreply@openai\.com$/i],
    names: agentNames('codex', ['cli']),
    // Codex signs inconsistently ("Codex", "OpenAI Codex", "GPT (Codex)"), sometimes with another vendor's address.
    markers: [/^(openai )?codex$/i, /\(codex\)$/i],
    verified: true,
  },
  {
    agent: 'Gemini',
    emails: [/^gemini@google\.com$/i, /^(\d+\+)?gemini-code-assist\[bot\]@users\.noreply\.github\.com$/i],
    names: agentNames('gemini', ['cli', 'code assist']),
    markers: [/^gemini( cli)?$/i, /\(gemini( cli)?\)$/i],
    verified: false,
  },
  { agent: 'Antigravity', emails: [], names: [/^antigravity\b/i], markers: [/^antigravity( agent)?$/i, /\(antigravity\)$/i], verified: false },
  {
    agent: 'Jules',
    emails: [/^(\d+\+)?google-labs-jules\[bot\]@users\.noreply\.github\.com$/i],
    names: [/^google-labs-jules\b/i],
    verified: false,
  },
  {
    agent: 'Copilot',
    emails: [/^(\d+\+)?copilot@users\.noreply\.github\.com$/i],
    names: [/^copilot$/i],
    verified: true,
  },
  { agent: 'Cursor', emails: [/^cursoragent@cursor\.com$/i], names: [/^cursor agent$/i], verified: false },
  { agent: 'Aider', emails: [/^noreply@aider\.chat$/i], names: [/^aider\b/i], markers: [/\(aider\)$/i], verified: false },
  {
    agent: 'Devin',
    emails: [/^(\d+\+)?devin-ai-integration\[bot\]@users\.noreply\.github\.com$/i],
    names: [/^devin-ai-integration\b/i],
    verified: false,
  },
  { agent: 'Amp', emails: [/^amp@ampcode\.com$/i], names: [/^amp$/i], verified: false },
  { agent: 'OpenCode', emails: [/^opencode@/i], names: [/^opencode$/i], verified: false },
];

/** Agent names that come from AGENT_RULES, as opposed to user `--agent` rules. */
export const KNOWN_AGENTS: ReadonlySet<string> = new Set(AGENT_RULES.map((r) => r.agent));

/**
 * GitHub logins of agents that review pull requests, as `reviewed-by:` search takes them. Not yet
 * checked against real reviews: a login that turns out wrong costs one failed search, not the card.
 */
export const AGENT_REVIEWERS: readonly { login: string; agent: string }[] = [
  { login: 'copilot-pull-request-reviewer', agent: 'Copilot' },
  { login: 'chatgpt-codex-connector', agent: 'Codex' },
  { login: 'claude', agent: 'Claude' },
  { login: 'gemini-code-assist', agent: 'Gemini' },
  { login: 'cursor', agent: 'Cursor' },
];

const NOREPLY = /@users\.noreply\.github\.com$/i;
const noRealEmail = (email: string) => email === '' || NOREPLY.test(email);

function matches(rule: AgentRule, name: string, email: string): boolean {
  if (rule.emails.some((r) => r.test(email))) return true;
  if (rule.markers?.some((r) => r.test(name))) return true;
  if (!rule.unguarded && !noRealEmail(email)) return false;
  return rule.names.some((r) => r.test(name));
}

function matchingRule(name: string, email: string, extra: AgentRule[]): AgentRule | null {
  const n = name.trim();
  const e = email.trim();
  const rules = [...extra, ...AGENT_RULES];
  // A marker is the agent's own name, so it beats an email: "Codex <noreply@anthropic.com>" is Codex.
  for (const rule of rules) if (rule.markers?.some((r) => r.test(n))) return rule;
  for (const rule of rules) if (matches(rule, n, e)) return rule;
  return null;
}

/** The agent behind a commit author or co-author, or null for a person. User rules win. */
export function agentOf(name: string, email: string, extra: AgentRule[] = []): string | null {
  return matchingRule(name, email, extra)?.agent ?? null;
}

/** True when the author or co-author was recognised by a built-in rule (not a user `--agent` rule). */
export function isKnownAgent(name: string, email: string, extra: AgentRule[] = []): boolean {
  const rule = matchingRule(name, email, extra);
  return rule !== null && AGENT_RULES.includes(rule);
}

/**
 * The model label carried in a co-author name, if any.
 * "Claude Opus 5.5 (1M context)" → "Claude Opus 5.5"; "aider (ollama/llama3.3)" → "llama3.3";
 * "GPT-6.1 Sol (Codex)" → "GPT-6.1 Sol" (the agent's name in brackets); a bare agent name
 * ("Claude", "GPT (Codex)", "Jane (Gemini CLI)") → null.
 */
/** Agent or tool names written in brackets after a co-author name: they name the agent, not a model. */
const BRACKETED_AGENT = /^(aider|codex( cli)?|gemini( cli)?|antigravity|claude( code)?|cursor( agent)?|copilot|opencode|amp|devin|jules)$/i;

export function modelOf(name: string): string | null {
  let n = name.trim().replace(/\s*\([^)]*\bcontext\)\s*$/i, '');
  const paren = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(n);
  if (paren) {
    const inner = paren[2]!.trim();
    if (BRACKETED_AGENT.test(inner)) {
      // The brackets name the agent; whatever stands before them may be the model.
      const outer = paren[1]!.trim();
      return isKnownModelLabel(outer) || (/\s/.test(outer) && /\d/.test(outer)) ? outer : null;
    }
    const last = inner.split('/').pop()!.trim();
    return last || null;
  }
  n = n.trim();
  if (/\s/.test(n) && /\d/.test(n)) return n;
  return null;
}

/** Model names and makers live in models.ts; re-exported here, where agents are recognised. */
export { isKnownModelLabel };
/** Parses `--agent Name=regex`; the pattern is matched case-insensitively against name or email. */
export function parseAgentFlag(s: string): AgentRule {
  const i = s.indexOf('=');
  if (i <= 0 || i === s.length - 1) {
    throw new Error(`--agent expects Name=regex, got "${s}"`);
  }
  const agent = s.slice(0, i).trim();
  const source = s.slice(i + 1);
  let re: RegExp;
  try {
    re = new RegExp(source, 'i');
  } catch (err) {
    throw new Error(`--agent "${s}": invalid pattern (${(err as Error).message})`);
  }
  return { agent, emails: [re], names: [re], verified: false, unguarded: true };
}

const KNOWN_BOTS = [/^github-actions\b/i, /^renovate\b/i, /^dependabot\b/i, /^web-flow$/i];

/** Automation accounts (CI, dependency bots, review bots). Agents are never bots. */
export function isBot(name: string, email: string, extra: AgentRule[] = []): boolean {
  if (agentOf(name, email, extra) !== null) return false;
  if (/\[bot\]$/i.test(name.trim()) || /\[bot\]@/i.test(email)) return true;
  return KNOWN_BOTS.some((r) => r.test(name.trim()));
}

/** agentsview agent ids → display names. Unknown ids are title-cased, never dropped. */
const AGENT_IDS: Record<string, string> = {
  claude: 'Claude',
  'claude-code': 'Claude',
  codex: 'Codex',
  gemini: 'Gemini',
  'gemini-cli': 'Gemini',
  'antigravity-cli': 'Antigravity',
  antigravity: 'Antigravity',
  opencode: 'OpenCode',
  cursor: 'Cursor',
  copilot: 'Copilot',
  aider: 'Aider',
  amp: 'Amp',
};

/** Session agent names that come from the built-in lists rather than free text. */
export const KNOWN_SESSION_AGENTS: ReadonlySet<string> = new Set([...Object.values(AGENT_IDS), ...KNOWN_AGENTS]);

export function agentDisplayName(id: string): string {
  const key = id.trim().toLowerCase();
  const known = AGENT_IDS[key];
  if (known) return known;
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}
