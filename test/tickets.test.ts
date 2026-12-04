import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import { main } from '../src/cli.js';
import type { AgentSessionEvent } from '../src/events.js';
import { isMine, parseCsv, parseDate, parseTickets, readTickets, ticketStats, TicketsFileError, type Ticket } from '../src/tickets.js';
import { makeRepo } from './helpers/fixtureRepo.js';

const day = (iso: string) => ({ year: Number(iso.slice(0, 4)), ms: Date.parse(iso) });

describe('parseCsv (RFC 4180)', () => {
  it('reads quoted fields with commas, line breaks and doubled quotes, CRLF, and a byte-order mark', () => {
    const text = '﻿Key,Title,Done\r\nEX-1,"Fix ""login"", again",2026-01-02\r\nEX-2,"two\nlines",\n\nEX-3,plain,2026-03-04';
    expect(parseCsv(text)).toEqual([
      ['Key', 'Title', 'Done'],
      ['EX-1', 'Fix "login", again', '2026-01-02'],
      ['EX-2', 'two\nlines', ''],
      ['EX-3', 'plain', '2026-03-04'],
    ]);
  });

  it('keeps a trailing empty field and a quote inside an unquoted field', () => {
    expect(parseCsv('a,b,\nx"y,2,3\n')).toEqual([['a', 'b', ''], ['x"y', '2', '3']]);
  });

  it('refuses a quote that is never closed, naming the line it opened on', () => {
    expect(() => parseCsv('Key,Title\nEX-1,ok\nEX-2,"open\nstill open')).toThrow(/line 3 is never closed/);
  });
});

describe('parseDate', () => {
  it.each([
    ['2026-11-03', '2026-11-03T00:00:00Z'],
    ['2026-11-03T14:05:00Z', '2026-11-03T14:05:00Z'],
    ['2026-11-03T14:05:00.123Z', '2026-11-03T14:05:00Z'],
    ['2026-11-03 14:05', '2026-11-03T14:05:00Z'],
    ['2026-11-03T14:05:00+02:00', '2026-11-03T12:05:00Z'],
    ['03/Nov/26 2:15 PM', '2026-11-03T14:15:00Z'],
    ['12/Dec/26 12:05 AM', '2026-12-12T00:05:00Z'],
    ['1/Feb/2026', '2026-02-01T00:00:00Z'],
  ])('%s', (raw, iso) => {
    expect(parseDate(raw)).toEqual({ year: Number(iso.slice(0, 4)), ms: Date.parse(iso) });
  });

  it('takes the year as written, whatever the offset', () => {
    expect(parseDate('2026-12-31T23:30:00-05:00')!.year).toBe(2026);
    expect(parseDate('2027-01-01T00:30:00+05:00')!.year).toBe(2027);
  });

  it.each(['yesterday', '2026-02-30', '2026-13-01', '31/Foo/26 1:00 PM', '03/Nov/26 13:00 PM', '11/03/2026', '2026-11-03T25:00'])(
    'never guesses: %s is unreadable',
    (raw) => expect(parseDate(raw)).toBeNull(),
  );

  it('an empty cell is no date, not a bad one', () => {
    expect(parseDate('')).toBeUndefined();
    expect(parseDate('  ')).toBeUndefined();
    expect(parseDate(null)).toBeUndefined();
  });
});

describe('parseTickets: CSV', () => {
  it('reads a Jira-style export: repeated Labels columns, Issue Type, Resolved, Jira dates', () => {
    const csv = [
      'Summary,Issue key,Issue Type,Status,Resolution,Assignee,Created,Resolved,Labels,Labels,Project name',
      'Login breaks,APP-7,Bug,Done,Done,ada@example.com,01/Mar/26 9:00 AM,04/Mar/26 5:30 PM,web,urgent,Web App',
      'No longer needed,APP-8,Story,Closed,Won\'t Do,ada@example.com,01/Mar/26 9:00 AM,02/Mar/26 9:00 AM,,,Web App',
    ].join('\n');
    const p = parseTickets(csv, 'jira.csv');
    expect(p.tickets[0]).toEqual({
      key: 'APP-7', title: 'Login breaks', status: 'Done', resolution: 'Done', labels: ['Bug', 'web', 'urgent'], assignee: 'ada@example.com',
      created: day('2026-03-01T09:00:00Z'), started: null, completed: day('2026-03-04T17:30:00Z'), project: 'Web App',
    });
    expect(p).toMatchObject({ badDates: 0, skipped: 0 });
  });

  it('reads a Linear-style export, upper-casing keys and counting unreadable dates and rows without a key', () => {
    const csv = [
      'ID,Title,Status,Labels,Assignee,Created,Started,Completed,Team',
      'ex-1,Settings page,Done,"Feature, UI",Ada Example,2026-02-01T10:00:00.000Z,2026-02-02T10:00:00.000Z,2026-02-05T10:00:00.000Z,Core',
      'EX-2,Flaky test,Done,Bug,Ada Example,2026-02-01,someday,2026-02-03,Core',
      ',orphan,Done,,Ada Example,,,2026-02-03,Core',
    ].join('\n');
    const p = parseTickets(csv, 'linear.csv');
    expect(p.tickets.map((t) => t.key)).toEqual(['EX-1', 'EX-2']);
    expect(p.tickets[0]!.labels).toEqual(['Feature', 'UI']);
    expect(p.tickets[1]!.started).toBeNull();
    expect(p).toMatchObject({ badDates: 1, skipped: 1 });
  });

  it('names the columns it found and the ones it needs when the key or completion date is missing', () => {
    const run = () => parseTickets('Name,Status,When\nx,Done,2026-01-01', 'mine.csv');
    expect(run).toThrow(TicketsFileError);
    expect(run).toThrow(/mine\.csv has no ticket key or completion date column\. Found: "Name", "Status", "When"\. Expected one of "issue key", "key", "identifier", "id"; and one of "completed", .*"resolved"/);
    expect(() => parseTickets('Key,Title\nEX-1,x', 'a.csv')).toThrow(/no completion date column/);
  });

  it('a ticket from a file with no Assignee column has no assignee at all', () => {
    const p = parseTickets('Key,Done\nEX-1,2026-01-01', 'a.csv');
    expect('assignee' in p.tickets[0]!).toBe(false);
  });
});

describe('parseTickets: JSON lines', () => {
  const line = (o: Record<string, unknown>) => JSON.stringify(o);

  it('reads the neutral format by extension or by a first line that opens an object', () => {
    const body = [
      line({ key: 'ex-1', title: 'Settings', status: 'Done', type: 'Story', labels: ['ui'], assignee: 'ada', createdAt: '2026-02-01', startedAt: '2026-02-02', completedAt: '2026-02-05T12:00:00Z', project: 'Core' }),
      line({ key: 'EX-2', completedAt: '2026-02-06', labels: 'bug, flaky' }),
    ].join('\n');
    for (const name of ['t.jsonl', 't.ndjson', 'tickets.txt']) {
      const p = parseTickets(body, name);
      expect(p.tickets).toEqual([
        {
          key: 'EX-1', title: 'Settings', status: 'Done', resolution: null, labels: ['ui', 'Story'], assignee: 'ada',
          created: day('2026-02-01T00:00:00Z'), started: day('2026-02-02T00:00:00Z'), completed: day('2026-02-05T12:00:00Z'), project: 'Core',
        },
        { key: 'EX-2', title: null, status: null, resolution: null, labels: ['bug', 'flaky'], created: null, started: null, completed: day('2026-02-06T00:00:00Z'), project: null },
      ]);
    }
  });

  it('skips lines without a key or completedAt, or that are not objects; counts unreadable dates', () => {
    const body = [
      line({ title: 'no key', completedAt: '2026-01-01' }),
      line({ key: 'EX-3' }),
      line({ key: 'EX-4', completedAt: '' }),
      '[1,2]',
      'not json',
      line({ key: 'EX-5', completedAt: 'last tuesday', startedAt: '2026-01-01' }),
      line({ key: 'EX-6', completedAt: '2026-01-05', createdAt: '01/01/2026' }),
    ].join('\n');
    const p = parseTickets(body, 'x.jsonl');
    expect(p.tickets.map((t) => t.key)).toEqual(['EX-5', 'EX-6']);
    expect(p.tickets[0]!.completed).toBeNull();
    expect(p).toMatchObject({ skipped: 5, badDates: 2 });
  });
});

describe('readTickets', () => {
  it('keeps the first copy of a key across files, sums the caveats, and reports a missing file by name only', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mt-tickets-'));
    writeFileSync(join(dir, 'a.csv'), 'Key,Title,Done\nEX-1,first,2026-01-01\nEX-2,x,never');
    writeFileSync(join(dir, 'b.jsonl'), '{"key":"EX-1","title":"second","completedAt":"2026-01-02"}\n{"key":"EX-3"}');
    const r = await readTickets([join(dir, 'a.csv'), join(dir, 'b.jsonl')]);
    expect(r.tickets.map((t) => [t.key, t.title])).toEqual([['EX-1', 'first'], ['EX-2', 'x']]);
    expect(r.caveats.map((c) => c.text)).toEqual([
      'Tickets: 1 date could not be read and was left out',
      'Tickets: skipped 1 row without a ticket key (or, in a JSON-lines file, a completion date)',
    ]);
    await expect(readTickets([join(dir, 'nope.csv')])).rejects.toThrow(/Could not read tickets file nope\.csv: ENOENT/);
  });
});

describe('isMine', () => {
  const t = (assignee?: string | null): Ticket => ({
    key: 'EX-1', title: null, status: null, resolution: null, labels: [], created: null, started: null, completed: null, project: null,
    ...(assignee === undefined ? {} : { assignee }),
  });
  it('matches a name, email or tracker name ignoring case; no assignee field counts, an empty one does not', () => {
    const who = ['Ada Example', 'ada@example.com', 'ada.e'];
    expect(isMine(t(' ADA EXAMPLE '), who)).toBe(true);
    expect(isMine(t('Ada@Example.com'), who)).toBe(true);
    expect(isMine(t('ada.e'), who)).toBe(true);
    expect(isMine(t('Bob'), who)).toBe(false);
    expect(isMine(t(null), who)).toBe(false);
    expect(isMine(t(), who)).toBe(true);
  });
});

describe('ticketStats', () => {
  const ticket = (key: string, over: Partial<Ticket> = {}): Ticket => ({
    key, title: null, status: 'Done', resolution: null, labels: [], created: day('2026-03-01T00:00:00Z'), started: null,
    completed: day('2026-03-05T00:00:00Z'), project: null, ...over,
  });
  const commit = (subject: string, mode: AttributedCommit['mode']): AttributedCommit => ({
    kind: 'commit', repo: 'app', sha: subject, subject, authorName: 'Ada', authorEmail: 'ada@example.com', authoredAt: '2026-03-02T10:00:00Z',
    isMerge: false, coAuthors: [], files: [], owner: 'you', mode, agents: [], models: [], customModels: [],
  });
  const session = (gitBranch: string): AgentSessionEvent => ({
    kind: 'agent_session', source: 'agentsview', agent: 'Codex', sessionId: gitBranch, startedAt: '2026-03-02T10:00:00Z', endedAt: null,
    outputTokens: null, model: null, project: null, gitBranch,
  });

  it('counts tickets done in the year and not cancelled; links them through agent commits and session branches', () => {
    const tickets = [
      ticket('EX-1', { labels: ['Bug'], started: day('2026-03-03T00:00:00Z') }),
      ticket('EX-2', { labels: ['Story'], project: 'Core' }),
      ticket('EX-3', { labels: ['Feature', 'bug'], project: 'Core' }),
      ticket('EX-4', { project: 'Web' }),
      ticket('EX-5', { status: 'Canceled' }),
      ticket('EX-6', { resolution: "Won't Do" }),
      ticket('EX-7', { completed: day('2025-12-31T23:00:00Z') }),
      ticket('EX-8', { completed: null }),
    ];
    const s = ticketStats(tickets, 2026, [commit('feat: EX-1 x', 'with-agent'), commit('fix: EX-4 y', 'solo')], [session('ada/ex-2-z')]);
    expect(s).toEqual({
      completed: 4, withAgents: 2, medianDays: 4, timed: 4, fromCreated: 3, bugs: 2, features: 1,
      projects: [{ name: 'Core', tickets: 2 }, { name: 'Web', tickets: 1 }],
    });
  });

  it('has no median without start or created dates, and null with nothing shipped', () => {
    expect(ticketStats([ticket('EX-1', { created: null })], 2026, [], [])!.medianDays).toBeNull();
    expect(ticketStats([ticket('EX-1', { completed: day('2025-06-01T00:00:00Z') })], 2026, [], [])).toBeNull();
  });
});

describe('mergetape --tickets, end to end', () => {
  const capture = () => {
    let out = '';
    let err = '';
    return {
      io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((err += s), true) } },
      get out() { return out; },
      get err() { return err; },
    };
  };

  it('prints shipped tickets for you only, honours --tracker-name, and exits 2 on an unusable file', async () => {
    const repo = await makeRepo([
      { author: 'Ada Example', email: 'ada@example.com', date: '2026-03-02T10:00:00+00:00', message: 'feat: EX-1 settings\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', files: { a: '1' } },
    ]);
    const dir = mkdtempSync(join(tmpdir(), 'mt-tickets-cli-'));
    const csv = join(dir, 'linear.csv');
    writeFileSync(csv, 'ID,Title,Assignee,Started,Completed\nEX-1,a,Ada Example,2026-03-01,2026-03-03\nEX-2,b,ada.e,2026-03-01,2026-03-02\nEX-3,c,Bob,2026-03-01,2026-03-02\n');
    const base = ['--repo', repo, '--year', '2026', '--email', 'ada@example.com', '--name', 'Ada Example', '--no-github', '--no-agents', '--cards', 'all'];
    const run = async (extra: string[]) => {
      const c = capture();
      const code = await main([...base, '--out', join(mkdtempSync(join(tmpdir(), 'mt-tickets-out-')), 'o'), ...extra], {}, c.io, {});
      return { code, c };
    };
    const one = await run(['--tickets', csv]);
    expect(one.code).toBe(0);
    expect(one.c.out).toContain('1 ticket shipped, 1 with your agents, 2 days median to done');
    expect(one.c.out).toMatch(/tickets: 1 of 3 yours/);
    expect(one.c.out).toMatch(/Cards \(\d+\): .*tickets, cycle/);
    const two = await run(['--tickets', csv, '--tracker-name', 'ada.e']);
    expect(two.c.out).toContain('2 tickets shipped, 1 with your agents, 1.5 days median to done');

    writeFileSync(join(dir, 'bad.csv'), 'Name,When\nx,y\n');
    const bad = await run(['--tickets', join(dir, 'bad.csv')]);
    expect(bad.code).toBe(2);
    expect(bad.c.err).toMatch(/^bad\.csv has no ticket key or completion date column/);
    const missing = await run(['--tickets', join(dir, 'missing.csv')]);
    expect(missing.code).toBe(2);
    expect(missing.c.err).not.toContain(dir);
  });
});
