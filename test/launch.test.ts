import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentsviewConnector } from '../src/connectors/agentsview.js';
import type { AgentsviewDbRow } from '../src/connectors/agentsviewDb.js';
import { makeClaudeCodeConnector } from '../src/connectors/claudeCode.js';
import { makeCodexConnector } from '../src/connectors/codex.js';
import { dedupeSessions } from '../src/connectors/dedupe.js';
import { makeSessionsFileConnector } from '../src/connectors/sessionsFile.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import type { AgentSessionEvent } from '../src/events.js';
import { archive, DELEGATION, HEARTBEAT } from './helpers/agentsviewArchive.js';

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
    ];
    const out = await agentsviewConnector(async () => lines(rows), async () => null).collect(ctx('/nonexistent'));
    expect(byId(out)).toEqual({ mine: 'you', child: 'agent', sub: 'agent', hook: 'auto', 'no-fields': undefined, blank: undefined });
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
