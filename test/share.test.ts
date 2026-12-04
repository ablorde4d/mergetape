import { describe, expect, it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { filterStats, isKnownModelLabel, isShareLevel, SHARE_LEVELS } from '../src/share.js';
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
    expect(f.topModels.map((m) => m.model)).toEqual(['Claude Opus 5.5', 'GPT-5 Codex', 'Llama 3.3']);
    expect(f.repos).toBeUndefined();
    expect(f.bandRoles.map((r) => r.agent)).toEqual(['Claude']);
    expect(f.magnumOpus).toEqual({ commits: 310, sessions: 88, first: '2026-04-01', last: '2026-07-15', weeks: 16, weekly: sensitiveStats().magnumOpus!.weekly });
    expect(f.agentCommits.map((a) => a.agent)).toEqual(['Claude', 'Codex']);
    expect(f.musician).toEqual({ id: 'duo', runnerUp: 'conductor' });
    expect(f.topAreas).toBeUndefined();
    expect(f.caveats).toBeUndefined();
    expect(JSON.stringify(f)).not.toContain('123456789');
  });

  it('reviews: counts, and agent names from the built-in list only below full', () => {
    expect(filterStats(sensitiveStats(), 'minimal').reviews).toEqual({ given: 1532, agentReviewedPrs: [{ agent: 'Copilot', prs: 210 }, { agent: 'Codex', prs: 1 }] });
    expect(filterStats(sensitiveStats(), 'standard').reviews!.agentReviewedPrs.map((r) => r.agent)).toEqual(['Copilot', 'Codex']);
    expect(filterStats(sensitiveStats(), 'full').reviews!.agentReviewedPrs).toHaveLength(3);
  });

  it('tickets: counts at minimal, project names from standard, the opus ticket title only at full', () => {
    const min = filterStats(sensitiveStats(), 'minimal');
    expect(min.tickets).toEqual({ completed: 120, withAgents: 84, medianDays: 3.5, timed: 110, fromCreated: 10, bugs: 40, features: 60 });
    const std = filterStats(sensitiveStats(), 'standard');
    expect(std.tickets!.projects).toEqual(sensitiveStats().tickets!.projects);
    expect(std.magnumOpus).toMatchObject({ key: 'ACME-CORP-SECRET-42', project: 'CANARY-TICKET-PROJECT' });
    expect(JSON.stringify(std)).not.toContain('CANARY-TICKET-TITLE');
    expect(filterStats(sensitiveStats(), 'full').magnumOpus!.title).toBe('CANARY-TICKET-TITLE settings rework');
  });

  it('minimal: model labels outside the known vendor patterns become "another model"', () => {
    const st = sensitiveStats();
    st.topModels = [
      { model: 'Claude Opus 5.5', commits: 50 },
      { model: 'acme-internal-proxy', commits: 30 },
      { model: 'acme-finetune', commits: 20 },
      { model: 'gpt-6.2-sol', commits: 10 },
      { model: 'Claude Opus 5.5 @acme-gateway', commits: 4 },
      { model: 'Claude via acme-gw/claude-opus-5-5', commits: 3 },
    ];
    st.modelDebuts = [
      { model: 'acme-internal-proxy', date: '2026-01-05' },
      { model: 'Claude Fable 5.2', date: '2026-02-01' },
      { model: 'acme-finetune', date: '2026-02-09' },
      { model: 'Gemini 4 Neon', date: '2026-03-01' },
      { model: 'o4 Mini', date: '2026-03-02' },
      { model: 'GLM-5.2', date: '2026-03-03' },
    ];
    const f = filterStats(st, 'minimal');
    expect(f.topModels).toEqual([
      // Known names show as their public name only, so text around them (a gateway, a proxy) stays hidden.
      { model: 'Claude Opus 5.5', commits: 57 },
      { model: 'another model', commits: 50 },
      { model: 'GPT-6.2 Sol', commits: 10 },
    ]);
    // Each unknown model keeps its own row, renamed, so the card's count stays true.
    expect(f.modelDebuts).toEqual([
      { model: 'another model', date: '2026-01-05' },
      { model: 'Claude Fable 5.2', date: '2026-02-01' },
      { model: 'another model', date: '2026-02-09' },
      { model: 'Gemini 4 Neon', date: '2026-03-01' },
      { model: 'o4 Mini', date: '2026-03-02' },
      { model: 'GLM-5.2', date: '2026-03-03' },
    ]);
    expect(JSON.stringify(f)).not.toMatch(/acme/);
    expect(filterStats(st, 'standard').modelDebuts.map((d) => d.model)).toContain('acme-finetune');
  });

  it.each([
    ['Claude Opus 5.5', true], ['Claude Sonnet 4', true], ['Claude Haiku 5.5', true], ['Claude Fable 5.2', true], ['Claude Mythos 5', true],
    ['claude-opus-5-5', true], ['gpt-5-codex', true], ['GPT-6.2-sol', true], ['gemini-3.5-flash-lite', true], ['o3', true], ['o4-mini', true],
    ['llama3.3', true], ['z-ai/glm-5.2', true], ['DeepSeek V4 Flash', true], ['Qwen 3 Coder', true], ['Kimi K2', true], ['gemma-3-27b', true],
    ['codex', false], ['codex-mini', false], ['codex-auto-review', false],
    ['acme-internal-proxy', false], ['acme-finetune', false], ['acme-proxy-7', false], ['Claude', false], ['Claude Opus', false],
    ['gpt acme secret', false], ['o5', false], ['Gemini acme', false],
  ])('known model label %s → %s', (label, known) => {
    expect(isKnownModelLabel(label)).toBe(known);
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
