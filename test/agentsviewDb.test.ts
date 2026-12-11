import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { agentsviewConnector } from '../src/connectors/agentsview.js';
import { readAgentsviewDb, readModelUses, readSessionModelUses, REQUIRED_COLUMNS } from '../src/connectors/agentsviewDb.js';
import type { ConnectorContext } from '../src/connectors/types.js';

type Row = {
  id: string;
  agent?: string;
  started_at: string;
  ended_at?: string | null;
  total_output_tokens?: number | null;
  project?: string | null;
  parent_session_id?: string | null;
  is_automated?: number | null;
  user_message_count?: number | null;
  deleted_at?: string | null;
  first_message?: string | null;
  git_branch?: string | null;
  relationship_type?: string | null;
  entrypoint?: string | null;
};

function homeWithDb(rows: Row[], columns: readonly string[] = REQUIRED_COLUMNS): string {
  const home = mkdtempSync(join(tmpdir(), 'mergetape-av-'));
  mkdirSync(join(home, '.agentsview'));
  const db = new DatabaseSync(join(home, '.agentsview', 'sessions.db'));
  db.exec(`CREATE TABLE sessions (${columns.map((c) => `${c} ${c.endsWith('_count') || c.startsWith('total') || c === 'is_automated' ? 'INTEGER' : 'TEXT'}`).join(', ')})`);
  const insert = db.prepare(`INSERT INTO sessions (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
  for (const r of rows) {
    const full: Record<string, unknown> = {
      agent: 'claude', ended_at: null, total_output_tokens: 10, project: 'example-app',
      parent_session_id: null, is_automated: 0, user_message_count: 3, deleted_at: null,
      first_message: 'plan the EX-7 work', git_branch: 'ada/EX-7-settings', ...r,
    };
    insert.run(...columns.map((c) => (full[c] ?? null) as string | number | null));
  }
  db.close();
  return home;
}

const ctx = (home: string, year = 2026): ConnectorContext => ({
  year, repos: [], identity: { names: [], emails: [], githubLogins: [] }, home, env: {}, caveat: () => {},
});

describe('readAgentsviewDb', () => {
  it('returns your own sessions as top-level: no parent, not automated, not deleted, in the year, one prompt included', async () => {
    const home = homeWithDb([
      { id: 'keep', started_at: '2026-03-01T10:00:00Z', ended_at: '2026-03-01T11:00:00Z' },
      { id: 'child', started_at: '2026-03-01T10:00:00Z', parent_session_id: 'keep' },
      { id: 'automated', started_at: '2026-03-01T10:00:00Z', is_automated: 1 },
      { id: 'one-shot', started_at: '2026-03-01T10:00:00Z', user_message_count: 1 },
      { id: 'deleted', started_at: '2026-03-01T10:00:00Z', deleted_at: '2026-04-01T00:00:00Z' },
      { id: 'last-year', started_at: '2025-12-31T23:59:59Z' },
      { id: 'next-year', started_at: '2027-01-01T00:00:00Z' },
      { id: 'codex-keep', agent: 'codex', started_at: '2026-12-31T23:00:00Z' },
    ]);
    const rows = await readAgentsviewDb(home, 2026);
    expect(rows!.filter((r) => r.top_level === 1).map((r) => r.id).sort()).toEqual(['codex-keep', 'keep', 'one-shot']);
  });

  it('also returns subagent and automated sessions, marked as not top-level; never deleted ones', async () => {
    const home = homeWithDb([
      { id: 'keep', started_at: '2026-03-01T10:00:00Z' },
      { id: 'child', started_at: '2026-03-01T10:00:00Z', parent_session_id: 'keep' },
      { id: 'automated', started_at: '2026-03-01T10:00:00Z', is_automated: 1 },
      { id: 'one-shot', started_at: '2026-03-01T10:00:00Z', user_message_count: 1 },
      { id: 'deleted-child', started_at: '2026-03-01T10:00:00Z', parent_session_id: 'keep', deleted_at: '2026-04-01T00:00:00Z' },
      { id: 'old-child', started_at: '2025-03-01T10:00:00Z', parent_session_id: 'x' },
    ]);
    const rows = (await readAgentsviewDb(home, 2026))!;
    expect(rows.map((r) => [r.id, r.top_level]).sort()).toEqual([['automated', 0], ['child', 0], ['keep', 1], ['one-shot', 1]]);
    expect(rows.find((r) => r.id === 'keep')).toMatchObject({ user_message_count: 3, first_message: 'plan the EX-7 work', git_branch: 'ada/EX-7-settings' });
  });

  it('marks sessions agentsview calls subagents as not top-level, and still reads archives without that column', async () => {
    const home = homeWithDb(
      [
        { id: 'keep', started_at: '2026-03-01T10:00:00Z', relationship_type: null },
        { id: 'sub', started_at: '2026-03-01T10:00:00Z', relationship_type: 'subagent' },
      ],
      [...REQUIRED_COLUMNS, 'relationship_type'],
    );
    expect((await readAgentsviewDb(home, 2026))!.map((r) => [r.id, r.top_level]).sort()).toEqual([['keep', 1], ['sub', 0]]);
    const old = homeWithDb([{ id: 'keep', started_at: '2026-03-01T10:00:00Z' }]);
    expect((await readAgentsviewDb(old, 2026))!.map((r) => [r.id, r.top_level])).toEqual([['keep', 1]]);
  });

  it('a session the archive labels a subagent was started by an agent', async () => {
    const home = homeWithDb([{ id: 'sub', started_at: '2026-03-01T10:00:00Z', relationship_type: 'subagent' }], [...REQUIRED_COLUMNS, 'relationship_type']);
    const out = (await agentsviewConnector(async () => null).collect(ctx(home))) as { launch?: string }[];
    expect(out.map((s) => s.launch)).toEqual(['agent']);
  });

  it('is null when the archive does not exist', async () => {
    expect(await readAgentsviewDb(mkdtempSync(join(tmpdir(), 'mergetape-av-')), 2026)).toBeNull();
  });

  it('is null when a column it depends on is missing (agentsview changed its storage)', async () => {
    const home = homeWithDb([{ id: 'x', started_at: '2026-03-01T10:00:00Z' }], REQUIRED_COLUMNS.filter((c) => c !== 'is_automated'));
    expect(await readAgentsviewDb(home, 2026)).toBeNull();
  });
});

describe('agentsviewConnector with the archive', () => {
  it('reads the archive and never runs the export command', async () => {
    const home = homeWithDb([{ id: 'keep', agent: 'codex', started_at: '2026-03-01T10:00:00Z', total_output_tokens: 42 }]);
    let ran = false;
    const out = await agentsviewConnector(async () => ((ran = true), null)).collect(ctx(home));
    expect(ran).toBe(false);
    expect(out).toEqual([
      expect.objectContaining({
        source: 'agentsview', agent: 'Codex', sessionId: 'keep', outputTokens: 42, model: null,
        topLevel: true, prompts: 3, firstMessage: 'plan the EX-7 work', gitBranch: 'ada/EX-7-settings',
      }),
    ]);
  });

  it('falls back to the export command when the archive has an unexpected shape', async () => {
    const home = homeWithDb([], REQUIRED_COLUMNS.filter((c) => c !== 'deleted_at'));
    const row = { id: 'from-export', agent: 'claude', started_at: '2026-05-01T09:00:00Z' };
    let ran = false;
    const out = await agentsviewConnector(async () => ((ran = true), JSON.stringify(row))).collect(ctx(home));
    expect(ran).toBe(true);
    expect(out.map((s) => (s as { sessionId: string }).sessionId)).toEqual(['from-export']);
  });
});

describe('readModelUses', () => {
  const homeWithMessages = (rows: [string | null, string][], columns = 'model TEXT, timestamp TEXT') => {
    const home = mkdtempSync(join(tmpdir(), 'mergetape-av-models-'));
    mkdirSync(join(home, '.agentsview'));
    const db = new DatabaseSync(join(home, '.agentsview', 'sessions.db'));
    db.exec(`CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, ${columns})`);
    if (columns.includes('model')) {
      const insert = db.prepare('INSERT INTO messages (session_id, model, timestamp) VALUES (?, ?, ?)');
      for (const [model, ts] of rows) insert.run('s', model, ts);
    }
    db.close();
    return home;
  };

  it("gives each model's first message of the year and its message count; skips empty models and other years", async () => {
    const home = homeWithMessages([
      ['gpt-5.5', '2026-04-24T00:06:23Z'], ['gpt-5.5', '2026-04-20T10:00:00Z'], ['gpt-5.5', '2025-12-31T23:00:00Z'],
      ['claude-opus-5-5', '2026-09-22T18:52:06Z'], [null, '2026-05-01T00:00:00Z'], ['', '2026-05-01T00:00:00Z'], ['gpt-6', '2027-01-01T00:00:00Z'],
    ]);
    const rows = await readModelUses(home, 2026);
    expect(rows!.sort((a, b) => a.model.localeCompare(b.model))).toEqual([
      { model: 'claude-opus-5-5', first: '2026-09-22T18:52:06Z', uses: 1 },
      { model: 'gpt-5.5', first: '2026-04-20T10:00:00Z', uses: 2 },
    ]);
  });

  it("gives each session's models, for the export file", async () => {
    const home = homeWithMessages([['gpt-5.5', '2026-04-24T00:06:23Z'], ['gpt-5.5', '2026-04-20T10:00:00Z'], [null, '2026-04-20T10:00:00Z']]);
    const map = await readSessionModelUses(home, ['s', 'other']);
    expect([...map!]).toEqual([['s', [{ model: 'gpt-5.5', first: '2026-04-20T10:00:00Z', uses: 2 }]]]);
    expect(await readSessionModelUses('/nonexistent-home', ['s'])).toBeNull();
  });

  it('is null without an archive, or when the messages table lacks a model column', async () => {
    expect(await readModelUses('/nonexistent-home', 2026)).toBeNull();
    expect(await readModelUses(homeWithMessages([], 'timestamp TEXT'), 2026)).toBeNull();
  });
});

describe('readAgentsviewDb: one-prompt scripted runs', () => {
  it('a one-prompt session agentsview records as started programmatically (sdk-cli) is not top-level and is automatic; archives without the column still read', async () => {
    const cols = [...REQUIRED_COLUMNS, 'entrypoint'];
    const home = homeWithDb(
      [
        { id: 'script', started_at: '2026-03-01T10:00:00Z', user_message_count: 1, entrypoint: 'sdk-cli' },
        { id: 'sdk-chat', started_at: '2026-03-01T10:00:00Z', user_message_count: 5, entrypoint: 'sdk-cli' },
        { id: 'terminal', started_at: '2026-03-01T10:00:00Z', user_message_count: 1, entrypoint: 'cli' },
      ],
      cols,
    );
    expect((await readAgentsviewDb(home, 2026))!.map((r) => [r.id, r.top_level]).sort()).toEqual([['script', 0], ['sdk-chat', 1], ['terminal', 1]]);
    const out = (await agentsviewConnector(async () => null).collect(ctx(home))) as { sessionId: string; launch?: string }[];
    expect(Object.fromEntries(out.map((s) => [s.sessionId, s.launch]))).toEqual({ script: 'auto', 'sdk-chat': 'you', terminal: 'you' });
    const old = homeWithDb([{ id: 'one', started_at: '2026-03-01T10:00:00Z', user_message_count: 1 }]);
    expect((await readAgentsviewDb(old, 2026))!.map((r) => [r.id, r.top_level])).toEqual([['one', 1]]);
  });
});
