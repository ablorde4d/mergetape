import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { displayPath, main } from '../src/cli.js';
import type { AgentSessionEvent } from '../src/events.js';
import { toExportRecord } from '../src/export.js';
import { makeSessionsFileConnector } from '../src/connectors/sessionsFile.js';
import { makeRepo } from './helpers/fixtureRepo.js';

function capture() {
  let out = '';
  let err = '';
  return {
    io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((err += s), true) } },
    get out() { return out; },
    get err() { return err; },
  };
}

describe('displayPath', () => {
  it('prints a path inside the run folder relative to it, and any other path as given', () => {
    const cwd = join(sep, 'home', 'ada', 'CANARY-PRIVATE-REPO');
    expect(displayPath(cwd, join(cwd, 'mergetape-2026', 'index.html'))).toBe(`.${sep}${join('mergetape-2026', 'index.html')}`);
    expect(displayPath(cwd, cwd)).toBe('.');
    expect(displayPath(cwd, join(cwd, '..foo'))).toBe(`.${sep}..foo`);
    const outside = join(sep, 'tmp', 'deck');
    expect(displayPath(cwd, outside)).toBe(outside);
    expect(displayPath(cwd, join(cwd, '..'))).toBe(join(sep, 'home', 'ada'));
  });
});

describe('the summary names output folders without the folders above where you ran it', () => {
  it('a deck written inside the run folder is printed relative to it', async () => {
    const repo = await makeRepo([
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-03-01T10:00:00+00:00', message: 'feat: one', files: { 'a.txt': '1' } },
    ]);
    const c = capture();
    const code = await main(
      ['--repo', repo, '--year', '2026', '--name', 'Ada Example', '--email', 'ada@example.com', '--no-github', '--no-agents', '--no-video', '--out', 'deck'],
      { HOME: repo },
      c.io,
      { cwd: repo, agentsview: async () => null },
    );
    expect(code).toBe(0);
    expect(c.out).toContain(`Wrote .${sep}${join('deck', 'index.html')} and`);
    expect(c.out).toContain(`PNG cards in .${sep}${join('deck', 'cards')}`);
    expect(c.out).not.toContain(repo);
  });

  it('an export file written inside the run folder is printed relative to it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-export-rel-'));
    const c = capture();
    expect(await main(['export', '--year', '2026', '--out', 'laptop.jsonl', '--no-agentsview'], { HOME: dir }, c.io, { cwd: dir })).toBe(0);
    expect(readFileSync(join(dir, 'laptop.jsonl'), 'utf8')).toBe('');
    expect(c.out).toContain(`Wrote 0 sessions from 2026 to .${sep}laptop.jsonl`);
    expect(c.out).not.toContain(dir);
  });
});

describe('mergetape export: who started each session', () => {
  const session = (over: Partial<AgentSessionEvent> = {}): AgentSessionEvent => ({
    kind: 'agent_session', source: 'agentsview', agent: 'Codex', sessionId: 'cx', startedAt: '2026-05-01T11:00:00Z',
    endedAt: '2026-05-01T13:00:00Z', outputTokens: 1, model: null, project: 'app', ...over,
  });

  it('writes launchedBy when the source recorded it, and leaves it out when unknown', () => {
    for (const launch of ['you', 'agent', 'auto'] as const) expect(toExportRecord(session({ launch }), [], 'm').launchedBy).toBe(launch);
    expect('launchedBy' in toExportRecord(session(), [], 'm')).toBe(false);
  });

  it('a sessions file made by export reads back with the same launch, so the factory card sees it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-export-launch-'));
    const file = join(dir, 'laptop.jsonl');
    const sessions = [session({ sessionId: 'a', launch: 'you' }), session({ sessionId: 'b', launch: 'agent', topLevel: false }), session({ sessionId: 'c', launch: 'auto' }), session({ sessionId: 'd' })];
    writeFileSync(file, sessions.map((s) => JSON.stringify(toExportRecord(s, [], 'm'))).join('\n'));
    const ctx = { year: 2026, repos: [], identity: { names: [], emails: [], githubLogins: [] }, home: dir, env: {}, caveat: () => {} };
    const back = (await makeSessionsFileConnector([file]).collect(ctx)) as AgentSessionEvent[];
    expect(back.map((s) => [s.sessionId, s.launch])).toEqual([['a', 'you'], ['b', 'agent'], ['c', 'auto'], ['d', undefined]]);
  });
});
