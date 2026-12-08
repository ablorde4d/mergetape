import type { Card, CardData, Side } from '../../../cards.js';
import * as facts from '../facts.js';
import { COMMAND, dataOf, n, type DataOf } from '../frame.js';
import type { MetalKit } from '../kit.js';
import { moving } from '../loops.js';
import { comeOn, mark, r1, scaled } from '../marks.js';
import { box, drawing, MIN_TEXT, offsetText, paragraph, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, STACK_GAP, stackName } from '../type.js';
import { label, logo, MONTH_NAMES, on, page, poster, readout, set, type MetalInput, type Scene } from './frame.js';

/** A spire a value: a solid bar with a pointed roof. The height to the tip is the number; the roof is only style. */
export function meters(values: number[], area: { width: number; height: number }, peak: number, progress: number, ink: string, hot: string, back: string, kind: string): string[] {
  const slot = area.width / values.length;
  const w = slot * 0.72;
  return values.map((v, i) => {
    const h = scaled(v, peak, area.height, progress);
    if (!h) return '';
    const x = slot * i + (slot - w) / 2;
    const roof = Math.min(h, w * 0.9);
    const y = area.height - h;
    // A slit window down the shaft, in the ground's colour, once the spire is tall enough to hold one.
    const slit = h - roof > 60 ? `<rect x="${r1(x + w / 2 - 3)}" y="${r1(y + roof + 18)}" width="6" height="${r1(Math.min(90, (h - roof) * 0.4))}" fill="${back}"/>` : '';
    return `<path ${mark(kind, h)} d="M${r1(x)} ${r1(area.height)}V${r1(y + roof)}L${r1(x + w / 2)} ${r1(y)}L${r1(x + w)} ${r1(y + roof)}V${r1(area.height)}Z" fill="${v === peak ? hot : ink}"/>${slit}`;
  });
}

/** A full moon with a cloud of rings round it, for a card with nothing to count. */
export const moire = (cx: number, cy: number, r: number, a: string, b: string) => [
  `<g fill="none" stroke="${b}" stroke-width="5">${Array.from({ length: Math.max(1, Math.floor((r * 0.4) / 26)) }, (_, i) => `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.62 + (i + 1) * 26)}"/>`).join('')}</g>`,
  `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.58)}" fill="${a}"/>`,
];

/** The cover: a skyline of spires, one a month, under a blood moon. */
export function metalCover(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<MetalInput, 'format'>): Scene {
  const { inks } = kit;
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const [x, w] = [60, 960];
  const top = set(`DEMO TAPE / ${meta.year}`, 'mono', 34, x, 92, inks.bone);
  const head = logo('Mergetape', w, 250, x, top.bottom + 40, inks.bone, inks.red, 52);
  const stage = { x, y: head.bottom + 60, width: w, height: 760 };
  const name = meta.displayName;
  const nameSize = Math.min(fitType(name, 'blackletter', w, 150), Math.floor((130 / inkHeight(name, 'blackletter', 1000)) * 1000));
  const artist = set(cutType(name, 'blackletter', Math.max(48, nameSize), w), 'blackletter', Math.max(48, nameSize), x, stage.y + stage.height + 90, inks.bone);
  return {
    ground: inks.black,
    nodes: [
      page('story', `<rect width="1080" height="1920" fill="${inks.black}"/><circle cx="540" cy="${r1(stage.y + stage.height * 0.42)}" r="${r1(stage.height * 0.4)}" fill="${inks.gore}"/><rect x="${x}" y="${r1(stage.y + stage.height)}" width="${w}" height="4" fill="${inks.bone}"/>`),
      ...(months ? comeOn(stage, meters(months, stage, Math.max(...months), progress, inks.bone, inks.red, inks.black, 'month'), { layers: 4 }) : comeOn(stage, moire(w / 2, 380, 340, inks.blood, inks.ash))),
      ...(months ? MONTH_NAMES.flatMap((m, i) => set(m, 'mono', MIN_TEXT, x + (w / 12) * (i + 0.5), stage.y + stage.height + 24, inks.bone, 'center').nodes) : []),
      ...top.nodes, ...(hero ? set(`${n(hero.commits)} ${hero.commits === 1 ? 'COMMIT' : 'COMMITS'}`, 'mono', 34, x + w, 92, inks.red, 'right').nodes : []), ...head.nodes,
      ...artist.nodes, ...label(facts.guests(find('credits')?.agents ?? [], hero), w, 54, x, artist.bottom + 60, inks.red), ...(months ? set('a spire a month: the taller, the busier', 'mono', MIN_TEXT, x, 1764, inks.bone).nodes : []), ...set(COMMAND, 'mono', 28, x, 1824, inks.bone).nodes,
    ],
  };
}

/** The slide before each side: the moon, and the side's name as a logo. */
export function metalDivider(side: Side, cards: Card[], kit: MetalKit): Scene {
  const { inks } = kit;
  const of = { A: { name: 'Side A', who: 'the summoner', ground: 'black' as const, a: inks.blood, b: inks.ash }, B: { name: 'Side B', who: 'and the horde', ground: 'blood' as const, a: inks.black, b: inks.gore }, bonus: { name: 'Bonus', who: 'encore from the grave', ground: 'bone' as const, a: inks.blood, b: inks.steel } }[side];
  const tone = on(inks, of.ground);
  const tracks = facts.tracksOn(cards, side);
  const name = logo(of.name, 960, 300, 60, 1240, tone.name, tone.hot, 56);
  const who = set(of.who, 'typed', fitType(of.who, 'typed', 950, 80), 62, name.bottom + 50, tone.ink);
  return {
    ground: inks[of.ground],
    nodes: [...comeOn({ x: 0, y: 140, width: 1080, height: 1080 }, moire(540, 540, 500, of.a, of.b)), ...name.nodes, ...who.nodes, ...(tracks ? set(tracks, 'mono', 34, 62, who.bottom + 50, tone.ink).nodes : []), ...set(COMMAND, 'mono', 28, 62, 1824, tone.ink).nodes],
  };
}

/** Your match, its name set as a band logo. */
export function mostLike(card: Card, { format, kit, progress }: MetalInput): Scene {
  const d = dataOf(card, 'musician');
  const { inks } = kit;
  const story = format === 'story';
  const sheet = poster(card, format, inks, 'blood', 'Most Like', card.footer);
  const { tone, x, width } = sheet;
  const line = story ? 70 : 50;
  let y = sheet.bottom - d.runnersUp.length * line;
  const runners = readout(d.runnersUp.map((r) => ({ name: r.name, share: `${r.match}% match` })), { x, y, width, height: 0 }, tone, line);
  if (d.runnersUp.length) { y -= story ? 44 : 34; runners.unshift(...set('ALSO ON THE BILL', 'mono', MIN_TEXT, x, y, tone.ink).nodes); }
  const said = (top: number) => paragraph(card.caption, 'typed', story ? 38 : 30, x, top, width, 2, { color: tone.ink, leading: 1.2 });
  y -= said(0).bottom + (story ? 44 : 22);
  const caption = said(y).nodes;
  y -= story ? 28 : 16;
  const tag = d.archetype ? (() => { const s = fitType(d.archetype, 'typed', width, story ? 70 : 46); y -= inkHeight(d.archetype, 'typed', s); return set(d.archetype, 'typed', s, x, y, tone.ink); })() : null;
  y -= story ? 60 : 26;
  const room = y - sheet.top;
  const stack = stackName(card.big, 'blackletter', width - 14, room * (story ? 0.8 : 0.92), story ? 300 : 190);
  let at = sheet.top + (room - stack.height) / 2;
  const names = stack.lines.flatMap((l) => { const t = offsetText(l, stack.size, x - 4, at, { color: inks.bone, under: inks.black, progress, role: 'blackletter' }); at += inkHeight(l, 'blackletter', stack.size) + STACK_GAP * stack.size; return [moving(t, 'shake')]; });
  return { ground: inks.blood, nodes: [...sheet.nodes, ...names, ...(tag?.nodes ?? []), ...caption, ...runners] };
}

/** The whole year sewn onto one battle jacket: a patch a number. */
export function readoutCard(card: Card, { format, kit }: MetalInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { inks } = kit;
  const story = format === 'story';
  const sheet = poster(card, format, inks, 'black', 'Battle Jacket', 'every patch, one jacket');
  const { tone, x, width } = sheet;
  const by = label(`worn by ${d.host}`, width, story ? 48 : 32, x, sheet.top + (story ? 20 : 14), tone.ink);
  const tiles = d.tiles.slice(0, 8);
  const top = sheet.top + (story ? 78 : 44);
  const gap = story ? 18 : 12;
  const rows = Math.max(1, Math.ceil(tiles.length / 2));
  const h = Math.min(340, (sheet.bottom - top - gap * (rows - 1)) / rows);
  const w = (width - gap) / 2;
  const looks: [string, string, string][] = [[inks.bone, inks.black, inks.black], [inks.black, inks.bone, inks.bone], [inks.blood, inks.bone, inks.black], [inks.steel, inks.black, inks.black], [inks.black, inks.red, inks.red], [inks.bone, inks.gore, inks.gore], [inks.blood, inks.bone, inks.bone], [inks.black, inks.bone, inks.steel]];
  return {
    ground: inks.black,
    nodes: [
      ...sheet.nodes, ...by,
      ...tiles.map((t, i) => {
        const full = tiles.length % 2 === 1 && i === tiles.length - 1;
        const tw = full ? width : w;
        const [back, ink, stitch] = looks[i]!;
        const pad = story ? 28 : 20;
        const small = Math.max(MIN_TEXT, fitType(t.label, 'typed', tw - pad * 2, story ? 40 : 28));
        const words = cutType(t.label, 'typed', small, tw - pad * 2);
        const size = Math.max(MIN_TEXT, fitType(t.big, 'mega', tw - pad * 2, story ? 110 : 70));
        const big = cutType(t.big, 'mega', size, tw - pad * 2);
        const sewn = drawing({ x: 0, y: 0, width: tw, height: h }, `<rect x="7" y="7" width="${r1(tw - 14)}" height="${r1(h - 14)}" fill="none" stroke="${stitch}" stroke-width="3" stroke-dasharray="10 7"/>`);
        return withLoop(withAnim(box(x + (i % 2) * (w + gap), top + Math.floor(i / 2) * (h + gap), tw, h, { backgroundColor: back, border: `3px solid ${inks.ash}` }, [sewn, ...set(big, 'mega', size, pad, h - pad - inkHeight(big, 'mega', size), ink).nodes, ...set(words, 'typed', small, pad, pad, ink).nodes]), 'fade'), 'jitter', (i * 3) / 8);
      }),
    ],
  };
}
