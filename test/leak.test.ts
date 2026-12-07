import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.js';
import { main, type Deps } from '../src/cli.js';
import { countAt } from '../src/render/countUp.js';
import type { Shot } from '../src/render/video.js';
import { subjectHash, subjectKey } from '../src/sessionCredit.js';
import { makeRepo, type FixtureCommit } from './helpers/fixtureRepo.js';

/**
 * End to end through main(): every free-text field gets a canary, and the page, the terminal output
 * and the built cards are scanned at minimal and standard. Nothing is masked before scanning.
 */
/** Never shared below full. */
const ALWAYS_PRIVATE = [
  'canary-subject', 'canary-branch', 'canary-first-prompt', 'canary-pr-title', 'canary-model-x', 'canary-project',
  'canary-parent', 'canary-repo-dir', 'canary-trunk', 'canary-prfile', 'canary-ticket-title',
];
/** Shared from standard: repo and folder names, and model labels from co-author lines. */
const MINIMAL_ONLY = ['canary-remote-repo', 'canary-local-dir', 'canary-coauthor-model', 'canary-area', 'canary-session-model', 'canary-gw-model'];
/** Ticket ids and custom agent names are allowed from standard. */
const STANDARD_OK = ['canarytix-77', 'canarytoolz', 'canary-ticket-project'];

function capture() {
  let out = '';
  return { io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((out += s), true) } }, get out() { return out; } };
}

const git = (cwd: string, args: string[]) => execFileSync('git', args, { cwd, stdio: 'ignore' });

/**
 * `partial`: the main repo is a blob-less clone, so lines of code come from your merged pull
 * requests' files on GitHub (with a canary title and file path) instead of local numstat.
 */
async function setup({ partial = false, tickets = 'csv' as 'csv' | 'jsonl' } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'mergetape-leak-'));
  // A tickets file whose opus ticket carries a title (full only) and a project (from standard).
  const ticketsFile = join(base, tickets === 'csv' ? 'tickets.csv' : 'tickets.jsonl');
  writeFileSync(
    ticketsFile,
    tickets === 'csv'
      ? 'Issue key,Summary,Issue Type,Assignee,Created,Resolved,Project name\n' +
          'CANARYTIX-77,"CANARY-TICKET-TITLE, settings",Bug,ada@example.com,01/Mar/26 9:00 AM,10/Mar/26 5:00 PM,canary-ticket-project\n' +
          'CANARYTIX-78,CANARY-TICKET-TITLE two,Story,ada@example.com,2026-03-01,2026-03-12,canary-ticket-project\n'
      : [
          { key: 'CANARYTIX-77', title: 'CANARY-TICKET-TITLE, settings', type: 'Bug', assignee: 'ada@example.com', createdAt: '2026-03-01', completedAt: '2026-03-10T17:00:00Z', project: 'canary-ticket-project' },
          { key: 'CANARYTIX-78', title: 'CANARY-TICKET-TITLE two', type: 'Story', assignee: 'ada@example.com', createdAt: '2026-03-01', completedAt: '2026-03-12', project: 'canary-ticket-project' },
        ].map((t) => JSON.stringify(t)).join('\n'),
  );
  const parent = join(base, 'CANARY-PARENT');
  mkdirSync(parent);
  const ada = { author: 'Ada Example', email: 'ada@example.com' };
  const commits: FixtureCommit[] = [
    { ...ada, date: '2026-01-02T01:00:00+00:00', message: OPENING, files: { 'a.ts': '1\n2\n' } },
    ...Array.from({ length: 6 }, (_, i): FixtureCommit => ({
      ...ada, date: `2026-03-0${i + 1}T10:00:00+00:00`, message: `fix: CANARYTIX-77 CANARY-SUBJECT ${i}`, files: { [`canary-area/b${i}.ts`]: 'x\n' },
    })),
    {
      ...ada, date: '2026-04-01T10:00:00+00:00', message: 'feat: proxy work\n\nCo-Authored-By: Claude (canary-coauthor-model) <noreply@anthropic.com>',
      files: { 'canary-area/p.ts': '1\n' },
    },
    {
      ...ada, date: '2026-04-02T10:00:00+00:00', message: 'feat: gateway work\n\nCo-Authored-By: Claude via canary-gw-model/claude-opus-5-5 <noreply@anthropic.com>',
      files: { 'canary-area/q.ts': '1' },
    },
    { ...ada, date: '2026-12-01T23:00:00+00:00', message: 'Revert "CANARY-SUBJECT closing"\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', files: { 'c.ts': '1' } },
  ];
  const made = await makeRepo(commits);
  const repo = join(parent, 'canary-repo-dir');
  renameSync(made, repo);
  // A trunk not called main or master puts the repo's name and branch in a caveat's detail (full only).
  git(repo, ['branch', '-m', 'main', 'canary-trunk']);
  git(repo, ['remote', 'add', 'origin', 'git@github.com:example-org/canary-remote-repo.git']);
  if (partial) git(repo, ['config', 'remote.origin.promisor', 'true']);

  // A second repo with no remote and an agent-authored commit: its folder name lands in a caveat's detail.
  const second = join(base, 'canary-local-dir');
  renameSync(await makeRepo([{ author: 'Claude', email: 'noreply@anthropic.com', date: '2026-05-01T10:00:00+00:00', message: 'chore: x', files: { 'd.ts': '1' } }]), second);

  const rows = Array.from({ length: 24 }, (_, i) => ({
    id: `s${i}`,
    agent: i % 2 ? 'claude' : 'canarytoolz',
    started_at: `2026-03-${String(1 + (i % 9)).padStart(2, '0')}T10:00:00Z`,
    ended_at: `2026-03-${String(1 + (i % 9)).padStart(2, '0')}T11:00:00Z`,
    project: '/CANARY-PROJECT/x',
    user_message_count: 4,
    first_message: 'CANARY-FIRST-PROMPT please fix the bug',
    git_branch: 'canary-branch/CANARYTIX-77-thing',
    parent_session_id: i === 0 ? 's1' : null,
  }));
  // More sessions on a branch whose "key" no commit names: it must never become the magnum opus.
  rows.push(...Array.from({ length: 30 }, (_, i) => ({ ...rows[1]!, id: `f${i}`, git_branch: 'ada/fix-login-2', parent_session_id: null })));
  let prFilesRead = 0;
  const fetchImpl = async (_url: unknown, init?: RequestInit) => {
    const { query } = JSON.parse(String(init!.body)) as { query: string };
    if (query.includes('viewer')) return new Response(JSON.stringify({ data: { viewer: { login: 'ada-example' } } }), { status: 200 });
    if (query.includes('search')) {
      const files = query.includes('files(');
      if (files) prFilesRead++;
      const nodes = files ? [{ number: 1, title: 'CANARY-PR-TITLE', files: { totalCount: 1, nodes: [{ path: 'canary-prfile/x.ts', additions: 3, deletions: 1 }] } }] : [];
      return new Response(JSON.stringify({ data: { search: { issueCount: 2, pageInfo: { hasNextPage: false, endCursor: null }, nodes } } }), { status: 200 });
    }
    return new Response(JSON.stringify({ data: { repository: {} } }), { status: 200 });
  };
  let cards: Card[] = [];
  const deps = {
    fetch: fetchImpl as unknown as typeof fetch,
    runGh: async () => null,
    sleep: async () => {},
    agentsview: async () => rows.map((r) => JSON.stringify(r)).join('\n'),
    usageCache: async () => [
      { model: 'claude-opus-5-5', input: 1_000_000, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false },
      { model: 'canary-model-x', input: 5, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false },
    ],
    // A model only sessions used, named in free text, used often enough to make the discography.
    modelUses: async () => [
      { model: 'canary-session-model-7', first: '2026-05-01T10:00:00Z', uses: 50 },
      { model: 'claude-opus-5-5', first: '2026-02-01T10:00:00Z', uses: 500 },
    ],
    now: () => new Date('2026-12-04T00:00:00Z'),
    onCards: (c: Card[]) => (cards = c),
  };
  const run = async (share: string, extra: string[] = [], more: Partial<typeof deps> & { video?: Deps['video'] } = {}) => {
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-leak-out-')), 'o');
    const c = capture();
    const code = await main(
      ['--repo', repo, '--repo', second, '--year', '2026', '--email', 'ada@example.com', '--share', share, '--cards', 'all', '--out', out, '--tickets', ticketsFile, ...extra],
      { HOME: join(base, 'home'), GITHUB_TOKEN: 't' },
      c.io,
      { ...deps, ...more },
    );
    expect(code).toBe(0);
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    return { text: (c.out + html + JSON.stringify(cards)).toLowerCase(), html, stdout: c.out, cards };
  };
  // Several levels in one run: each level's folder, cards and page, kept apart for scanning.
  const runLevels = async (share: string, extra: string[] = [], more: Deps = {}) => {
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-leak-out-')), 'o');
    const c = capture();
    const byLevel: Record<string, Card[]> = {};
    const code = await main(
      ['--repo', repo, '--repo', second, '--year', '2026', '--email', 'ada@example.com', '--share', share, '--cards', 'all', '--out', out, '--tickets', ticketsFile, ...extra],
      { HOME: join(base, 'home'), GITHUB_TOKEN: 't' },
      c.io,
      { ...deps, ...more, onCards: (k, level) => { byLevel[level] = k; more.onCards?.(k, level); } },
    );
    expect(code).toBe(0);
    const html = (level: string) => readFileSync(join(out, level, 'index.html'), 'utf8');
    return { out, stdout: c.out, byLevel, html };
  };
  // `mergetape export` on the same machine; the archive says session s1 ran the opening commit.
  const exportFile = async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'mergetape-leak-export-')), 'sessions.jsonl');
    const commitMessages = async (_home: string, ids: string[]) =>
      new Map(ids.filter((id) => id === 's1').map((id) => [id, new Set([subjectKey(OPENING)])]));
    expect(await main(['export', '--year', '2026', '--out', file], { HOME: join(base, 'home') }, capture().io, { ...deps, commitMessages })).toBe(0);
    return readFileSync(file, 'utf8');
  };
  return { run, runLevels, prFilesRead: () => prFilesRead, exportFile, base };
}

const OPENING = 'feat: CANARY-SUBJECT opening CANARYTIX-77';

describe('v0.2 leak test, end to end', () => {
  it.each([false, true])('minimal (partial clone: %s): no free-text canary of any kind', async (partial) => {
    const { run, prFilesRead } = await setup({ partial });
    for (const extra of [[], ['--show-spend'], ['--show-spend', '--genre', 'mixed']]) {
      const r = await run('minimal', extra);
      expect([...ALWAYS_PRIVATE, ...MINIMAL_ONLY, ...STANDARD_OK].filter((x) => r.text.includes(x))).toEqual([]);
    }
    expect(prFilesRead() > 0).toBe(partial);
    // Positive control: the albums card did render, from the tickets file's projects, so its names were scanned.
    const r = await run('minimal');
    // Positive control: the no-agent diagnosis (dates and shares only) reached the minimal terminal summary, so it was scanned.
    expect(r.stdout).toMatch(/Agent logs start: agentsview Mar 1; \d+% of your commits with no agent on record predate them/);
    expect(r.stdout).toMatch(/of commits with no agent on record predate your earliest agent log \(Mar 1\)/);
    // Positive control: the discography did read the session-only model, counted but unnamed.
    expect(r.cards.find((c) => c.id === 'discography')?.lines?.map((l) => l.text)).toContain('another model');
    expect(r.html).toContain('YOUR ALBUMS');
    expect(r.cards.find((c) => c.id === 'projects')?.command).toContain('group --by=ticket-project');
    expect(r.html).toContain('PROJECT 1');
  });

  it('minimal: the MP4 frames are drawn from the same cards, and no canary reaches any frame', async () => {
    const { run } = await setup();
    const shots: Shot[] = [];
    const frameText: string[] = [];
    let encoded = 0;
    const video: Deps['video'] = {
      find: async () => '/fake/ffmpeg',
      draw: async (shot, cards, meta) => {
        shots.push(shot);
        // What the frame would show: the shot's card (headline counted to its progress), or the cover's and dividers' cards and name.
        const text = shot.kind !== 'card' ? JSON.stringify([cards, meta]) : JSON.stringify([shot.card, countAt(shot.card.big, shot.progress)]);
        frameText.push(text.toLowerCase());
        return Buffer.from(String(shots.length));
      },
      run: async (_bin, args, cwd) => {
        encoded++;
        writeFileSync(join(cwd, args.at(-1)!), 'mp4');
        return { code: 0, stderr: '' };
      },
    };
    for (const extra of [[], ['--show-spend']]) {
      const r = await run('minimal', extra, { video });
      expect(r.stdout).toContain('mergetape-2026.mp4');
      const all = frameText.join('\n');
      expect([...ALWAYS_PRIVATE, ...MINIMAL_ONLY, ...STANDARD_OK].filter((x) => all.includes(x))).toEqual([]);
    }
    expect(encoded).toBe(2);
    // Positive control: the frames did include the albums card and the cover.
    expect(shots.some((s) => s.kind === 'card' && s.card.id === 'projects')).toBe(true);
    expect(shots.filter((s) => s.kind === 'cover' && s.progress === 1)).toHaveLength(2);
    expect(shots.some((s) => s.kind === 'divider')).toBe(true);
  });

  it.each(['minimal,standard', 'minimal,full'])('%s in one run: nothing above minimal reaches the minimal folder, its MP4 frames or the terminal', async (share) => {
    const { runLevels } = await setup();
    const frames: Record<string, string[]> = {};
    let level = '';
    const video: Deps['video'] = {
      find: async () => '/fake/ffmpeg',
      draw: async (shot, cards, meta) => {
        const text = shot.kind !== 'card' ? JSON.stringify([cards, meta]) : JSON.stringify([shot.card, countAt(shot.card.big, shot.progress)]);
        (frames[level] ??= []).push(text.toLowerCase());
        return Buffer.from(String(frames[level]!.length));
      },
      run: async (_bin, args, cwd) => {
        writeFileSync(join(cwd, args.at(-1)!), 'mp4');
        return { code: 0, stderr: '' };
      },
    };
    const r = await runLevels(share, ['--show-spend'], { video, onCards: (_k, l) => (level = l) });
    const other = share.split(',')[1]!;
    const minimal = [r.html('minimal'), JSON.stringify(r.byLevel.minimal), ...frames.minimal!, r.stdout].join('\n').toLowerCase();
    expect([...ALWAYS_PRIVATE, ...MINIMAL_ONLY, ...STANDARD_OK].filter((x) => minimal.includes(x))).toEqual([]);
    // Positive control: the other level, written in the same run, does carry names minimal must not.
    const above = [r.html(other), JSON.stringify(r.byLevel[other]), ...frames[other]!].join('\n').toLowerCase();
    expect(above).toContain('canarytix-77');
    expect(frames[other]!.join('\n')).toContain('canary-ticket-project');
    if (other === 'full') expect(above).toContain('canary-ticket-title');
    // Each level's video is drawn from that level's cards, and lands in that level's folder.
    for (const l of ['minimal', other]) {
      expect(readFileSync(join(r.out, l, 'mergetape-2026.mp4'), 'utf8')).toBe('mp4');
      expect(r.stdout).toContain(join(r.out, l, 'mergetape-2026.mp4'));
    }
    expect(r.stdout).toContain('(this summary follows minimal)');
  });

  it.each([false, true])('standard (partial clone: %s): ticket ids, names and labels may show, nothing else', async (partial) => {
    const { run } = await setup({ partial });
    const r = await run('standard', ['--show-spend']);
    expect(ALWAYS_PRIVATE.filter((x) => r.text.includes(x))).toEqual([]);
    expect(r.text).toContain('canarytix-77');
    expect(r.text).toContain('canary-ticket-project');
    expect(r.html).toContain('TICKETS SHIPPED');
    expect(r.text).not.toContain('login-2');
  });

  it.each([false, true])('full (partial clone: %s): the canaries do reach the output, so the scan can see them', async (partial) => {
    const { run } = await setup({ partial });
    const r = await run('full');
    for (const x of ['canary-subject', 'canary-trunk', 'canary-remote-repo', 'canary-local-dir', 'canary-coauthor-model', 'canary-ticket-title', 'canary-session-model-7']) {
      expect(r.text).toContain(x);
    }
    expect(r.text).toContain(partial ? 'canary-prfile/' : 'canary-area/');
  });

  it.each(['minimal', 'standard', 'full'])('%s: no spend without --show-spend; with it, the bill', async (share) => {
    const { run } = await setup();
    const off = await run(share);
    expect(off.stdout).not.toMatch(/spend/i);
    expect(off.html).not.toContain('card-spend');
    expect(off.html).not.toContain('STUDIO BILL');
    const on = await run(share, ['--show-spend']);
    expect(on.html).toContain('card-spend');
    expect(on.html).toContain('AT API LIST PRICES');
    expect(on.html).toContain('>$4<');
  });

  it('--opus-title is shown even at minimal; --no-artists names the archetype', async () => {
    const { run } = await setup();
    const r = await run('minimal', ['--opus-title', 'The Settings Saga', '--no-artists']);
    expect(r.html).toContain('The Settings Saga');
    expect(r.html).not.toMatch(/Daft Punk|Quincy Jones|Prince|Taylor Swift|The Weeknd|Dolly Parton/);
  });
});

describe('Codex messages read from the agentsview archive', () => {
  it('never put any message text on a card, the page or the summary, at any sharing level', async () => {
    // Loaded here, not at the top: node:sqlite needs Node 22.5+, and the rest of this file runs on Node 20.
    const { archive } = await import('./helpers/agentsviewArchive.js');
    const { runLevels, base } = await setup();
    const canaries = ['canary-typed-prompt', 'canary-injected', 'canary-handoff', 'canary-voice', 'canary-heartbeat'];
    archive(
      Array.from({ length: 12 }, (_, i) => ({
        id: `codex-${i}`,
        started_at: `2026-03-0${1 + (i % 9)}T10:00:00Z`,
        users: [
          '# AGENTS.md instructions for /w\n\nCANARY-INJECTED',
          '<heartbeat>CANARY-HEARTBEAT</heartbeat>',
          i % 3 ? 'CANARY-TYPED-PROMPT please fix the bug' : '<codex_delegation>CANARY-HANDOFF</codex_delegation>',
          '<realtime_delegation>CANARY-VOICE add a test</realtime_delegation>',
        ],
      })),
      { home: join(base, 'home') },
    );
    const r = await runLevels('minimal,standard,full');
    // Positive control: the archive was read and its Codex messages recounted.
    expect(r.stdout).toContain('agentsview: 12, Codex prompts recounted from messages');
    for (const level of ['minimal', 'standard', 'full']) {
      const text = (r.stdout + r.html(level) + JSON.stringify(r.byLevel[level])).toLowerCase();
      expect([level, canaries.filter((c) => text.includes(c))]).toEqual([level, []]);
    }
  });
});

describe('tickets from a JSON-lines file', () => {
  it('follow the same sharing rules as a CSV export', async () => {
    const { run } = await setup({ tickets: 'jsonl' });
    const min = await run('minimal');
    expect([...ALWAYS_PRIVATE, ...MINIMAL_ONLY, ...STANDARD_OK].filter((x) => min.text.includes(x))).toEqual([]);
    expect(min.html).toContain('TICKETS SHIPPED');
    const std = await run('standard');
    expect(ALWAYS_PRIVATE.filter((x) => std.text.includes(x))).toEqual([]);
    expect(std.text).toContain('canary-ticket-project');
    expect((await run('full')).text).toContain('canary-ticket-title');
  });
});

describe('export file leak scan', () => {
  it('holds no prompt text, branch name, folder path, hostname or commit subject, but does hold ticket keys and subject hashes', async () => {
    const { exportFile, base } = await setup();
    const text = await exportFile();
    const lower = text.toLowerCase();
    expect(['canary-subject', 'canary-branch', 'canary-first-prompt', 'canary-project', 'canary-parent', 'please fix the bug'].filter((x) => lower.includes(x))).toEqual([]);
    expect(text).not.toContain(base);
    expect(lower).not.toContain(hostname().toLowerCase());
    // Positive control: the scan reads a file that did get the session data.
    expect(text).toContain('CANARYTIX-77');
    expect(text).toContain(subjectHash(subjectKey(OPENING)));
    expect(text.trim().split('\n')).toHaveLength(54);
  });
});

describe('projects card names at minimal', () => {
  const ada = { author: 'Ada Example', email: 'ada@example.com' };
  async function repos() {
    const base = mkdtempSync(join(tmpdir(), 'mergetape-leak-projects-'));
    const make = async (dir: string, remote: string | null, folder: string) => {
      const path = join(base, dir);
      renameSync(await makeRepo([{ ...ada, date: '2026-03-01T10:00:00+00:00', message: 'feat: x', files: { [`${folder}/a.ts`]: '1' } }]), path);
      if (remote) git(path, ['remote', 'add', 'origin', remote]);
      return path;
    };
    return {
      pub: await make('canary-public-repo', 'git@github.com:example-org/canary-public-repo.git', 'canary-folder-one'),
      priv: await make('canary-private-repo', 'git@github.com:example-org/canary-private-repo.git', 'canary-folder-two'),
      local: await make('canary-local-only', null, 'canary-folder-three'),
    };
  }
  const fetchImpl = async (_url: unknown, init?: RequestInit) => {
    const { query, variables } = JSON.parse(String(init!.body)) as { query: string; variables: Record<string, string> };
    if (query.includes('isPrivate')) return new Response(JSON.stringify({ data: { repository: { isPrivate: variables.name !== 'canary-public-repo' } } }), { status: 200 });
    if (query.includes('viewer')) return new Response(JSON.stringify({ data: { viewer: { login: 'ada-example' } } }), { status: 200 });
    if (query.includes('search')) return new Response(JSON.stringify({ data: { search: { issueCount: 0, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } }), { status: 200 });
    return new Response(JSON.stringify({ data: { repository: {} } }), { status: 200 });
  };
  const run = async (repoPaths: string[], share: string, extra: string[] = []) => {
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-leak-out-')), 'o');
    const c = capture();
    let cards: Card[] = [];
    const code = await main(
      [...repoPaths.flatMap((r) => ['--repo', r]), '--year', '2026', '--email', 'ada@example.com', '--share', share, '--cards', 'all', '--no-agents', '--out', out, ...extra],
      { GITHUB_TOKEN: 't' }, c.io, { fetch: fetchImpl as unknown as typeof fetch, runGh: async () => null, sleep: async () => {}, onCards: (k: Card[]) => (cards = k) },
    );
    expect(code).toBe(0);
    return { text: (c.out + readFileSync(join(out, 'index.html'), 'utf8') + JSON.stringify(cards)).toLowerCase(), cards };
  };

  it('names a public repo, never a private or local one, a folder or (with --no-github) anything', async () => {
    const r = await repos();
    const min = await run([r.pub, r.priv, r.local], 'minimal');
    expect(min.cards.map((k) => k.id)).toContain('projects');
    expect(min.text).toContain('canary-public-repo');
    expect(['canary-private-repo', 'canary-local-only', 'canary-folder'].filter((x) => min.text.includes(x))).toEqual([]);
    const off = await run([r.pub, r.priv, r.local], 'minimal', ['--no-github']);
    expect(off.cards.map((k) => k.id)).toContain('projects');
    expect(['canary-public-repo', 'canary-private-repo', 'canary-local-only', 'canary-folder'].filter((x) => off.text.includes(x))).toEqual([]);
    const std = await run([r.pub, r.priv, r.local], 'standard');
    for (const x of ['canary-public-repo', 'canary-private-repo', 'canary-local-only']) expect(std.text).toContain(x);
  });

  it('a single repo: its folders are "project N" at minimal and named from standard', async () => {
    const r = await repos();
    expect((await run([r.pub], 'minimal')).text.toLowerCase()).not.toContain('canary-folder');
    const std = await run([r.pub], 'standard');
    expect((std.cards.find((k) => k.id === 'projects')!.visual as { rows: { label: string }[] }).rows[0]!.label).toBe('canary-folder-one');
  });
});
