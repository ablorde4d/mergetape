import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { agentsviewConnector } from '../src/connectors/agentsview.js';
import { readAgentsviewDb } from '../src/connectors/agentsviewDb.js';
import { makeCodexConnector } from '../src/connectors/codex.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import type { AgentSessionEvent } from '../src/events.js';
import { AGENTS_MD, archive, DELEGATION, HEARTBEAT, PLUGINS, VOICE } from './helpers/agentsviewArchive.js';

const ctx = (home: string, caveats: string[] = []): ConnectorContext => ({
  year: 2026, repos: [], identity: { names: [], emails: [], githubLogins: [] }, home, env: {}, caveat: (t) => caveats.push(t),
});

async function viaArchive(home: string, caveats: string[] = []) {
  const out = (await agentsviewConnector(async () => null).collect(ctx(home, caveats))) as AgentSessionEvent[];
  return Object.fromEntries(out.map((s) => [s.sessionId, s]));
}

describe('Codex prompts from the agentsview archive', () => {
  it('counts typed and spoken prompts only, never heartbeats, handoffs, plugin lists or injected AGENTS.md', async () => {
    const home = archive([
      { id: 'mixed', users: [AGENTS_MD, PLUGINS, 'add a dark mode', HEARTBEAT, VOICE, 'now add a test'] },
    ]);
    const s = (await viaArchive(home)).mixed!;
    expect(s.prompts).toBe(3);
    expect(s.topLevel).toBe(true);
  });

  it('takes the first prompt from the first typed message, skipping app-written ones', async () => {
    const home = archive([
      { id: 'injected-first', users: [AGENTS_MD, '<environment_context>\n  <cwd>/w</cwd>\n</environment_context>', 'fix the login crash'] },
      { id: 'voice-first', users: [HEARTBEAT, VOICE] },
    ]);
    const by = await viaArchive(home);
    expect(by['injected-first']!.firstMessage).toBe('fix the login crash');
    expect(by['voice-first']!.firstMessage).toBe('Rename the button to Save');
  });

  it('does not count heartbeat-only or handed-off sessions as ones you started', async () => {
    const home = archive([
      { id: 'heartbeats', users: [HEARTBEAT, HEARTBEAT] },
      { id: 'delegated', users: [DELEGATION] },
      { id: 'own', users: ['plan the export'] },
    ]);
    const by = await viaArchive(home);
    expect(by.heartbeats).toMatchObject({ topLevel: false, prompts: 0, firstMessage: null });
    expect(by.delegated).toMatchObject({ topLevel: false, prompts: 0 });
    expect(by.own).toMatchObject({ topLevel: true, prompts: 1, firstMessage: 'plan the export' });
  });

  it('skips tool results agentsview files under the user role, as its own count does', async () => {
    const home = archive([{ id: 'notified', users: ['split the work', { toolResult: 'Subagent finished: all tests pass' }, 'merge it'] }]);
    expect((await viaArchive(home)).notified).toMatchObject({ prompts: 2, firstMessage: 'split the work', topLevel: true });
  });

  it('leaves other agents’ sessions as agentsview stored them', async () => {
    const home = archive([
      { id: 'claude', agent: 'claude', users: [HEARTBEAT, AGENTS_MD], user_message_count: 7, first_message: '<heartbeat>stored</heartbeat>' },
    ]);
    expect((await viaArchive(home)).claude).toMatchObject({ topLevel: true, prompts: 7, firstMessage: '<heartbeat>stored</heartbeat>' });
  });

  it('falls back to the stored counts with a caveat when the archive has no messages table', async () => {
    const home = archive([{ id: 'c', users: [HEARTBEAT, 'add a dark mode'] }], { messages: false });
    const caveats: string[] = [];
    expect((await viaArchive(home, caveats)).c).toMatchObject({ topLevel: true, prompts: 2, firstMessage: HEARTBEAT });
    expect(caveats).toContain('Codex prompts from agentsview may include app-written messages');
  });

  it('falls back the same way when the messages table lacks a column it needs, without losing the fast path', async () => {
    const home = archive([{ id: 'c', users: [HEARTBEAT, 'add a dark mode'] }], { messages: false });
    const db = new DatabaseSync(join(home, '.agentsview', 'sessions.db'));
    db.exec('CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT)');
    db.close();
    const caveats: string[] = [];
    const rows = await readAgentsviewDb(home, 2026);
    expect(rows).not.toBeNull();
    expect((await viaArchive(home, caveats)).c!.prompts).toBe(2);
    expect(caveats).toContain('Codex prompts from agentsview may include app-written messages');
  });

  it('adds no caveat when the recount ran', async () => {
    const caveats: string[] = [];
    await viaArchive(archive([{ id: 'c', users: ['hi'] }]), caveats);
    expect(caveats).toEqual([]);
  });
});

describe('parity with the Codex log reader', () => {
  const row = (type: string, payload: object) => JSON.stringify({ timestamp: '2026-08-01T10:00:00Z', type, payload });
  const user = (text: string) => row('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text }] });

  const conversations: Record<string, string[]> = {
    plain: [AGENTS_MD, 'add a dark mode', HEARTBEAT, 'now add a test'],
    voice: [PLUGINS, VOICE],
    heartbeats: [HEARTBEAT, HEARTBEAT],
    delegated: [DELEGATION],
    'delegated-then-typed': [DELEGATION, 'also update the docs'],
    injected: [AGENTS_MD, '<environment_context><cwd>/w</cwd></environment_context>'],
    mixed: ['<heartbeat>tick</heartbeat> and also fix the footer'],
  };

  it('gives the same prompts, first prompt and top-level status either way', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-parity-'));
    for (const [id, users] of Object.entries(conversations)) {
      writeFileSync(join(dir, `rollout-${id}.jsonl`), [row('session_meta', { id, timestamp: '2026-08-01T10:00:00Z', cwd: '/w' }), ...users.map(user)].join('\n') + '\n');
    }
    const logs = (await makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent'))) as AgentSessionEvent[];
    const av = await viaArchive(archive(Object.entries(conversations).map(([id, users]) => ({ id, users }))));
    const shape = (s: AgentSessionEvent) => ({ prompts: s.prompts, firstMessage: s.firstMessage, topLevel: s.topLevel !== false });
    for (const s of logs) expect([s.sessionId, shape(av[s.sessionId]!)]).toEqual([s.sessionId, shape(s)]);
    expect(logs).toHaveLength(Object.keys(conversations).length);
    // A handoff makes the session another session's, even when typed messages follow.
    expect(av['delegated-then-typed']!.topLevel).toBe(false);
  });
});
