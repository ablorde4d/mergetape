import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import { main } from '../src/cli.js';
import { loadSqlite, readCommitShas } from '../src/connectors/agentsviewDb.js';
import { makeClaudeCodeConnector } from '../src/connectors/claudeCode.js';
import { makeCodexConnector } from '../src/connectors/codex.js';
import { makeSessionsFileConnector } from '../src/connectors/sessionsFile.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import type { AgentSessionEvent } from '../src/events.js';
import { toExportRecord } from '../src/export.js';
import { commitShasIn, creditFromSessions, MAX_SHAS_PER_SESSION } from '../src/sessionCredit.js';
import { makeRepo } from './helpers/fixtureRepo.js';

const SHA = '1a2b3c4d5e6f708192a3b4c5d6e7f80912345678';

const ctx = (home = '/nonexistent', caveats: string[] = []): ConnectorContext => ({
  year: 2026, repos: [], identity: { names: [], emails: [], githubLogins: [] }, home, env: {}, caveat: (t) => caveats.push(t),
});

const commit = (over: Partial<AttributedCommit> = {}): AttributedCommit => ({
  kind: 'commit', repo: 'example-app', sha: SHA, subject: 'fix: Example', authorName: 'Ada Example', authorEmail: 'ada@example.com',
  authoredAt: '2026-05-01T12:00:00Z', isMerge: false, coAuthors: [], files: [],
  owner: 'you', mode: 'solo', agents: [], models: [], customModels: [], ...over,
});

const session = (id: string, agent: string, over: Partial<AgentSessionEvent> = {}): AgentSessionEvent => ({
  kind: 'agent_session', source: 'codex', agent, sessionId: id, startedAt: '2026-04-01T09:00:00Z', endedAt: '2026-04-01T10:00:00Z',
  outputTokens: null, model: null, project: 'example-app', ...over,
});

describe('commitShasIn', () => {
  it("reads git's commit line: branch, root commit, detached HEAD, any abbreviation from 7 to 40", () => {
    expect(commitShasIn('[main 1a2b3c4] fix: Example\n 1 file changed')).toEqual(['1a2b3c4']);
    expect(commitShasIn('[main (root-commit) 0ff1ce5] chore: First')).toEqual(['0ff1ce5']);
    expect(commitShasIn('[detached HEAD 1a2b3c4d5e6] wip')).toEqual(['1a2b3c4d5e6']);
    expect(commitShasIn(`Output:\n[ada/fix-thing ${SHA}] x`)).toEqual([SHA]);
  });

  it('reads it from escaped tool output, and only at the start of a line', () => {
    expect(commitShasIn('"Exit code: 0\\nOutput:\\n[main 1a2b3c4] fix: Example\\n"')).toEqual(['1a2b3c4']);
    expect(commitShasIn('{"exit_code":0,"output":"[main 1a2b3c4] fix: Example\\n 1 file changed"}')).toEqual(['1a2b3c4']);
    expect(commitShasIn('see [main 1a2b3c4] above')).toEqual([]);
    expect(commitShasIn('["see", "x 1a2b3c4]\n{"list":"[a", "b 1a2b3c4]"}')).toEqual([]);
    expect(commitShasIn('[main 1a2b3c] too short')).toEqual([]);
    expect(commitShasIn('[main 1A2B3C4] not lower-case hex')).toEqual([]);
    expect(commitShasIn('[x] done\n[ ] todo')).toEqual([]);
  });
});

describe('Codex rollouts: commit IDs from command output', () => {
  const rollout = (id: string, rows: object[]) =>
    [{ timestamp: '2026-05-02T10:00:00Z', type: 'session_meta', payload: { id, timestamp: '2026-05-02T10:00:00Z', cwd: '/work/example-app' } }, ...rows]
      .map((r) => JSON.stringify(r)).join('\n') + '\n';
  const completed = (output: string) => ({
    timestamp: '2026-05-02T10:01:00Z', type: 'event_msg',
    payload: { type: 'item_completed', item: { type: 'CommandExecution', id: 'i1', command: ['git', 'commit'], aggregated_output: output, exit_code: 0 } },
  });

  it('item_completed CommandExecution, function_call_output and custom_tool_call_output, root-commit form included', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-shas-'));
    writeFileSync(join(dir, 'rollout-2026-05-02-a.jsonl'), rollout('a', [
      completed('[main 1a2b3c4] fix: Example\n 1 file changed, 2 insertions(+)\n'),
      { timestamp: '2026-05-02T10:02:00Z', type: 'response_item', payload: { type: 'function_call_output', call_id: 'c1', output: 'Output:\n[main (root-commit) 0ff1ce5] chore: First\n' } },
      { timestamp: '2026-05-02T10:03:00Z', type: 'response_item', payload: { type: 'custom_tool_call_output', call_id: 'c2', output: [{ type: 'text', text: 'Exit code: 0\n[feature/x 9abcdef0] feat: More\n' }] } },
      completed('nothing to commit, working tree clean\n'),
    ]));
    writeFileSync(join(dir, 'rollout-2026-05-02-b.jsonl'), rollout('b', [completed('On branch main\n')]));
    const out = (await makeCodexConnector(undefined, [dir]).collect(ctx())) as AgentSessionEvent[];
    expect(out.find((s) => s.sessionId === 'a')!.commitShas!.sort()).toEqual(['0ff1ce5', '1a2b3c4', '9abcdef0']);
    expect(out.find((s) => s.sessionId === 'b')!.commitShas).toBeUndefined();
  });

  it('caps the IDs kept per session', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-codex-cap-'));
    const many = Array.from({ length: MAX_SHAS_PER_SESSION + 10 }, (_, i) => `[main ${(0x1000000 + i).toString(16)}] x`).join('\n');
    writeFileSync(join(dir, 'rollout-2026-05-02-c.jsonl'), rollout('c', [completed(many)]));
    const [s] = (await makeCodexConnector(undefined, [dir]).collect(ctx())) as AgentSessionEvent[];
    expect(s!.commitShas).toHaveLength(MAX_SHAS_PER_SESSION);
  });
});

describe('Claude Code logs: commit IDs from tool results', () => {
  it("reads git's line in a tool result and Claude Code's own commit record, without counting either as a prompt", async () => {
    const home = mkdtempSync(join(tmpdir(), 'mt-cc-shas-'));
    const dir = join(home, '.claude', 'projects', '-work-example-app');
    mkdirSync(dir, { recursive: true });
    const base = { sessionId: 'cc-1', cwd: '/work/example-app' };
    const rows = [
      { ...base, type: 'user', timestamp: '2026-05-02T10:00:00Z', message: { role: 'user', content: 'please fix the example' } },
      { ...base, type: 'assistant', timestamp: '2026-05-02T10:00:05Z', message: { model: 'claude-opus-5-5', usage: { output_tokens: 3 } } },
      { ...base, type: 'user', timestamp: '2026-05-02T10:01:00Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: '[main 1a2b3c4] fix: Example\n 1 file changed' }] } },
      {
        ...base, type: 'user', timestamp: '2026-05-02T10:02:00Z', toolUseResult: { stdout: '', gitOperation: { commit: { sha: '0ff1ce5', kind: 'commit' } } },
        message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't2', content: [{ type: 'text', text: 'done' }] }] },
      },
      { ...base, type: 'user', timestamp: '2026-05-02T10:03:00Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't3', content: 'On branch main' }] } },
      { ...base, type: 'assistant', timestamp: '2026-05-02T10:04:00Z', message: { model: 'claude-opus-5-5', usage: { output_tokens: 4 } } },
    ];
    writeFileSync(join(dir, 'cc-1.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    const [s] = (await makeClaudeCodeConnector().collect(ctx(home))) as AgentSessionEvent[];
    expect(s!.commitShas!.sort()).toEqual(['0ff1ce5', '1a2b3c4']);
    expect(s!.prompts).toBe(1);
    expect(s!.firstMessage).toBe('please fix the example');
  });
});

describe('creditFromSessions: by commit ID', () => {
  it('credits the one agent that printed the ID, before subject matching, even with no session open then', () => {
    const r = creditFromSessions([commit()], [session('cx', 'Codex', { commitShas: ['1a2b3c4'] })], new Map());
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Codex'] });
    expect(r).toMatchObject({ bySha: 1, bySubject: 0, byBranch: 0, unclear: 0 });
  });

  it('beats a subject match by another agent, and a cloud branch', () => {
    const claude = session('cl', 'Claude', { commitSubjects: ['fix example'] });
    const r = creditFromSessions([commit()], [session('cx', 'Codex', { commitShas: ['1a2b3c4d'] }), claude], new Map(), new Map([[SHA, 'Jules']]));
    expect(r.commits[0]!.agents).toEqual(['Codex']);
    expect(r.bySha).toBe(1);
  });

  it('two agents claiming one ID is no evidence: the existing rules decide', () => {
    const r = creditFromSessions(
      [commit()],
      [session('cx', 'Codex', { commitShas: ['1a2b3c4'] }), session('cl', 'Claude', { commitShas: ['1a2b3c4d5'] })],
      new Map(),
    );
    expect(r.commits[0]).toMatchObject({ mode: 'solo', agents: [] });
    expect(r.bySha).toBe(0);
  });

  it('an ID that is not a prefix of the commit, or shorter than 7, credits nothing', () => {
    const r = creditFromSessions([commit()], [session('cx', 'Codex', { commitShas: ['1a2b3c5', '1a2b3c', '1a2b3c4e'] })], new Map());
    expect(r.commits[0]!.mode).toBe('solo');
  });

  it('a signed commit whose ID another agent printed credits that agent too', () => {
    const signed = commit({ mode: 'with-agent', agents: ['Claude'] });
    const r = creditFromSessions([signed], [session('cx', 'Codex', { commitShas: ['1a2b3c4'] })], new Map());
    expect(r.commits[0]!.agents).toEqual(['Claude', 'Codex']);
    expect(r.alsoCredited).toBe(1);
    const same = creditFromSessions([signed], [session('cl', 'Claude', { commitShas: ['1a2b3c4'] })], new Map());
    expect(same.commits[0]!.agents).toEqual(['Claude']);
    expect(same.alsoCredited).toBe(0);
  });

  it('reads IDs passed per session (agentsview), for sessions it knows', () => {
    const r = creditFromSessions([commit()], [session('av-1', 'Codex')], new Map(), new Map(), new Map([['av-1', new Set(['1a2b3c4'])], ['gone', new Set([SHA])]]));
    expect(r.commits[0]!.agents).toEqual(['Codex']);
  });
});

describe('export round trip', () => {
  it('an exported session carries its short IDs, and the sessions file reader keeps only hex ones', async () => {
    const s = session('cx', 'Codex', { commitShas: ['1a2b3c4'] });
    const record = toExportRecord(s, [], 'm', ['0ff1ce5']);
    expect(record.commitShas).toEqual(['0ff1ce5', '1a2b3c4']);
    const file = join(mkdtempSync(join(tmpdir(), 'mt-shas-file-')), 'laptop.jsonl');
    writeFileSync(file, `${JSON.stringify(record)}\n${JSON.stringify({ ...record, id: 'bad', commitShas: ['XYZ', 'abc', 7, 'deadbeef'] })}\n`);
    const read = (await makeSessionsFileConnector([file]).collect(ctx())) as AgentSessionEvent[];
    expect(read.find((r) => r.sessionId === 'cx')!.commitShas).toEqual(['0ff1ce5', '1a2b3c4']);
    expect(read.find((r) => r.sessionId === 'bad')!.commitShas).toEqual(['deadbeef']);
    expect(creditFromSessions([commit()], read.filter((r) => r.sessionId === 'cx'), new Map()).commits[0]!.agents).toEqual(['Codex']);
  });
});

describe("agentsview's stored tool results", () => {
  it('one grouped read for the sessions asked; null without the result column', async () => {
    const sqlite = await loadSqlite();
    if (!sqlite) return;
    const home = mkdtempSync(join(tmpdir(), 'mt-av-shas-'));
    mkdirSync(join(home, '.agentsview'));
    const db = new sqlite.DatabaseSync(join(home, '.agentsview', 'sessions.db'));
    db.prepare('CREATE TABLE tool_calls (session_id TEXT, input_json TEXT, result_content TEXT)').all();
    const add = (id: string, input: string, result: string) => db.prepare('INSERT INTO tool_calls VALUES (?, ?, ?)').all(id, input, result);
    add('s1', '{"command":"git commit -m \\"fix: Example\\""}', '[main 1a2b3c4] fix: Example\n 1 file changed');
    add('s1', '{"command":"git status"}', '[main 0000000] not a commit command');
    add('s2', '{"command":"git commit -m x"}', '[main 0ff1ce5] x');
    db.close();
    expect(await readCommitShas(home, ['s1'])).toEqual(new Map([['s1', new Set(['1a2b3c4'])]]));

    const old = mkdtempSync(join(tmpdir(), 'mt-av-old-'));
    mkdirSync(join(old, '.agentsview'));
    const db2 = new sqlite.DatabaseSync(join(old, '.agentsview', 'sessions.db'));
    db2.prepare('CREATE TABLE tool_calls (session_id TEXT, input_json TEXT)').all();
    db2.close();
    expect(await readCommitShas(old, ['s1'])).toBeNull();
  });
});

describe('a run credits by commit ID', () => {
  it('an unsigned commit whose ID an agentsview session printed is named, and the full caveat counts it', async () => {
    const ada = { author: 'Ada Example', email: 'ada@example.com' };
    const repo = await makeRepo([{ ...ada, date: '2026-03-02T10:30:00+00:00', message: 'fix: Example', files: { 'a.ts': '1' } }]);
    const { execFileSync } = await import('node:child_process');
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo }).toString().trim();
    const row = { id: 'av-1', agent: 'codex', started_at: '2026-03-02T10:00:00Z', ended_at: '2026-03-02T11:00:00Z', project: 'elsewhere' };
    let out = '';
    const io = { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: () => true } };
    const code = await main(
      ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-video', '--share', 'full', '--out', join(mkdtempSync(join(tmpdir(), 'mt-shas-run-')), 'o')],
      { HOME: mkdtempSync(join(tmpdir(), 'mt-shas-home-')) },
      io,
      { agentsview: async () => JSON.stringify(row), commitMessages: async () => new Map(), commitShas: async (_h, ids) => new Map(ids.map((id) => [id, new Set([sha.slice(0, 7)])])) },
    );
    expect(code).toBe(0);
    expect(out).toMatch(/^1 commits: 1 with your agents, 0 by your agents, 0 with no agent on record$/m);
    expect(out).toContain('1 matched by commit ID, 0 matched an agent\'s own git commit command');
  });
});
