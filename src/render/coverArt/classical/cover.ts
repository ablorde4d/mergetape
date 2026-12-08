import type { Card, CardData, Side } from '../../../cards.js';
import * as facts from '../facts.js';
import { COMMAND, dataOf, n, type DataOf } from '../frame.js';
import type { ClassicalKit } from '../kit.js';
import { comeOn, mark, r1, scaled } from '../marks.js';
import { drawing, MIN_TEXT, offsetText, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, STACK_GAP, stackName } from '../type.js';
import { border, flourish, hatch, heading, label, LEAF, listing, MONTH_NAMES, on, PAD, page, set, WIDTH, type ClassicalInput, type Inks, type Scene } from './frame.js';

/** Organ pipes, each standing as tall as its number from its foot to its lip. */
export function pipes(values: number[], area: { width: number; height: number }, peak: number, progress: number, inks: Inks, kind: string): string[] {
  const slot = area.width / values.length;
  const w = Math.min(slot * 0.74, 120);
  return values.map((v, i) => {
    const h = scaled(v, peak, area.height, progress);
    if (!h) return '';
    const x = slot * (i + 0.5);
    const [l, r, top, base] = [x - w / 2, x + w / 2, area.height - h, area.height];
    const foot = Math.min(w * 0.7, h * 0.3);
    const body = v === peak ? inks.gilt : inks.pale;
    return `<g ${mark(kind, h)}><path d="M${r1(l)} ${r1(top)}H${r1(r)}V${r1(base - foot)}L${r1(x + w * 0.12)} ${r1(base)}H${r1(x - w * 0.12)}L${r1(l)} ${r1(base - foot)}Z" fill="${body}" stroke="${inks.ink}" stroke-width="2.5"/><rect x="${r1(x + w * 0.14)}" y="${r1(top)}" width="${r1(w * 0.22)}" height="${r1(Math.max(0, h - foot))}" fill="url(#hatch)"/>${h > foot + w * 0.8 ? `<path d="M${r1(x - w * 0.26)} ${r1(base - foot - w * 0.12)}Q${r1(x)} ${r1(base - foot - w * 0.75)} ${r1(x + w * 0.26)} ${r1(base - foot - w * 0.12)}Z" fill="${inks.ink}"/>` : ''}</g>`;
  });
}

/** Two laurel branches meeting at the foot of a circle of radius r. */
export const laurel = (cx: number, cy: number, r: number, count: number, leaf: string, stem: string) =>
  [-1, 1].map((side) => `<path d="M${r1(cx)} ${r1(cy + r)}A${r1(r)} ${r1(r)} 0 0 ${side < 0 ? 1 : 0} ${r1(cx + side * r * Math.sin(2.6))} ${r1(cy - r * Math.cos(Math.PI - 2.6))}" fill="none" stroke="${stem}" stroke-width="${r1(r * 0.02)}"/>${Array.from({ length: count }, (_, i) => { const a = 0.22 + (i * 2.3) / count; const [x, y] = [cx + side * r * Math.sin(a), cy + r * Math.cos(a)]; return [-1, 1].map((q) => `<path d="${LEAF}" fill="${leaf}" transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(side * (90 - (a * 180) / Math.PI) + q * 34)}) scale(${(r * 0.0024).toFixed(4)})"/>`).join(''); }).join('')}`).join('');

/** The cover: the season, on an organ with a pipe a month. */
export function classicalCover(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<ClassicalInput, 'format'>): Scene {
  const { inks } = kit;
  const tone = on(inks, 'burgundy');
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const top = set(`THE ${meta.year} SEASON`, 'capitals', 48, 540, 130, inks.gilt, 'center');
  const logo = set('MERGETAPE', 'capitals', fitType('MERGETAPE', 'capitals', WIDTH + 20, 200), 540, top.bottom + 50, inks.ivory, 'center');
  const stage = { x: PAD, y: logo.bottom + 110, width: WIDTH, height: 700 };
  const name = meta.displayName;
  const nameSize = Math.min(fitType(name, 'figures', WIDTH, 112), Math.floor((108 / inkHeight(name, 'figures', 1000)) * 1000));
  const artist = set(cutType(name, 'figures', Math.max(44, nameSize), WIDTH), 'figures', Math.max(44, nameSize), 540, stage.y + stage.height + 130, inks.ivory, 'center');
  const line = hero ? `${n(hero.commits)} ${hero.commits === 1 ? 'commit' : 'commits'}` : null;
  return {
    ground: inks.burgundy,
    nodes: [
      drawing({ x: 0, y: 0, width: 1080, height: 1920 }, `<rect width="1080" height="1920" fill="${inks.burgundy}"/>${border('story', tone.line)}${flourish(540, r1(logo.bottom + 52), 460, inks.gilt)}<rect x="${PAD}" y="${r1(stage.y + stage.height)}" width="${WIDTH}" height="14" fill="${inks.gilt}"/><rect x="${PAD + 20}" y="${r1(stage.y + stage.height + 18)}" width="${WIDTH - 40}" height="4" fill="${inks.gilt}"/>`),
      ...(months ? comeOn(stage, pipes(months, stage, Math.max(...months), progress, inks, 'month'), { defs: hatch(inks.ink, 7, 2) }) : [withLoop(drawing(stage, laurel(stage.width / 2, stage.height / 2, 270, 9, inks.gilt, inks.gilt)), 'sway')]),
      ...(months ? MONTH_NAMES.flatMap((m, i) => set(m, 'mono', MIN_TEXT, PAD + (WIDTH / 12) * (i + 0.5), stage.y + stage.height + 42, inks.ivory, 'center').nodes) : []),
      ...top.nodes, ...logo.nodes, ...artist.nodes, ...label(facts.guests(find('credits')?.agents ?? [], hero), WIDTH, 58, 540, artist.bottom + 62, inks.ivory, 'center'), ...(line ? set(line, 'garamond', 58, 540, artist.bottom + 122, inks.gilt, 'center').nodes : []),
      ...(months ? label('the taller the pipe, the busier the month', WIDTH, 36, 540, 1718, inks.ivory, 'center') : []), ...set(COMMAND, 'mono', 28, 540, 1774, inks.ivory, 'center').nodes,
    ],
  };
}

/** The slide before each side: a medallion. */
export function classicalDivider(side: Side, cards: Card[], kit: ClassicalKit): Scene {
  const { inks } = kit;
  const of = { A: { big: 'A', name: 'SIDE A', who: 'the composer', ground: 'navy' as const }, B: { big: 'B', name: 'SIDE B', who: 'the orchestra', ground: 'green' as const }, bonus: { big: '&', name: 'ENCORE', who: 'by popular demand', ground: 'burgundy' as const } }[side];
  const tone = on(inks, of.ground);
  const tracks = facts.tracksOn(cards, side);
  const size = fitType(of.big, 'figures', 380, 460);
  const all = { x: 0, y: 0, width: 1080, height: 1920 };
  const name = set(of.name, 'capitals', fitType(of.name, 'capitals', WIDTH, 130), 540, 1290, inks.ivory, 'center');
  const who = set(of.who, 'garamond', 88, 540, name.bottom + 56, inks.gilt, 'center');
  return {
    ground: inks[of.ground],
    nodes: [
      drawing(all, `<rect width="1080" height="1920" fill="${inks[of.ground]}"/>${border('story', tone.line)}<circle cx="540" cy="760" r="262" fill="${inks.ivory}"/><circle cx="540" cy="760" r="244" fill="none" stroke="${inks.bronze}" stroke-width="5"/>${Array.from({ length: 60 }, (_, i) => `<circle cx="540" cy="510" r="5" fill="${inks.gilt}" transform="rotate(${i * 6} 540 760)"/>`).join('')}`),
      ...comeOn({ x: 0, y: 310, width: 1080, height: 900 }, [laurel(540, 450, 360, 11, inks.gilt, inks.gilt)], { loop: 'sway' }), ...set(of.big, 'figures', size, 540, 760 - inkHeight(of.big, 'figures', size) / 2, inks.burgundy, 'center').nodes, ...name.nodes, ...who.nodes, ...(tracks ? set(tracks, 'mono', 34, 540, who.bottom + 46, inks.ivory, 'center').nodes : []), ...set(COMMAND, 'mono', 28, 540, 1774, inks.ivory, 'center').nodes,
    ],
  };
}

/** Your match, cut into a plinth under a laurel wreath. */
export function mostLike(card: Card, { format, kit, progress }: ClassicalInput): Scene {
  const d = dataOf(card, 'musician');
  const { inks } = kit;
  const story = format === 'story';
  const sheet = page(card, format, inks, 'ivory', card.footer);
  const name = heading('MOST LIKE', format, sheet.top + (story ? 50 : 20), inks.ink, sheet.tone.line);
  const line = story ? 70 : 50;
  let y = sheet.bottom - d.runnersUp.length * line;
  const runners = listing(d.runnersUp.map((r) => ({ name: r.name, share: `${r.match}% match` })), { x: PAD, y, width: WIDTH, height: 0 }, sheet.tone, line);
  if (d.runnersUp.length) { y -= story ? 42 : 30; runners.unshift(...set('ALSO ON THE PROGRAM', 'mono', MIN_TEXT, 540, y, inks.ink, 'center').nodes); }
  y -= story ? 60 : 32;
  const said = label(card.caption, WIDTH, story ? 50 : 34, 540, y, inks.ink, 'center');
  y -= story ? 60 : 32;
  const plinth = { x: PAD, y: name.bottom + (story ? 400 : 40), width: WIDTH, height: 0 };
  plinth.height = y - plinth.y;
  const tagSize = d.archetype ? fitType(d.archetype.toUpperCase(), 'capitals', WIDTH - 120, story ? 60 : 36) : 0;
  const tagH = d.archetype ? inkHeight(d.archetype.toUpperCase(), 'capitals', tagSize) + (story ? 46 : 24) : 0;
  const stack = stackName(card.big, 'figures', WIDTH - 130, plinth.height - tagH - (story ? 150 : 76), story ? 220 : 150);
  let at = plinth.y + (story ? 30 : 14) + (plinth.height - (story ? 60 : 30) - tagH - stack.height) / 2;
  const names = stack.lines.flatMap((l) => { const t = offsetText(l, stack.size, 540, at, { color: inks.ivory, under: inks.ink, progress, role: 'figures', align: 'center' }); at += inkHeight(l, 'figures', stack.size) + STACK_GAP * stack.size; return t.nodes; });
  const p = plinth;
  return {
    ground: inks.ivory,
    nodes: [
      ...sheet.under, drawing(p, `<rect width="${p.width}" height="${r1(p.height)}" fill="${inks.burgundy}"/><rect x="14" y="14" width="${p.width - 28}" height="${r1(p.height - 28)}" fill="none" stroke="${inks.gilt}" stroke-width="4"/>`),
      ...(story ? comeOn({ x: PAD, y: name.bottom + 20, width: WIDTH, height: 370 }, [laurel(WIDTH / 2, 170, 150, 8, inks.green, inks.green), `<g transform="translate(${WIDTH / 2} 168)"><path d="M-34 88V-70L40 -90V66" fill="none" stroke="${inks.burgundy}" stroke-width="14"/><ellipse cx="-58" cy="88" rx="32" ry="23" fill="${inks.burgundy}" transform="rotate(-18 -58 88)"/><ellipse cx="16" cy="66" rx="32" ry="23" fill="${inks.burgundy}" transform="rotate(-18 16 66)"/></g>`]) : []),
      ...sheet.over, ...name.nodes, ...names, ...(d.archetype ? set(d.archetype.toUpperCase(), 'capitals', tagSize, 540, p.y + p.height - tagH - (story ? 10 : 6), inks.gilt, 'center').nodes : []), ...said.map((x) => withAnim(x, 'fade')), ...runners,
    ],
  };
}

/** The whole year on the program. */
export function theProgram(card: Card, { format, kit }: ClassicalInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { inks } = kit;
  const story = format === 'story';
  const sheet = page(card, format, inks, 'ivory', 'the audience is asked to keep its commits atomic');
  const name = heading('THE PROGRAM', format, sheet.top + (story ? 50 : 20), inks.ink, sheet.tone.line);
  const by = label(`An evening with ${d.host}`, WIDTH, story ? 64 : 40, 540, name.bottom + (story ? 50 : 26), inks.burgundy, 'center');
  const tiles = d.tiles.slice(0, 8);
  const first = name.bottom + (story ? 120 : 60);
  const cols = story ? 1 : 2;
  const lines = Math.max(1, Math.ceil(tiles.length / cols));
  const row = Math.min(story ? 170 : 160, (sheet.bottom - first) / lines);
  const w = (WIDTH - 50 * (cols - 1)) / cols;
  return {
    ground: inks.ivory,
    nodes: [
      ...sheet.under, ...sheet.over, ...name.nodes, ...by,
      ...tiles.flatMap((t, i) => {
        const x = PAD + (i % cols) * (w + 50);
        const y = first + Math.floor(i / cols) * row;
        const small = story ? 48 : 36;
        const words = cutType(t.label, 'garamond', small, w * 0.5);
        const size = Math.max(30, fitType(t.big, 'figures', w * 0.48, story ? 80 : 50));
        const big = cutType(t.big, 'figures', size, w * 0.48);
        return [...set(big, 'figures', size, x, y + (row - inkHeight(big, 'figures', size)) / 2, i % 2 ? inks.navy : inks.burgundy).nodes, ...set(words, 'garamond', small, x + w, y + (row - inkHeight(words, 'garamond', small)) / 2, inks.ink, 'right').nodes, withAnim(drawing({ x, y: y + row - 4, width: w, height: 4 }, `<rect width="${r1(w)}" height="2.5" fill="${inks.bronze}"/>`), 'fade')];
      }),
    ],
  };
}
