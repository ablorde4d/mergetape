import type { Card, CardData, Side } from '../../../cards.js';
import * as facts from '../facts.js';
import { COMMAND, dataOf, n, type DataOf } from '../frame.js';
import type { ElectronicKit } from '../kit.js';
import { comeOn, mark, r1, scaled } from '../marks.js';
import { box, MIN_TEXT, offsetText, paragraph, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, STACK_GAP, stackName } from '../type.js';
import { grid, label, MONTH_NAMES, on, page, poster, readout, set, type ElectronicInput, type Scene } from './frame.js';

/** A level meter a value: a solid bar, cut into segments. The height is the number; the cuts are only style. */
export function meters(values: number[], area: { width: number; height: number }, peak: number, progress: number, ink: string, hot: string, back: string, kind: string): string[] {
  const slot = area.width / values.length;
  const w = slot * 0.8;
  return values.map((v, i) => {
    const h = scaled(v, peak, area.height, progress);
    if (!h) return '';
    const x = slot * i + (slot - w) / 2;
    const cuts = Array.from({ length: Math.floor((h - 1) / 26) }, (_, k) => `<rect x="${r1(x)}" y="${r1(area.height - (k + 1) * 26)}" width="${r1(w)}" height="6" fill="${back}"/>`).join('');
    return `<rect ${mark(kind, h)} x="${r1(x)}" y="${r1(area.height - h)}" width="${r1(w)}" height="${r1(h)}" fill="${v === peak ? hot : ink}"/>${cuts}`;
  });
}

/** Rings that beat against each other: two sets of circles, a little apart. */
export const moire = (cx: number, cy: number, r: number, a: string, b: string, off = 46) => [a, b].map((ink, k) => `<g fill="none" stroke="${ink}" stroke-width="9">${Array.from({ length: Math.floor(r / 22) }, (_, i) => `<circle cx="${r1(cx + (k ? off : -off))}" cy="${r1(cy)}" r="${(i + 1) * 22}"/>`).join('')}</g>`);

/** The cover: the year through a level meter. */
export function electronicCover(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<ElectronicInput, 'format'>): Scene {
  const { inks } = kit;
  const tone = on(inks, 'black');
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const [x, w] = [60, 960];
  const logo = set('MERGETAPE', 'wideset', fitType('MERGETAPE', 'wideset', w, 220), x - 4, 130, inks.lime);
  const top = set(`LIVE SET / ${meta.year}`, 'mono', 34, x, logo.bottom + 40, inks.white);
  const stage = { x, y: top.bottom + 56, width: w, height: 800 };
  const name = meta.displayName.toUpperCase();
  const nameSize = Math.min(fitType(name, 'wideset', w, 100), Math.floor((90 / inkHeight(name, 'wideset', 1000)) * 1000));
  const artist = set(cutType(name, 'wideset', Math.max(40, nameSize), w), 'wideset', Math.max(40, nameSize), x, stage.y + stage.height + 120, inks.white);
  return {
    ground: inks.black,
    nodes: [
      page('story', `<rect width="1080" height="1920" fill="${inks.black}"/><g transform="translate(${stage.x} ${r1(stage.y)})">${grid(stage, tone.dim, 12, 10)}</g>`),
      ...(months ? comeOn(stage, meters(months, stage, Math.max(...months), progress, inks.blue, inks.lime, inks.black, 'month'), { layers: 4 }) : comeOn(stage, moire(w / 2, 400, 360, inks.lime, inks.blue), { loop: 'drift' })),
      ...(months ? MONTH_NAMES.flatMap((m, i) => set(m, 'mono', MIN_TEXT, x + (w / 12) * (i + 0.5), stage.y + stage.height + 24, inks.white, 'center').nodes) : []),
      ...logo.nodes.map((q) => withAnim(q, 'slide')), ...top.nodes, ...(hero ? set(`${n(hero.commits)} ${hero.commits === 1 ? 'COMMIT' : 'COMMITS'}`, 'mono', 34, x + w, logo.bottom + 40, inks.lime, 'right').nodes : []),
      ...artist.nodes, ...label(facts.guests(find('credits')?.agents ?? [], hero), w, 54, x, artist.bottom + 60, inks.lime), ...(months ? set('the taller the meter, the busier the month', 'mono', MIN_TEXT, x, 1764, inks.white).nodes : []), ...set(COMMAND, 'mono', 28, x, 1824, inks.white).nodes,
    ],
  };
}

/** The slide before each side: interference. */
export function electronicDivider(side: Side, cards: Card[], kit: ElectronicKit): Scene {
  const { inks } = kit;
  const of = { A: { name: 'SIDE A', who: 'one operator', ground: 'blue' as const, a: inks.lime, b: inks.white }, B: { name: 'SIDE B', who: 'and the machines', ground: 'lime' as const, a: inks.black, b: inks.blue }, bonus: { name: 'BONUS', who: 'still running', ground: 'silver' as const, a: inks.blue, b: inks.black } }[side];
  const tone = on(inks, of.ground);
  const tracks = facts.tracksOn(cards, side);
  const name = set(of.name, 'wideset', fitType(of.name, 'wideset', 950, 230), 60, 1330, tone.ink);
  const who = set(of.who, 'grotesk', 90, 62, name.bottom + 44, tone.ink);
  return {
    ground: inks[of.ground],
    nodes: [...comeOn({ x: 0, y: 160, width: 1080, height: 1080 }, moire(540, 540, 480, of.a, of.b), { loop: 'drift' }), ...name.nodes.map((q) => withAnim(q, 'slide')), ...who.nodes, ...(tracks ? set(tracks, 'mono', 34, 62, who.bottom + 50, tone.ink).nodes : []), ...set(COMMAND, 'mono', 28, 62, 1824, tone.ink).nodes],
  };
}

/** Your match, with its own echo. */
export function mostLike(card: Card, { format, kit, progress }: ElectronicInput): Scene {
  const d = dataOf(card, 'musician');
  const { inks } = kit;
  const story = format === 'story';
  const sheet = poster(card, format, inks, 'blue', 'MOST LIKE', card.footer);
  const { tone, x, width } = sheet;
  const line = story ? 70 : 50;
  let y = sheet.bottom - d.runnersUp.length * line;
  const runners = readout(d.runnersUp.map((r) => ({ name: r.name, share: `${r.match}% match` })), { x, y, width, height: 0 }, tone, line);
  if (d.runnersUp.length) { y -= story ? 44 : 34; runners.unshift(...set('ALSO IN THE MIX', 'mono', MIN_TEXT, x, y, tone.ink).nodes); }
  const said = (top: number) => paragraph(card.caption, 'grotesk', story ? 38 : 30, x, top, width, 2, { color: tone.ink, leading: 1.2 });
  y -= said(0).bottom + (story ? 44 : 22);
  const caption = said(y).nodes;
  y -= story ? 28 : 16;
  const tag = d.archetype ? (() => { const s = fitType(d.archetype, 'grotesk', width, story ? 76 : 48); y -= inkHeight(d.archetype, 'grotesk', s); return set(d.archetype, 'grotesk', s, x, y, inks.lime); })() : null;
  y -= story ? 60 : 26;
  const stack = stackName(card.big.toUpperCase(), 'wideset', width - 14, (y - sheet.top) * (story ? 0.42 : 0.6), story ? 230 : 150);
  const first = y - stack.height - 10;
  const room = first - sheet.top;
  let at = first;
  const names = stack.lines.flatMap((l) => { const t = offsetText(l, stack.size, x - 4, at, { color: inks.white, under: inks.black, progress, role: 'wideset' }); at += inkHeight(l, 'wideset', stack.size) + STACK_GAP * stack.size; return t.nodes; });
  // The first line again and again above it, each one quieter.
  const tall = inkHeight(stack.lines[0]!, 'wideset', stack.size);
  const step = Math.max(30, Math.min(tall * 0.62, room / 5));
  const echoes = Array.from({ length: Math.min(5, Math.floor((room - 6) / step)) }, (_, i) => i + 1).reverse().map((i) => {
    const q = set(stack.lines[0]!, 'wideset', stack.size, x - 4, first - i * step, inks.lime).nodes[0]!;
    return withLoop(withAnim({ ...q, props: { ...q.props, hidden: true, style: { ...q.props.style, color: inks.blue, WebkitTextStroke: `10px ${i % 2 ? inks.lime : inks.white}` } } }, 'fade'), 'float', i / 6);
  });
  return { ground: inks.blue, nodes: [...echoes, ...sheet.nodes, ...names, ...(tag?.nodes ?? []), ...caption, ...runners] };
}

/** The whole year on one control panel. */
export function readoutCard(card: Card, { format, kit }: ElectronicInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { inks } = kit;
  const story = format === 'story';
  const sheet = poster(card, format, inks, 'black', 'READOUT', 'all systems, one screen');
  const { tone, x, width } = sheet;
  const by = label(`operator: ${d.host}`, width, story ? 48 : 32, x, sheet.top + (story ? 20 : 14), tone.ink);
  const tiles = d.tiles.slice(0, 8);
  const top = sheet.top + (story ? 78 : 44);
  const gap = story ? 18 : 12;
  const rows = Math.max(1, Math.ceil(tiles.length / 2));
  const h = Math.min(340, (sheet.bottom - top - gap * (rows - 1)) / rows);
  const w = (width - gap) / 2;
  const looks: [string, string][] = [[inks.lime, inks.black], [inks.blue, inks.white], [inks.silver, inks.black], [inks.white, inks.black], [inks.white, inks.black], [inks.silver, inks.black], [inks.blue, inks.white], [inks.lime, inks.black]];
  return {
    ground: inks.black,
    nodes: [
      ...sheet.nodes, ...by,
      ...tiles.map((t, i) => {
        const full = tiles.length % 2 === 1 && i === tiles.length - 1;
        const tw = full ? width : w;
        const [back, ink] = looks[i]!;
        const pad = story ? 24 : 16;
        const small = Math.max(MIN_TEXT, fitType(t.label, 'grotesk', tw - pad * 2, story ? 40 : 28));
        const words = cutType(t.label, 'grotesk', small, tw - pad * 2);
        const size = Math.max(MIN_TEXT, fitType(t.big, 'wideset', tw - pad * 2, story ? 96 : 60));
        const big = cutType(t.big, 'wideset', size, tw - pad * 2);
        // Only the tile is lit: the image engine fades words and what they sit on separately.
        return withAnim(box(x + (i % 2) * (w + gap), top + Math.floor(i / 2) * (h + gap), tw, h, {}, [withLoop(box(0, 0, tw, h, { backgroundColor: back }), 'glow', -i / tiles.length), ...set(big, 'wideset', size, pad, h - pad - inkHeight(big, 'wideset', size), ink).nodes, ...set(words, 'grotesk', small, pad, pad, ink).nodes]), 'fade');
      }),
    ],
  };
}
