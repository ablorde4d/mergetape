import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import type { AgentSessionEvent } from '../src/events.js';
import { languageOf } from '../src/languages.js';
import { computeStats } from '../src/stats.js';
import { useTimeZone } from './helpers/timeZone.js';

let n = 0;
function ac(authoredAt: string, over: Partial<AttributedCommit> = {}): AttributedCommit {
  n++;
  return {
    kind: 'commit', repo: 'example-app', sha: `sha${n}`, subject: 'feat: x', authorName: 'Ada Example', authorEmail: 'ada@example.com',
    authoredAt, isMerge: false, coAuthors: [], files: [], owner: 'you', mode: 'solo', agents: [], models: [], customModels: [], ...over,
  };
}
const withClaude = { mode: 'with-agent' as const, agents: ['Claude'], models: ['Claude Opus 5.5'] };

describe('computeStats', () => {
  it('counts repositories by what they are, not by what they are called', () => {
    const at = '2026-06-01T10:00:00+00:00';
    const count = (commits: AttributedCommit[]) => computeStats({ year: 2026, commits, sessions: [], caveats: [] }).repoCount;
    // Two unrelated repositories that are both called "api".
    expect(count([ac(at, { repo: 'api', repoKey: 'root:aaa' }), ac(at, { repo: 'api', repoKey: 'root:bbb' })])).toBe(2);
    // A fork and its upstream share their history, so they are one, whatever each is called.
    expect(count([ac(at, { repo: 'web', repoKey: 'root:ccc' }), ac(at, { repo: 'web-fork', repoKey: 'root:ccc' })])).toBe(1);
    // Only repositories holding a counted commit of yours; with no key, the name stands in.
    expect(count([ac(at, { repo: 'web' }), ac(at, { repo: 'lib', repoKey: 'root:ddd', owner: 'other' })])).toBe(1);
  });

  it('model debuts: trailers, each session\'s model list (or its one model) and the archive counts, merged', () => {
    const session = (over: Partial<AgentSessionEvent>): AgentSessionEvent => ({
      kind: 'agent_session', source: 'claude-code', agent: 'Claude', sessionId: 'x', startedAt: '2026-05-01T10:00:00Z', endedAt: null,
      outputTokens: null, model: null, project: null, ...over,
    });
    const st = computeStats({
      year: 2026,
      commits: [ac('2026-06-01T10:00:00+00:00', { models: ['Claude Opus 5.5'] })],
      sessions: [
        session({ model: 'claude-opus-5-5', modelUses: [{ model: 'claude-opus-5-5', first: '2026-05-01T10:00:00Z', uses: 3 }, { model: 'gpt-6.1-sol', first: '2026-05-02T10:00:00Z', uses: 25 }] }),
        ...Array.from({ length: 20 }, (_, i) => session({ sessionId: `f${i}`, source: 'file', model: 'glm-5.3', startedAt: `2026-07-${String(i + 1).padStart(2, '0')}T10:00:00Z` })),
      ],
      caveats: [],
      modelUses: [{ model: 'deepseek-4.1-flash', first: '2026-09-27T22:43:19Z', uses: 366 }, { model: 'gpt-5.6', first: '2026-07-11T04:07:26Z', uses: 1 }],
    });
    expect(st.modelDebuts).toEqual([
      { model: 'Claude Opus 5.5', date: '2026-05-01' },
      { model: 'GPT-6.1 Sol', date: '2026-05-02' },
      { model: 'GLM-5.3', date: '2026-07-01' },
      { model: 'DeepSeek 4.1 Flash', date: '2026-09-27' },
    ]);
  });

  const commits: AttributedCommit[] = [
    ac('2026-01-30T10:00:00+00:00', { files: [{ path: 'src/a.ts', added: 1, deleted: 0 }] }),
    ac('2026-01-31T23:50:00+00:00', { ...withClaude, files: [{ path: 'api/x.py', added: 1, deleted: 0 }, { path: 'api/y.py', added: 1, deleted: 0 }] }),
    ac('2026-02-01T09:00:00-08:00', { ...withClaude }),
    ac('2026-02-02T08:00:00+00:00', { mode: 'agent-authored', agents: ['Codex'], authorName: 'Codex', authorEmail: 'codex@openai.com' }),
    ac('2026-02-02T09:00:00+00:00', { files: [{ path: 'web/index.html', added: 1, deleted: 0 }, { path: 'README', added: 1, deleted: 0 }] }),
    ac('2026-05-04T03:12:00+00:00', { repo: 'example-api', files: [{ path: 'api/z.py', added: 1, deleted: 0 }] }),
    ac('2026-05-05T01:00:00+00:00', { repo: 'example-api' }),
    ac('2026-05-20T12:00:00+00:00'),
    ac('2026-02-10T12:00:00+00:00', { owner: 'other' }),
    ac('2026-02-11T12:00:00+00:00', { owner: 'unattributed', mode: 'agent-authored', agents: ['Claude'] }),
  ];
  const s = computeStats({ year: 2026, commits, sessions: [], caveats: [{ text: 'note' }, { text: 'shallow', detail: 'example-app' }, { text: 'note' }] });

  it('counts only your commits, splitting by mode', () => {
    expect(s.commits).toEqual({ total: 8, solo: 5, withAgents: 2, agentAuthored: 1, unattributedAgent: 1, unnamedAgent: 0 });
  });

  it('computes days, streak across a month boundary and the busiest month', () => {
    expect(s.activeDays).toBe(7);
    expect(s.longestStreak).toEqual({ days: 4, start: '2026-01-30', end: '2026-02-02' });
    expect(s.busiestMonth).toEqual({ month: 2, commits: 3 });
  });

  it('finds the latest night by the local clock, ignoring 23:50', () => {
    expect(s.latestNight).toEqual({ localTime: '03:12', date: '2026-05-04', repo: 'example-api', sha: commits[5]!.sha });
  });

  it('counts a language once per commit and ignores unknown extensions', () => {
    expect(s.topLanguages).toEqual([
      { language: 'Python', commits: 2 },
      { language: 'HTML', commits: 1 },
      { language: 'TypeScript', commits: 1 },
    ]);
  });

  it('lists top-level folders and repos', () => {
    expect(s.topAreas).toEqual([
      { path: 'api', commits: 2 },
      { path: 'src', commits: 1 },
      { path: 'web', commits: 1 },
    ]);
    expect(s.repos).toEqual([
      { name: 'example-app', commits: 6 },
      { name: 'example-api', commits: 2 },
    ]);
  });

  it('credits agents by commit count and passes caveats through', () => {
    expect(s.agentsCredited).toEqual(['Claude', 'Codex']);
    expect(s.caveats).toEqual(['note', 'shallow (example-app)']);
    expect(s.agentSessions).toBeNull();
  });

  it('returns nulls, not errors, with zero counted commits', () => {
    const z = computeStats({ year: 2026, commits: [], sessions: [], caveats: [] });
    expect(z.commits.total).toBe(0);
    expect(z.longestStreak).toBeNull();
    expect(z.busiestMonth).toBeNull();
    expect(z.latestNight).toBeNull();
    expect(z.topModels).toEqual([]);
  });

  describe('in America/Chicago', () => {
    useTimeZone('America/Chicago');

    it('latest night uses only commits you wrote yourself, by the local clock, never agent-authored ones', () => {
      const m = computeStats({
        year: 2026,
        commits: [
          // 03:30 in Chicago, but written by the agent.
          ac('2026-03-01T09:30:00+00:00', { mode: 'agent-authored', agents: ['Claude'] }),
          ac('2026-03-02T01:15:00-06:00', { mode: 'with-agent', agents: ['Claude'] }),
          ac('2026-03-03T00:30:00-06:00'),
          ac('2026-03-04T10:00:00+00:00', { mode: 'agent-authored', agents: ['Claude'] }),
          // Stamped in UTC: 02:45 on 5 March in Chicago.
          ac('2026-03-05T08:45:00+00:00'),
        ],
        sessions: [],
        caveats: [],
      });
      expect(m.latestNight).toMatchObject({ localTime: '02:45', date: '2026-03-05' });
      expect(m.longestStreak!.days).toBe(5);
      expect(m.busiestMonth).toEqual({ month: 3, commits: 5 });
    });

    it('keeps a model debut from a session in the first UTC hours of the year inside the year', () => {
      const m = computeStats({
        year: 2026,
        commits: [],
        sessions: [],
        caveats: [],
        // 03:00 UTC on 1 January is 21:00 on 31 December in Chicago.
        modelUses: [{ model: 'claude-opus-5-5', first: '2026-01-01T03:00:00Z', uses: 9 }],
      });
      expect(m.modelDebuts).toEqual([{ model: 'Claude Opus 5.5', date: '2026-01-01' }]);
    });

    it('counts streaks and months by the local day, so early-UTC commits belong to the evening before', () => {
      const m = computeStats({
        year: 2026,
        commits: [
          ac('2026-04-01T10:00:00-05:00'),
          // 03:00 UTC on 3 April is 22:00 on 2 April in Chicago; 1 May 02:00 UTC is 30 April.
          ac('2026-04-03T03:00:00+00:00', { mode: 'agent-authored', agents: ['Claude'] }),
          ac('2026-05-01T02:00:00+00:00', { mode: 'agent-authored', agents: ['Claude'] }),
        ],
        sessions: [],
        caveats: [],
      });
      expect(m.longestStreak).toEqual({ days: 2, start: '2026-04-01', end: '2026-04-02' });
      expect(m.busiestMonth).toEqual({ month: 4, commits: 3 });
      expect(m.biggestDay).toEqual({ date: '2026-04-01', commits: 1 });
    });
  });

  it('ranks models by commits', () => {
    const co = (model: string | null, agent = 'Claude') => ({ mode: 'with-agent' as const, agents: [agent], models: model ? [model] : [] });
    const m = computeStats({
      year: 2026,
      commits: [
        ac('2026-03-01T10:00:00Z', co('Claude Opus 5.5')),
        ac('2026-03-02T10:00:00Z', co('Claude Opus 5.5')),
        ac('2026-03-03T10:00:00Z', co('Claude Opus 5.5')),
        ac('2026-03-04T10:00:00Z', co('llama3.3', 'Aider')),
        ac('2026-03-05T10:00:00Z', co(null)),
      ],
      sessions: [],
      caveats: [],
    });
    expect(m.topModels).toEqual([
      { model: 'Claude Opus 5.5', commits: 3 },
      { model: 'llama3.3', commits: 1 },
    ]);
    expect(m.agentsCredited).toContain('Claude');
  });

  it('flags model labels that only came from custom --agent rules', () => {
    const m = computeStats({
      year: 2026,
      commits: [
        ac('2026-03-01T10:00:00Z', { mode: 'with-agent', agents: ['Llama'], models: [], customModels: ['Local Llama 3'] }),
        ac('2026-03-02T10:00:00Z', { mode: 'with-agent', agents: ['Claude'], models: ['Claude Opus 5.5'] }),
        ac('2026-03-03T10:00:00Z', { mode: 'with-agent', agents: ['Claude'], models: ['Claude Opus 5.5'] }),
      ],
      sessions: [],
      caveats: [],
    });
    expect(m.topModels).toEqual([
      { model: 'Claude Opus 5.5', commits: 2 },
      { model: 'Local Llama 3', commits: 1, custom: true },
    ]);
  });

  it('breaks model ties with session counts', () => {
    const co = (model: string) => ({ mode: 'with-agent' as const, agents: ['Claude'], models: [model] });
    const session = (model: string): AgentSessionEvent => ({
      kind: 'agent_session', source: 'claude-code', agent: 'Claude', sessionId: model + Math.random(),
      startedAt: '2026-03-01T10:00:00Z', endedAt: '2026-03-01T11:30:00Z', outputTokens: 10, model, project: '/x',
    });
    const m = computeStats({
      year: 2026,
      commits: [ac('2026-03-01T10:00:00Z', co('Claude Alpha 1')), ac('2026-03-02T10:00:00Z', co('Claude Beta 2'))],
      sessions: [session('claude-beta-2'), session('claude-beta-2'), session('claude-alpha-1')],
      caveats: [],
    });
    expect(m.topModels.map((x) => x.model)).toEqual(['Claude Beta 2', 'Claude Alpha 1']);
    // Three sessions over the same 90 minutes: 1.5 hours of your time, not 4.5.
    expect(m.agentSessions).toEqual({ count: 3, hours: 1.5, byAgent: { Claude: 3 }, outputTokens: 30 });
  });

  it('counts hours as the union of active time, so parallel sessions are not summed', () => {
    const sess = (id: string, startedAt: string, endedAt: string): AgentSessionEvent => ({
      kind: 'agent_session', source: 'agentsview', agent: 'Claude', sessionId: id, startedAt, endedAt, outputTokens: null, model: null, project: null,
    });
    const m = computeStats({
      year: 2026,
      commits: [],
      sessions: [
        sess('a', '2026-03-01T10:00:00Z', '2026-03-01T12:00:00Z'),
        sess('b', '2026-03-01T11:00:00Z', '2026-03-01T13:00:00Z'),
        sess('c', '2026-03-01T11:30:00Z', '2026-03-01T11:45:00Z'),
        sess('d', '2026-03-01T15:00:00Z', '2026-03-01T16:00:00Z'),
        // Left open for two days: counts 12 hours from its start, overlapping nothing else.
        sess('e', '2026-03-05T00:00:00Z', '2026-03-07T00:00:00Z'),
      ],
      caveats: [],
    });
    expect(m.agentSessions!.hours).toBe(3 + 1 + 12);
    expect(m.agentSessions!.count).toBe(5);
  });

  it('caps a session left open for days at 12 hours and keeps unknown tokens null', () => {
    const m = computeStats({
      year: 2026,
      commits: [],
      sessions: [
        { kind: 'agent_session', source: 'agentsview', agent: 'Newtool', sessionId: 'a', startedAt: '2026-03-01T00:00:00Z', endedAt: '2026-03-04T00:00:00Z', outputTokens: null, model: null, project: null },
        { kind: 'agent_session', source: 'agentsview', agent: 'Newtool', sessionId: 'b', startedAt: '2026-03-01T00:00:00Z', endedAt: null, outputTokens: null, model: null, project: null },
      ],
      caveats: [],
    });
    expect(m.agentSessions).toEqual({ count: 2, hours: 12, byAgent: { Newtool: 2 }, outputTokens: null });
  });
});

describe('languageOf', () => {
  it.each([
    ['src/a.ts', 'TypeScript'],
    ['a.tsx', 'TypeScript'],
    ['x/y.py', 'Python'],
    ['index.html', 'HTML'],
    ['Dockerfile', 'Dockerfile'],
    ['README', null],
    ['weird.zzz', null],
  ])('%s → %s', (path, lang) => {
    expect(languageOf(path)).toBe(lang);
  });
});

describe('magnum opus from an open ticket', () => {
  const opusCommits = [1, 2, 3].map((d) => ac(`2026-03-0${d}T10:00:00+00:00`, { subject: `feat: EX-9 step ${d}` }));
  const ticket = (completed: boolean) => ({
    key: 'EX-9', title: 'Big migration', status: completed ? 'Done' : 'In Progress', resolution: null, labels: [], created: null, started: null,
    completed: completed ? { ms: Date.UTC(2026, 3, 1), year: 2026 } : null, project: 'Infra',
  });
  const run = (completed: boolean) =>
    computeStats({ year: 2026, commits: opusCommits, sessions: [], caveats: [], tickets: { all: [ticket(completed)] as never, mine: [] } }).magnumOpus;

  it('is marked open when its ticket has no completion date, and not when it does', () => {
    expect(run(false)).toMatchObject({ key: 'EX-9', open: true, project: 'Infra' });
    expect(run(true)!.open).toBeUndefined();
  });
});
