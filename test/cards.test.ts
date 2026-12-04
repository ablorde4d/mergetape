import { describe, expect, it } from 'vitest';
import { buildCards, CARD_IDS, DEFAULT_CARDS, fingerprint, type CardOptions } from '../src/cards.js';
import { filterStats } from '../src/share.js';
import type { YearStats } from '../src/stats.js';
import { sensitiveStats } from './fixtures/stats.js';

type Level = 'minimal' | 'standard' | 'full';
const cards = (s: YearStats, level: Level = 'minimal', opts: Partial<CardOptions> = {}) =>
  buildCards(filterStats(s, level, { showSpend: opts.showSpend }), { displayName: 'Ada Example', drop: [], ...opts });
const byId = (s: YearStats, level: Level = 'full', opts: Partial<CardOptions> = {}) =>
  Object.fromEntries(cards(s, level, { cards: 'all', ...opts }).map((c) => [c.id, c]));

describe('the deck', () => {
  it('has 21 cards and a back cover, ten of them by default', () => {
    expect(CARD_IDS).toHaveLength(22);
    expect(DEFAULT_CARDS).toHaveLength(10);
    expect(DEFAULT_CARDS.every((id) => CARD_IDS.includes(id))).toBe(true);
  });

  it('default: the ten starred cards, in story order, back cover last', () => {
    expect(cards(sensitiveStats()).map((c) => c.id)).toEqual([
      'hero', 'credits', 'biggest-day', 'night-owl', 'orchestra', 'studio-time', 'band-roles', 'magnum-opus', 'musician', 'back-cover',
    ]);
  });

  it('all: every card with data; areas only from standard; spend only with showSpend', () => {
    const minimal = cards(sensitiveStats(), 'minimal', { cards: 'all' }).map((c) => c.id);
    expect(minimal).not.toContain('areas');
    expect(minimal).not.toContain('spend');
    const standard = cards(sensitiveStats(), 'standard', { cards: 'all', showSpend: true }).map((c) => c.id);
    expect(standard).toEqual([...CARD_IDS]);
  });

  it('a list of ids picks those cards; --drop still works; --show-spend adds spend to the default set', () => {
    expect(cards(sensitiveStats(), 'minimal', { cards: ['remixes', 'hero'] }).map((c) => c.id)).toEqual(['hero', 'remixes']);
    expect(cards(sensitiveStats(), 'minimal', { drop: ['night-owl', 'back-cover'] }).map((c) => c.id)).not.toContain('night-owl');
    expect(cards(sensitiveStats(), 'minimal', { showSpend: true }).map((c) => c.id)).toContain('spend');
  });

  it('every card has a label, side tag, command line and a 7-hex fingerprint of what it shows', () => {
    for (const c of cards(sensitiveStats(), 'full', { cards: 'all', showSpend: true })) {
      expect(c.label).toMatch(/^[A-Z0-9 '&-]+$/);
      expect(c.tag).toMatch(/^(SIDE A|SIDE B|BONUS) · 2026$/);
      expect(c.command.startsWith('$ ')).toBe(true);
      expect(c.command).not.toMatch(/[\w.]+@[\w-]+\.\w|\/home\//);
      expect(c.hash).toBe(fingerprint(c.id, [c.big, c.caption, c.lines ?? [], c.grid ?? [], c.footer]));
      expect(c.hash).toMatch(/^[0-9a-f]{7}$/);
    }
  });
});

describe('card copy', () => {
  const c = byId(sensitiveStats(), 'full', { showSpend: true });

  it('hero: total, minutes per commit and the agent share', () => {
    expect(c.hero).toMatchObject({ big: '15,400', caption: 'commits · one every 34 minutes · 75% feat. your agents', side: 'A' });
  });

  it('credits as feat(agent) lines', () => {
    expect(c.credits).toMatchObject({ big: 'Ada Example', caption: 'feat. Claude, Codex, CANARY-AGENT' });
    expect(c.credits!.lines![0]).toEqual({ accent: 'feat', text: '(claude)' });
  });

  it('biggest day, golden hour, night owl', () => {
    expect(c['biggest-day']).toMatchObject({ big: 'Mar 10', caption: '120 commits in one day' });
    expect(c['golden-hour']).toMatchObject({ big: '10 PM' });
    expect(c['night-owl']).toMatchObject({ big: '900', caption: 'commits between midnight and 5 AM · 6% of the year' });
  });

  it('streak carries the weekly grid', () => {
    expect(c.streak).toMatchObject({ big: '42 days', caption: 'Mar 1 → Apr 11 · 301 active days in all' });
    expect(c.streak!.grid).toHaveLength(53);
  });

  it('genre with the top language, and omitted when "other" is over half', () => {
    expect(c.genre).toMatchObject({ big: 'feat', caption: '40% feat · 30% fix · 30% other', footer: 'top language: Python' });
    const s = sensitiveStats();
    s.genre = [{ prefix: 'other', pct: 51 }, { prefix: 'feat', pct: 49 }];
    expect(byId(s).genre).toBeUndefined();
  });

  it('lines, remixes, b-sides', () => {
    expect(c.lines).toMatchObject({ big: '812,345', caption: 'lines written · 402,311 deleted' });
    expect(c.remixes).toMatchObject({ big: '14' });
    expect(c['b-sides']).toMatchObject({ big: '23', caption: 'pull requests closed without merging' });
  });

  it('opening and closing: subjects only at full', () => {
    expect(c['opening-closing']!.lines![0]).toEqual({ accent: 'opening', text: 'Jan 2 · 9:15 AM', value: 'feat: ACME-CORP-SECRET kickoff' });
    expect(byId(sensitiveStats(), 'standard')['opening-closing']!.lines![0]).toEqual({ accent: 'opening', text: 'Jan 2 · 9:15 AM' });
  });

  it('orchestra, studio time (as years of round-the-clock work), prompts', () => {
    expect(c.orchestra).toMatchObject({ big: '9', caption: 'agents at once on Oct 14 · 31 counting subagents', side: 'B' });
    expect(c['studio-time']).toMatchObject({ big: '5,400', caption: 'agent hours: 0.62 years of round-the-clock work · 9,101 with subagents' });
    expect(c.prompts).toMatchObject({ big: '48,000', caption: 'prompts sent · 142 a day' });
  });

  it('orchestra and studio time without the "with subagents" figures when the source could not tell', () => {
    const st = sensitiveStats();
    st.orchestra = { top: st.orchestra!.top, all: null };
    st.studioTime = { topHours: st.studioTime!.topHours, allHours: null };
    const d = byId(st, 'minimal');
    expect(d.orchestra!.caption).toBe('agents at once on Oct 14');
    expect(d['studio-time']!.caption).toBe('agent hours: 0.62 years of round-the-clock work');
  });

  it('discography timeline and band roles', () => {
    expect(c.discography!.lines).toEqual([{ accent: 'Feb 1', text: 'Claude Opus 5' }, { accent: 'Sep 1', text: 'Claude Opus 5.5' }]);
    expect(c['band-roles']).toMatchObject({ big: 'Claude on build' });
    expect(c['band-roles']!.lines![0]).toEqual({ accent: 'build', text: 'Claude', value: '43 min · 7 prompts' });
  });

  it('spend: the bill and what caching saved', () => {
    expect(c.spend).toMatchObject({
      big: '$163,912',
      caption: "At API list prices, your band's studio time would have cost $163,912. Caching saved $1,204,332.",
      footer: 'list prices of 2026-12-04 · excludes 2 unpriced models',
    });
  });

  it('magnum opus: your title, else the ticket key from standard; with no title, the commit count', () => {
    expect(byId(sensitiveStats(), 'standard')['magnum-opus']).toMatchObject({
      label: 'YOUR MAGNUM OPUS', big: 'ACME-CORP-SECRET-42', caption: '310 commits · 16 weeks · 88 agent sessions', footer: 'Apr 1 → Jul 15',
      track: 'Magnum opus: ACME-CORP-SECRET-42',
    });
    const untitled = byId(sensitiveStats(), 'minimal')['magnum-opus']!;
    expect(untitled).toMatchObject({
      label: 'YOUR MAGNUM OPUS', big: '310 commits', caption: 'one project · 16 weeks · 88 agent sessions', footer: 'Apr 1 → Jul 15',
      track: 'Magnum opus: 310 commits',
    });
    expect(JSON.stringify(untitled)).not.toMatch(/untitled/i);
    expect(byId(sensitiveStats(), 'minimal', { opusTitle: 'The Settings Saga' })['magnum-opus']).toMatchObject({
      big: 'The Settings Saga', caption: '310 commits · 16 weeks · 88 agent sessions',
    });
    const st = sensitiveStats();
    st.magnumOpus = { ...st.magnumOpus!, sessions: null };
    expect(byId(st, 'minimal')['magnum-opus']!.caption).toBe('one project · 16 weeks');
  });

  it('musician: the artist and runner-up, or archetypes with --no-artists', () => {
    expect(c.musician).toMatchObject({ big: 'Daft Punk', caption: 'Humans and robots, making the record together.' });
    expect(c.musician!.lines).toEqual([{ accent: 'archetype', text: 'The Human-Robot Duo' }, { accent: 'with a touch of', text: 'Quincy Jones' }]);
    const plain = byId(sensitiveStats(), 'full', { artists: false }).musician!;
    expect(plain.big).toBe('The Human-Robot Duo');
    expect(plain.lines![1]).toEqual({ accent: 'with a touch of', text: 'The Conductor' });
  });

  it('back cover: up to 8 numbered tracks from the cards shown', () => {
    const back = c['back-cover']!;
    expect(back.lines).toHaveLength(8);
    expect(back.lines![0]).toEqual({ accent: '01', text: '15,400 commits' });
    expect(back.lines!.at(-1)!.text).toMatch(/^Most like: /);
    const few = cards(sensitiveStats(), 'minimal', { cards: ['hero', 'back-cover'] });
    expect(few.at(-1)!.lines).toEqual([{ accent: '01', text: '15,400 commits' }]);
  });

  it('omits cards with no data, including the hero at zero commits', () => {
    const s: YearStats = {
      ...sensitiveStats(),
      commits: { total: 0, solo: 0, withAgents: 0, agentAuthored: 0, unattributedAgent: 0 },
      agentsCredited: [], topModels: [], activeDays: 0, longestStreak: null, busiestMonth: null, latestNight: null, topLanguages: [],
      topAreas: [], repos: [], agentSessions: null, minutesPerCommit: null, biggestDay: null, goldenHour: null, nightOwl: null,
      weeklyGrid: [], genre: [], remixes: 0, openingClosing: null, modelDebuts: [], orchestra: null, studioTime: null, prompts: null,
      lines: null, bSides: null, spend: null, bandRoles: [], magnumOpus: null,
    };
    expect(cards(s, 'full', { cards: 'all', showSpend: true })).toEqual([]);
  });
});
