import type { YearStats } from '../../src/stats.js';

/** A full YearStats whose sensitive fields hold canary strings that must never reach a minimal output. */
export const CANARIES = [
  'ACME-CORP-SECRET', 'customer-x', 'private-repo', '/home/u/clientco', 'deadbeefcafe',
  'CANARY-MODEL', 'CANARY-AGENT', 'CANARY-TOOL', 'CANARY-TICKET-TITLE', 'CANARY-TICKET-PROJECT',
];

export function sensitiveStats(): YearStats {
  return {
    year: 2026,
    commits: { total: 15400, solo: 3814, withAgents: 11586, agentAuthored: 0, unattributedAgent: 12, unnamedAgent: 400 },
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
    repoCount: 1,
    agentSessions: { count: 1200, hours: 2400.5, byAgent: { Claude: 1000, Codex: 200, 'CANARY-TOOL': 3 }, outputTokens: 123456789 },
    minutesPerCommit: 34,
    daysElapsed: 338,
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
  factory: {
    you: { sessions: 1200, hours: 5400.2 }, agent: { sessions: 3000, hours: 2500.5 }, auto: { sessions: 800, hours: 900 }, unknown: { sessions: 50, hours: 300 },
    typedPrompts: 48000, agentPrompts: 9100,
  },
  prompts: { total: 48000, perDay: 142 },
  lines: { written: 812345, deleted: 402311 },
  bSides: 23,
  bandRoles: [
    { agent: 'Claude', sessions: 900, medianMinutes: 42.5, medianPrompts: 7, shares: { plan: 20, build: 35, fix: 25, review: 5, test: 10 }, role: 'build' },
    { agent: 'CANARY-TOOL', sessions: 30, medianMinutes: 12, medianPrompts: 2, shares: { plan: 0, build: 0, fix: 80, review: 0, test: 0 }, role: 'fix' },
  ],
  bandGuests: [{ agent: 'Antigravity', sessions: 8 }, { agent: 'CANARY-GUEST', sessions: 3 }],
  magnumOpus: {
    key: 'ACME-CORP-SECRET-42', commits: 310, sessions: 88, first: '2026-04-01', last: '2026-07-15', weeks: 16,
    weekly: [4, 12, 30, 26, 18, 40, 52, 33, 20, 25, 61, 44, 30, 12, 8, 3],
    title: 'CANARY-TICKET-TITLE settings rework', project: 'CANARY-TICKET-PROJECT',
  },
  tickets: {
    completed: 120, withAgents: 84, medianDays: 3.5, timed: 110, fromCreated: 10, bugs: 40, features: 60,
    projects: [{ name: 'CANARY-TICKET-PROJECT', tickets: 70 }, { name: 'Web', tickets: 50 }],
  },
  projects: {
    source: 'repos', total: 7,
    rows: [
      { name: 'private-repo', public: false, commits: 9000, agentShare: 80, firstMonth: 1, lastMonth: 12, leadAgent: 'Claude' },
      { name: 'open-tool', public: true, commits: 4000, agentShare: 60, firstMonth: 3, lastMonth: 7, leadAgent: 'CANARY-AGENT' },
      { name: 'ACME-CORP-SECRET-site', public: false, commits: 2400, agentShare: 0, firstMonth: 5, lastMonth: 5, leadAgent: null },
    ],
  },
  reviews: { given: 1532, agentReviewedPrs: [{ agent: 'Copilot', prs: 210 }, { agent: 'Codex', prs: 1 }, { agent: 'CANARY-AGENT', prs: 3 }] },
  musician: { id: 'duo', runnerUp: 'conductor' },
  musicianScores: [{ id: 'duo', score: 1.25 }, { id: 'conductor', score: 1.1 }, { id: 'night', score: 1.02 }],
  monthly: [800, 900, 2100, 1500, 1400, 1300, 1200, 1250, 1350, 1300, 1200, 1100],
  hourly: [120, 300, 280, 150, 50, 10, 5, 20, 400, 900, 1100, 1200, 800, 900, 1000, 1100, 1050, 900, 700, 600, 800, 1000, 1400, 600],
  biggestWeek: [
    { date: '2026-03-07', commits: 30 }, { date: '2026-03-08', commits: 12 }, { date: '2026-03-09', commits: 80 }, { date: '2026-03-10', commits: 120 },
    { date: '2026-03-11', commits: 60 }, { date: '2026-03-12', commits: 70 }, { date: '2026-03-13', commits: 40 },
  ],
  agentCommits: [{ agent: 'Claude', commits: 10_200 }, { agent: 'Codex', commits: 1_300 }, { agent: 'CANARY-AGENT', commits: 86 }],
  spend: { usd: 163_912.44, savedUsd: 1_204_331.9, unpricedModels: 2, priceDate: '2026-12-04' },
  caveats: ['private-repo: history is shallow', 'project /home/u/clientco skipped'],
  };
}
