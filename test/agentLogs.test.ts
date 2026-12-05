import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as zlib from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { agentsviewConnector, runAgentsview } from '../src/connectors/agentsview.js';
import { claudeCodeConnector, makeClaudeCodeConnector } from '../src/connectors/claudeCode.js';
import { codexConnector, makeCodexConnector } from '../src/connectors/codex.js';
import { readJsonl } from '../src/connectors/jsonl.js';
import { dedupeSessions, notInArchive } from '../src/connectors/dedupe.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import type { AgentSessionEvent } from '../src/events.js';

const HOME = fileURLToPath(new URL('./fixtures/home', import.meta.url));
const AGENTSVIEW = readFileSync(fileURLToPath(new URL('./fixtures/agentsview.ndjson', import.meta.url)), 'utf8');

function ctx(home: string, caveats: string[], year = 2026): ConnectorContext {
  return {
    year,
    repos: [],
    identity: { names: [], emails: [], githubLogins: [] },
    home,
    env: {},
    caveat: (m) => caveats.push(m),
  };
}

const sessions = async (p: Promise<unknown[]>) => (await p) as AgentSessionEvent[];

describe('claudeCodeConnector', () => {
  it('builds one session from its first prompt to its last reply, sums tokens and counts skipped lines', async () => {
    const caveats: string[] = [];
    const out = await sessions(claudeCodeConnector.collect(ctx(HOME, caveats)));
    expect(out).toEqual([
      {
        kind: 'agent_session',
        source: 'claude-code',
        agent: 'Claude',
        sessionId: '11111111-aaaa-4bbb-8ccc-000000000001',
        startedAt: '2026-03-02T09:59:00.000Z',
        endedAt: '2026-03-02T11:00:00.000Z',
        outputTokens: 600,
        model: 'claude-opus-5-5',
        modelUses: [
          { model: 'claude-opus-5-5', first: '2026-03-02T10:00:00.000Z', uses: 2 },
          { model: 'claude-sonnet-5-5', first: '2026-03-02T11:00:00.000Z', uses: 1 },
        ],
        project: '/work/example-app',
        prompts: 2,
        firstMessage: 'Add a settings page',
        launch: 'you',
        gitBranch: 'ada/EX-3-settings',
      },
    ]);
    expect(caveats).toEqual(['Claude Code logs: skipped 1 unreadable line (a session may still be running)']);
  });

  it('returns nothing, silently, when there is no log folder', async () => {
    const caveats: string[] = [];
    expect(await claudeCodeConnector.collect(ctx('/nonexistent-home', caveats))).toEqual([]);
    expect(caveats).toEqual([]);
  });

  it('warns when logs only start partway into the year (30-day retention)', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mergetape-home-'));
    const dir = join(home, '.claude', 'projects', 'p');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, 's.jsonl'),
      JSON.stringify({ type: 'assistant', timestamp: '2026-11-02T10:00:00.000Z', sessionId: 's', message: { usage: { output_tokens: 1 } } }) + '\n',
    );
    const caveats: string[] = [];
    const out = await claudeCodeConnector.collect(ctx(home, caveats));
    expect(out).toHaveLength(1);
    expect(caveats.join(' ')).toMatch(/only from 2026-11-02/);
  });
});

describe('Claude Code sessions in detail', () => {
  const home = (files: Record<string, object[]>) => {
    const h = mkdtempSync(join(tmpdir(), 'mergetape-cc-'));
    const dir = join(h, '.claude', 'projects', 'p');
    mkdirSync(dir, { recursive: true });
    for (const [name, rows] of Object.entries(files)) writeFileSync(join(dir, name), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    return h;
  };
  const prompt = (ts: string, content: string, extra: object = {}) => ({ type: 'user', timestamp: ts, sessionId: 's', message: { role: 'user', content }, ...extra });
  const reply = (ts: string, extra: object = {}, msg: object = {}) => ({
    type: 'assistant', timestamp: ts, sessionId: 's', message: { model: 'claude-opus-5-5', usage: { output_tokens: 10 }, ...msg }, ...extra,
  });

  it('starts at your first prompt, and counts a reply logged over several rows once', async () => {
    const h = home({
      's.jsonl': [
        prompt('2026-03-02T10:00:00.000Z', 'Add a settings page'),
        reply('2026-03-02T10:01:00.000Z', {}, { id: 'msg-1', usage: { output_tokens: 5 } }),
        reply('2026-03-02T10:01:30.000Z', {}, { id: 'msg-1', usage: { output_tokens: 12 } }),
        reply('2026-03-02T10:02:00.000Z', {}, { id: 'msg-2', usage: { output_tokens: 3 } }),
        reply('2026-03-02T10:03:00.000Z', {}, { usage: { output_tokens: 1 } }),
      ],
    });
    const [s] = await sessions(claudeCodeConnector.collect(ctx(h, [])));
    expect(s).toMatchObject({ startedAt: '2026-03-02T10:00:00.000Z', endedAt: '2026-03-02T10:03:00.000Z', outputTokens: 16 });
    expect(s!.modelUses).toEqual([{ model: 'claude-opus-5-5', first: '2026-03-02T10:01:00.000Z', uses: 3 }]);
  });

  it("counts no prompts or model uses from the next year in a session that runs past New Year's Eve", async () => {
    const h = home({
      's.jsonl': [
        prompt('2026-12-31T23:00:00.000Z', 'Wrap up the release'),
        reply('2026-12-31T23:01:00.000Z'),
        prompt('2027-01-01T00:30:00.000Z', 'Keep going'),
        reply('2027-01-01T00:31:00.000Z', {}, { model: 'claude-sonnet-5-5' }),
      ],
    });
    const [s] = await sessions(claudeCodeConnector.collect(ctx(h, [])));
    expect(s).toMatchObject({ prompts: 1, model: 'claude-opus-5-5', modelUses: [{ model: 'claude-opus-5-5', first: '2026-12-31T23:01:00.000Z', uses: 1 }] });
  });

  it("reads a subagent's sidechain as its own session, not as part of yours", async () => {
    const h = home({
      's.jsonl': [prompt('2026-03-02T10:00:00.000Z', 'Add a settings page'), reply('2026-03-02T10:01:00.000Z'), reply('2026-03-02T10:30:00.000Z')],
      'agent-a1.jsonl': [
        prompt('2026-03-02T10:05:00.000Z', 'Find the settings code', { isSidechain: true, agentId: 'a1' }),
        reply('2026-03-02T10:06:00.000Z', { isSidechain: true, agentId: 'a1' }),
        reply('2026-03-02T11:40:00.000Z', { isSidechain: true, agentId: 'a1' }),
      ],
    });
    const out = await sessions(claudeCodeConnector.collect(ctx(h, [])));
    const own = out.find((x) => x.sessionId === 's')!;
    expect(own).toMatchObject({ endedAt: '2026-03-02T10:30:00.000Z', outputTokens: 20, prompts: 1 });
    expect(own.topLevel).not.toBe(false);
    const sub = out.find((x) => x.sessionId !== 's')!;
    expect(sub).toMatchObject({ topLevel: false, endedAt: '2026-03-02T11:40:00.000Z', outputTokens: 20 });
  });
});

describe('codexConnector', () => {
  it('reads session meta, the last token count and the last timestamp', async () => {
    const caveats: string[] = [];
    const out = await sessions(codexConnector.collect(ctx(HOME, caveats)));
    expect(out).toEqual([
      {
        kind: 'agent_session',
        source: 'codex',
        agent: 'Codex',
        sessionId: '22222222-aaaa-4bbb-8ccc-000000000001',
        startedAt: '2026-03-02T08:00:00.000Z',
        endedAt: '2026-03-02T08:25:00.000Z',
        outputTokens: 75,
        model: 'gpt-5-codex',
        modelUses: [{ model: 'gpt-5-codex', first: '2026-03-02T08:00:01.000Z', uses: 1 }],
        project: '/work/example-app',
        prompts: 1,
        firstMessage: 'fix the EX-4 export bug',
        launch: 'you',
        gitBranch: 'ada/EX-4-export',
      },
    ]);
    expect(caveats).toEqual([]);
  });
});

describe('agentsviewConnector', () => {
  it('maps rows to sessions, keeps unknown agents, picks the largest model', async () => {
    const caveats: string[] = [];
    const calls: string[][] = [];
    const run = async (args: string[]) => {
      calls.push(args);
      return AGENTSVIEW;
    };
    const out = await sessions(agentsviewConnector(run).collect(ctx(HOME, caveats)));
    expect(calls[0]).toEqual([
      'export', 'sessions', '--date-from', '2026-01-01', '--date-to', '2026-12-31', '--all',
      '--include-children', '--include-automated', '--include-one-shot', '--format', 'ndjson',
    ]);
    expect(out.map((s) => [s.agent, s.model, s.outputTokens])).toEqual([
      ['Claude', 'claude-opus-5-5', 600],
      ['Codex', 'gpt-5-codex', 80],
      ['Antigravity', 'gemini-3-pro', 1000],
      ['Newtool', null, null],
    ]);
    expect(out.every((s) => s.source === 'agentsview')).toBe(true);
    expect(caveats).toEqual([
      'agentsview: skipped 1 unreadable line',
      'agentsview export has no first prompts or branches: band roles and the magnum opus session count are left out',
    ]);
  });

  it('marks subagent and automated sessions as not top-level, as the database path does; one-prompt sessions are yours', async () => {
    const at = { started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z', user_message_count: 3 };
    const rows = [
      { id: 'top', agent: 'claude', ...at },
      { id: 'child', agent: 'claude', ...at, parent_session_id: 'top' },
      { id: 'bot', agent: 'claude', ...at, is_automated: true },
      { id: 'bot1', agent: 'claude', ...at, is_automated: 1 },
      { id: 'oneshot', agent: 'claude', ...at, user_message_count: 1 },
      { id: 'nocount', agent: 'claude', ...at, user_message_count: null },
      { id: 'plain', agent: 'codex', ...at, ended_at: null, parent_session_id: null, is_automated: false },
      { id: 'sub', agent: 'codex', ...at, relationship_type: 'subagent' },
    ];
    const text = rows.map((r) => JSON.stringify(r)).join('\n');
    const out = await sessions(agentsviewConnector(async () => text).collect(ctx(HOME, [])));
    expect(out.map((s) => [s.sessionId, s.topLevel])).toEqual([
      ['top', true], ['child', false], ['bot', false], ['bot1', false], ['oneshot', true], ['nocount', true], ['plain', true], ['sub', false],
    ]);
  });

  it('keeps first prompts and branches when export rows carry them; leaves them unknown otherwise', async () => {
    const at = { agent: 'claude', started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z', user_message_count: 3 };
    const withFields = JSON.stringify({ id: 'a', ...at, first_message: 'fix EX-1', git_branch: 'ada/ex-1' });
    const caveats: string[] = [];
    const [a] = await sessions(agentsviewConnector(async () => withFields).collect(ctx(HOME, caveats)));
    expect([a!.firstMessage, a!.gitBranch]).toEqual(['fix EX-1', 'ada/ex-1']);
    expect(caveats).toEqual([]);
    const [b] = await sessions(agentsviewConnector(async () => JSON.stringify({ id: 'b', ...at })).collect(ctx(HOME, caveats)));
    expect(b).not.toHaveProperty('firstMessage');
    expect(b).not.toHaveProperty('gitBranch');
  });

  it('never reads a cost field as a model, nor weighs models by it', async () => {
    const at = { agent: 'codex', started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z' };
    const rows = [
      { id: 'a', ...at, model_usage: { 'gpt-5-codex': { output_tokens: 80 }, cost: 120.5 } },
      { id: 'b', ...at, model_usage: { 'gpt-5-codex': { input_tokens: 10, cost: 500 }, 'gpt-6.1-sol': { input_tokens: 100, cost: 1 } } },
      { id: 'c', ...at, model_usage: [{ model: 'gpt-5-codex', input_tokens: 10, cost: 500 }, { model: 'gpt-6.1-sol', input_tokens: 100, cost: 1 }] },
    ];
    const out = await sessions(agentsviewConnector(async () => rows.map((r) => JSON.stringify(r)).join('\n')).collect(ctx(HOME, [])));
    expect(out.map((s) => s.model)).toEqual(['gpt-5-codex', 'gpt-6.1-sol', 'gpt-6.1-sol']);
  });

  it('returns nothing and no caveat when agentsview is not installed', async () => {
    const caveats: string[] = [];
    expect(await agentsviewConnector(async () => null).collect(ctx(HOME, caveats))).toEqual([]);
    expect(caveats).toEqual([]);
  });
});

describe('dedupeSessions', () => {
  const base: AgentSessionEvent = {
    kind: 'agent_session', source: 'claude-code', agent: 'Claude', sessionId: 'x',
    startedAt: '2026-01-01T00:00:00Z', endedAt: null, outputTokens: 1, model: null, project: null,
  };
  it('keeps the agentsview copy of a session seen twice', () => {
    const out = dedupeSessions([base, { ...base, source: 'agentsview', outputTokens: 2 }, { ...base, sessionId: 'y' }]);
    expect(out).toHaveLength(2);
    expect(out.find((s) => s.sessionId === 'x')!.source).toBe('agentsview');
  });
  it('matches agentsview ids with an "<agent>:" prefix to the bare ids the connectors read', async () => {
    const codex = await sessions(codexConnector.collect(ctx(HOME, [])));
    const av = await sessions(agentsviewConnector(async () => AGENTSVIEW).collect(ctx(HOME, [])));
    expect(av.some((s) => s.sessionId === `codex:${codex[0]!.sessionId}`)).toBe(true);
    const out = dedupeSessions([...codex, ...av]);
    expect(out.filter((s) => s.agent === 'Codex')).toHaveLength(1);
    expect(out.find((s) => s.agent === 'Codex')!.source).toBe('agentsview');
  });

  it('keeps sessions of different agents that share an id', () => {
    const out = dedupeSessions([base, { ...base, agent: 'Codex', source: 'codex' }]);
    expect(out.map((s) => s.agent).sort()).toEqual(['Claude', 'Codex']);
  });

  it('keeps the most complete copy: the latest end, then the most prompts, whatever the file order', () => {
    const early = { ...base, source: 'agentsview' as const, sessionId: 'claude:x', endedAt: '2026-01-01T01:00:00Z', prompts: 5 };
    const later = { ...base, endedAt: '2026-01-01T03:00:00Z', prompts: 4 };
    const [kept] = dedupeSessions([early, later]);
    expect(kept).toMatchObject({ endedAt: '2026-01-01T03:00:00Z', prompts: 4 });
    // agentsview's id is kept, so its commit lookups still find the session.
    expect(kept!.sessionId).toBe('claude:x');
    const fewer = { ...base, endedAt: '2026-01-01T03:00:00Z', prompts: 2 };
    expect(dedupeSessions([fewer, later])[0]!.prompts).toBe(4);
    expect(dedupeSessions([{ ...base, endedAt: null }, later])[0]!.endedAt).toBe('2026-01-01T03:00:00Z');
  });

  it("keeps a session out of your own when either copy says it is not, and does not count its models twice", () => {
    const av = { ...base, source: 'agentsview' as const, endedAt: '2026-01-01T01:00:00Z', topLevel: false, prompts: 1 };
    const local = { ...base, endedAt: '2026-01-01T01:00:01Z', prompts: 1, modelUses: [{ model: 'claude-opus-5-5', first: '2026-01-01T00:00:00Z', uses: 3 }] };
    const [a] = dedupeSessions([av, local]);
    expect(a).toMatchObject({ endedAt: '2026-01-01T01:00:01Z', topLevel: false });
    // agentsview's message scan already counts the archive's sessions' models.
    expect(a!.modelUses).toBeUndefined();
    const delegated = { ...base, source: 'codex' as const, agent: 'Codex', endedAt: '2026-01-01T01:00:00Z', topLevel: false, prompts: 0 };
    const [b] = dedupeSessions([delegated, { ...delegated, source: 'agentsview' as const, topLevel: true, prompts: 1 }]);
    expect(b).toMatchObject({ source: 'agentsview', topLevel: false });
  });

  it('keeps the first copy when agentsview did not see it', () => {
    const out = dedupeSessions([base, { ...base, source: 'codex', outputTokens: 9 }]);
    expect(out).toEqual([base]);
  });
});

describe('notInArchive', () => {
  const at = (sessionId: string, startedAt: string): AgentSessionEvent => ({
    kind: 'agent_session', source: 'claude-code', agent: 'Claude', sessionId, startedAt, endedAt: null, outputTokens: null, model: null, project: null,
  });
  it('matches each archive session once, and not by time when it already matched by id', () => {
    const archive = [{ ...at('a', '2026-03-01T10:00:00Z'), source: 'agentsview' as const }];
    const r = notInArchive([at('a', '2026-03-01T10:00:00Z'), at('b', '2026-03-01T10:00:10Z'), at('c', '2026-03-01T10:00:20Z')], archive);
    expect(r.keep.map((s) => s.sessionId)).toEqual(['a', 'b', 'c']);
    const other = [{ ...at('x', '2026-03-01T10:00:00Z'), source: 'agentsview' as const }];
    const t = notInArchive([at('b', '2026-03-01T10:00:10Z'), at('c', '2026-03-01T10:00:20Z')], other);
    expect([t.keep.map((s) => s.sessionId), t.held]).toEqual([['c'], 1]);
  });
});

describe('unreadable log files', () => {
  const failOn = (part: string): typeof readJsonl => async (path, onRow, wanted) => {
    if (path.includes(part)) throw new Error(`EACCES: permission denied, open '${path}'`);
    return readJsonl(path, onRow, wanted);
  };

  it('Claude Code: counts files it could not read, keeps the rest, and names no path', async () => {
    const caveats: string[] = [];
    const out = await sessions(makeClaudeCodeConnector(failOn('s0.jsonl')).collect(ctx(HOME, caveats)));
    expect(out).toHaveLength(1);
    expect(caveats).toContain('Claude Code logs: 1 file could not be read');
    expect(caveats.join(' ')).not.toMatch(/\/|s0\.jsonl|EACCES/);
  });

  it('Codex: counts files it could not read, keeps the rest, and names no path', async () => {
    const caveats: string[] = [];
    const out = await sessions(makeCodexConnector(failOn('rollout-2026')).collect(ctx(HOME, caveats)));
    expect(out).toEqual([]);
    expect(caveats).toEqual(['Codex logs: 1 file could not be read']);
  });
});

describe('log files last changed before the year', () => {
  const oldHome = () => {
    const home = mkdtempSync(join(tmpdir(), 'mergetape-home-'));
    cpSync(HOME, home, { recursive: true });
    const old = new Date('2025-06-01T00:00:00Z');
    utimesSync(join(home, '.claude/projects/-work-example-app/s0.jsonl'), old, old);
    utimesSync(join(home, '.codex/sessions/2025/06/01/rollout-2025-06-01T08-00-00-y.jsonl'), old, old);
    return home;
  };
  const spy = (seen: string[]): typeof readJsonl => async (path, onRow, wanted) => {
    seen.push(path);
    return readJsonl(path, onRow, wanted);
  };

  it('Claude Code: are not opened, and do not trigger the retention warning', async () => {
    const seen: string[] = [];
    const caveats: string[] = [];
    const out = await sessions(makeClaudeCodeConnector(spy(seen)).collect(ctx(oldHome(), caveats)));
    expect(out).toHaveLength(1);
    expect(seen.some((p) => p.endsWith('s0.jsonl'))).toBe(false);
    expect(seen.some((p) => p.endsWith('s1.jsonl'))).toBe(true);
    expect(caveats.join(' ')).not.toMatch(/only from/);
  });

  it('Codex: are not opened', async () => {
    const seen: string[] = [];
    const out = await sessions(makeCodexConnector(spy(seen)).collect(ctx(oldHome(), [])));
    expect(out).toHaveLength(1);
    expect(seen.some((p) => p.includes('rollout-2025'))).toBe(false);
  });
});

describe('runAgentsview', () => {
  const withFakeAgentsview = async (script: string | null, fn: () => Promise<void>) => {
    const bin = mkdtempSync(join(tmpdir(), 'mergetape-bin-'));
    if (script !== null) {
      writeFileSync(join(bin, 'agentsview'), `#!/bin/sh\n${script}\n`);
      chmodSync(join(bin, 'agentsview'), 0o755);
    }
    const path = process.env.PATH;
    process.env.PATH = script === null ? bin : `${bin}:${path}`;
    try {
      await fn();
    } finally {
      process.env.PATH = path;
    }
  };
  const row = JSON.stringify({ id: 'a', agent: 'claude', started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z' });

  it('streams sessions from the binary', async () => {
    await withFakeAgentsview(`echo '${row}'; echo '${row.replace('"a"', '"b"')}'`, async () => {
      const out = await sessions(agentsviewConnector().collect(ctx(HOME, [])));
      expect(out.map((s) => s.sessionId)).toEqual(['a', 'b']);
    });
  });

  it('is null when agentsview is not installed', async () => {
    await withFakeAgentsview(null, async () => {
      expect(await runAgentsview(['export'])).toBeNull();
    });
  });

  it('throws after the output when agentsview exits with an error', async () => {
    await withFakeAgentsview(`echo '${row}'; exit 3`, async () => {
      await expect(agentsviewConnector().collect(ctx(HOME, []))).rejects.toThrow(/exited with code 3/);
    });
  });
});

describe('Codex logs copied from another machine', () => {
  const rollout = (id: string, cmd: string) =>
    [
      { timestamp: '2026-05-02T10:00:00Z', type: 'session_meta', payload: { id, timestamp: '2026-05-02T10:00:00Z', cwd: '/Users/ada/code/app' } },
      { timestamp: '2026-05-02T10:01:00Z', type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd }) } },
      { timestamp: '2026-05-02T10:02:00Z', type: 'event_msg', payload: { type: 'user_message', message: 'hi' } },
    ].map((r) => JSON.stringify(r)).join('\n') + '\n';

  it('reads plain and zstd-compressed rollouts anywhere under the folder, with their commit commands', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-logs-'));
    mkdirSync(join(dir, 'archived'), { recursive: true });
    writeFileSync(join(dir, 'rollout-2026-05-02-a.jsonl'), rollout('a', "git commit -m 'fix: Handle the empty list'"));
    const zstd = (zlib as { zstdCompressSync?: (b: Buffer) => Buffer }).zstdCompressSync!;
    writeFileSync(join(dir, 'archived', 'rollout-2026-05-02-b.jsonl.zst'), zstd(Buffer.from(rollout('b', 'git status'))));
    writeFileSync(join(dir, 'archived', '.rollout-2026-05-02-c.jsonl.zst.tmp'), 'partial copy');

    const caveats: string[] = [];
    const out = await sessions(makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent', caveats)));
    expect(out.map((s) => s.sessionId).sort()).toEqual(['a', 'b']);
    expect(out.find((s) => s.sessionId === 'a')).toMatchObject({ agent: 'Codex', commitSubjects: ['fix handle the empty list'] });
    expect(out.find((s) => s.sessionId === 'b')!.commitSubjects).toBeUndefined();
    expect(caveats).toEqual([]);
  });
});

describe('sessions file', () => {
  it('reads one session per line, keeps the year asked for, and counts lines it cannot use', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-sessions-file-'));
    const file = join(dir, 'cloud.jsonl');
    writeFileSync(
      file,
      [
        { agent: 'Claude', id: 'c1', startedAt: '2026-11-03T14:00:00Z', endedAt: '2026-11-03T16:30:00Z', project: 'app' },
        { agent: 'Codex', id: 'x1', startedAt: '2026-11-04T09:00:00Z' },
        { agent: 'Claude', id: 'old', startedAt: '2025-12-30T09:00:00Z' },
        { agent: 'Claude', startedAt: '2026-11-05T09:00:00Z' },
        { agent: 'Claude', id: 'bad', startedAt: 'yesterday' },
      ].map((r) => JSON.stringify(r)).join('\n') + '\nnot json\n',
    );
    const caveats: string[] = [];
    const { makeSessionsFileConnector } = await import('../src/connectors/sessionsFile.js');
    const out = await sessions(makeSessionsFileConnector([file]).collect(ctx('/nonexistent', caveats)));
    expect(out).toEqual([
      expect.objectContaining({ source: 'file', agent: 'Claude', sessionId: 'c1', endedAt: '2026-11-03T16:30:00Z', project: 'app', topLevel: true }),
      expect.objectContaining({ agent: 'Codex', sessionId: 'x1', endedAt: null, project: null }),
    ]);
    expect(caveats).toEqual(['Sessions file: skipped 3 lines without an agent, id and valid start time']);
  });
});

describe('antigravityConnector', () => {
  it("reads conversations from Antigravity's index, starting each when its brain folder was made", async () => {
    const { DatabaseSync } = (await import('node:sqlite' as string)) as { DatabaseSync: new (p: string) => { exec(s: string): void; close(): void } };
    const home = mkdtempSync(join(tmpdir(), 'mt-antigravity-'));
    const dir = join(home, '.t3', 'userdata', 'providers', 'antigravity', 'abc', 'antigravity-acp');
    mkdirSync(join(dir, 'brain', 'top'), { recursive: true });
    const db = new DatabaseSync(join(dir, 'conversation_summaries.db'));
    db.exec(`CREATE TABLE conversation_summaries (conversation_id TEXT, step_count INT, last_modified_time TEXT, workspace_uris TEXT, parent_conversation_id TEXT);
      INSERT INTO conversation_summaries VALUES
        ('top', 40, '2026-12-03 05:00:00.123456789+00:00', '["file:///home/me/worktrees/app"]', ''),
        ('child', 12, '2026-12-03 04:30:00+00:00', '[]', 'top'),
        ('setup', 0, '0001-01-01 00:00:00+00:00', '[]', ''),
        ('never', 5, '0001-01-01 00:00:00+00:00', '[]', '');`);
    db.close();
    const { antigravityConnector } = await import('../src/connectors/antigravity.js');
    const out = await sessions(antigravityConnector.collect(ctx(home, [])));
    expect(out.map((s) => s.sessionId).sort()).toEqual(['child', 'top']);
    const top = out.find((s) => s.sessionId === 'top')!;
    expect(top).toMatchObject({ agent: 'Antigravity', source: 'antigravity', endedAt: '2026-12-03T05:00:00.123Z', project: '/home/me/worktrees/app', topLevel: true });
    expect(out.find((s) => s.sessionId === 'child')).toMatchObject({ topLevel: false, startedAt: '2026-12-03T04:30:00.000Z' });
    // An index without title and preview columns can't say what any conversation was about.
    expect(out.every((s) => !('firstMessage' in s))).toBe(true);
    // Without a first prompt nothing says who started a conversation.
    expect(out.every((s) => s.launch === undefined)).toBe(true);
  });

  it("uses each conversation's title and preview as its first prompt, so band roles can classify it", async () => {
    const { DatabaseSync } = (await import('node:sqlite' as string)) as { DatabaseSync: new (p: string) => { exec(s: string): void; close(): void } };
    const home = mkdtempSync(join(tmpdir(), 'mt-antigravity-titles-'));
    const dir = join(home, '.gemini', 'antigravity-cli');
    mkdirSync(join(dir, 'brain'), { recursive: true });
    const db = new DatabaseSync(join(dir, 'conversation_summaries.db'));
    db.exec(`CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT, preview TEXT, step_count INT, last_modified_time TEXT, workspace_uris TEXT, parent_conversation_id TEXT);
      INSERT INTO conversation_summaries VALUES
        ('a', 'Fix login crash', 'the app crashes after sign-in', 9, '2026-11-03 05:00:00+00:00', '[]', ''),
        ('b', '', 'Plan the settings redesign', 9, '2026-11-04 05:00:00+00:00', '[]', ''),
        ('c', 'Review PR 12', NULL, 9, '2026-11-05 05:00:00+00:00', '[]', ''),
        ('d', '', '  ', 9, '2026-11-06 05:00:00+00:00', '[]', '');`);
    db.close();
    const { antigravityConnector } = await import('../src/connectors/antigravity.js');
    const { sessionRoles } = await import('../src/deckStats.js');
    const by = Object.fromEntries((await sessions(antigravityConnector.collect(ctx(home, [])))).map((s) => [s.sessionId, s]));
    expect(by.a!.firstMessage).toBe('Fix login crash the app crashes after sign-in');
    expect(sessionRoles(by.a!)).toEqual(['fix']);
    expect(sessionRoles(by.b!)).toEqual(['plan']);
    expect(sessionRoles(by.c!)).toEqual(['review']);
    expect('firstMessage' in by.d!).toBe(false);
    expect(sessionRoles(by.d!)).toBeNull();
    expect([by.a!.launch, by.d!.launch]).toEqual(['you', undefined]);
  });
});

describe('geminiConnector', () => {
  it('reads Gemini CLI sessions, subagents and legacy files, with prompts, tokens and commit commands', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mt-gemini-'));
    const chats = join(home, '.gemini', 'tmp', 'app', 'chats');
    mkdirSync(join(chats, 's1'), { recursive: true });
    const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
    writeFileSync(
      join(chats, 'session-2026-06-01T09-00-s1abcdef.jsonl'),
      lines([
        { sessionId: 's1', projectHash: 'h', startTime: '2026-06-01T09:00:00Z', kind: 'main', directories: ['/home/me/app'] },
        { id: 'u1', timestamp: '2026-06-01T09:00:05Z', type: 'user', content: [{ text: 'fix the export' }] },
        { id: 'g1', timestamp: '2026-06-01T09:02:00Z', type: 'gemini', content: '', model: 'gemini-3-pro', tokens: { input: 10, output: 40, cached: 0, total: 50 },
          toolCalls: [{ id: 't1', name: 'run_shell_command', args: { command: "git commit -m 'fix: Export every row'" }, status: 'success', timestamp: '2026-06-01T09:02:00Z' }] },
        { id: 'g1', timestamp: '2026-06-01T09:02:00Z', type: 'gemini', content: '', model: 'gemini-3-pro', tokens: { input: 10, output: 40, cached: 0, total: 50 } },
        { id: 'u2', timestamp: '2026-06-01T09:10:00Z', type: 'user', content: 'thanks' },
        { $set: { lastUpdated: '2026-06-01T09:30:00Z' } },
      ]),
    );
    writeFileSync(join(chats, 's1', 'sub1.jsonl'), lines([{ sessionId: 'sub1', startTime: '2026-06-01T09:05:00Z', kind: 'subagent' }]));
    writeFileSync(join(chats, 'session-2026-02-01T08-00-old.json'), JSON.stringify({
      sessionId: 'old', startTime: '2026-02-01T08:00:00Z', lastUpdated: '2026-02-01T08:20:00Z', messages: [{ id: 'u', timestamp: '2026-02-01T08:00:01Z', type: 'user', content: 'hi' }],
    }));
    writeFileSync(join(chats, 'session-2025-12-01T08-00-prev.jsonl'), lines([{ sessionId: 'prev', startTime: '2025-12-01T08:00:00Z' }]));

    const { geminiConnector } = await import('../src/connectors/gemini.js');
    const out = await sessions(geminiConnector.collect(ctx(home, [])));
    expect(out.map((s) => s.sessionId)).toEqual(['old', 's1', 'sub1']);
    expect(out[1]).toMatchObject({
      agent: 'Gemini', source: 'gemini', startedAt: '2026-06-01T09:00:00Z', endedAt: '2026-06-01T09:30:00Z', model: 'gemini-3-pro',
      outputTokens: 40, prompts: 2, firstMessage: 'fix the export', project: '/home/me/app', topLevel: true, commitSubjects: ['fix export every row'],
    });
    // The rewritten message g1 counts once.
    expect(out[1]!.modelUses).toEqual([{ model: 'gemini-3-pro', first: '2026-06-01T09:02:00Z', uses: 1 }]);
    expect(out[2]).toMatchObject({ topLevel: false, project: 'app' });
    // Who started it: yours with a typed first prompt; a subagent with no typed prompt stays unknown.
    expect(out.map((s) => s.launch)).toEqual(['you', 'you', undefined]);
    expect(out[0]).toMatchObject({ endedAt: '2026-02-01T08:20:00Z', prompts: 1 });
  });
});

describe('Codex app sessions', () => {
  const row = (type: string, payload: object, ts = '2026-08-01T10:00:00Z') => JSON.stringify({ timestamp: ts, type, payload });
  const user = (text: string) => row('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text }] });
  const write = (dir: string, name: string, meta: object, ...rows: string[]) =>
    writeFileSync(join(dir, name), [row('session_meta', { id: name, timestamp: '2026-08-01T10:00:00Z', cwd: '/w', ...meta }), ...rows].join('\n') + '\n');

  it('counts only typed prompts, and keeps subagents, the guardian and automations out of your own sessions', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-app-'));
    write(dir, 'rollout-a.jsonl', { source: 'vscode' }, user('# AGENTS.md instructions for /w'), user('<skill> <name>lfg</name>'), user('make the export faster'), user('now add a test'));
    write(dir, 'rollout-b.jsonl', { source: { subagent: { thread_spawn: { parent_thread_id: 'a' } } } }, user('do part 1'));
    write(dir, 'rollout-c.jsonl', { source: { subagent: { other: 'guardian' } } });
    write(dir, 'rollout-d.jsonl', { source: 'vscode' }, user('Automation: Test coverage improver Automation ID: x'));
    const out = await sessions(makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent', [])));
    const by = Object.fromEntries(out.map((s) => [s.sessionId, s]));
    expect(by['rollout-a.jsonl']).toMatchObject({ prompts: 2, firstMessage: 'make the export faster' });
    expect(by['rollout-a.jsonl']!.topLevel).toBeUndefined();
    expect(by['rollout-b.jsonl']!.topLevel).toBe(false);
    expect(by['rollout-c.jsonl']!.topLevel).toBe(false);
    expect(by['rollout-d.jsonl']!.topLevel).toBe(false);
  });

  it('does not count app-written tag blocks as prompts; delegated and heartbeat-only sessions are not your own', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-tags-'));
    const event = (message: string) => row('event_msg', { type: 'user_message', message });
    const plugins = '<recommended_plugins>\n  <plugin name="lint" />\n</recommended_plugins>';
    write(dir, 'rollout-own.jsonl', {}, user(plugins), user('<in-app-browser-context url="https://example.com"></in-app-browser-context>\n'), user('add a dark mode'));
    write(dir, 'rollout-delegated.jsonl', {}, user('<codex_delegation>\nRefactor the parser\n</codex_delegation>'));
    write(dir, 'rollout-heartbeat.jsonl', {}, user('<heartbeat>tick</heartbeat>'), user('<heartbeat>tick</heartbeat>'));
    write(dir, 'rollout-voice.jsonl', {}, user('<realtime_delegation>Rename the button to Save</realtime_delegation>'));
    write(dir, 'rollout-events.jsonl', {}, event('<heartbeat>tick</heartbeat>'), event('ship the release notes'));
    write(dir, 'rollout-event-auto.jsonl', {}, event('Automation: Nightly cleanup Automation ID: x'));
    write(dir, 'rollout-mixed.jsonl', {}, user('<heartbeat>tick</heartbeat> and also fix the footer'));
    const out = await sessions(makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent', [])));
    const by = Object.fromEntries(out.map((s) => [s.sessionId, s]));
    expect(by['rollout-own.jsonl']).toMatchObject({ prompts: 1, firstMessage: 'add a dark mode' });
    expect(by['rollout-own.jsonl']!.topLevel).not.toBe(false);
    expect(by['rollout-delegated.jsonl']).toMatchObject({ prompts: 0, topLevel: false });
    expect(by['rollout-heartbeat.jsonl']).toMatchObject({ prompts: 0, topLevel: false });
    expect(by['rollout-voice.jsonl']).toMatchObject({ prompts: 1, firstMessage: 'Rename the button to Save' });
    expect(by['rollout-voice.jsonl']!.topLevel).not.toBe(false);
    expect(by['rollout-events.jsonl']).toMatchObject({ prompts: 1, firstMessage: 'ship the release notes' });
    expect(by['rollout-events.jsonl']!.topLevel).not.toBe(false);
    expect(by['rollout-event-auto.jsonl']!.topLevel).toBe(false);
    expect(by['rollout-mixed.jsonl']).toMatchObject({ prompts: 1 });
  });

  it("counts no prompts or model turns from the next year in a session that runs past New Year's Eve", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-nye-'));
    const at = (text: string, ts: string) => row('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text }] }, ts);
    writeFileSync(join(dir, 'rollout-nye.jsonl'), [
      row('session_meta', { id: 'nye', timestamp: '2026-12-31T23:00:00Z', cwd: '/w' }, '2026-12-31T23:00:00Z'),
      row('turn_context', { model: 'gpt-6.1-sol' }, '2026-12-31T23:01:00Z'),
      at('wrap up the release', '2026-12-31T23:01:00Z'),
      row('turn_context', { model: 'gpt-6.2-sol' }, '2027-01-01T00:30:00Z'),
      at('happy new year, keep going', '2027-01-01T00:30:00Z'),
    ].join('\n') + '\n');
    const [s] = await sessions(makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent', [])));
    expect(s).toMatchObject({ prompts: 1, model: 'gpt-6.1-sol', modelUses: [{ model: 'gpt-6.1-sol', first: '2026-12-31T23:01:00Z', uses: 1 }] });
  });

  it("keeps a subagent's own id and start when its log repeats the parent's session meta", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-meta-'));
    const parentMeta = row('session_meta', { id: 'parent-1', timestamp: '2026-08-01T09:00:00Z', cwd: '/w' }, '2026-08-01T10:00:01Z');
    write(dir, 'rollout-child.jsonl', { source: { subagent: { thread_spawn: { parent_thread_id: 'parent-1' } } } }, parentMeta, user('do part 1'));
    const [s] = await sessions(makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent', [])));
    expect(s).toMatchObject({ sessionId: 'rollout-child.jsonl', startedAt: '2026-08-01T10:00:00Z', topLevel: false });
  });

  it('lists every model the turns used, with its first turn and turn count', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-models-'));
    const turn = (model: string, ts: string) => row('turn_context', { model }, ts);
    write(dir, 'rollout-m.jsonl', {}, turn('gpt-6.1-sol', '2026-08-01T10:01:00Z'), turn('gpt-6.1-sol', '2026-08-01T10:05:00Z'), turn('gpt-6.2-sol', '2026-08-01T10:09:00Z'));
    const [s] = await sessions(makeCodexConnector(undefined, [dir]).collect(ctx('/nonexistent', [])));
    expect(s!.model).toBe('gpt-6.2-sol');
    expect(s!.modelUses).toEqual([
      { model: 'gpt-6.1-sol', first: '2026-08-01T10:01:00Z', uses: 2 },
      { model: 'gpt-6.2-sol', first: '2026-08-01T10:09:00Z', uses: 1 },
    ]);
  });
});
