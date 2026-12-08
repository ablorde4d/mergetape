import { describe, expect, it } from 'vitest';
import { buildCards, CARD_IDS, dailyShare, DEFAULT_CARDS, duration, fingerprint, sharePct, type CardOptions } from '../src/cards.js';
import { GENRES } from '../src/genres.js';
import { filterStats } from '../src/share.js';
import type { YearStats } from '../src/stats.js';
import { sensitiveStats } from './fixtures/stats.js';

type Level = 'minimal' | 'standard' | 'full';
const cards = (s: YearStats, level: Level = 'minimal', opts: Partial<CardOptions> = {}) =>
  buildCards(filterStats(s, level, { showSpend: opts.showSpend }), { displayName: 'Ada Example', drop: [], ...opts });
const byId = (s: YearStats, level: Level = 'full', opts: Partial<CardOptions> = {}) =>
  Object.fromEntries(cards(s, level, { cards: 'all', ...opts }).map((c) => [c.id, c]));

describe('the deck', () => {
  it('has 28 cards and a back cover, eleven of them by default', () => {
    expect(CARD_IDS).toHaveLength(29);
    expect(DEFAULT_CARDS).toHaveLength(11);
    expect(DEFAULT_CARDS.every((id) => CARD_IDS.includes(id))).toBe(true);
  });

  it('default: the eleven starred cards, in story order, back cover last', () => {
    expect(cards(sensitiveStats()).map((c) => c.id)).toEqual([
      'hero', 'credits', 'biggest-day', 'night-owl', 'orchestra', 'studio-time', 'band-roles', 'magnum-opus', 'musician', 'liner-sheet', 'back-cover',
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
      expect(c.label).toMatch(/^[A-Z0-9 '&.-]+$/);
      expect(c.tag).toMatch(/^(SIDE A|SIDE B|BONUS) · 2026$/);
      expect(c.command.startsWith('$ ')).toBe(true);
      expect(c.command).not.toMatch(/[\w.]+@[\w-]+\.\w|\/home\//);
      expect(c.hash).toBe(fingerprint(c.id, [c.big, c.caption, c.lines ?? [], c.grid ?? [], c.footer, c.visual ?? null, c.data]));
      expect(c.hash).toMatch(/^[0-9a-f]{7}$/);
    }
  });
});

describe('card copy', () => {
  const c = byId(sensitiveStats(), 'full', { showSpend: true });

  it('hero: total, minutes per commit and the agent share', () => {
    expect(c.hero).toMatchObject({ big: '15,400', caption: 'commits · one every 34 minutes · 75% feat. your agents', side: 'A' });
  });

  it('credits: liner notes with each agent\'s share of your commits', () => {
    expect(c.credits).toMatchObject({ big: 'Ada Example', caption: 'feat. Claude, Codex, CANARY-AGENT' });
    expect(c.credits!.visual).toEqual({
      kind: 'notes', title: 'LINER NOTES',
      rows: [{ label: 'feat(claude)', value: '66%' }, { label: 'feat(codex)', value: '8%' }, { label: 'feat(canary-agent)', value: '<1%' },
        { label: 'feat(an agent)', value: '3%' },
        { label: 'no agent on record', value: '25%' },
      ],
      footnote: 'no agent on record = no co-author line, agent branch or agent session at commit time',
    });
  });

  it('hero and credits say "no agent on record", and the note shows only with that row', () => {
    expect(c.hero!.footer).toBe('11,586 with agents · 3,814 with no agent on record');
    const s = sensitiveStats();
    s.commits = { ...s.commits, solo: 0 };
    const v = byId(s).credits!.visual as { rows: { label: string }[]; footnote?: string };
    expect(v.rows.map((r) => r.label)).not.toContain('no agent on record');
    expect(v.footnote).toBeUndefined();
    expect(JSON.stringify(cards(sensitiveStats(), 'minimal', { cards: 'all' }))).not.toContain('no agent found');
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

  it('discography: the true count, the five newest debuts, makers by count with "other" last', () => {
    const st = sensitiveStats();
    const models = [
      'Claude Opus 4.6', 'GPT-5.4', 'Claude Sonnet 4.6', 'GPT-5.5', 'GLM-5.2', 'Gemini 4 Neon', 'acme-proxy-7', 'GPT-6.1 Sol',
      'Claude Opus 5.5', 'DeepSeek V4 Flash', 'GPT-6.2 Sol', 'Claude Fable 5.2', 'Kimi K2', 'GPT-6.2 Astra', 'acme-proxy-8', 'acme-proxy-9',
    ];
    st.modelDebuts = models.map((model, i) => ({ model, date: `2026-${String(i % 12 + 1).padStart(2, '0')}-0${i < 12 ? 1 : 2}` }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const min = byId(st, 'minimal').discography!;
    expect(min.big).toBe('16 models');
    expect(min.lines).toHaveLength(5);
    expect(min.lines![0]).toEqual({ accent: 'Dec 1', text: 'Claude Fable 5.2' });
    const v = min.visual!;
    expect(v.kind === 'timeline' && v.points).toHaveLength(16);
    expect(v.kind === 'timeline' && v.groups).toEqual([
      { label: 'OpenAI', count: 5, tone: 1 }, { label: 'Claude', count: 4, tone: 0 }, { label: 'open models', count: 3, tone: 3 },
      { label: 'Google', count: 1, tone: 2 }, { label: 'other', count: 3, tone: 4 },
    ]);
    expect(JSON.stringify(min)).not.toContain('acme');
    expect(JSON.stringify(byId(st, 'standard').discography)).toContain('acme-proxy-7');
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
    expect(c.discography).toMatchObject({ big: '2 models', caption: 'debuted on your record this year', footer: 'first commit or session per model' });
    expect(c.discography!.lines).toEqual([{ accent: 'Sep 1', text: 'Claude Opus 5.5' }, { accent: 'Feb 1', text: 'Claude Opus 5' }]);
    expect(c.discography!.visual).toEqual({
      kind: 'timeline',
      points: [{ at: 31 / 365, label: 'Claude Opus 5', tone: 0 }, { at: 243 / 365, label: 'Claude Opus 5.5', tone: 0 }],
      groups: [{ label: 'Claude', count: 2, tone: 0 }],
    });
    expect(c['band-roles']).toMatchObject({ big: 'Claude on build' });
    expect(c['band-roles']!.lines).toBeUndefined();
    const v = c['band-roles']!.visual;
    expect(v).toMatchObject({ kind: 'stacked', legend: ['plan', 'build', 'fix', 'review', 'test'] });
    expect(v!.kind === 'stacked' && v!.rows[0]).toEqual({
      label: 'Claude', accent: 'build', note: 'typical session 43 m · 7 prompts', parts: [20, 35, 25, 5, 10],
    });
    expect(c['band-roles']!.footer).toBe('typical = median session; roles from first-prompt keywords');
  });

  it('band roles: light users get a line, built-in agents at minimal, every name from standard', () => {
    const at = (level: Level) => {
      const v = byId(sensitiveStats(), level)['band-roles']!.visual!;
      return v.kind === 'stacked' ? v.footnote : undefined;
    };
    expect(at('minimal')).toBe('also on the record: Antigravity (8 sessions)');
    expect(at('standard')).toBe('also on the record: Antigravity (8 sessions), CANARY-GUEST (3 sessions)');
    const st = sensitiveStats();
    st.bandGuests = [];
    const v = byId(st, 'standard')['band-roles']!.visual!;
    expect(v.kind === 'stacked' && v.footnote).toBeUndefined();
  });

  it.each([
    [0, '0 m'], [37.2, '37 m'], [59.4, '59 m'], [59.6, '1 h'], [60, '1 h'], [120, '2 h'], [165.6, '2 h 46 m'], [61, '1 h 1 m'],
  ])('duration(%s) → %s', (minutes, text) => {
    expect(duration(minutes)).toBe(text);
  });

  it('band roles: one prompt is singular', () => {
    const st = sensitiveStats();
    st.bandRoles = [{ ...st.bandRoles[0]!, medianMinutes: 165.6, medianPrompts: 1 }];
    const v = byId(st, 'minimal')['band-roles']!.visual!;
    expect(v.kind === 'stacked' && v.rows[0]!.note).toBe('typical session 2 h 46 m · 1 prompt');
  });

  it('spend: the bill and what caching saved', () => {
    expect(c.spend).toMatchObject({
      big: '$163,912',
      caption: "At API list prices, your band's studio time would have cost $163,912. Caching saved $1,204,332.",
      footer: 'list prices of 2026-12-04 · excludes 2 unpriced models',
    });
  });

  it('magnum opus: says "still in progress" at every level when its ticket is open', () => {
    const open = { ...sensitiveStats(), magnumOpus: { ...sensitiveStats().magnumOpus!, open: true } };
    expect(byId(open, 'minimal', { opusTitle: 'The ARS migration' })['magnum-opus']).toMatchObject({
      big: 'The ARS migration', caption: '310 commits · 16 weeks · 88 agent sessions · still in progress',
    });
    expect(byId(open, 'minimal')['magnum-opus']!.caption).toBe('one project · 16 weeks · 88 agent sessions · still in progress');
    expect(byId(sensitiveStats(), 'minimal')['magnum-opus']!.caption).not.toContain('in progress');
  });

  it('magnum opus: your title, else the ticket key from standard; with no title, the commit count', () => {
    expect(byId(sensitiveStats(), 'standard')['magnum-opus']).toMatchObject({
      label: 'YOUR MAGNUM OPUS', big: 'ACME-CORP-SECRET-42', caption: '310 commits · 16 weeks · 88 agent sessions',
      footer: 'Apr 1 → Jul 15 · CANARY-TICKET-PROJECT', track: 'Magnum opus: ACME-CORP-SECRET-42',
    });
    // The ticket title from a --tickets file is free text: full only.
    expect(byId(sensitiveStats(), 'standard')['magnum-opus']!.lines).toBeUndefined();
    expect(byId(sensitiveStats(), 'full')['magnum-opus']).toMatchObject({
      big: 'CANARY-TICKET-TITLE settings rework', lines: [{ accent: 'ticket', text: 'ACME-CORP-SECRET-42' }],
    });
    // At full the real ticket name beats your own title; below full your title leads.
    expect(byId(sensitiveStats(), 'full', { opusTitle: 'The Settings Saga' })['magnum-opus']!.big).toBe('CANARY-TICKET-TITLE settings rework');
    expect(byId(sensitiveStats(), 'standard', { opusTitle: 'The Settings Saga' })['magnum-opus']!.big).toBe('The Settings Saga');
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

  it('tickets: shipped and the share with agents; project names from standard', () => {
    expect(byId(sensitiveStats(), 'minimal').tickets).toMatchObject({
      label: 'TICKETS SHIPPED', big: '120', caption: 'tickets shipped · 70% with your agents', side: 'A', track: '120 tickets shipped',
    });
    expect(byId(sensitiveStats(), 'minimal').tickets!.lines).toBeUndefined();
    expect(byId(sensitiveStats(), 'standard').tickets!.lines).toEqual([
      { text: 'CANARY-TICKET-PROJECT', value: '70 tickets' }, { text: 'Web', value: '50 tickets' },
    ]);
  });

  it('cycle: the median days, and where it was counted from', () => {
    expect(c.cycle).toMatchObject({ label: 'FROM TICKET TO DONE', big: '3.5 days', caption: 'median from started (or created) to done', footer: 'over 110 tickets' });
    const st = sensitiveStats();
    st.tickets = { ...st.tickets!, medianDays: 1, fromCreated: 0 };
    expect(byId(st).cycle).toMatchObject({ big: '1 day', caption: 'median from started to done' });
    st.tickets = { ...st.tickets!, fromCreated: 110 };
    expect(byId(st).cycle!.caption).toBe('median from created to done');
    st.tickets = { ...st.tickets!, medianDays: null };
    expect(byId(st).cycle).toBeUndefined();
  });

  it('bug-feature: bugs to features from labels, skipped when neither shows up', () => {
    expect(c['bug-feature']).toMatchObject({ big: '40 : 60', caption: 'bugs fixed : features shipped · 40% bugs' });
    expect(c['bug-feature']!.visual).toEqual({ kind: 'split', unit: 'count', parts: [{ label: 'bugs', value: 40 }, { label: 'features', value: 60, faded: true }] });
    const st = sensitiveStats();
    st.tickets = { ...st.tickets!, bugs: 0, features: 0 };
    expect(byId(st)['bug-feature']).toBeUndefined();
  });

  it('reviews: the pull requests you reviewed, and each agent that reviewed yours', () => {
    expect(byId(sensitiveStats(), 'minimal').reviews).toMatchObject({
      label: 'REVIEWS', big: '1,532', caption: 'pull requests you reviewed · Copilot reviewed 210 of yours', side: 'A', track: '1,532 reviews given',
      lines: [{ text: 'Copilot', value: '210 pull requests of yours' }, { text: 'Codex', value: '1 pull request of yours' }],
    });
    const st = sensitiveStats();
    st.reviews = { given: 1, agentReviewedPrs: [] };
    expect(byId(st).reviews).toMatchObject({ big: '1', caption: 'pull request you reviewed' });
    expect(byId(st).reviews!.lines).toBeUndefined();
    st.reviews = { given: 0, agentReviewedPrs: [] };
    expect(byId(st).reviews).toBeUndefined();
  });

  it('musician: the artist, and explained runners-up with % match, or archetypes with --no-artists', () => {
    expect(c.musician).toMatchObject({ big: 'Daft Punk', caption: 'Humans and robots, making the record together.' });
    expect(c.musician!.lines).toEqual([{ accent: 'archetype', text: 'The Human-Robot Duo' }, { accent: 'with a touch of', text: 'Quincy Jones' }]);
    expect(c.musician!.visual).toEqual({
      kind: 'meters',
      title: 'RUNNERS-UP · OTHER STYLES YOUR YEAR MATCHED',
      rows: [
        { label: 'Quincy Jones', value: 1.1 / 1.25, note: '88% match', meta: 'The Conductor · 10+ agents running at once' },
        { label: 'The Weeknd', value: 1.02 / 1.25, note: '82% match', meta: 'The Night Shift · 25%+ commits after midnight' },
      ],
    });
    const plain = byId(sensitiveStats(), 'full', { artists: false }).musician!;
    expect(plain.big).toBe('The Human-Robot Duo');
    expect(plain.visual!.kind === 'meters' && plain.visual!.rows[0]).toMatchObject({
      label: 'The Conductor',
      meta: '10+ agents running at once',
    });
    // A style with no artist, or a deck without artists, names itself once, in every genre.
    for (const genre of GENRES) {
      const cases: [Partial<YearStats>, boolean][] = [[{ musician: { id: 'fallback', runnerUp: null }, musicianScores: [] }, true], [{}, false]];
      for (const [over, artists] of cases) {
        const card = byId({ ...sensitiveStats(), ...over }, 'minimal', { genre, artists }).musician!;
        expect(JSON.stringify([card.big, card.lines, card.data]).split(card.big), `${genre} ${card.big}`).toHaveLength(2);
      }
    }
    // Dark sleeves flip the streak footer from "darker is busier" to "brighter is busier".
    expect(byId(sensitiveStats(), 'minimal', { genre: 'mixed' }).streak!.footer).toBe('one square a day, darker is busier');
    expect(byId(sensitiveStats(), 'minimal', { genre: 'hiphop' }).streak!.footer).toBe('one square a day, brighter is busier');
  });

  it('visuals: monthly bars, the week around the hit, the 24-hour clock, the orchestra, studio time, the opus weeks', () => {
    expect(c.hero!.visual).toEqual({
      kind: 'bars',
      bars: sensitiveStats().monthly.map((value, i) => ({ value, label: 'JFMAMJJASOND'[i], ...(i === 2 ? { accent: true } : {}) })),
    });
    const week = c['biggest-day']!.visual!;
    expect(week.kind === 'bars' && week.bars.map((b) => [b.label, b.value, !!b.accent])).toEqual([
      ['Sat', 30, false], ['Sun', 12, false], ['Mon', 80, false], ['Tue', 120, true], ['Wed', 60, false], ['Thu', 70, false], ['Fri', 40, false],
    ]);
    const clock = c['night-owl']!.visual!;
    expect(clock.kind).toBe('clock');
    expect(clock.kind === 'clock' && clock.hours).toHaveLength(24);
    expect(clock.kind === 'clock' && clock.accentHours).toEqual([0, 1, 2, 3, 4]);
    const goldenClock = c['golden-hour']!.visual!;
    expect(goldenClock.kind).toBe('clock');
    expect(goldenClock.kind === 'clock' && goldenClock.accentHours).toEqual([22]);
    const inv = c.spend!.visual!;
    expect(inv.kind).toBe('invoice');
    expect(inv.kind === 'invoice' && inv.stamp).toMatch(/% SAVED BY CACHING$/);
    const poster = c['liner-sheet']!.visual!;
    expect(poster.kind).toBe('poster');
    expect(poster.kind === 'poster' && poster.streak.catalog).toBe('CAT. MT-26-MX');
    expect(c.hero!.badge).toEqual({ top: 'CERTIFIED', big: 'PLATINUM', sub: '10K+ COMMITS' });
    expect(c.hero!.emblem?.agentShares?.length).toBeGreaterThan(0);
    expect(c.hero!.emblem?.monthly).toHaveLength(12);
    expect(c.musician!.flip).toBe(true);
    expect(c.musician!.ghost).toBeUndefined();
    expect(c.orchestra!.visual).toEqual({ kind: 'dots', solid: 9, faded: 22 });
    expect(c['studio-time']!.visual).toEqual({
      kind: 'split', unit: 'hours', parts: [{ label: 'top-level', value: 5400.2 }, { label: 'subagents', value: 9100.7 - 5400.2, faded: true }],
    });
    const opus = c['magnum-opus']!.visual!;
    expect(opus.kind === 'bars' && opus.bars.map((b) => b.value)).toEqual(sensitiveStats().magnumOpus!.weekly);
    expect(opus.kind === 'bars' && opus.bars.findIndex((b) => b.accent)).toBe(10);
    expect(c.streak!.grid).toHaveLength(53);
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
      commits: { total: 0, solo: 0, withAgents: 0, agentAuthored: 0, unattributedAgent: 0, unnamedAgent: 0 },
      agentsCredited: [], topModels: [], activeDays: 0, longestStreak: null, busiestMonth: null, latestNight: null, topLanguages: [],
      topAreas: [], repos: [], agentSessions: null, minutesPerCommit: null, daysElapsed: 1, biggestDay: null, goldenHour: null, nightOwl: null,
      weeklyGrid: [], genre: [], remixes: 0, openingClosing: null, modelDebuts: [], orchestra: null, studioTime: null, factory: null, prompts: null,
      lines: null, bSides: null, spend: null, bandRoles: [], bandGuests: [], magnumOpus: null, tickets: null, reviews: null, projects: null,
    };
    expect(cards(s, 'full', { cards: 'all', showSpend: true })).toEqual([]);
  });
});

describe('sharePct', () => {
  it('never shows a credited agent as 0%', () => {
    expect(sharePct(3, 23_468)).toBe('<1%');
    expect(sharePct(0, 100)).toBe('0%');
    expect(sharePct(84, 100)).toBe('84%');
    expect(sharePct(1, 0)).toBe('0%');
  });
});

describe('dailyShare', () => {
  it('turns year-long hours into an everyday picture', () => {
    expect(dailyShare(6217, 338)).toBe('about 18 hours of every day');
    expect(dailyShare(2400.5, 338)).toBe('about 7 hours of every day');
    expect(dailyShare(9999, 365)).toBe('about 24 hours of every day');
    expect(dailyShare(100, 365)).toBe('about 16 minutes a day');
    expect(dailyShare(1, 365)).toBe('about 1 minute a day');
    expect(dailyShare(10, 0)).toBe('about 10 hours of every day');
  });

  it('is what the hours-with card says, with the session count moved to the footer', () => {
    const card = buildCards(filterStats(sensitiveStats(), 'minimal', { showSpend: false }), { displayName: 'Ada', drop: [], cards: 'all' }).find((c) => c.id === 'hours-with')!;
    expect(card.caption).toBe('hours with at least one agent open · about 7 hours of every day');
    expect(card.footer).toBe('overlapping sessions counted once · 1,200 sessions');
  });
});

describe('the lines card charts only lines', () => {
  const lines = (written: number, deleted: number, monthly = sensitiveStats().monthly) =>
    buildCards(filterStats({ ...sensitiveStats(), lines: { ...sensitiveStats().lines!, written, deleted }, monthly }, 'minimal'), {
      displayName: 'Ada Example', drop: [], cards: ['lines'],
    }).find((x) => x.id === 'lines')!;

  it('draws the written and deleted totals, with their ratio', () => {
    expect(lines(6400, 1000).visual).toEqual({
      kind: 'split', unit: 'count', parts: [{ label: 'written', value: 6400 }, { label: 'deleted', value: 1000, tone: 2 }],
      footnote: '6.4 written for every 1 deleted',
    });
  });

  it('does not change with commits a month, which say nothing about lines', () => {
    expect(lines(6400, 1000, Array(12).fill(0)).visual).toEqual(lines(6400, 1000).visual);
  });

  it('leaves the ratio out when a side is zero, and the chart out when both are', () => {
    expect(lines(50, 0).visual).not.toHaveProperty('footnote');
    expect(lines(0, 50).visual).not.toHaveProperty('footnote');
    expect(lines(0, 0).visual).toBeUndefined();
  });
});
