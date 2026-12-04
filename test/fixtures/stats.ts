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
    caveats: ['private-repo: history is shallow', 'project /home/u/clientco skipped'],
  };
}
