import type { YearStats } from '../../src/stats.js';

/** A full YearStats whose sensitive fields hold canary strings that must never reach a minimal output. */
export const CANARIES = [
  'ACME-CORP-SECRET', 'customer-x', 'private-repo', '/home/u/clientco', 'deadbeefcafe',
  'CANARY-MODEL', 'CANARY-AGENT', 'CANARY-TOOL',
];

export function sensitiveStats(): YearStats {
  return {
    year: 2026,
    commits: { total: 15400, solo: 3814, withAgents: 11586, agentAuthored: 0, unattributedAgent: 12 },
    agentsCredited: ['Claude', 'Codex', 'CANARY-AGENT'],
    topModels: [
      { model: 'Claude Opus 5.5', commits: 9000 },
      { model: 'gpt-5-codex', commits: 2000 },
      { model: 'llama3.3', commits: 10 },
      { model: 'CANARY-MODEL 9', commits: 5, custom: true },
    ],
    activeDays: 301,
    longestStreak: { days: 42, start: '2026-03-01', end: '2026-04-11' },
    busiestMonth: { month: 3, commits: 2100 },
    latestNight: { localTime: '03:12', date: '2026-05-04', repo: 'private-repo', sha: 'deadbeefcafe0000' },
    topLanguages: [
      { language: 'Python', commits: 9000 },
      { language: 'TypeScript', commits: 4000 },
    ],
    topAreas: [
      { path: 'customer-x', commits: 3000 },
      { path: 'ACME-CORP-SECRET', commits: 100 },
    ],
    repos: [{ name: 'private-repo', commits: 15400 }],
    agentSessions: { count: 1200, hours: 2400.5, byAgent: { Claude: 1000, Codex: 200, 'CANARY-TOOL': 3 }, outputTokens: 123456789 },
    minutesPerCommit: 34,
  biggestDay: { date: '2026-03-10', commits: 120 },
  goldenHour: { hour: 22, commits: 1400 },
  nightOwl: { commits: 900, pct: 6 },
  weeklyGrid: Array.from({ length: 53 }, (_, w) => Array.from({ length: 7 }, (_, d) => (w + d) % 5)),
  genre: [{ prefix: 'feat', pct: 40 }, { prefix: 'fix', pct: 30 }, { prefix: 'other', pct: 30 }],
  remixes: 14,
  openingClosing: {
    opening: { date: '2026-01-02', time: '09:15', subject: 'feat: ACME-CORP-SECRET kickoff' },
    closing: { date: '2026-12-03', time: '18:40', subject: 'fix: SUBJECT-ONLY-CANARY hotfix' },
  },
  modelDebuts: [{ model: 'Claude Opus 5', date: '2026-02-01' }, { model: 'Claude Opus 5.5', date: '2026-09-01' }],
  orchestra: { top: { peak: 9, date: '2026-10-14' }, all: { peak: 31, date: '2026-10-14' } },
  studioTime: { topHours: 5400.2, allHours: 9100.7 },
  prompts: { total: 48000, perDay: 142 },
  lines: { written: 812345, deleted: 402311 },
  bSides: 23,
  bandRoles: [
    { agent: 'Claude', sessions: 900, medianMinutes: 42.5, medianPrompts: 7, shares: { plan: 20, build: 35, fix: 25, review: 5, test: 10 }, role: 'build' },
    { agent: 'CANARY-TOOL', sessions: 30, medianMinutes: 12, medianPrompts: 2, shares: { plan: 0, build: 0, fix: 80, review: 0, test: 0 }, role: 'fix' },
  ],
  magnumOpus: { key: 'ACME-CORP-SECRET-42', commits: 310, sessions: 88, first: '2026-04-01', last: '2026-07-15', weeks: 16 },
  musician: { id: 'duo', runnerUp: 'conductor' },
  spend: { usd: 163_912.44, savedUsd: 1_204_331.9, unpricedModels: 2, priceDate: '2026-12-04' },
  caveats: ['private-repo: history is shallow', 'project /home/u/clientco skipped'],
  };
}
