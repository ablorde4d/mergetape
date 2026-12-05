import { describe, expect, it } from 'vitest';
import { AGENT_RULES, agentOf, isBot, modelOf, parseAgentFlag } from '../src/agents.js';

describe('agentOf', () => {
  it.each([
    ['Claude Opus 5.5', 'noreply@anthropic.com', 'Claude'],
    ['Claude', 'noreply@anthropic.com', 'Claude'],
    ['Codex', 'codex@openai.com', 'Codex'],
    ['Codex', 'noreply@openai.com', 'Codex'],
    ['GPT (Codex)', 'noreply@openai.com', 'Codex'],
    ['OpenAI Codex', 'codex@openai.com', 'Codex'],
    ['Codex', 'noreply@anthropic.com', 'Codex'],
    ['Gemini CLI', 'noreply@google.com', 'Gemini'],
    ['Antigravity', 'noreply@google.com', 'Antigravity'],
    ['Gemini', 'gemini@google.com', 'Gemini'],
    ['gemini-code-assist[bot]', '176961590+gemini-code-assist[bot]@users.noreply.github.com', 'Gemini'],
    ['Copilot', '198982749+Copilot@users.noreply.github.com', 'Copilot'],
    ['copilot-swe-agent[bot]', '198982749+Copilot@users.noreply.github.com', 'Copilot'],
    ['Claude', '242468646+Claude@users.noreply.github.com', 'Claude'],
    ['Cursor Agent', 'cursoragent@cursor.com', 'Cursor'],
    ['Jane Example (aider)', 'jane@example.com', 'Aider'],
    ['aider (ollama/llama3.3)', 'noreply@aider.chat', 'Aider'],
    ['google-labs-jules[bot]', '161369871+google-labs-jules[bot]@users.noreply.github.com', 'Jules'],
    ['devin-ai-integration[bot]', '158243242+devin-ai-integration[bot]@users.noreply.github.com', 'Devin'],
    ['Amp', 'amp@ampcode.com', 'Amp'],
    ['opencode', 'opencode@example.com', 'OpenCode'],
    ['claude[bot]', '209825114+claude[bot]@users.noreply.github.com', 'Claude'],
    ['Claude Code', '', 'Claude'],
    ['Claude Sonnet 4.5', '', 'Claude'],
    ['Claude 3.7 Sonnet', '1+x@users.noreply.github.com', 'Claude'],
    ['Codex CLI', '', 'Codex'],
    ['Gemini 4 Neon', '', 'Gemini'],
  ])('%s <%s> → %s', (name, email, agent) => {
    expect(agentOf(name, email)).toBe(agent);
  });

  it('returns null for a person', () => {
    expect(agentOf('Bob Sample', 'bob@example.com')).toBeNull();
  });

  it.each([
    ['Claude Martin', 'claude.martin@example.com'],
    ['Jane Doe', 'jane@anthropic.com'],
    ['Claude', 'claude@example.com'],
    ['Codex Fan', 'codex.fan@example.com'],
    ['Gemini Person', 'gemini.person@example.com'],
    ['Copilot', 'pilot@example.com'],
    ['Amp', 'amp@example.com'],
    ['Pat Lee', 'pat@ampcode.com'],
    ['Sam Ray', 'sam@aider.chat'],
    ['Gemini Lee', 'gemini.lee@google.com'],
    ['Codex Lee', 'codex.lee@openai.com'],
    // A person's name with GitHub's private address, or with no email at all, is still a person.
    ['Claude Martin', '4242+cmartin@users.noreply.github.com'],
    ['Claude Martin', ''],
    ['Codex Fan', '1+cfan@users.noreply.github.com'],
    ['Gemini Person', ''],
  ])('a person named %s <%s> is not an agent', (name, email) => {
    expect(agentOf(name, email)).toBeNull();
  });

  it('accepts a name-only match when the email is empty', () => {
    expect(agentOf('Claude', '')).toBe('Claude');
  });

  it('uses extra rules from --agent', () => {
    expect(agentOf('Llama Bot', 'bot@acme.dev', [parseAgentFlag('Llama=acme\\.dev')])).toBe('Llama');
  });

  it('marks only rules seen in real commits as verified', () => {
    expect(AGENT_RULES.filter((r) => r.verified).map((r) => r.agent)).toEqual(['Claude', 'Codex', 'Copilot']);
  });
});

describe('parseAgentFlag', () => {
  it('matches the pattern against name or email, case-insensitively', () => {
    const rule = parseAgentFlag('Selfhosted=^local-llm$');
    expect(agentOf('LOCAL-LLM', 'x@example.com', [rule])).toBe('Selfhosted');
  });

  it('rejects input without "="', () => {
    expect(() => parseAgentFlag('nope')).toThrow(/Name=regex/);
  });

  it('rejects an invalid regex with a clear message', () => {
    expect(() => parseAgentFlag('Bad=(')).toThrow(/invalid pattern/i);
  });
});

describe('modelOf', () => {
  it.each([
    ['Claude Opus 5.5 (1M context)', 'Claude Opus 5.5'],
    ['Claude Opus 5.5', 'Claude Opus 5.5'],
    ['aider (ollama/llama3.3)', 'llama3.3'],
    ['aider (gpt-4o)', 'gpt-4o'],
    ['Claude', null],
    ['Codex', null],
    ['GPT (Codex)', null],
    // A model name with the agent's name in brackets: the model is the part before them.
    ['GPT-6.1 Sol (Codex)', 'GPT-6.1 Sol'],
    ['GPT-6 (Codex)', 'GPT-6'],
    ['Gemini 4 Neon (Gemini CLI)', 'Gemini 4 Neon'],
    ['Claude Opus 5 (Antigravity)', 'Claude Opus 5'],
    ['Claude Opus 5.5 (Claude Code)', 'Claude Opus 5.5'],
    ['GPT-6.1 Sol (Codex CLI)', 'GPT-6.1 Sol'],
    ['GPT-6.1 Sol (Cursor)', 'GPT-6.1 Sol'],
    ['Claude Opus 5 (Copilot)', 'Claude Opus 5'],
    ['Claude Opus 5 (OpenCode)', 'Claude Opus 5'],
    ['Ada (Claude Code)', null],
    ['Jane (Gemini CLI)', null],
    ['Jane Example (aider)', null],
    ['Bob Sample', null],
  ])('%s → %s', (name, model) => {
    expect(modelOf(name)).toBe(model);
  });
});

describe('isBot', () => {
  it.each([
    ['detail-app[bot]', '1+detail-app[bot]@users.noreply.github.com', true],
    ['dependabot[bot]', '49699333+dependabot[bot]@users.noreply.github.com', true],
    ['renovate[bot]', 'bot@renovateapp.com', true],
    ['github-actions', 'github-actions@github.com', true],
    ['Claude', 'noreply@anthropic.com', false],
    ['google-labs-jules[bot]', '161369871+google-labs-jules[bot]@users.noreply.github.com', false],
    ['devin-ai-integration[bot]', 'x@users.noreply.github.com', false],
    ['Bob Sample', 'bob@example.com', false],
  ])('%s → %s', (name, email, bot) => {
    expect(isBot(name, email)).toBe(bot);
  });

  it('does not drop a custom --agent whose name ends in [bot]', () => {
    const rule = parseAgentFlag('Helper=^helper-agent\\[bot\\]$');
    expect(isBot('helper-agent[bot]', '1+helper-agent[bot]@users.noreply.github.com')).toBe(true);
    expect(isBot('helper-agent[bot]', '1+helper-agent[bot]@users.noreply.github.com', [rule])).toBe(false);
  });
});
