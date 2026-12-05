import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.js';
import { main } from '../src/cli.js';
import { makeRepo } from './helpers/fixtureRepo.js';

const ada = { author: 'Ada Example', email: 'ada@example.com' };
const link = (id: string) => `https://claude.ai/code/session_${id}`;
const IDS = ['LinkAaa111', 'LinkBbb222', 'LinkCcc333', 'LinkDdd444'];

function capture() {
  let out = '';
  return { io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((out += s), true) } }, get out() { return out; } };
}

async function setup() {
  const base = mkdtempSync(join(tmpdir(), 'mergetape-links-'));
  const repo = await makeRepo([
    { ...ada, date: '2025-12-30T10:00:00+00:00', message: `feat: last year\n\nClaude-Session: ${link(IDS[3]!)}`, files: { 'z.ts': '1' } },
    { ...ada, date: '2026-03-01T10:00:00+00:00', message: `feat: one\n\nWork from ${link(IDS[0]!)} today.`, files: { 'a.ts': '1' } },
    { ...ada, date: '2026-03-01T12:00:00+00:00', message: `feat: two\n\nClaude-Session: ${link(IDS[0]!)}`, files: { 'b.ts': '1' } },
    { ...ada, date: '2026-03-02T12:00:00+00:00', message: `feat: three\n\nClaude-Session: ${link(IDS[1]!)}`, files: { 'c.ts': '1' } },
    { ...ada, date: '2026-03-03T12:00:00+00:00', message: 'feat: four', files: { 'd.ts': '1' } },
    { author: 'Bob Sample', email: 'bob@example.com', date: '2026-03-04T12:00:00+00:00', message: `feat: five\n\nClaude-Session: ${link(IDS[2]!)}`, files: { 'e.ts': '1' } },
  ]);
  const sessionsFile = join(base, 'sessions.jsonl');
  writeFileSync(sessionsFile, `${JSON.stringify({ agent: 'Claude', id: `cse_${IDS[1]}`, startedAt: '2026-03-02T11:00:00Z', endedAt: '2026-03-02T13:00:00Z', project: 'app' })}\n`);
  const args = [
    '--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agentsview', '--no-video', '--sessions-file', sessionsFile,
  ];
  return { base, args, home: join(base, 'home') };
}

describe('Claude cloud sessions from commit links, end to end', () => {
  it('counts only your this-year sessions not already in a sessions file, and credits the linked commits to Claude', { timeout: 60_000 }, async () => {
    const { base, args, home } = await setup();
    const c = capture();
    expect(await main([...args, '--out', join(base, 'out')], { HOME: home }, c.io, {})).toBe(0);
    expect(c.out).toContain('commit-links: 1');
    expect(c.out).toContain('1 Claude cloud session found only from links in your commits; their hours run from first to last commit, so they undercount');
    expect(c.out).toMatch(/4 commits: 3 with your agents/);
  });

  it('no session id or link reaches the page, the cards or the terminal at any level', { timeout: 120_000 }, async () => {
    const { base, args, home } = await setup();
    for (const level of ['minimal', 'standard', 'full']) {
      const c = capture();
      const out = join(base, `out-${level}`);
      let cards: Card[] = [];
      await main([...args, '--share', level, '--cards', 'all', '--out', out], { HOME: home }, c.io, { onCards: (cs) => (cards = cs) });
      expect(cards.length).toBeGreaterThan(0);
      const page = readFileSync(join(out, 'index.html'), 'utf8');
      for (const text of [c.out, page, JSON.stringify(cards)]) {
        for (const id of IDS) expect(text).not.toContain(id);
        expect(text).not.toContain('claude.ai/code');
      }
    }
  });
});
