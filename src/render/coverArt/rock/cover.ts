import type { Card, CardData, Side } from '../../../cards.js';
import * as facts from '../facts.js';
import { COMMAND, dataOf, n, type DataOf } from '../frame.js';
import type { RockKit } from '../kit.js';
import { comeOn, mark, r1, scaled } from '../marks.js';
import { box, drawing, MIN_TEXT, paragraph, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, stackName, STACK_GAP } from '../type.js';
import { halftone, label, MONTH_NAMES, odd, PAD, ransom, set, sheet, strip, tape, torn, typedList, WIDTH, type RockInput, type Scene } from './frame.js';

/** A torn black silhouette whose peaks are the months (or weeks): straight lines between true points. */
export function skyline(values: number[], area: { width: number; height: number }, peak: number, progress: number, ink: string, hot: string): string[] {
  const slot = area.width / values.length;
  const at = values.map((v) => scaled(v, peak, area.height, progress));
  return at.map((h, i) => {
    if (!h) return '';
    const [l, c, r] = [i * slot + 2, (i + 0.5) * slot, (i + 1) * slot - 2];
    return `<path ${mark('month', h)} d="M${r1(l)} ${r1(area.height)}L${r1(l + 3)} ${r1(area.height - h * (0.9 + odd(i, 3) * 0.08))}L${r1(c)} ${r1(area.height - h)}L${r1(r - 3)} ${r1(area.height - h * (0.88 + odd(i, 5) * 0.08))}L${r1(r)} ${r1(area.height)}Z" fill="${values[i] === peak ? hot : ink}"/>`;
  });
}

/** The cover: the flyer for the tour. */
export function rockCover(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<RockInput, 'format'>): Scene {
  const { inks } = kit;
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const logoSize = fitType('MERGETAPE', 'poster', WIDTH - 10, 220);
  const logo = set('MERGETAPE', 'poster', logoSize, PAD, 130, inks.hot);
  const drips = [60, 170, 330, 470, 640, 790].map((x, i) => `<rect x="${x + PAD}" y="${r1(logo.bottom - 8)}" width="9" height="${40 + ((i * 47) % 90)}" rx="4" fill="${inks.hot}"/>`).join('');
  const live = set(`LIVE! ALL ${meta.year}!`, 'marker', 92, PAD, logo.bottom + 150, inks.black);
  const big = hero ? ransom(n(hero.commits), inks, WIDTH, 250, PAD, live.bottom + 40) : null;
  const word = big ? strip(hero!.commits === 1 ? 'COMMIT' : 'COMMITS', 'poster', 84, PAD, big.bottom + 14, inks.white, inks.black, -2) : null;
  const top = (word ?? live).bottom + 50;
  const name = meta.displayName.toUpperCase();
  const nameSize = Math.min(fitType(name, 'poster', WIDTH, 96), Math.floor((86 / inkHeight(name, 'poster', 1000)) * 1000));
  const artist = cutType(name, 'poster', Math.max(44, nameSize), WIDTH);
  const feat = facts.guests(find('credits')?.agents ?? [], hero);
  const floor = 1500;
  return {
    ground: inks.black,
    nodes: [
      drawing({ x: 0, y: 0, width: 1080, height: 1920 }, `<rect width="1080" height="1920" fill="${inks.black}"/><path d="${torn(34, 60, 1012, 1720, 5, 13)}" fill="${inks.white}"/>${tape(90, 66, 150, -30)}${tape(990, 66, 150, 30)}${drips}`),
      ...logo.nodes.map((x) => withAnim(x, 'slide')), ...live.nodes, ...(big?.nodes ?? []), ...(word?.nodes ?? []),
      ...(months
        ? [...comeOn({ x: PAD, y: top, width: WIDTH, height: floor - top - 70 }, skyline(months, { width: WIDTH, height: floor - top - 70 }, Math.max(...months), progress, inks.black, inks.pink)), ...MONTH_NAMES.flatMap((m, i) => set(m, 'mono', MIN_TEXT, PAD + (WIDTH / 12) * (i + 0.5), floor - 52, inks.black, 'center').nodes)]
        : [drawing({ x: PAD, y: top, width: WIDTH, height: floor - top - 30 }, `<defs>${halftone(inks.black, 22, 7)}</defs><rect width="${WIDTH}" height="${r1(floor - top - 30)}" fill="url(#halftone)"/>`)]),
      ...set(artist, 'poster', Math.max(44, nameSize), PAD, floor + 10, inks.black).nodes, ...label(feat, WIDTH, 44, PAD, floor + 150, inks.black), ...(months ? label('the taller the month, the more commits', WIDTH, 30, PAD, floor + 214, inks.black) : []),
      ...set(COMMAND, 'mono', 28, 60, 1836, inks.white).nodes,
    ],
  };
}

/** The slide before each side. */
export function rockDivider(side: Side, cards: Card[], kit: RockKit): Scene {
  const { inks } = kit;
  const of = { A: { a: 'SIDE', b: 'A', who: 'YOU, LOUD', paper: inks.yellow }, B: { a: 'SIDE', b: 'B', who: 'THE BAND', paper: inks.pink }, bonus: { a: 'ONE', b: 'MORE', who: 'THE ENCORE', paper: inks.white } }[side];
  const tracks = facts.tracksOn(cards, side);
  const one = ransom(of.a, inks, 860, 330, 110, 330, 'center');
  const two = ransom(of.b, inks, 860, of.b.length === 1 ? 560 : 330, 110, one.bottom + 40, 'center');
  const who = strip(of.who, 'poster', fitType(of.who, 'poster', WIDTH - 60, 130), PAD, 1370, inks.white, inks.black, -2);
  const burst = Array.from({ length: 40 }, (_, i) => { const a = (i * Math.PI) / 20; const r = i % 2 ? 620 : 470 + Math.abs(odd(i, 3)) * 160; return `${r1(540 + r * Math.sin(a))} ${r1(800 - r * Math.cos(a))}`; }).join('L');
  return {
    ground: inks.black,
    nodes: [
      drawing({ x: 0, y: 0, width: 1080, height: 1920 }, `<rect width="1080" height="1920" fill="${inks.black}"/><path d="${torn(34, 60, 1012, 1720, 8, 13)}" fill="${of.paper}"/><defs>${halftone(inks.black, 18, 5)}</defs><clipPath id="page"><path d="${torn(34, 60, 1012, 1720, 8, 13)}"/></clipPath><g clip-path="url(#page)"><path d="M${burst}Z" fill="url(#halftone)"/></g>`),
      ...one.nodes, ...two.nodes, ...who.nodes, ...(tracks ? set(tracks, 'mono', 34, PAD, who.bottom + 40, inks.black).nodes : []), ...set(COMMAND, 'mono', 28, 60, 1836, inks.white).nodes,
    ],
  };
}

/** Your match, across the top of the bill. */
export function mostLike(card: Card, { format, kit }: RockInput): Scene {
  const d = dataOf(card, 'musician');
  const { inks } = kit;
  const story = format === 'story';
  const page = sheet(card, format, inks, 'pink', card.footer);
  const name = strip('MOST LIKE', 'poster', story ? 104 : 62, PAD - 10, page.top + (story ? 22 : 10), inks.pink, inks.black);
  const line = story ? 74 : 54;
  let y = page.bottom - d.runnersUp.length * line;
  const runners = typedList(d.runnersUp.map((r) => ({ name: r.name, share: `${r.match}% match` })), { x: PAD, y, width: WIDTH, height: 0 }, inks, line);
  if (d.runnersUp.length) { y -= story ? 50 : 36; runners.unshift(...set('SUPPORT', 'mono', MIN_TEXT, PAD, y, inks.black).nodes); }
  const said = (top: number) => paragraph(card.caption, 'typed', story ? 40 : 28, PAD, top, WIDTH, 2, { color: inks.black, leading: 1.25 });
  y -= said(0).bottom + (story ? 40 : 22);
  const caption = said(y).nodes;
  y -= story ? 26 : 14;
  const tag = d.archetype ? (() => { const v = d.archetype.toUpperCase(); const size = fitType(v, 'marker', WIDTH, story ? 92 : 54); y -= inkHeight(v, 'marker', size); return set(v, 'marker', size, PAD, y, inks.black); })() : null;
  y -= story ? 50 : 22;
  const room = y - name.bottom - (story ? 60 : 22);
  const star = { x: PAD, y: name.bottom + (story ? 20 : 4), width: WIDTH, height: story ? room * 0.42 : 0 };
  const stack = stackName(card.big.toUpperCase(), 'poster', (WIDTH - 40) * 0.86, story ? room * 0.46 : room * 0.72, story ? 220 : 150);
  const pads = stack.size * 0.48;
  const tall = stack.lines.reduce((h, l) => h + inkHeight(l, 'poster', stack.size) + pads, 0);
  let at = star.y + star.height + (y - star.y - star.height - tall) / 2;
  const names = stack.lines.flatMap((l, i) => { const s = strip(l, 'poster', stack.size, PAD + i * 30, at, i % 2 ? inks.black : inks.white, i % 2 ? inks.yellow : inks.black, i % 2 ? 1.2 : -1.2); at += inkHeight(l, 'poster', stack.size) + pads + STACK_GAP * stack.size * 0.4; return s.nodes; });
  const bolt = (x: number, s: number, ink: string) => `<path transform="translate(${r1(x)} ${r1(star.height / 2)}) scale(${s.toFixed(3)})" d="M18 -100L-52 12H-8L-30 100L56 -22H8L34 -100Z" fill="${ink}"/>`;
  return {
    ground: inks.black,
    nodes: [...page.under, ...(star.height > 60 ? comeOn(star, [-1.5, 0, 1.5].map((k) => bolt(WIDTH / 2 + k * 190, star.height / 230, k ? inks.black : inks.yellow))) : []), ...page.over, ...name.nodes, ...names, ...(tag?.nodes ?? []), ...caption, ...runners],
  };
}

/** The whole year: a page of the zine. */
export function theZine(card: Card, { format, kit }: RockInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { inks } = kit;
  const story = format === 'story';
  const page = sheet(card, format, inks, 'white', 'cut, pasted and photocopied');
  const name = strip('THE ZINE', 'poster', story ? 130 : 70, PAD - 10, page.top + (story ? 22 : 8), inks.white, inks.black);
  const by = label(`your whole year. issue no. 1, by ${d.host}`, WIDTH, story ? 40 : 28, PAD, name.bottom + (story ? 44 : 26), inks.black);
  const tiles = d.tiles.slice(0, 8);
  const top = name.bottom + (story ? 100 : 56);
  const gap = story ? 20 : 12;
  const rows = Math.max(1, Math.ceil(tiles.length / 2));
  const h = Math.min(story ? 330 : 230, (page.bottom - top - gap * (rows - 1)) / rows);
  const w = (WIDTH - gap) / 2;
  const looks: [string, string][] = [[inks.black, inks.white], [inks.yellow, inks.black], [inks.pink, inks.black], [inks.white, inks.black], [inks.white, inks.black], [inks.black, inks.yellow], [inks.yellow, inks.black], [inks.black, inks.pink]];
  return {
    ground: inks.black,
    nodes: [
      ...page.under, ...page.over, ...name.nodes, ...by,
      ...tiles.map((t, i) => {
        const wide = tiles.length % 2 === 1 && i === tiles.length - 1;
        const width = wide ? WIDTH : w;
        const [back, ink] = looks[i]!;
        const small = Math.max(MIN_TEXT, fitType(t.label.toUpperCase(), 'marker', width - 48, story ? 40 : 28));
        const words = cutType(t.label.toUpperCase(), 'marker', small, width - 48);
        const under = inkHeight(words, 'marker', small);
        const pad = story ? 26 : 14;
        const value = t.big.toUpperCase();
        const face = i % 3 === 1 ? 'typed' : 'poster';
        const size = Math.max(MIN_TEXT, fitType(value, face, width - 48, Math.floor(((h - under - pad * 3) / inkHeight(value, face, 1000)) * 1000)));
        const shown = cutType(value, face, size, width - 48);
        const piece = box(0, 0, width, h, { backgroundColor: back, border: `4px solid ${inks.black}`, transform: `rotate(${r1(odd(i, 3) * 2)}deg)` }, [...set(shown, face, size, 20, pad, ink).nodes, ...set(words, 'marker', small, 20, h - pad - under - 6, ink).nodes]);
        return withLoop(withAnim(box(PAD + (i % 2) * (w + gap), top + Math.floor(i / 2) * (h + gap), width, h, {}, [piece]), 'fade'), 'jitter', (i * 3) / 8);
      }),
    ],
  };
}

