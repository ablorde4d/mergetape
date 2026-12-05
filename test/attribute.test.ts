import { describe, expect, it } from 'vitest';
import { attribute } from '../src/attribute.js';
import { parseAgentFlag } from '../src/agents.js';
import type { CommitEvent, PullRequestEvent } from '../src/events.js';
import type { Identity } from '../src/identity.js';

const me: Identity = { names: ['Ada Example'], emails: ['ada@example.com'], githubLogins: ['ada-example'] };

export function commit(sha: string, over: Partial<CommitEvent> = {}): CommitEvent {
  return {
    kind: 'commit', repo: 'example-app', sha, subject: 'feat: x', authorName: 'Ada Example', authorEmail: 'ada@example.com',
    authoredAt: '2026-03-01T10:00:00+00:00', isMerge: false, coAuthors: [], files: [], ...over,
  };
}

const claude = { authorName: 'Claude', authorEmail: 'noreply@anthropic.com' };
const pr = (number: number, authorLogin: string, commitShas: string[]): PullRequestEvent => ({
  kind: 'pr', repo: 'example-app', number, authorLogin, commitShas,
});

describe('attribute', () => {
  const commits = [
    commit('solo'),
    commit('with', { coAuthors: [{ name: 'Claude Opus 5.5', email: 'noreply@anthropic.com' }, { name: 'Bob Sample', email: 'bob@example.com' }] }),
    commit('mine-pr', claude),
    commit('their-pr', claude),
    commit('no-pr', claude),
    commit('bot', { authorName: 'dependabot[bot]', authorEmail: '49699333+dependabot[bot]@users.noreply.github.com' }),
    commit('merge', { isMerge: true }),
    commit('teammate', { authorName: 'Bob Sample', authorEmail: 'bob@example.com' }),
    commit('aider-me', { authorName: 'Ada Example (aider)' }),
  ];
  const prs = [pr(1, 'Ada-Example', ['mine-pr']), pr(2, 'bob-sample', ['their-pr'])];
  const out = attribute(commits, prs, me);
  const by = Object.fromEntries(out.map((c) => [c.sha, { owner: c.owner, mode: c.mode, agents: c.agents }]));

  it('drops merges and bots', () => {
    expect(by.bot).toBeUndefined();
    expect(by.merge).toBeUndefined();
    expect(out).toHaveLength(7);
  });

  it.each([
    ['solo', 'you', 'solo', []],
    ['with', 'you', 'with-agent', ['Claude']],
    ['mine-pr', 'you', 'agent-authored', ['Claude']],
    ['their-pr', 'other', 'agent-authored', ['Claude']],
    ['no-pr', 'unattributed', 'agent-authored', ['Claude']],
    ['teammate', 'other', 'solo', []],
    ['aider-me', 'you', 'with-agent', ['Aider']],
  ])('%s → %s / %s', (sha, owner, mode, agents) => {
    expect(by[sha]).toEqual({ owner, mode, agents });
  });

  it("an agent's commit that names you as co-author is yours, whoever opened the pull request, or with none known", () => {
    const you = { coAuthors: [{ name: 'Someone', email: 'ADA@example.com' }] };
    const bot = { authorName: 'copilot-swe-agent[bot]', authorEmail: '198982749+Copilot@users.noreply.github.com' };
    const owners = Object.fromEntries(
      attribute(
        [commit('agent-pr', { ...bot, ...you }), commit('no-pr', { ...bot, ...you }), commit('teammate-named', { ...bot, coAuthors: [{ name: 'Bob Sample', email: 'bob@example.com' }] })],
        [{ ...pr(31, 'copilot-swe-agent', ['agent-pr']), authorIsBot: true }, { ...pr(32, 'copilot-swe-agent', ['teammate-named']), authorIsBot: true }],
        me,
      ).map((c) => [c.sha, `${c.owner} / ${c.mode}`]),
    );
    expect(owners).toEqual({ 'agent-pr': 'you / agent-authored', 'no-pr': 'you / agent-authored', 'teammate-named': 'unattributed / agent-authored' });
  });

  it("a pull request opened by an agent's own account has no owner: its commits are unattributed, not someone else's", () => {
    const owner = (p: PullRequestEvent) => attribute([commit('x', claude)], [p], me)[0]!.owner;
    expect(owner({ ...pr(1, 'some-app', ['x']), authorIsBot: true })).toBe('unattributed');
    expect(owner(pr(1, 'devin-ai-integration', ['x']))).toBe('unattributed');
    expect(owner(pr(1, 'Claude', ['x']))).toBe('unattributed');
    expect(owner(pr(1, 'bob-sample', ['x']))).toBe('other');
    expect(owner({ ...pr(1, 'ada-example', ['x']), authorIsBot: false })).toBe('you');
  });

  it('collects model labels from agent authors and co-authors only, deduplicated per commit', () => {
    const [c] = attribute(
      [
        commit('m', {
          coAuthors: [
            { name: 'Claude Opus 5.5 (1M context)', email: 'noreply@anthropic.com' },
            { name: 'Claude Opus 5.5', email: 'noreply@anthropic.com' },
            { name: 'aider (ollama/llama3.3)', email: 'noreply@aider.chat' },
            { name: 'Bob Sample 2', email: 'bob@example.com' },
          ],
        }),
      ],
      [],
      me,
    );
    expect(c!.models).toEqual(['Claude Opus 5.5', 'llama3.3']);
    expect(c!.agents).toEqual(['Claude', 'Aider']);
  });

  it('recognises agents from --agent rules', () => {
    const [c] = attribute(
      [commit('x', { coAuthors: [{ name: 'Local Llama', email: 'llama@models.example' }] })],
      [],
      me,
      [parseAgentFlag('Llama=models\\.example')],
    );
    expect(c).toMatchObject({ owner: 'you', mode: 'with-agent', agents: ['Llama'] });
  });

  it('keeps model labels from custom --agent rules apart from recognised ones', () => {
    const [c] = attribute(
      [
        commit('x', {
          coAuthors: [
            { name: 'Local Llama 3', email: 'llama@models.example' },
            { name: 'Claude Opus 5.5', email: 'noreply@anthropic.com' },
          ],
        }),
      ],
      [],
      me,
      [parseAgentFlag('Llama=models\\.example')],
    );
    expect(c!.models).toEqual(['Claude Opus 5.5']);
    expect(c!.customModels).toEqual(['Local Llama 3']);
  });

  it('does not count people who look like agents as agents', () => {
    const out = attribute(
      [
        commit('co', {
          coAuthors: [
            { name: 'Claude Martin', email: 'claude.martin@example.com' },
            { name: 'Jane Doe', email: 'jane@anthropic.com' },
          ],
        }),
        commit('author', { authorName: 'Claude Martin', authorEmail: 'claude.martin@example.com' }),
        commit('staff', { authorName: 'Jane Doe', authorEmail: 'jane@anthropic.com' }),
      ],
      [],
      me,
    );
    const by = Object.fromEntries(out.map((c) => [c.sha, c]));
    expect(by.co).toMatchObject({ owner: 'you', mode: 'solo', agents: [], models: [] });
    expect(by.author).toMatchObject({ owner: 'other', mode: 'solo', agents: [] });
    expect(by.staff).toMatchObject({ owner: 'other', mode: 'solo', agents: [] });
  });

  it('keeps a custom agent whose name ends in [bot]', () => {
    const out = attribute(
      [commit('b', { authorName: 'helper-agent[bot]', authorEmail: '1+helper-agent[bot]@users.noreply.github.com' })],
      [],
      me,
      [parseAgentFlag('Helper=^helper-agent\\[bot\\]$')],
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ mode: 'agent-authored', agents: ['Helper'] });
  });
});

describe('model from a co-author trailer', () => {
  it('keeps the model of "GPT-6.1 Sol (Codex)" and credits Codex', () => {
    const [c] = attribute([commit('codex-sol', { coAuthors: [{ name: 'GPT-6.1 Sol (Codex)', email: 'noreply@openai.com' }] })], [], me);
    expect(c!.agents).toEqual(['Codex']);
    expect(c!.models).toEqual(['GPT-6.1 Sol']);
  });
});
