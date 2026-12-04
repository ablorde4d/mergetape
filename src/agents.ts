/**
 * The one place agents and models are recognised. Contributors: add a rule here (with a real
 * commit sample in the PR) and flip `verified` once it has been seen in a real repository.
 */
export type AgentRule = { agent: string; emails: RegExp[]; names: RegExp[]; verified: boolean };

export const AGENT_RULES: AgentRule[] = [
  { agent: 'Claude', emails: [/@anthropic\.com$/i], names: [/^claude\b/i], verified: true },
  { agent: 'Codex', emails: [/^codex\b.*@openai\.com$/i], names: [/^codex\b/i], verified: false },
  {
    agent: 'Gemini',
    emails: [/^gemini\b.*@google\.com$/i, /gemini-code-assist\[bot\]@/i],
    names: [/^gemini\b/i],
    verified: false,
  },
  { agent: 'Jules', emails: [/google-labs-jules\[bot\]@/i], names: [/^google-labs-jules\b/i], verified: false },
  {
    agent: 'Copilot',
    emails: [/^(\d+\+)?copilot@users\.noreply\.github\.com$/i],
    names: [/^copilot$/i],
    verified: false,
  },
  { agent: 'Cursor', emails: [/^cursoragent@cursor\.com$/i], names: [/^cursor agent$/i], verified: false },
  { agent: 'Aider', emails: [/@aider\.chat$/i], names: [/\(aider\)$/i, /^aider\b/i], verified: false },
  {
    agent: 'Devin',
    emails: [/devin-ai-integration\[bot\]@/i],
    names: [/^devin-ai-integration\b/i],
    verified: false,
  },
  { agent: 'Amp', emails: [/@ampcode\.com$/i], names: [/^amp$/i], verified: false },
  { agent: 'OpenCode', emails: [/^opencode@/i], names: [/^opencode$/i], verified: false },
];

const matches = (rule: AgentRule, name: string, email: string) =>
  rule.emails.some((r) => r.test(email)) || rule.names.some((r) => r.test(name));

/** The agent behind a commit author or co-author, or null for a person. User rules win. */
export function agentOf(name: string, email: string, extra: AgentRule[] = []): string | null {
  const n = name.trim();
  const e = email.trim();
  for (const rule of [...extra, ...AGENT_RULES]) {
    if (matches(rule, n, e)) return rule.agent;
  }
  return null;
}

/**
 * The model label carried in a co-author name, if any.
 * "Claude Opus 5.5 (1M context)" → "Claude Opus 5.5"; "aider (ollama/llama3.3)" → "llama3.3";
 * a bare agent name ("Claude") → null.
 */
export function modelOf(name: string): string | null {
  let n = name.trim().replace(/\s*\([^)]*\bcontext\)\s*$/i, '');
  const paren = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(n);
  if (paren) {
    const inner = paren[2]!.trim();
    if (/^aider$/i.test(inner)) return null;
    const last = inner.split('/').pop()!.trim();
    return last || null;
  }
  n = n.trim();
  if (/\s/.test(n) && /\d/.test(n)) return n;
  return null;
}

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
  return { agent, emails: [re], names: [re], verified: false };
}

const KNOWN_BOTS = [/^github-actions\b/i, /^renovate\b/i, /^dependabot\b/i, /^web-flow$/i];

/** Automation accounts (CI, dependency bots, review bots). Agents are never bots. */
export function isBot(name: string, email: string): boolean {
  if (agentOf(name, email) !== null) return false;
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
