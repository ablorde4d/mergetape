import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { ALL_KITS, type RnbKit } from '../src/render/coverArt/kit.js';
import { inMotion } from '../src/render/coverArt/motion.js';
import { eachOf, pack } from '../src/render/coverArt/rnb/brush.js';
import { strands } from '../src/render/coverArt/rnb/sideA.js';
import { ARTBOARD, artboard, coverScene, dividerScene, sceneFor, type Format, type Scene } from '../src/render/coverArt/scenes.js';
import { FAMILY } from '../src/render/coverArt/type.js';
import type { Node } from '../src/render/nodes.js';
import { drawScene } from '../src/render/png.js';
import type { YearStats } from '../src/stats.js';
import { contrast, deck, drawn, inkOf, luminance, scenesOf, svgsOf, toSvg, wordsOf, YEARS } from './fixtures/coverArt.js';
import { sensitiveStats } from './fixtures/stats.js';

const kit = ALL_KITS.find((k): k is RnbKit => k.genre === 'rnb')!;
const s = sensitiveStats();
const draw = (id: string, over: Partial<YearStats> = {}, format: Format = 'story', progress = 1) => sceneFor(deck(over, 'Ada Example', true, 'full').find((c) => c.id === id)!, { format, kit, progress });
const say = (id: string, over: Partial<YearStats> = {}, format: Format = 'story') => wordsOf(draw(id, over, format)).join(' ');
/** The numbers one attribute takes on every mark of a class, over all the card's drawings. */
const marks = (scene: Scene, kind: string, attr: string) =>
  [...svgsOf(scene.nodes).join('').matchAll(new RegExp(`class="${kind}"[^>]*`, 'g'))].map(([tag]) => Number(new RegExp(` ${attr}="([\\d.]+)"`).exec(tag)?.[1]));
const count = (scene: Scene, kind: string) => (svgsOf(scene.nodes).join('').match(new RegExp(`class="${kind}"`, 'g')) ?? []).length;

describe('R&B text reads on its painted grounds', () => {
  /** The card without its words or a neon title's light, as pixels, so contrast is measured against what is really behind them. */
  const behind = async (scene: Scene, format: Format) => {
    const bare = (x: Node): Node[] => (typeof x.props.children === 'string' && (!x.props.hidden || x.props.style!.fontFamily === FAMILY.script) ? [] : [{ ...x, props: { ...x.props, ...(Array.isArray(x.props.children) ? { children: (x.props.children as Node[]).flatMap(bare) } : {}) } }]);
    const { width, height } = ARTBOARD[format];
    const image = new Resvg(await toSvg(artboard({ ...scene, nodes: scene.nodes.flatMap(bare) }, format), width, height)).render();
    const { pixels } = image;
    return (x: number, y: number) => { const i = (Math.round(y) * width + Math.round(x)) * 4; return `#${[0, 1, 2].map((k) => pixels[i + k]!.toString(16).padStart(2, '0')).join('')}`; };
  };

  for (const year of ['usual', 'a wild year', 'missing pieces']) {
    for (const format of ['story', 'square'] as const) {
      it(`${year}, ${format}: at least 4.5:1, or 3:1 for headlines`, async () => {
        const { stats, level } = YEARS[year]!;
        const weak: string[] = [];
        for (const [id, scene] of scenesOf(kit, deck(stats, 'Ada Example', true, level ?? 'full'), format, 'Ada Example')) {
          const at = await behind(scene, format);
          for (const { text, color, size, turned: t } of await inkOf(scene, format)) {
            const seen: number[] = [];
            for (let y = t.y; y < t.bottom; y += 6) for (let x = t.x; x < t.right; x += 6) seen.push(contrast(color, at(x, y)));
            seen.sort((a, b) => a - b);
            // Nearly all of it has to pass: a stray star or a glint under one letter doesn't hide a word.
            const low = seen[Math.floor(seen.length * 0.04)]!;
            if (low < (size >= 48 ? 3 : 4.5)) weak.push(`${id}: "${text}" ${low.toFixed(1)}`);
          }
        }
        expect(weak).toEqual([]);
      });
    }
  }

  it('every ink of type comes from the kit', () => {
    const inks = new Set<unknown>(Object.values(kit.inks));
    for (const [id, scene] of scenesOf(kit, deck({}, 'Ada Example', true, 'full'), 'story', 'Ada Example')) {
      const walk = (x: Node): void => { if (x.props.style?.color !== undefined && !x.props.hidden) expect(inks.has(x.props.style.color), `${id} ${String(x.props.style.color)}`).toBe(true); if (Array.isArray(x.props.children)) (x.props.children as Node[]).forEach(walk); };
      scene.nodes.forEach(walk);
    }
    expect(luminance(kit.inks.cream)).toBeGreaterThan(0.8);
  });
});

describe('R&B words are true', () => {
  const cover = (over: Partial<YearStats> = {}, without: string[] = []) => wordsOf(coverScene(deck(over).filter((c) => !without.includes(c.id)), { displayName: 'Ada', year: 2026 }, { kit, progress: 1 })).join('\n');

  it('the cover', () => {
    expect(cover()).toContain('feat. Claude');
    expect(cover({}, ['credits'])).toContain('feat. your agents');
    expect(cover({ commits: { ...s.commits, solo: s.commits.total, withAgents: 0, agentAuthored: 0, unnamedAgent: 0 }, agentsCredited: [], agentCommits: [] })).toContain('No features. All you.');
    expect(cover({ monthly: [] })).not.toContain('moon');
  });

  it('captions hold for edge cases', () => {
    const t = s.tickets!;
    const f = { you: { sessions: 1, hours: 5 }, agent: { sessions: 0, hours: 0 }, auto: { sessions: 0, hours: 0 }, unknown: { sessions: 0, hours: 0 }, typedPrompts: 9, agentPrompts: 0 };
    const cases: [string, Partial<YearStats>, string][] = [
      ['hero', { minutesPerCommit: 1 }, 'One every minute'], ['hero', { commits: { ...s.commits, total: 1, solo: 1, withAgents: 0, agentAuthored: 0 } }, 'commit, with love'],
      ['golden-hour', { goldenHour: { hour: 23, commits: 1 } }, '1 commit landed between 11 and midnight.'], ['night-owl', { nightOwl: { commits: 3, pct: 0 } }, 'Under 1% of your year'],
      ['biggest-day', { biggestDay: { date: '2026-03-10', commits: 1 } }, 'commit in one day'], ['streak', { longestStreak: { days: 1, start: '2026-03-01', end: '2026-03-01' } }, 'day in a row'],
      ['lines', { lines: { written: 0, deleted: 0 } }, 'Nothing written, nothing taken back.'], ['lines', { lines: { written: 5, deleted: 9 } }, 'You took back more than you wrote.'], ['lines', { lines: { written: 5, deleted: 0 } }, 'And you took none of them back.'],
      ['remixes', { remixes: 1 }, 'undone'], ['b-sides', { bSides: 1 }, 'pull request never merged'], ['cycle', { tickets: { ...t, medianDays: 40 } }, 'the first 28 days'],
      ['bug-feature', { tickets: { ...t, bugs: 0, features: 4 } }, 'No thorns. All roses.'], ['bug-feature', { tickets: { ...t, bugs: 999, features: 1 } }, '99.9% thorns.'],
      ['reviews', { reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] } }, 'Copilot reviewed 4 of yours.'], ['reviews', { reviews: { given: 1, agentReviewedPrs: [] } }, "someone else's work your time."],
      ['orchestra', { orchestra: { top: { peak: 1, date: '2026-10-14' }, all: null } }, 'one microphone an agent'], ['studio-time', { studioTime: { topHours: 8766, allHours: 8766 } }, 'year of nonstop work'],
      ['studio-time', { studioTime: { topHours: 0.2, allHours: null } }, '<1'], ['factory', { factory: f }, 'You started every one of them.'], ['factory', { factory: { ...f, agentPrompts: 40 } }, 'None on record as started without you.'],
      ['prompts', { prompts: { total: 1, perDay: 0 } }, 'Less than a prompt a day.'], ['discography', { modelDebuts: [{ model: 'Claude Opus 5.5', date: '2026-03-10' }] }, 'Made its debut'],
      ['band-roles', { bandRoles: [s.bandRoles[0]!], bandGuests: [] }, 'A group of one.'], ['magnum-opus', { magnumOpus: { ...s.magnumOpus!, sessions: null } }, 'commits, week by week'],
    ];
    for (const [id, over, words] of cases) expect(say(id, over), `${id}: ${words}`).toContain(words);
    expect(say('orchestra', { orchestra: { top: { peak: 4, date: '2026-10-14' }, all: { peak: 4, date: '2026-10-14' } } })).not.toMatch(/subagents/i);
    expect(say('spend', { spend: { usd: 5, savedUsd: 0, unpricedModels: 0, priceDate: '2026-12-04' } })).not.toContain('Caching');
    expect(say('areas')).not.toContain('%');
  });

  it('every key to the artwork is on both formats, whole', () => {
    const keys: Record<string, string> = {
      hero: 'a rose a month', credits: 'would be every commit', 'biggest-day': 'a full glass = 120 commits in a day', 'golden-hour': 'a building an hour', 'night-owl': 'lit from midnight to 5 AM', streak: 'one link a day',
      genre: 'a full decanter is all your changes', lines: 'on one scale', 'b-sides': 'one petal a pull request', cycle: 'one square a day', 'bug-feature': 'as big as its count', reviews: 'one envelope for every 20 pull requests',
      orchestra: 'the peak with subagents', 'hours-with': 'on a 24-hour dial', 'studio-time': 'one whole gold band = a year of hours', factory: 'each white key is 1/20 of the hours', discography: 'Claude 2', 'band-roles': '% of sessions', 'magnum-opus': 'commits + agent sessions, week by week',
    };
    for (const [id, key] of Object.entries(keys)) for (const format of ['story', 'square'] as const) expect(say(id, {}, format), `${id} ${format}`).toContain(key);
    // A key cut short explains nothing, however big the year.
    const wild = drawn(kit, deck({ ...YEARS['a wild year']!.stats, orchestra: { top: { peak: 123_456, date: '2026-12-31' }, all: { peak: 123_456_789, date: '2026-12-31' } } }, 'Ada Example', true, 'full'));
    for (const card of wild) for (const line of wordsOf(sceneFor(card, { format: 'square', kit, progress: 1 }))) if (/^(a |an |one |gold|the |who |both |each |%|commits)/.test(line)) expect(line, card.id).not.toMatch(/…$/);
  });
});

describe('R&B marks come from numbers', () => {
  const ratio = (v: number[]) => v.map((x) => Number((x / Math.max(...v)).toFixed(2)));

  it('lengths and heights are in proportion, and nothing is drawn for zero', () => {
    const monthly = [100, 50, 25, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(ratio(marks(draw('hero', { monthly }), 'stem', 'height'))).toEqual([1, 0.5, 0.25]);
    const week = [0, 0, 25, 100, 50, 0, 0].map((commits, i) => ({ date: `2026-03-${String(7 + i).padStart(2, '0')}`, commits }));
    expect(ratio(marks(draw('biggest-day', { biggestWeek: week }), 'pour', 'height'))).toEqual([0.25, 1, 0.5]);
    expect(ratio(marks(draw('lines', { lines: { written: 1000, deleted: 250 } }), 'sign', 'data-h'))).toEqual([1, 0.25]);
    expect(count(draw('lines', { lines: { written: 1000, deleted: 0 } }), 'sign')).toBe(1);
    expect(ratio(marks(draw('genre', { genre: [{ prefix: 'fix', pct: 60 }, { prefix: 'feat', pct: 30 }] }), 'layer', 'height'))).toEqual([1, 0.5]);
    expect(ratio(marks(draw('magnum-opus', { magnumOpus: { ...s.magnumOpus!, weekly: [10, 5, 0, 20] } }), 'beat', 'height'))).toEqual([0.5, 0.25, 1]);
    const ribbons = draw('credits', { agentCommits: [{ agent: 'Claude', commits: s.commits.total / 2 }, { agent: 'Codex', commits: s.commits.total / 4 }] }).nodes.filter((x) => x.props.anim === 'fill').map((x) => x.props.style!.width as number);
    expect(ratio(ribbons).slice(0, 2)).toEqual([1, 0.5]);
  });

  it('the moons are lit for their share of the busiest month, by area', () => {
    const moons = (monthly: number[]) => svgsOf(coverScene(deck({ monthly }), { displayName: 'Ada', year: 2026 }, { kit, progress: 1 }).nodes).join('');
    const svg = moons([100, 75, 25, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // Half the disc, plus or minus half an ellipse as wide as |2 × share − 1|.
    expect(svg.match(/A40 80 0 0 1 /g)).toHaveLength(1);
    expect(svg.match(/A40 80 0 0 0 /g)).toHaveLength(1);
    expect(svg.match(/r="80" fill="#fff4ea"/g)).toHaveLength(1);
  });

  it('buildings are as tall as their hour, and only the hours in question are lit', () => {
    const hourly = Array.from({ length: 24 }, (_, i) => ({ 2: 50, 22: 100 })[i] ?? 0);
    for (const id of ['golden-hour', 'night-owl']) {
      const walls = svgsOf(draw(id, { hourly, goldenHour: { hour: 22, commits: 100 } }).nodes).find((x) => /width="41"/.test(x))!;
      expect(ratio([...walls.matchAll(/width="41" height="([\d.]+)"/g)].map((m) => Number(m[1]))), id).toEqual([0.5, 1]);
    }
    const lit = (id: string, ink: string) => svgsOf(draw(id, { hourly, goldenHour: { hour: 22, commits: 100 } }).nodes).join('').split(`<path fill="${ink}" d="M`).slice(1).map((g) => Math.floor(parseFloat(g) / 45));
    expect(new Set(lit('golden-hour', '#fff0c8'))).toEqual(new Set([22]));
    expect(new Set(lit('night-owl', '#ffdf9e'))).toEqual(new Set([2]));
  });

  it('counts are counts, or one mark for several with the key saying so', () => {
    for (const days of [1, 7, 42, 200, 366]) for (const [w, h] of [[936, 700], [936, 300]] as const) expect(strands(days, w, h).links, `${days}`).toHaveLength(days);
    expect(count(draw('streak', { longestStreak: { days: 200, start: '2026-01-01', end: '2026-07-19' } }), 'link')).toBe(200);
    const pads = marks(draw('cycle', { tickets: { ...s.tickets!, medianDays: 3.5 } }), 'day', 'width');
    expect(pads.reduce((a, b) => a + b, 0) / Math.max(...pads)).toBeCloseTo(3.5, 1);
    expect(count(draw('projects', { projects: { ...s.projects!, total: 18 } }), 'spine')).toBe(18);
    expect(count(draw('reviews', { reviews: { given: 45, agentReviewedPrs: [] } }), 'note')).toBe(45);
    // 1,532 at 20 an envelope is 76 whole ones and three fifths of another.
    const many = draw('reviews', { reviews: { given: 1532, agentReviewedPrs: [] } });
    expect([count(many, 'note'), count(many, 'part')]).toEqual([77, 1]);
    const whole = draw('reviews', { reviews: { given: 1540, agentReviewedPrs: [] } });
    expect([count(whole, 'note'), count(whole, 'part')]).toEqual([77, 0]);
    expect(marks(many, 'part', 'width')[0]! / marks(many, 'part', 'height')[0]!).toBeCloseTo(0.6, 1);
    expect(count(draw('reviews', { reviews: { given: 0, agentReviewedPrs: [{ agent: 'Copilot', prs: 4 }] } }), 'note')).toBe(0);
    expect(count(draw('b-sides', { bSides: 121 }), 'part')).toBe(1);
    const voices = draw('orchestra', { orchestra: { top: { peak: 9, date: '2026-10-14' }, all: { peak: 31, date: '2026-10-14' } } });
    expect([count(voices, 'lit'), count(voices, 'dim')]).toEqual([9, 22]);
    expect(count(draw('discography'), 'gem')).toBe(s.modelDebuts.length);
    expect(count(draw('studio-time', { studioTime: { topHours: 8766 * 2.25, allHours: null } }), 'band')).toBe(3);
    const piano = draw('factory', { factory: { ...s.factory!, you: { sessions: 1, hours: 50 }, agent: { sessions: 1, hours: 25 }, auto: { sessions: 1, hours: 25 }, unknown: { sessions: 0, hours: 0 } } });
    const run = (scene: Scene) => [0, 1, 2].map((i) => marks(scene, `key-${i}`, 'width').reduce((a, b) => a + b, 0) / 50);
    expect(run(piano).map((v) => Math.round(v * 10) / 10)).toEqual([10, 5, 5]);
    // One hour in a hundred is a fifth of a key, not none.
    expect(run(draw('factory', { factory: { ...s.factory!, you: { sessions: 1, hours: 1 }, agent: { sessions: 1, hours: 99 }, auto: { sessions: 0, hours: 0 }, unknown: { sessions: 0, hours: 0 } } }))[0]).toBeCloseTo(0.2, 2);
    expect([1, 120, 121, 1532, 45_678].map((v) => eachOf(v, 120))).toEqual([1, 1, 2, 20, 500]);
  });

  it('thorns and roses cover areas in proportion', () => {
    const size = (kind: string) => Number(new RegExp(`scale\\(([\\d.]+)\\)"><circle class="${kind}"`).exec(svgsOf(draw('bug-feature', { tickets: { ...s.tickets!, bugs: 25, features: 100 } }).nodes).join(''))![1]);
    expect((size('thorn') / size('rose')) ** 2).toBeCloseTo(0.25, 2);
  });

  it('the watch fills for the average day', () => {
    const face = svgsOf(draw('hours-with', { agentSessions: { ...s.agentSessions!, hours: 338 * 6 }, daysElapsed: 338 }).nodes).join('');
    // Six hours of 24 is a quarter turn: from the top of the dial to its right-hand side.
    expect(face).toContain('M0 -78A78 78 0 0 1 78 0');
  });

  it('packs any number of things inside the space it is given', () => {
    for (const many of [1, 2, 5, 23, 120]) for (const tall of [0.74, 1, 1.85]) {
      const spot = pack(many, { width: 936, height: 400 }, tall, 250);
      for (let i = 0; i < many; i++) { const { x, y } = spot.at(i); expect(x - spot.size / 2 >= -0.01 && x + spot.size / 2 <= 936.01 && y - (spot.size * tall) / 2 >= -0.01 && y + (spot.size * tall) / 2 <= 400.01, `${many} ${tall}`).toBe(true); }
    }
  });
});

describe('R&B in motion', () => {
  it('titles come on where they stand, so nothing crosses the number below, and are there from the first frame', () => {
    const cards = deck({}, 'Ada Example', true, 'full');
    for (const progress of [0, 0.05, 0.2, 0.5]) {
      for (const scene of [...drawn(kit, cards).map((c) => sceneFor(c, { format: 'story', kit, progress })), coverScene(cards, { displayName: 'Ada', year: 2026 }, { kit, progress })]) {
        for (const node of inMotion(scene.nodes, progress)) {
          if (node.props.anim === 'rise') throw new Error('an R&B card title moves');
          if (node.props.anim === 'flicker') expect([node.props.style!.transform, (node.props.style!.opacity as number) > 0.4]).toEqual([undefined, true]);
        }
      }
    }
  });

  it('every card, the cover and the dividers draw different pictures partway in', async () => {
    const cards = deck({}, 'Ada Example', true, 'full');
    const png = (at: (progress: number) => Scene, progress: number) => drawScene(at(progress), kit, 'story', progress);
    const all: [string, (p: number) => Scene][] = [
      ...drawn(kit, cards).map((c): [string, (p: number) => Scene] => [c.id, (progress) => sceneFor(c, { format: 'story', kit, progress })]),
      ['cover', (progress) => coverScene(cards, { displayName: 'Ada', year: 2026 }, { kit, progress })], ['side B', () => dividerScene('B', cards, kit)],
    ];
    for (const [id, at] of all) expect((await png(at, 0.2)).equals(await png(at, 1)), id).toBe(false);
  });
});
