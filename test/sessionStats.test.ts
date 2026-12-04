import { describe, expect, it } from 'vitest';
import type { AgentSessionEvent } from '../src/events.js';
import { peakConcurrency, promptStats, summedHours } from '../src/sessionStats.js';
import { computeStats } from '../src/stats.js';

let n = 0;
function s(startedAt: string, endedAt: string | null, over: Partial<AgentSessionEvent> = {}): AgentSessionEvent {
  n++;
  return {
    kind: 'agent_session', source: 'agentsview', agent: 'Claude', sessionId: `s${n}`, startedAt, endedAt,
    outputTokens: null, model: null, project: null, ...over,
  };
}

describe('peakConcurrency', () => {
  it('sweeps start/end points; sessions that only touch are not concurrent', () => {
    const p = peakConcurrency([
      s('2026-03-01T10:00:00Z', '2026-03-01T11:00:00Z'),
      s('2026-03-01T11:00:00Z', '2026-03-01T12:00:00Z'),
      s('2026-04-02T09:00:00Z', '2026-04-02T12:00:00Z'),
      s('2026-04-02T10:00:00Z', '2026-04-02T11:00:00Z'),
      s('2026-04-02T10:30:00Z', '2026-04-02T10:45:00Z'),
    ]);
    expect(p).toEqual({ peak: 3, date: '2026-04-02' });
  });

  it('caps a session at 12 hours, ignores sessions without an end, and ties to the earliest peak', () => {
    const p = peakConcurrency([
      s('2026-01-01T00:00:00Z', '2026-01-05T00:00:00Z'),
      s('2026-01-02T00:00:00Z', '2026-01-02T01:00:00Z'),
      s('2026-02-01T00:00:00Z', null),
      s('2026-02-01T00:00:00Z', '2026-02-01T01:00:00Z'),
    ]);
    expect(p).toEqual({ peak: 1, date: '2026-01-01' });
    expect(peakConcurrency([])).toBeNull();
  });
});

describe('summedHours', () => {
  it('adds durations (each capped at 12 h), overlapping or not', () => {
    expect(summedHours([
      s('2026-03-01T10:00:00Z', '2026-03-01T11:00:00Z'),
      s('2026-03-01T10:30:00Z', '2026-03-01T11:00:00Z'),
      s('2026-03-02T00:00:00Z', '2026-03-04T00:00:00Z'),
      s('2026-03-05T00:00:00Z', null),
    ])).toBe(13.5);
  });
});

describe('promptStats', () => {
  it('sums prompts over sessions that report them, per day of the year so far', () => {
    expect(promptStats([s('2026-01-01T00:00:00Z', null, { prompts: 30 }), s('2026-01-02T00:00:00Z', null, { prompts: 10 }), s('2026-01-03T00:00:00Z', null)], 2026, new Date('2026-01-11T00:00:00Z'))).toEqual({ total: 40, perDay: 4 });
    expect(promptStats([s('2026-01-01T00:00:00Z', null)], 2026, new Date('2026-02-01T00:00:00Z'))).toBeNull();
  });
});

describe('computeStats: top-level vs including subagents', () => {
  const sessions = [
    s('2026-03-01T10:00:00Z', '2026-03-01T12:00:00Z', { prompts: 5 }),
    s('2026-03-01T10:00:00Z', '2026-03-01T11:00:00Z', { prompts: 3 }),
    s('2026-03-01T10:15:00Z', '2026-03-01T10:45:00Z', { topLevel: false, prompts: 1 }),
    s('2026-03-01T10:20:00Z', '2026-03-01T10:40:00Z', { topLevel: false, prompts: 1 }),
  ];
  const st = computeStats({ year: 2026, commits: [], sessions, caveats: [], now: new Date('2026-01-09T00:00:00Z') });

  it('keeps the v0.1 numbers on top-level sessions only', () => {
    expect(st.agentSessions).toMatchObject({ count: 2, hours: 2 });
  });

  it('reports peaks, summed hours and prompts both ways', () => {
    expect(st.orchestra).toEqual({ top: { peak: 2, date: '2026-03-01' }, all: { peak: 4, date: '2026-03-01' } });
    expect(st.studioTime).toEqual({ topHours: 3, allHours: 3.8 });
    expect(st.prompts).toEqual({ total: 8, perDay: 1 });
  });

  it('leaves the "with subagents" figures out when only the direct log readers were the source', () => {
    const direct = sessions.map((x) => ({ ...x, source: 'claude-code' as const, topLevel: undefined }));
    const d = computeStats({ year: 2026, commits: [], sessions: direct, caveats: [], now: new Date('2026-01-09T00:00:00Z') });
    expect(d.orchestra).toEqual({ top: { peak: 4, date: '2026-03-01' }, all: null });
    expect(d.studioTime).toEqual({ topHours: 3.8, allHours: null });
  });
});
