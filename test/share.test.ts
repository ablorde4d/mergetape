import { describe, expect, it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { filterStats, isShareLevel, SHARE_LEVELS } from '../src/share.js';
import { CANARIES, sensitiveStats } from './fixtures/stats.js';

const leaks = (text: string) => CANARIES.filter((c) => text.includes(c));

describe('filterStats (G0: the only way to shareable data)', () => {
  it('minimal: no canary survives the filter or the cards', () => {
    const f = filterStats(sensitiveStats(), 'minimal');
    expect(leaks(JSON.stringify(f))).toEqual([]);
    expect(leaks(JSON.stringify(buildCards(f, { displayName: 'Ada Example', drop: [] })))).toEqual([]);
  });

  it('minimal: keeps counts, credits, streaks and the time (not place) of the latest night; drops tokens', () => {
    const f = filterStats(sensitiveStats(), 'minimal');
    expect(f.commits.total).toBe(15400);
    expect(f.latestNight).toEqual({ localTime: '03:12', date: '2026-05-04' });
    expect(f.agentSessions).toEqual({ count: 1200, hours: 2400.5, byAgent: { Claude: 1000, Codex: 200, Other: 3 } });
    expect(f.agentsCredited).toEqual(['Claude', 'Codex']);
    expect(f.topModels.map((m) => m.model)).toEqual(['Claude Opus 5.5', 'gpt-5-codex', 'llama3.3']);
    expect(f.repos).toBeUndefined();
    expect(f.bandRoles.map((r) => r.agent)).toEqual(['Claude']);
    expect(f.magnumOpus).toEqual({ commits: 310, sessions: 88, first: '2026-04-01', last: '2026-07-15', weeks: 16 });
    expect(f.musician).toEqual({ id: 'duo', runnerUp: 'conductor' });
    expect(f.topAreas).toBeUndefined();
    expect(f.caveats).toBeUndefined();
    expect(JSON.stringify(f)).not.toContain('123456789');
  });

  it('standard: adds repo names and code areas, still no paths, shas or tokens', () => {
    const f = filterStats(sensitiveStats(), 'standard');
    const text = JSON.stringify(f);
    expect(text).toContain('private-repo');
    expect(text).toContain('customer-x');
    expect(text).not.toContain('/home/u/clientco');
    expect(text).not.toContain('deadbeefcafe');
    expect(text).not.toContain('123456789');
    expect(text).not.toContain('SUBJECT-ONLY-CANARY');
    expect(f.openingClosing).toEqual({ opening: { date: '2026-01-02', time: '09:15' }, closing: { date: '2026-12-03', time: '18:40' } });
    expect(f.latestNight).toEqual({ localTime: '03:12', date: '2026-05-04', repo: 'private-repo' });
    expect(f.agentsCredited).toContain('CANARY-AGENT');
    expect(f.topModels.map((m) => m.model)).toContain('CANARY-MODEL 9');
    expect(f.agentSessions!.byAgent['CANARY-TOOL']).toBe(3);
    expect(f.bandRoles.map((r) => r.agent)).toEqual(['Claude', 'CANARY-TOOL']);
    expect(f.magnumOpus!.key).toBe('ACME-CORP-SECRET-42');
  });

  it('full: everything, spend included only with showSpend', () => {
    const s = sensitiveStats();
    const { level, ...rest } = filterStats(s, 'full', { showSpend: true });
    expect(level).toBe('full');
    expect(rest).toEqual(s);
    const { spend, ...noSpend } = s;
    expect(spend).not.toBeNull();
    const { level: _l, ...gated } = filterStats(s, 'full');
    expect(gated).toEqual(noSpend);
  });

  it.each(['minimal', 'standard', 'full'] as const)('%s: spend is absent without showSpend and present with it', (level) => {
    expect(filterStats(sensitiveStats(), level)).not.toHaveProperty('spend');
    expect(JSON.stringify(filterStats(sensitiveStats(), level))).not.toContain('163912');
    expect(filterStats(sensitiveStats(), level, { showSpend: true }).spend).toEqual(sensitiveStats().spend);
  });

  it('copies data so later changes to the raw stats cannot reach the filtered copy', () => {
    const s = sensitiveStats();
    const f = filterStats(s, 'minimal');
    s.agentsCredited.push('ACME-CORP-SECRET');
    s.latestNight!.localTime = 'ACME-CORP-SECRET';
    expect(leaks(JSON.stringify(f))).toEqual([]);
  });

  it('knows its levels', () => {
    expect(SHARE_LEVELS).toEqual(['minimal', 'standard', 'full']);
    expect(isShareLevel('standard')).toBe(true);
    expect(isShareLevel('bogus')).toBe(false);
  });

  it('raw stats cannot be passed to buildCards (type-level)', () => {
    const raw = sensitiveStats();
    // @ts-expect-error raw YearStats are not Shareable; they must go through filterStats
    expect(() => buildCards(raw, { displayName: 'x', drop: [] })).not.toThrow();
  });
});
