import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCards, DEFAULT_CARDS, type CardOptions } from '../src/cards.js';
import { agentsviewConnector } from '../src/connectors/agentsview.js';
import type { AgentsviewDbRow } from '../src/connectors/agentsviewDb.js';
import { makeClaudeCodeConnector } from '../src/connectors/claudeCode.js';
import { makeCodexConnector } from '../src/connectors/codex.js';
import { dedupeSessions } from '../src/connectors/dedupe.js';
import { makeSessionsFileConnector } from '../src/connectors/sessionsFile.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import type { AgentSessionEvent } from '../src/events.js';
import { visualNode } from '../src/render/visuals.js';
import { filterStats } from '../src/share.js';
import { computeStats } from '../src/stats.js';
import { archive, DELEGATION, HEARTBEAT } from './helpers/agentsviewArchive.js';
import { markAutoPrompts } from '../src/launch.js';

const ctx = (home: string): ConnectorContext => ({
  year: 2026, repos: [], identity: { names: [], emails: [], githubLogins: [] }, home, env: {}, caveat: () => {},
});
const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
const byId = (out: unknown[]) => Object.fromEntries((out as AgentSessionEvent[]).map((s) => [s.sessionId, s.launch]));

describe('who started a session: Claude Code logs', () => {
  it('a sidechain is an agent\'s; a session with a typed first prompt is yours; one without is unknown', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mt-launch-cc-'));
    const dir = join(home, '.claude', 'projects', 'app');
    mkdirSync(dir, { recursive: true });
    const reply = (sessionId: string, extra: object = {}) => ({
      type: 'assistant', sessionId, timestamp: '2026-05-01T10:01:00Z', message: { id: `m-${sessionId}`, model: 'claude-x', usage: { output_tokens: 5 } }, ...extra,
    });
    writeFileSync(join(dir, 'typed.jsonl'), lines([
      { type: 'user', sessionId: 'typed', timestamp: '2026-05-01T10:00:00Z', message: { content: 'fix the login page' } },
      reply('typed'),
      { type: 'user', sessionId: 'typed', isSidechain: true, agentId: 'sub1', timestamp: '2026-05-01T10:02:00Z', message: { content: 'look at auth' } },
      reply('typed', { isSidechain: true, agentId: 'sub1', timestamp: '2026-05-01T10:03:00Z' }),
    ]));
    writeFileSync(join(dir, 'silent.jsonl'), lines([reply('silent')]));
    const out = await makeClaudeCodeConnector().collect(ctx(home));
    expect(byId(out)).toEqual({ typed: 'you', 'agent-sub1': 'agent', silent: undefined });
  });
});

const codexRow = (type: string, payload: object) => ({ timestamp: '2026-08-01T10:00:00Z', type, payload });
const codexUser = (text: string) => codexRow('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text }] });
const meta = (id: string, extra: object = {}) => codexRow('session_meta', { id, timestamp: '2026-08-01T10:00:00Z', cwd: '/w', ...extra });

describe('who started a session: Codex logs', () => {
  it('maps each signal to its kind', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-launch-codex-'));
    const files: Record<string, object[]> = {
      typed: [meta('typed'), codexUser('add a dark mode')],
      delegated: [meta('delegated'), codexUser(DELEGATION)],
      parent: [meta('parent', { parent_thread_id: 'p1' }), codexUser('do the subtask')],
      subagent: [meta('subagent', { source: { subagent: 'review' } }), codexUser('review it')],
      automation: [meta('automation'), codexUser('Automation: nightly deps bump')],
      exec: [meta('exec', { source: 'exec' }), codexUser('run the linter')],
      heartbeats: [meta('heartbeats'), codexUser(HEARTBEAT)],
      silent: [meta('silent')],
    };
    for (const [id, rows] of Object.entries(files)) writeFileSync(join(dir, `rollout-${id}.jsonl`), lines(rows));
    const out = await makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent'));
    expect(byId(out)).toEqual({
      typed: 'you', delegated: 'agent', parent: 'agent', subagent: 'agent', automation: 'auto', exec: 'auto', heartbeats: 'auto', silent: undefined,
    });
  });

  it('the agentsview recount decides the same as the log reader on the same conversation', async () => {
    const conversations: Record<string, string[]> = {
      typed: ['add a dark mode'], delegated: [DELEGATION], 'delegated-then-typed': [DELEGATION, 'also docs'],
      automation: ['Automation: nightly deps bump'], heartbeats: [HEARTBEAT, HEARTBEAT],
    };
    const dir = mkdtempSync(join(tmpdir(), 'mt-launch-parity-'));
    for (const [id, users] of Object.entries(conversations)) writeFileSync(join(dir, `rollout-${id}.jsonl`), lines([meta(id), ...users.map(codexUser)]));
    const logs = byId(await makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent')));
    const home = archive(Object.entries(conversations).map(([id, users]) => ({ id, users })));
    const av = byId(await agentsviewConnector(async () => null).collect(ctx(home)));
    expect(av).toEqual(logs);
    expect(logs).toMatchObject({ typed: 'you', delegated: 'agent', 'delegated-then-typed': 'agent', automation: 'auto', heartbeats: 'auto' });
  });
});

const dbRow = (r: Partial<AgentsviewDbRow> & { id: string }): AgentsviewDbRow => ({
  agent: 'claude', started_at: '2026-03-01T10:00:00Z', ended_at: null, total_output_tokens: null, project: null, parent_session_id: null,
  is_automated: 0, user_message_count: 1, first_message: 'plan the work', git_branch: null, top_level: 1, ...r,
});

describe('who started a session: agentsview', () => {
  it('database path: parent or subagent label → agent, automated → auto, typed first prompt → you, else unknown', async () => {
    const rows = [
      dbRow({ id: 'mine' }),
      dbRow({ id: 'child', parent_session_id: 'mine', top_level: 0 }),
      dbRow({ id: 'sub', relationship_type: 'subagent', top_level: 0 }),
      dbRow({ id: 'hook', is_automated: 1, top_level: 0 }),
      dbRow({ id: 'both', is_automated: 1, parent_session_id: 'mine', top_level: 0 }),
      dbRow({ id: 'blank', first_message: null }),
      dbRow({ id: 'codex-stored', agent: 'codex', prompt_source: 'stored' }),
    ];
    const out = await agentsviewConnector(async () => null, async () => rows).collect(ctx('/nonexistent'));
    expect(byId(out)).toEqual({ mine: 'you', child: 'agent', sub: 'agent', hook: 'auto', both: 'agent', blank: undefined, 'codex-stored': undefined });
  });

  it('export path: the same signals', async () => {
    const rows = [
      { id: 'mine', agent: 'claude', started_at: '2026-03-01T10:00:00Z', first_message: 'plan the work', git_branch: null },
      { id: 'child', agent: 'claude', started_at: '2026-03-01T10:00:00Z', parent_session_id: 'mine', first_message: 'x', git_branch: null },
      { id: 'sub', agent: 'claude', started_at: '2026-03-01T10:00:00Z', relationship_type: 'subagent' },
      { id: 'hook', agent: 'claude', started_at: '2026-03-01T10:00:00Z', is_automated: 1, first_message: 'review', git_branch: null },
      { id: 'no-fields', agent: 'claude', started_at: '2026-03-01T10:00:00Z' },
      { id: 'blank', agent: 'claude', started_at: '2026-03-01T10:00:00Z', first_message: '', git_branch: null },
      // agentsview's Codex first message may be app-written, and the export path can't recount it.
      { id: 'codex', agent: 'codex', started_at: '2026-03-01T10:00:00Z', first_message: '# AGENTS.md instructions', git_branch: null },
    ];
    const out = await agentsviewConnector(async () => lines(rows), async () => null).collect(ctx('/nonexistent'));
    expect(byId(out)).toEqual({ mine: 'you', child: 'agent', sub: 'agent', hook: 'auto', 'no-fields': undefined, blank: undefined, codex: undefined });
  });
});

describe('who started a session: sessions files', () => {
  it('reads launchedBy; an invalid value is unknown', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-launch-file-'));
    const file = join(dir, 's.jsonl');
    const base = { agent: 'Claude', startedAt: '2026-11-03T14:00:00Z' };
    writeFileSync(file, lines([
      { ...base, id: 'y', launchedBy: 'you' }, { ...base, id: 'a', launchedBy: 'agent' }, { ...base, id: 'h', launchedBy: 'auto' },
      { ...base, id: 'bad', launchedBy: 'robot' }, { ...base, id: 'none' },
    ]));
    const out = await makeSessionsFileConnector([file]).collect(ctx('/nonexistent'));
    expect(byId(out)).toEqual({ y: 'you', a: 'agent', h: 'auto', bad: undefined, none: undefined });
  });
});

describe('who started a session: two copies of one session', () => {
  const base: AgentSessionEvent = {
    kind: 'agent_session', source: 'claude-code', agent: 'Claude', sessionId: 'x',
    startedAt: '2026-01-01T00:00:00Z', endedAt: '2026-01-01T01:00:00Z', outputTokens: 1, model: null, project: null,
  };
  // The second copy ends later, so it is the one kept: its launch must still lose to the first copy's.
  const kept = (a: AgentSessionEvent['launch'], b: AgentSessionEvent['launch']) =>
    dedupeSessions([{ ...base, ...(a ? { launch: a } : {}) }, { ...base, source: 'agentsview', endedAt: '2026-01-01T02:00:00Z', ...(b ? { launch: b } : {}) }])[0]!.launch;

  it('a known launch beats unknown, either way round', () => {
    expect(kept('agent', undefined)).toBe('agent');
    expect(kept(undefined, 'you')).toBe('you');
    expect(kept(undefined, undefined)).toBeUndefined();
  });

  it('agent or auto beats you, either way round', () => {
    expect(kept('auto', 'you')).toBe('auto');
    expect(kept('agent', 'you')).toBe('agent');
    expect(kept('you', 'auto')).toBe('auto');
  });
});

const CANARY = 'CANARY-FIRST-PROMPT-7f3a';
const session = (id: string, hours: number, extra: Partial<AgentSessionEvent> = {}): AgentSessionEvent => ({
  kind: 'agent_session', source: 'claude-code', agent: 'Claude', sessionId: id, startedAt: '2026-04-01T08:00:00Z',
  endedAt: new Date(Date.parse('2026-04-01T08:00:00Z') + hours * 3_600_000).toISOString(), outputTokens: null, model: null, project: null,
  firstMessage: CANARY, ...extra,
});
const stats = (sessions: AgentSessionEvent[]) => computeStats({ year: 2026, commits: [], sessions, caveats: [] });
const mixed = [
  session('me', 2, { launch: 'you', prompts: 5 }),
  session('me2', 20, { launch: 'you', prompts: 1 }), // capped at 12 hours
  session('sub', 3, { launch: 'agent', topLevel: false, prompts: 2 }),
  session('hook', 1, { launch: 'auto', topLevel: false, prompts: 1 }),
  session('cron', 1, { launch: 'auto', prompts: null }),
  session('dunno', 4, { prompts: 9 }),
];

describe('the factory: stats', () => {
  it('sessions and capped hours per kind, over every session including subagents; prompts split', () => {
    expect(stats(mixed).factory).toEqual({
      you: { sessions: 2, hours: 14 }, agent: { sessions: 1, hours: 3 }, auto: { sessions: 2, hours: 2 }, unknown: { sessions: 1, hours: 4 },
      typedPrompts: 6, agentPrompts: 3,
    });
  });

  it('is null with no sessions, and leaves every other number as it was', () => {
    expect(stats([]).factory).toBeNull();
    const { factory: _, ...rest } = stats(mixed);
    const { factory: __, ...without } = stats(mixed.map(({ launch: ___, ...s }) => s));
    expect(rest).toEqual(without);
  });
});

const deck = (sessions: AgentSessionEvent[], level: 'minimal' | 'standard' | 'full', cards: CardOptions['cards'] = 'all') =>
  buildCards(filterStats(stats(sessions), level), { displayName: 'Ada Example', drop: [], cards });

describe('the factory: card', () => {
  it('the share of hours that ran without you, a four-part bar in order, and the prompt split', () => {
    const card = deck(mixed, 'minimal').find((c) => c.id === 'factory')!;
    // (3 + 2) of 23 hours.
    expect(card).toMatchObject({
      label: 'THE FACTORY', side: 'B', big: '22%', caption: 'of your agent hours ran without you typing a word',
      footer: "unknown = the source doesn't say who started it",
    });
    expect(card.visual).toEqual({
      kind: 'split', unit: 'plain-hours', parts: [
        { label: 'by you', value: 14, tone: 0 }, { label: 'spawned by your agents', value: 3, tone: 1 },
        { label: 'automatic (schedules and hooks)', value: 2, tone: 2 }, { label: 'unknown', value: 4, faded: true },
      ],
      footnote: '6 prompts you typed · 3 sent by your agents and automations',
    });
    const shares = card.visual!.kind === 'split' ? card.visual!.parts.map((p) => (p.value / 23) * 100) : [];
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it('draws the legend in plain hours, while total agent hours stay in years', () => {
    const text = (id: string) => JSON.stringify(visualNode(deck(mixed, 'full').find((c) => c.id === id)!.visual!, { width: 340, height: 260, text: 15 }));
    expect(text('factory')).toContain('14 h by you');
    expect(text('factory')).toContain('6 prompts you typed · 3 sent by your agents and automations');
    expect(text('studio-time')).toMatch(/\d yr top-level/);
  });

  it('leaves out a part that is zero', () => {
    const card = deck(mixed.filter((s) => s.launch !== 'auto'), 'full').find((c) => c.id === 'factory')!;
    expect(card.visual!.kind === 'split' && card.visual!.parts.map((p) => p.label)).toEqual(['by you', 'spawned by your agents', 'unknown']);
  });

  it('is hidden when no source says who started any session', () => {
    expect(deck(mixed.map(({ launch: _, ...s }) => s), 'full').map((c) => c.id)).not.toContain('factory');
  });

  it('is in --cards all only, not the default deck', () => {
    expect(DEFAULT_CARDS).not.toContain('factory');
    expect(deck(mixed, 'full', 'default').map((c) => c.id)).not.toContain('factory');
    expect(deck(mixed, 'full').map((c) => c.id)).toContain('factory');
  });

  it('never shows a first prompt, at any sharing level', () => {
    for (const level of ['minimal', 'standard', 'full'] as const) {
      const card = deck(mixed, level).find((c) => c.id === 'factory');
      expect(card).toBeDefined();
      expect(JSON.stringify(card)).not.toContain(CANARY);
    }
  });
});

describe('who started a session: one-prompt scripted runs (`claude -p`, the Agent SDK)', () => {
  it('Claude Code logs: a one-prompt session started programmatically is automatic; with more prompts, or from the terminal, it is yours', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mt-launch-sdk-'));
    const dir = join(home, '.claude', 'projects', 'app');
    mkdirSync(dir, { recursive: true });
    const user = (sessionId: string, entrypoint: string, timestamp: string) => ({ type: 'user', sessionId, entrypoint, timestamp, message: { content: 'summarise this file' } });
    const reply = (sessionId: string) => ({ type: 'assistant', sessionId, timestamp: '2026-05-01T10:05:00Z', message: { id: `m-${sessionId}`, model: 'claude-x', usage: { output_tokens: 5 } } });
    writeFileSync(join(dir, 'script.jsonl'), lines([user('script', 'sdk-cli', '2026-05-01T10:00:00Z'), reply('script')]));
    writeFileSync(join(dir, 'sdk-chat.jsonl'), lines([user('sdk-chat', 'sdk-cli', '2026-05-01T10:00:00Z'), user('sdk-chat', 'sdk-cli', '2026-05-01T10:01:00Z'), reply('sdk-chat')]));
    writeFileSync(join(dir, 'terminal.jsonl'), lines([user('terminal', 'cli', '2026-05-01T10:00:00Z'), reply('terminal')]));
    const out = (await makeClaudeCodeConnector().collect(ctx(home))) as AgentSessionEvent[];
    expect(byId(out)).toEqual({ script: 'auto', 'sdk-chat': 'you', terminal: 'you' });
    expect(Object.fromEntries(out.map((s) => [s.sessionId, s.topLevel !== false]))).toEqual({ script: false, 'sdk-chat': true, terminal: true });
  });

  it('agentsview export path: the same rule from its entrypoint field', async () => {
    const base = { agent: 'claude', started_at: '2026-03-01T10:00:00Z', first_message: 'summarise this file', git_branch: null };
    const rows = [
      { ...base, id: 'script', entrypoint: 'sdk-cli', user_message_count: 1 },
      { ...base, id: 'sdk-chat', entrypoint: 'sdk-cli', user_message_count: 4 },
      { ...base, id: 'terminal', entrypoint: 'cli', user_message_count: 1 },
    ];
    const out = (await agentsviewConnector(async () => lines(rows), async () => null).collect(ctx('/nonexistent'))) as AgentSessionEvent[];
    expect(byId(out)).toEqual({ script: 'auto', 'sdk-chat': 'you', terminal: 'you' });
    expect(out.filter((s) => s.topLevel).map((s) => s.sessionId).sort()).toEqual(['sdk-chat', 'terminal']);
  });
});

describe('who started a session: --auto-prompt', () => {
  const s = (sessionId: string, firstMessage: string | null, extra: Partial<AgentSessionEvent> = {}): AgentSessionEvent => ({
    kind: 'agent_session', source: 'agentsview', agent: 'Claude', sessionId, startedAt: '2026-03-01T10:00:00Z', endedAt: null,
    outputTokens: null, model: null, project: null, topLevel: true, prompts: 1, firstMessage, launch: 'you', ...extra,
  });

  it('marks a session whose first prompt matches as automatic and not top-level; leaves the rest alone', () => {
    const out = markAutoPrompts(
      [s('compactor', '  You are a conversation compactor for a workgraph coordinator.'), s('mine', 'fix the login page'), s('none', null), s('sub', 'You are a conversation compactor', { topLevel: false, launch: 'agent' })],
      [/^You are a conversation compactor/],
    );
    expect(out.map((e) => [e.sessionId, e.topLevel, e.launch])).toEqual([
      ['compactor', false, 'auto'], ['mine', true, 'you'], ['none', true, 'you'], ['sub', false, 'agent'],
    ]);
  });

  it('changes nothing without patterns', () => {
    const events = [s('a', 'You are a conversation compactor')];
    expect(markAutoPrompts(events, [])).toEqual(events);
  });
});
