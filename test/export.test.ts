import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import type { Card } from '../src/cards.js';
import { main } from '../src/cli.js';
import type { AgentsviewDbRow } from '../src/connectors/agentsviewDb.js';
import { makeSessionsFileConnector } from '../src/connectors/sessionsFile.js';
import type { ConnectorContext } from '../src/connectors/types.js';
import { bandRoles, magnumOpus } from '../src/deckStats.js';
import type { AgentSessionEvent } from '../src/events.js';
import { projectName, toExportRecord } from '../src/export.js';
import { creditFromSessions, subjectHash, subjectKey } from '../src/sessionCredit.js';
import { makeRepo } from './helpers/fixtureRepo.js';

const session = (over: Partial<AgentSessionEvent> = {}): AgentSessionEvent => ({
  kind: 'agent_session', source: 'agentsview', agent: 'Codex', sessionId: 'cx', startedAt: '2026-05-01T11:00:00Z',
  endedAt: '2026-05-01T13:00:00Z', outputTokens: 99, model: 'gpt-6', project: '/home/ada/CANARY-PATH/app', ...over,
});

const commit = (over: Partial<AttributedCommit> = {}): AttributedCommit => ({
  kind: 'commit', repo: 'app', sha: 'a1', subject: 'fix: Handle the empty list', authorName: 'Ada', authorEmail: 'ada@example.com',
  authoredAt: '2026-05-01T12:00:00Z', isMerge: false, coAuthors: [], files: [],
  owner: 'you', mode: 'solo', agents: [], models: [], customModels: [], ...over,
});

function capture() {
  let out = '';
  let err = '';
  return {
    io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((err += s), true) } },
    get out() { return out; },
    get err() { return err; },
  };
}

const ctx = (caveats: string[] = []): ConnectorContext => ({
  year: 2026, repos: [], identity: { names: [], emails: [], githubLogins: [] }, home: '/nonexistent', env: {}, caveat: (t) => caveats.push(t),
});

describe('toExportRecord (G0: the only way into an export file)', () => {
  it('keeps times, counts, the folder name, role classes, ticket keys and subject hashes; drops the text', () => {
    const s = session({
      prompts: 7, topLevel: true, firstMessage: 'CANARY-FIRST-PROMPT please fix the failing test', gitBranch: 'canary-branch/ex-12-thing',
      commitSubjects: [subjectKey('fix: CANARY-SUBJECT inline')], commitShas: ['1a2b3c4', 'not-hex'],
    });
    const r = toExportRecord(s, [subjectKey('feat: CANARY-SUBJECT from the archive')], 'abcd1234', ['0ff1ce5', '1a2b3c4']);
    expect(r).toEqual({
      agent: 'Codex', id: 'cx', startedAt: '2026-05-01T11:00:00Z', endedAt: '2026-05-01T13:00:00Z', topLevel: true, prompts: 7, model: 'gpt-6',
      project: 'app', role: ['fix', 'test'], ticketKeys: ['EX-12'],
      commitSubjectHashes: [subjectHash(subjectKey('fix: CANARY-SUBJECT inline')), subjectHash(subjectKey('feat: CANARY-SUBJECT from the archive'))].sort(),
      commitShas: ['0ff1ce5', '1a2b3c4'],
      machine: 'abcd1234',
    });
    expect(JSON.stringify(r).toLowerCase()).not.toMatch(/canary|home|ada\//);
  });

  it('leaves role and ticket keys out when the source cannot say, and writes [] when it says none', () => {
    const unknown = toExportRecord(session(), [], 'm');
    expect('role' in unknown).toBe(false);
    expect('ticketKeys' in unknown).toBe(false);
    const none = toExportRecord(session({ firstMessage: 'hello there', gitBranch: null }), [], 'm');
    expect(none).toMatchObject({ role: [], ticketKeys: [] });
    // No first prompt at all: nothing to classify, so no role.
    expect('role' in toExportRecord(session({ firstMessage: null }), [], 'm')).toBe(false);
  });

  it('marks subagent sessions and keeps the last part of a Windows or POSIX folder', () => {
    expect(toExportRecord(session({ topLevel: false, prompts: null }), [], 'm')).toMatchObject({ topLevel: false, prompts: null });
    expect(projectName('C:\\Users\\ada\\code\\web-app\\')).toBe('web-app');
    expect(projectName('/Users/ada/code/api')).toBe('api');
    expect(projectName('app')).toBe('app');
    expect(projectName(null)).toBeNull();
    expect(projectName('/')).toBeNull();
  });
});

describe('sessions file: export fields', () => {
  it('reads them back, dropping values of the wrong shape', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-export-read-'));
    const file = join(dir, 'laptop.jsonl');
    const h = subjectHash('fix handle the empty list');
    const base = { agent: 'Codex', startedAt: '2026-05-01T11:00:00Z', endedAt: '2026-05-01T13:00:00Z' };
    writeFileSync(file, [
      { ...base, id: 'a', topLevel: false, prompts: 4, model: 'gpt-6', role: ['fix', 'dance', 'toString', 7], ticketKeys: ['EX-1', 'not a key', 3], commitSubjectHashes: [h, 'XYZ', 'abc'] },
      { ...base, id: 'b', role: 'other', commitSubjectHashes: 'nope' },
      { ...base, id: 'c', role: 'review' },
      { ...base, id: 'd' },
    ].map((r) => JSON.stringify(r)).join('\n'));
    const out = (await makeSessionsFileConnector([file]).collect(ctx())) as AgentSessionEvent[];
    expect(out[0]).toMatchObject({ sessionId: 'a', topLevel: false, prompts: 4, model: 'gpt-6', roleClasses: ['fix'], branchTicketKeys: ['EX-1'], commitSubjectHashes: [h] });
    expect(out[1]).toMatchObject({ sessionId: 'b', topLevel: true, roleClasses: [] });
    expect(out[1]!.commitSubjectHashes).toBeUndefined();
    expect(out[2]).toMatchObject({ roleClasses: ['review'] });
    for (const k of ['roleClasses', 'branchTicketKeys', 'commitSubjectHashes', 'prompts']) expect(k in out[3]!).toBe(false);
  });
});

describe('crediting and the deck from exported sessions', () => {
  it('credits a commit from a session that carries only subject hashes, as it does from plain subject keys', () => {
    const laptop = session({ source: 'file', sessionId: 'mac', startedAt: '2026-05-01T08:00:00Z', endedAt: '2026-05-01T09:00:00Z', commitSubjectHashes: [subjectHash(subjectKey('fix: Handle the empty list'))] });
    const vm = session({ agent: 'Claude', sessionId: 'cl', commitSubjects: undefined });
    const r = creditFromSessions([commit()], [vm, laptop], new Map());
    expect(r.commits[0]).toMatchObject({ mode: 'with-agent', agents: ['Codex'] });
    expect(r.bySubject).toBe(1);
  });

  it('band roles and the magnum opus use exported role classes and ticket keys when there is no prompt or branch', () => {
    const direct = Array.from({ length: 10 }, (_, i) =>
      session({ sessionId: `s${i}`, startedAt: `2026-05-0${1 + (i % 9)}T10:00:00Z`, endedAt: `2026-05-0${1 + (i % 9)}T11:00:00Z`, prompts: 3, firstMessage: i % 2 ? 'fix it' : 'plan and test', gitBranch: 'ada/ex-7-x' }),
    );
    const exported = direct.map((s) => {
      const r = toExportRecord(s, [], 'm');
      return session({ ...s, source: 'file', firstMessage: undefined, gitBranch: undefined, roleClasses: r.role, branchTicketKeys: r.ticketKeys });
    });
    expect(bandRoles(exported)).toEqual(bandRoles(direct));
    const commits = [commit({ subject: 'feat: EX-7 settings', authoredAt: '2026-05-02T10:30:00Z' })];
    expect(magnumOpus(commits, exported)).toEqual(magnumOpus(commits, direct));
    expect(magnumOpus(commits, direct)!.sessions).toBe(10);
  });
});

describe('mergetape export, end to end', () => {
  const ada = { author: 'Ada Example', email: 'ada@example.com' };
  const day = (d: number, h: number, m = 0) => `2026-03-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`;
  // Twelve Claude and ten Codex sessions, an hour each, one a day: enough for band roles.
  const rows: AgentsviewDbRow[] = [
    ...Array.from({ length: 12 }, (_, i): AgentsviewDbRow => ({
      id: `cl${i}`, agent: 'claude', started_at: day(i + 1, 9), ended_at: day(i + 1, 10), total_output_tokens: 10, project: '/home/ada/CANARY-PATH/app',
      parent_session_id: null, is_automated: 0, user_message_count: 3, first_message: i % 3 ? 'CANARY-PROMPT plan the EX-7 work' : 'review the diff',
      git_branch: 'canary-branch/ex-7-settings', top_level: 1,
    })),
    ...Array.from({ length: 10 }, (_, i): AgentsviewDbRow => ({
      id: `cx${i}`, agent: 'codex', started_at: day(i + 1, 14), ended_at: day(i + 1, 15), total_output_tokens: 10, project: '/home/ada/CANARY-PATH/app',
      parent_session_id: null, is_automated: 0, user_message_count: 5, first_message: 'fix the failing test', git_branch: null, top_level: 1,
    })),
    {
      id: 'sub', agent: 'claude', started_at: day(3, 9, 10), ended_at: day(3, 9, 20), total_output_tokens: 1, project: 'app', parent_session_id: 'cl2',
      is_automated: 0, user_message_count: 1, first_message: 'CANARY-PROMPT sub', git_branch: null, top_level: 0,
    },
  ];
  // Codex ran these commits; the archive says so for the sessions open at the time.
  const ranByCodex = new Map([['cx1', new Set([subjectKey('feat: EX-7 save the settings')])], ['cx4', new Set([subjectKey('fix: EX-7 CANARY-SUBJECT empty list')])]]);
  const commitMessages = async (_home: string, ids: string[]) => new Map([...ranByCodex].filter(([id]) => ids.includes(id)));

  async function exportFile() {
    const home = mkdtempSync(join(tmpdir(), 'mt-export-home-'));
    const file = join(mkdtempSync(join(tmpdir(), 'mt-export-out-')), 'nested', 'laptop.jsonl');
    const c = capture();
    const commitShas = async (_home: string, ids: string[]) => new Map(ids.filter((id) => id === 'cx1').map((id) => [id, new Set(['0ff1ce5'])]));
    const code = await main(['export', '--year', '2026', '--out', file], { HOME: home }, c.io, { agentsviewDb: async () => rows, commitMessages, commitShas });
    return { code, file, c, home };
  }

  it('writes one line per session, with no prompt, branch, folder path or commit text', async () => {
    const { code, file, c, home } = await exportFile();
    expect(code).toBe(0);
    expect(c.out).toContain(`Wrote 23 sessions from 2026 to ${file}`);
    expect(c.out).toContain('Agents: Claude 13 · Codex 10');
    expect(c.err).toMatch(/Looking for the git commits 23 sessions ran/);
    const text = readFileSync(file, 'utf8');
    const lines = text.trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines).toHaveLength(23);
    expect(new Set(lines.map((l) => l.machine)).size).toBe(1);
    expect(String(lines[0]!.machine)).toMatch(/^[0-9a-f]{8}$/);
    expect(lines.find((l) => l.id === 'cx1')!.commitSubjectHashes).toEqual([subjectHash(subjectKey('feat: EX-7 save the settings'))]);
    expect(lines.find((l) => l.id === 'cx1')!.commitShas).toEqual(['0ff1ce5']);
    expect(lines.find((l) => l.id === 'cx2')!.commitShas).toEqual([]);
    expect(lines.find((l) => l.id === 'cl1')).toMatchObject({ role: ['plan'], ticketKeys: ['EX-7'], project: 'app', topLevel: true, prompts: 3 });
    expect(lines.find((l) => l.id === 'sub')).toMatchObject({ topLevel: false });
    expect(text.toLowerCase()).not.toMatch(/canary|\/home|settings|empty list/);
    expect(text).not.toContain(home);
  });

  it('a run with the export file credits commits and fills the band and the magnum opus as a run on that machine does', async () => {
    const repo = await makeRepo([
      { ...ada, date: day(2, 14, 30), message: 'feat: EX-7 save the settings', files: { 'a.ts': '1' } },
      { ...ada, date: day(5, 14, 30), message: 'fix: EX-7 CANARY-SUBJECT empty list', files: { 'b.ts': '1' } },
      { ...ada, date: day(3, 9, 30), message: 'chore: tidy EX-7', files: { 'c.ts': '1' } },
      { ...ada, date: day(20, 9, 30), message: 'docs: readme', files: { 'd.md': '1' } },
      { ...ada, date: day(6, 9, 30), message: 'feat: EX-7 page\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', files: { 'e.ts': '1' } },
    ]);
    const { file } = await exportFile();
    const run = async (extra: string[], deps: Record<string, unknown>) => {
      let cards: Card[] = [];
      const c = capture();
      const code = await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--share', 'standard', '--cards', 'all', '--out', join(mkdtempSync(join(tmpdir(), 'mt-export-run-')), 'o'), ...extra],
        { HOME: mkdtempSync(join(tmpdir(), 'mt-export-home-')) },
        c.io,
        { ...deps, onCards: (k: Card[]) => (cards = k), now: () => new Date('2026-12-04T00:00:00Z') },
      );
      expect(code).toBe(0);
      const pick = (id: string) => cards.find((k) => k.id === id);
      return { commitsLine: c.out.split('\n').find((l) => l.includes('commits:')), cards: ['hero', 'credits', 'band-roles', 'magnum-opus', 'prompts'].map(pick) };
    };
    const local = await run([], { agentsviewDb: async () => rows, commitMessages });
    const carried = await run(['--sessions-file', file], { agentsviewDb: async () => [] });
    expect(local.commitsLine).toBe('5 commits: 4 with your agents, 0 by your agents, 1 with no agent on record');
    expect(carried.commitsLine).toBe(local.commitsLine);
    expect(carried.cards).toEqual(local.cards);
    expect(local.cards.every(Boolean)).toBe(true);
    expect(local.cards[1]!.caption).toBe('feat. Codex, Claude');
  });

  it("carries each session's models and their first day, so a run fed by the file keeps the model debuts", async () => {
    const repo = await makeRepo([{ ...ada, date: day(20, 9, 30), message: 'docs: readme', files: { 'd.md': '1' } }]);
    const perSession = new Map([
      ['cl0', [{ model: 'claude-opus-5-5', first: day(1, 9, 5), uses: 40 }]],
      ['cx0', [{ model: 'gpt-6.1-sol', first: day(1, 14, 5), uses: 30 }]],
    ]);
    const sessionModelUses = async (_home: string, ids: string[]) => new Map([...perSession].filter(([id]) => ids.includes(id)));
    const file = join(mkdtempSync(join(tmpdir(), 'mt-export-out-')), 'laptop.jsonl');
    expect(await main(['export', '--year', '2026', '--out', file], { HOME: mkdtempSync(join(tmpdir(), 'mt-export-home-')) }, capture().io, {
      agentsviewDb: async () => rows, commitMessages, sessionModelUses,
    })).toBe(0);
    const line = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>).find((l) => l.id === 'cl0');
    expect(line!.modelUses).toEqual([{ model: 'claude-opus-5-5', first: '2026-03-01', uses: 40 }]);

    const disco = async (extra: string[], deps: Record<string, unknown>) => {
      let cards: Card[] = [];
      await main(
        ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--cards', 'discography', '--out', join(mkdtempSync(join(tmpdir(), 'mt-export-run-')), 'o'), ...extra],
        { HOME: mkdtempSync(join(tmpdir(), 'mt-export-home-')) },
        capture().io,
        { ...deps, onCards: (k: Card[]) => (cards = k) },
      );
      return cards.find((k) => k.id === 'discography');
    };
    const local = await disco([], { agentsviewDb: async () => rows, modelUses: async () => [...perSession.values()].flat() });
    const carried = await disco(['--sessions-file', file], { agentsviewDb: async () => [] });
    expect(local).toBeTruthy();
    expect(carried).toEqual(local);
  });

  it('works outside a git repo, and reports a bad flag as a usage error', async () => {
    const c = capture();
    expect(await main(['export', '--year', '26'], {}, c.io, {})).toBe(2);
    expect(c.err).toMatch(/four-digit year/);
    const h = capture();
    expect(await main(['export', '--help'], {}, h.io, {})).toBe(0);
    expect(h.out).toMatch(/no prompt text, branch names, folder paths, hostnames or commit/);
    const empty = mkdtempSync(join(tmpdir(), 'mt-export-empty-'));
    const e = capture();
    const out = join(empty, 'none.jsonl');
    expect(await main(['export', '--year', '2026', '--out', out, '--no-agentsview'], { HOME: empty }, e.io, { cwd: empty })).toBe(0);
    expect(readFileSync(out, 'utf8')).toBe('');
    expect(e.out).toContain('Wrote 0 sessions from 2026');
  });

  it('--no-agentsview exports local agent logs without opening the agentsview archive', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mt-export-noav-'));
    // A Codex session with no model line, so bare sessions would trigger sessionModelUses if unguarded.
    const codexDir = join(home, '.codex', 'sessions', '2026', '03', '02');
    mkdirSync(codexDir, { recursive: true });
    writeFileSync(
      join(codexDir, 'rollout-2026-03-02T08-00-00-x.jsonl'),
      [
        JSON.stringify({ timestamp: '2026-03-02T08:00:00.000Z', type: 'session_meta', payload: { id: 'cx-1', timestamp: '2026-03-02T08:00:00.000Z', cwd: '/work/app' } }),
        JSON.stringify({ timestamp: '2026-03-02T08:05:00.000Z', type: 'event_msg', payload: { type: 'user_message', message: 'fix tests' } }),
      ].join('\n') + '\n',
    );
    const out = join(home, 'out.jsonl');
    const called: string[] = [];
    const c = capture();
    const code = await main(['export', '--year', '2026', '--out', out, '--no-agentsview'], { HOME: home }, c.io, {
      cwd: home,
      agentsview: async () => (called.push('agentsview'), null),
      agentsviewDb: async () => (called.push('agentsviewDb'), null),
      commitMessages: async () => (called.push('commitMessages'), new Map()),
      commitShas: async () => (called.push('commitShas'), new Map()),
      sessionModelUses: async () => (called.push('sessionModelUses'), new Map()),
    });
    expect(code).toBe(0);
    expect(called).toEqual([]);
    expect(c.err).not.toContain('Looking for the git commits');
    expect(c.out).toContain('Wrote 1 session from 2026');
    expect(c.out).toContain('agentsview: off');
    const rows = readFileSync(out, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(rows.map((r) => r.id)).toEqual(['cx-1']);
  });
});

describe('--auto-prompt', () => {
  const row = (id: string, first: string): AgentsviewDbRow => ({
    id, agent: 'claude', started_at: '2026-05-01T10:00:00Z', ended_at: '2026-05-01T10:30:00Z', total_output_tokens: 1, project: 'app',
    parent_session_id: null, is_automated: 0, user_message_count: 1, first_message: first, git_branch: null, top_level: 1,
  });
  const rows = [row('compactor', 'You are a conversation compactor for a workgraph coordinator.'), row('mine', 'fix the login page')];

  async function exported(args: string[]) {
    const home = mkdtempSync(join(tmpdir(), 'mt-auto-home-'));
    const file = join(mkdtempSync(join(tmpdir(), 'mt-auto-out-')), 'out.jsonl');
    const c = capture();
    const code = await main(['export', '--year', '2026', '--out', file, ...args], { HOME: home }, c.io, { agentsviewDb: async () => rows, commitMessages: async () => new Map() });
    return { code, c, lines: code === 0 ? readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { id: string; topLevel: boolean; launchedBy?: string }) : [] };
  }

  it('marks sessions whose first prompt matches as automatic, case-insensitively, and leaves the rest yours', async () => {
    const { code, lines } = await exported(['--auto-prompt', '^you are a conversation compactor']);
    expect(code).toBe(0);
    expect(Object.fromEntries(lines.map((l) => [l.id, [l.topLevel, l.launchedBy]]))).toEqual({ compactor: [false, 'auto'], mine: [true, 'you'] });
  });

  it('without it, both are yours', async () => {
    const { lines } = await exported([]);
    expect(lines.every((l) => l.topLevel && l.launchedBy === 'you')).toBe(true);
  });

  it('reports a bad pattern as a usage error', async () => {
    const { code, c } = await exported(['--auto-prompt', '(']);
    expect(code).toBe(2);
    expect(c.err).toMatch(/--auto-prompt "\(": invalid pattern/);
  });
});
