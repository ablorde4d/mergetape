import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import { sessionsFromCommitLinks } from '../src/commitLinks.js';
import { dedupeSessions } from '../src/connectors/dedupe.js';
import type { AgentSessionEvent } from '../src/events.js';
import { computeStats } from '../src/stats.js';

const commit = (over: Partial<AttributedCommit> = {}): AttributedCommit => ({
  kind: 'commit', repo: 'app', repoKey: 'root:aaa', sha: 'a1', subject: 'fix: Handle the empty list', authorName: 'Ada Example',
  authorEmail: 'ada@example.com', authoredAt: '2026-05-01T12:00:00Z', isMerge: false, coAuthors: [], files: [],
  owner: 'you', mode: 'solo', agents: [], models: [], customModels: [], ...over,
});

describe('sessionsFromCommitLinks', () => {
  it('builds one Claude session per id, from the earliest linked commit to the latest, in the first commit\'s repo', () => {
    const s = sessionsFromCommitLinks([
      commit({ sha: 'b', authoredAt: '2026-05-01T14:00:00+02:00', claudeSessions: ['session_X'], repo: 'web', repoKey: 'root:web' }),
      commit({ sha: 'a', authoredAt: '2026-05-01T13:30:00Z', claudeSessions: ['session_X'] }),
      commit({ sha: 'c', authoredAt: '2026-05-01T11:00:00Z', claudeSessions: ['session_X', 'session_Y'], repo: 'web', repoKey: 'root:web' }),
    ]);
    expect(s).toHaveLength(2);
    expect(s.find((x) => x.sessionId === 'session_X')).toMatchObject({
      source: 'commit-link', agent: 'Claude', topLevel: true, model: null, project: 'root:web',
      startedAt: '2026-05-01T11:00:00.000Z', endedAt: '2026-05-01T13:30:00.000Z',
    });
    expect(s[0]!.prompts).toBeUndefined();
  });

  it('a teammate\'s commit with a link makes no session', () => {
    expect(sessionsFromCommitLinks([commit({ owner: 'other', claudeSessions: ['session_X'] })])).toEqual([]);
  });

  it('counts in sessions, agent mix and hours; a one-commit session adds no hours; prompt and model figures ignore them', () => {
    const sessions = sessionsFromCommitLinks([
      commit({ sha: 'a', authoredAt: '2026-05-01T10:00:00Z', claudeSessions: ['session_X'] }),
      commit({ sha: 'b', authoredAt: '2026-05-01T12:00:00Z', claudeSessions: ['session_X'] }),
      commit({ sha: 'c', authoredAt: '2026-06-01T12:00:00Z', claudeSessions: ['session_Y'] }),
    ]);
    const st = computeStats({ year: 2026, commits: [], sessions, caveats: [] });
    expect(st.agentSessions).toMatchObject({ count: 2, byAgent: { Claude: 2 } });
    expect(st.studioTime).toEqual({ topHours: 2, allHours: null });
    expect(st.orchestra?.top.peak).toBe(1);
    expect(st.prompts).toBeNull();
    expect(st.modelDebuts).toEqual([]);
  });
});

describe('band roles with commit-link sessions', () => {
  it('sessions with no known first prompt never make a band-role row, however many there are', () => {
    const sessions = sessionsFromCommitLinks(
      Array.from({ length: 12 }, (_, i) => commit({ sha: `s${i}`, authoredAt: `2026-05-${String(i + 1).padStart(2, '0')}T12:00:00Z`, claudeSessions: [`session_N${i}`] })),
    );
    const st = computeStats({ year: 2026, commits: [], sessions, caveats: [] });
    expect(st.bandRoles).toEqual([]);
    expect(st.bandGuests).toEqual([{ agent: 'Claude', sessions: 12 }]);
  });
});

describe('dedupeSessions with commit-link sessions', () => {
  const file: AgentSessionEvent = {
    kind: 'agent_session', source: 'file', agent: 'Claude', sessionId: 'cse_X', startedAt: '2026-05-01T09:00:00Z',
    endedAt: '2026-05-01T11:00:00Z', outputTokens: null, model: 'claude-x', project: 'app', topLevel: true, prompts: 4,
  };
  const linked = sessionsFromCommitLinks([
    commit({ sha: 'a', authoredAt: '2026-05-01T10:00:00Z', claudeSessions: ['session_X'] }),
    commit({ sha: 'b', authoredAt: '2026-05-01T15:00:00Z', claudeSessions: ['session_X'] }),
  ]);

  it('an id already in a sessions file is one session, and the file\'s record is kept unchanged, in either order', () => {
    expect(dedupeSessions([file, ...linked])).toEqual([file]);
    expect(dedupeSessions([...linked, file])).toEqual([file]);
  });
});
