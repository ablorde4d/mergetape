import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import type { AgentSessionEvent, AgentSessionSource } from '../src/events.js';
import { diagnoseNoAgent } from '../src/noAgent.js';

let n = 0;
const commit = (authoredAt: string, mode: AttributedCommit['mode'] = 'solo', owner: AttributedCommit['owner'] = 'you'): AttributedCommit => ({
  kind: 'commit', repo: 'example-app', sha: `${++n}`.padStart(40, '0'), subject: 'feat: example', authorName: 'Ada Example',
  authorEmail: 'ada@example.com', authoredAt, isMerge: false, coAuthors: [], files: [], owner, mode,
  agents: mode === 'solo' ? [] : ['Claude'], models: [], customModels: [],
});
const session = (source: AgentSessionSource, startedAt: string): AgentSessionEvent => ({
  kind: 'agent_session', source, agent: 'Claude', sessionId: `s${++n}`, startedAt, endedAt: startedAt, outputTokens: null, model: null, project: null,
});

/** `before` solo commits in September, `after` solo commits in November, `agent` with-agent commits in November. */
function commits(before: number, after: number, agent: number): AttributedCommit[] {
  return [
    ...Array.from({ length: before }, () => commit('2026-09-15T10:00:00-07:00')),
    ...Array.from({ length: after }, () => commit('2026-11-15T10:00:00+02:00')),
    ...Array.from({ length: agent }, () => commit('2026-11-16T10:00:00Z', 'with-agent')),
  ];
}

describe('diagnoseNoAgent', () => {
  it('logs that start late: the share predating the earliest log, its date, and the Claude Code retention hint', () => {
    const d = diagnoseNoAgent({
      commits: commits(4, 6, 10),
      sessions: [session('claude-code', '2026-11-02T09:00:00Z'), session('claude-code', '2026-10-12T08:00:00Z'), session('codex', '2026-11-20T08:00:00Z')],
      agentsRead: true,
    });
    expect(d.predating).toBe(4);
    expect(d.noAgent).toBe(10);
    expect(d.caveats.map((c) => c.text)).toEqual([
      "40% of commits with no agent on record predate your earliest agent log (Oct 12). Claude Code keeps 30 days of logs by default; agentsview or Claude Code's `cleanupPeriodDays` setting keep a full year",
    ]);
    expect(d.summary).toBe('Agent logs start: Claude Code Oct 12 · Codex Nov 20; 40% of your commits with no agent on record predate them');
  });

  it('agentsview as the source: no Claude Code hint', () => {
    const d = diagnoseNoAgent({ commits: commits(4, 6, 10), sessions: [session('agentsview', '2026-10-12T08:00:00Z')], agentsRead: true });
    expect(d.caveats).toHaveLength(1);
    expect(d.caveats[0]!.text).toMatch(/^40% of commits with no agent on record predate your earliest agent log \(Oct 12\)\. /);
    expect(d.caveats[0]!.text).not.toMatch(/Claude Code|cleanupPeriodDays/);
    expect(d.caveats[0]!.text).toContain('`mergetape export`');
  });

  it('compares instants, not text: a commit at 23:30 -05:00 is after a session at 03:00 Z the next day', () => {
    const d = diagnoseNoAgent({
      commits: [commit('2026-10-11T23:30:00-05:00'), commit('2026-10-11T21:00:00-05:00')],
      sessions: [session('codex', '2026-10-12T03:00:00Z')],
      agentsRead: true,
    });
    expect(d.predating).toBe(1);
  });

  it('just under 20% predating: no predate caveat; 20% exactly: one', () => {
    const under = diagnoseNoAgent({ commits: commits(19, 81, 900), sessions: [session('codex', '2026-10-12T08:00:00Z')], agentsRead: true });
    expect(under.caveats).toEqual([]);
    const at = diagnoseNoAgent({ commits: commits(20, 80, 900), sessions: [session('codex', '2026-10-12T08:00:00Z')], agentsRead: true });
    expect(at.caveats.map((c) => c.text)).toEqual([expect.stringMatching(/^20% of commits with no agent on record predate/)]);
  });

  it('no agent logs read: --no-agents and none found each say so, and the general caveat stays out', () => {
    const off = diagnoseNoAgent({ commits: commits(0, 10, 0), sessions: [], agentsRead: false });
    expect(off.caveats.map((c) => c.text)).toEqual(['Agent sessions were not read (--no-agents), so agent work without a co-author line could not be credited']);
    expect(off.summary).toBeNull();
    const none = diagnoseNoAgent({ commits: commits(0, 10, 0), sessions: [], agentsRead: true });
    expect(none.caveats.map((c) => c.text)).toEqual(['No agent sessions were found, so agent work without a co-author line could not be credited']);
  });

  it('a high share with logs that reach back: the general caveat', () => {
    const d = diagnoseNoAgent({ commits: commits(0, 7, 13), sessions: [session('claude-code', '2026-01-03T08:00:00Z')], agentsRead: true });
    expect(d.predating).toBe(0);
    expect(d.caveats.map((c) => c.text)).toEqual([
      '35% of your commits have no agent on record: hand-written code, agent edits you committed yourself, tools that leave no log, or another machine (`mergetape export` there)',
    ]);
  });

  it('the general caveat stays out when the predate caveat fires', () => {
    const d = diagnoseNoAgent({ commits: commits(5, 5, 0), sessions: [session('codex', '2026-10-12T08:00:00Z')], agentsRead: true });
    expect(d.caveats).toHaveLength(1);
    expect(d.caveats[0]!.text).toMatch(/predate/);
  });

  it('below both thresholds: no caveat', () => {
    const d = diagnoseNoAgent({ commits: commits(0, 29, 71), sessions: [session('claude-code', '2026-01-03T08:00:00Z')], agentsRead: true });
    expect(d.caveats).toEqual([]);
    expect(d.summary).toBe('Agent logs start: Claude Code Jan 3; 0% of your commits with no agent on record predate them');
  });

  it('no commits without an agent: nothing to explain, even with no logs read', () => {
    const d = diagnoseNoAgent({ commits: commits(0, 0, 5), sessions: [], agentsRead: false });
    expect(d).toMatchObject({ summary: null, caveats: [], noAgent: 0 });
  });

  it("others' commits and agent-authored ones don't count as yours with no agent", () => {
    const d = diagnoseNoAgent({
      commits: [commit('2026-03-01T10:00:00Z', 'solo', 'other'), commit('2026-03-01T10:00:00Z', 'agent-authored'), commit('2026-03-01T10:00:00Z', 'with-agent')],
      sessions: [],
      agentsRead: true,
    });
    expect(d.caveats).toEqual([]);
  });

  it('caveats carry dates and percentages only: nothing in detail', () => {
    for (const sessions of [[], [session('claude-code', '2026-10-12T08:00:00Z')], [session('file', '2026-01-01T08:00:00Z')]]) {
      for (const c of diagnoseNoAgent({ commits: commits(5, 5, 0), sessions, agentsRead: true }).caveats) {
        expect(c.detail).toBeUndefined();
        expect(c.text).not.toMatch(/example-app|ada@|\/home\//);
      }
    }
  });
});
