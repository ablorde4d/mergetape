import { describe, expect, it } from 'vitest';
import { buildCards } from '../src/cards.js';
import { filterStats } from '../src/share.js';
import type { YearStats } from '../src/stats.js';
import { sensitiveStats } from './fixtures/stats.js';

const cards = (s: YearStats, level: 'minimal' | 'standard' | 'full' = 'minimal', drop: string[] = []) =>
  buildCards(filterStats(s, level), { displayName: 'Ada Example', drop });
const byId = (s: YearStats, level?: 'minimal' | 'standard' | 'full') => Object.fromEntries(cards(s, level).map((c) => [c.id, c]));

describe('buildCards', () => {
  it('hero: total with separators and the agent share', () => {
    expect(byId(sensitiveStats()).hero).toEqual({ id: 'hero', eyebrow: "MERGETAPE '26", big: '15,400', caption: 'commits · 75% feat. your agents' });
  });

  it('hero: agent-authored commits count toward the share; 0% shows just "commits"', () => {
    const s = sensitiveStats();
    s.commits = { total: 10, solo: 5, withAgents: 2, agentAuthored: 3, unattributedAgent: 0 };
    expect(byId(s).hero!.caption).toBe('commits · 50% feat. your agents');
    s.commits = { total: 1234, solo: 1234, withAgents: 0, agentAuthored: 0, unattributedAgent: 0 };
    expect(byId(s).hero).toMatchObject({ big: '1,234', caption: 'commits' });
  });

  it('feat: credits agents like guest artists', () => {
    expect(byId(sensitiveStats()).feat).toEqual({ id: 'feat', eyebrow: "THIS YEAR'S CREDITS", big: 'Ada Example', caption: '(feat. Claude, Codex)' });
  });

  it('models: #1 big, the rest in the caption', () => {
    expect(byId(sensitiveStats()).models).toEqual({ id: 'models', eyebrow: 'YOUR TOP MODELS', big: 'Claude Opus 5.5', caption: 'gpt-5-codex · llama3.3' });
  });

  it('lists the cards in story order, with areas only from standard up', () => {
    expect(cards(sensitiveStats()).map((c) => c.id)).toEqual([
      'hero', 'feat', 'models', 'agent-hours', 'streak', 'busiest-month', 'late-night', 'languages',
    ]);
    expect(cards(sensitiveStats(), 'standard').map((c) => c.id)).toContain('areas');
  });

  it('fills the other cards', () => {
    const c = byId(sensitiveStats(), 'standard');
    expect(c.streak).toMatchObject({ big: '42 days', caption: 'Mar 1 → Apr 11 · 301 active days in all' });
    expect(c['busiest-month']).toMatchObject({ big: 'March', caption: '2,100 commits' });
    expect(c['late-night']).toMatchObject({ big: '3:12 AM', caption: 'May 4 · private-repo' });
    expect(byId(sensitiveStats())['late-night']).toMatchObject({ caption: 'May 4' });
    expect(c.languages).toMatchObject({ big: 'Python', caption: 'TypeScript' });
    expect(c.areas).toMatchObject({ big: 'customer-x/', caption: 'ACME-CORP-SECRET/' });
    expect(c['agent-hours']).toMatchObject({ big: '2,401', caption: 'hours across 1,200 sessions · Claude 1,000 · Codex 200 · CANARY-TOOL 3' });
  });

  it('drops cards on request', () => {
    expect(cards(sensitiveStats(), 'minimal', ['late-night', 'models']).map((c) => c.id)).not.toContain('late-night');
    expect(cards(sensitiveStats(), 'minimal', ['late-night', 'models']).map((c) => c.id)).not.toContain('models');
  });

  it('omits cards with no data, including the hero at zero commits', () => {
    const s: YearStats = {
      ...sensitiveStats(),
      commits: { total: 0, solo: 0, withAgents: 0, agentAuthored: 0, unattributedAgent: 0 },
      agentsCredited: [], topModels: [], activeDays: 0, longestStreak: null, busiestMonth: null,
      latestNight: null, topLanguages: [], topAreas: [], repos: [], agentSessions: null,
    };
    expect(cards(s, 'full')).toEqual([]);
  });
});
