import type { Card, CardData, Side } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import * as facts from '../facts.js';
import { COMMAND, dataOf, type DataOf } from '../frame.js';
import type { MixedKit } from '../kit.js';
import { comeOn, mark, r1, scaled } from '../marks.js';
import { barcode, box, drawing, MIN_TEXT, offsetText, paragraph, ringArc, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, STACK_GAP, stackName } from '../type.js';
import {
  catalogCode, editionName, handLine, mixColors, mixStripe, PAD, pressing, rubberStamp, set, sheetList, sleeveChrome, stampedBig, WIDTH,
  type MixedInput, type Scene,
} from './frame.js';

/** Twelve concentric track arcs pressed onto the vinyl grooves: each month's arc is proportional to its commits. */
function grooveTracks(months: number[], d: number, x: number, y: number, kit: MixedKit, progress: number): Node[] {
  const { inks } = kit;
  const peak = Math.max(0, ...months);
  if (peak <= 0) return [];
  const trackInk = kit.edition === 'white' ? '#56534e' : '#585652';
  const arcs = months.map((v, i) => {
    const len = scaled(v, peak, 360, progress);
    if (!len) return '';
    const r = 258 + i * 19;
    const share = Math.min(0.9999, len / 360);
    const color = v === peak ? inks.stamp : trackInk;
    return `<g ${mark('month', len)}>${ringArc(500, r, 8, share, color)}</g>`;
  });
  return comeOn({ x, y, width: d, height: d }, arcs.map((a) => (a ? `<g transform="scale(${r1(d / 1000)})">${a}</g>` : '')), { layers: 4 });
}

/** The front cover: plain sleeve, spinning 33⅓ test pressing, rubber stamps, and real commit-kind mix stripe. */
export function mixedCover(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<MixedInput, 'format'>): Scene {
  const { inks } = kit;
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const genre = find('genre');
  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const yy = String(meta.year).slice(-2);
  const code = catalogCode(kit, meta.year);
  const headLeft = set(`MERGETAPE '${yy} · ${editionName(kit)} · COVER`, 'courier', MIN_TEXT, PAD, 84, inks.ink);
  const headRight = set(code, 'courier', MIN_TEXT, 1080 - PAD, 84, inks.ink, 'right');
  const title = handLine(`Mergetape '${yy}`, 114, PAD - 4, headLeft.bottom + 14, WIDTH - 320, inks.pen, { tilt: -3, anim: 'slide' });

  const discD = 680;
  const discX = (1080 - discD) / 2;
  const discY = 268;
  const topStamp = rubberStamp(
    kit.edition === 'white' ? 'TEST PRESSING' : 'PROMO ONLY',
    'NOT FOR SALE',
    622,
    220,
    kit,
    { turn: -11, topSize: 42, maxW: 386, progress },
  );
  const botStamp = rubberStamp('GENRE: YES', 'FILE UNDER: ALL', 74, 838, kit, { turn: 6, topSize: 38, maxW: 390, progress });

  const name = meta.displayName.toUpperCase();
  const nameSize = Math.max(36, Math.min(fitType(name, 'wide', WIDTH, 66), Math.floor((62 / inkHeight(name, 'wide', 1000)) * 1000)));
  const artist = set(cutType(name, 'wide', nameSize, WIDTH), 'wide', nameSize, PAD, 1018, inks.ink);
  const feat = paragraph(facts.guests(find('credits')?.agents ?? [], hero), 'voice', 50, PAD, artist.bottom + 18, WIDTH, 1, { color: inks.ink });

  const palette = mixColors(inks);
  const stripe = genre && genre.rows.length > 0
    ? mixStripe(
        genre.rows.slice(0, 6).map((r, i) => ({ label: r.prefix, pct: r.pct, color: palette[i % palette.length]! })),
        { x: PAD, y: feat.bottom + 36, width: WIDTH },
        kit,
        progress,
        { headerLeft: 'COMMIT MIX', headerRight: 'BY KIND', barH: 48, addOther: true, legend: true },
      )
    : null;

  const taglineY = stripe ? stripe.bottom + 28 : feat.bottom + 56;
  const tagline = paragraph('A little of everything. Nobody can file this record under one genre.', 'voice', 50, PAD, taglineY, WIDTH, 2, { color: inks.ink, leading: 1.12 });

  const noteText = `${kit.edition === 'white' ? 'white-label' : 'black-label'} edition${months ? " · vinyl arcs show each month's share of commits" : ''}`;
  const noteBlock = paragraph(noteText, 'courier', MIN_TEXT, PAD, 0, WIDTH, 2, { color: inks.ink, leading: 1.3 });
  const noteTop = 1920 - 62 - noteBlock.bottom;
  const commandTop = noteTop - 56;
  const makeTop = commandTop - 36;
  const hashSeed = cards[0]?.hash ?? `${meta.year}a7b`;

  return {
    ground: inks.sleeve,
    nodes: [
      ...headLeft.nodes, ...headRight.nodes, box(PAD, headLeft.bottom + 10, WIDTH, 2, { backgroundColor: inks.rule }),
      ...pressing(discD, discX, discY, kit, `MERGETAPE '${yy}`, 'mixed!'),
      ...(months ? grooveTracks(months, discD, discX, discY, kit, progress) : []),
      ...title.nodes, ...topStamp.nodes, ...botStamp.nodes,
      ...artist.nodes, ...feat.nodes, ...(stripe?.nodes ?? []), ...tagline.nodes,
      box(PAD, makeTop - 22, WIDTH, 2, { backgroundColor: inks.rule }),
      ...set('MAKE YOUR OWN', 'mono', MIN_TEXT, PAD, makeTop, inks.ink).nodes,
      ...set(COMMAND, 'mono', 28, PAD, commandTop, inks.ink).nodes,
      barcode(hashSeed, 1080 - PAD - 210, makeTop, 210, 66, inks.ink),
      ...paragraph(noteText, 'courier', MIN_TEXT, PAD, noteTop, WIDTH, 2, { color: inks.ink, leading: 1.3 }).nodes,
    ],
  };
}

/** The slide before each side: a spinning test pressing and a stamped side marker. */
export function mixedDivider(side: Side, cards: Card[], kit: MixedKit): Scene {
  const { inks } = kit;
  const of = {
    A: { name: 'SIDE A', stamp: 'SIDE A', sub: 'MASTER CUT', who: 'your year in the grooves', hand: 'side a' },
    B: { name: 'SIDE B', stamp: 'SIDE B', sub: 'SESSION TAPE', who: 'the agents in the room', hand: 'side b' },
    bonus: { name: 'BONUS', stamp: 'BONUS', sub: 'EXTRA CUTS', who: 'the liner notes & the match', hand: 'bonus!' },
  }[side];
  const tracks = facts.tracksOn(cards, side);
  const stamp = rubberStamp(of.stamp, of.sub, PAD, 144, kit, { turn: -7, topSize: 48, maxW: 360 });
  const big = stampedBig(of.name, 220, PAD - 4, 1210, WIDTH, kit);
  const who = handLine(of.who, 84, PAD, big.bottom + 24, WIDTH, inks.pen, { tilt: -2, anim: 'slide' });
  return {
    ground: inks.sleeve,
    nodes: [
      ...set(`MERGETAPE · ${editionName(kit)}`, 'courier', MIN_TEXT, PAD, 84, inks.ink).nodes,
      box(PAD, 118, WIDTH, 2, { backgroundColor: inks.rule }),
      ...pressing(740, 240, 280, kit, of.name, of.hand),
      ...stamp.nodes,
      ...big.nodes,
      ...who.nodes,
      ...(tracks ? set(tracks, 'courier', 32, PAD, who.bottom + 36, inks.ink).nodes : []),
      box(PAD, 1784, WIDTH, 2, { backgroundColor: inks.rule }),
      ...set(COMMAND, 'mono', 28, PAD, 1812, inks.ink).nodes,
    ],
  };
}

/** 27. Most Like: archival record-store filing card with stacked stamped name, spinning test cut and runners-up. */
export function mostLike(card: Card, { format, kit, progress }: MixedInput): Scene {
  const d = dataOf(card, 'musician');
  const { inks } = kit;
  const story = format === 'story';
  const chrome = sleeveChrome(card, format, kit, card.footer);
  const stampW = story ? 310 : 250;
  const title = handLine('Most like', story ? 112 : 72, PAD - 4, chrome.headBottom + (story ? 14 : 6), WIDTH - stampW - 16, inks.pen, { tilt: -2.5, anim: 'slide' });
  const stamp = rubberStamp('FILE UNDER', 'MATCHED', 1080 - PAD - stampW, chrome.headBottom + (story ? 12 : 4), kit, { turn: -8, topSize: story ? 38 : 30, maxW: stampW, progress });

  const line = story ? 62 : 46;
  let y = chrome.footTop - (story ? 24 : 12) - d.runnersUp.length * line;
  const runners = sheetList(d.runnersUp.map((r) => ({ name: r.name, share: `${r.match}% match` })), { x: PAD, y, width: WIDTH, height: d.runnersUp.length * line }, kit, line);
  if (d.runnersUp.length) {
    y -= story ? 36 : 28;
    runners.unshift(...set('ALSO IN THE CRATE', 'courier', MIN_TEXT, PAD, y, inks.ink).nodes);
  }

  const capSize = story ? 44 : 29;
  const said = (top: number) => paragraph(card.caption, 'voice', capSize, PAD, top, WIDTH, 3, { color: inks.ink, leading: 1.15 });
  y -= said(0).bottom + (story ? 32 : 14);
  const caption = said(y).nodes;

  let tagNodes: Node[] = [];
  if (d.archetype) {
    const sample = handLine(d.archetype, story ? 64 : 40, PAD, 0, WIDTH, inks.pen, { tilt: -2 });
    y -= sample.bottom + (story ? 18 : 8);
    tagNodes = handLine(d.archetype, story ? 64 : 40, PAD, y, WIDTH, inks.pen, { tilt: -2 }).nodes;
  }

  const topLimit = Math.max(title.bottom, stamp.bottom) + (story ? 24 : 10);
  const avail = y - topLimit - (story ? 28 : 12);
  const nameRoom = story ? Math.min(340, avail * 0.45) : Math.min(180, avail * 0.85);
  const stack = stackName(card.big.toUpperCase(), 'mega', WIDTH - 14, Math.max(80, nameRoom), story ? 240 : 125);
  const nameTop = y - (story ? 26 : 12) - stack.height;
  let at = nameTop;
  const names = stack.lines.flatMap((l) => {
    const t = offsetText(l, stack.size, PAD - 4, at, { color: inks.ink, under: inks.stamp, progress, role: 'mega' });
    at += inkHeight(l, 'mega', stack.size) + STACK_GAP * stack.size;
    return t.nodes;
  });

  const discSpace = nameTop - topLimit - (story ? 24 : 8);
  const discNodes = discSpace >= 180
    ? pressing(Math.min(discSpace, story ? 460 : 220), 540 - Math.min(discSpace, story ? 460 : 220) / 2, topLimit + (discSpace - Math.min(discSpace, story ? 460 : 220)) / 2, kit, 'FILE COPY', 'match')
    : [];

  return {
    ground: inks.sleeve,
    nodes: [...chrome.nodes, ...discNodes, ...title.nodes, ...stamp.nodes, ...names, ...tagNodes, ...caption, ...runners],
  };
}

/** 28. Liner Sheet: 2×4 pressing-plant index sheet summarizing the whole year on one card. */
export function sleeveIndex(card: Card, { format, kit }: MixedInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { inks } = kit;
  const story = format === 'story';
  const chrome = sleeveChrome(card, format, kit, 'everything on one index sheet');
  const title = handLine('Sleeve index', story ? 110 : 72, PAD - 4, chrome.headBottom + (story ? 14 : 6), WIDTH, inks.pen, { tilt: -2.5, anim: 'slide' });
  const hostText = cutType(`pressed by ${d.host.replace(/\.$/, '')}`, 'courier', story ? 28 : MIN_TEXT, WIDTH);
  const host = set(hostText, 'courier', story ? 28 : MIN_TEXT, PAD, title.bottom + (story ? 14 : 6), inks.ink);

  const tiles = d.tiles.slice(0, 8);
  const top = host.bottom + (story ? 32 : 16);
  const bottom = chrome.footTop - (story ? 28 : 14);
  const gap = story ? 20 : 12;
  const rows = Math.max(1, Math.ceil(tiles.length / 2));
  const h = Math.min(story ? 310 : 190, (bottom - top - gap * (rows - 1)) / rows);
  const w = (WIDTH - gap) / 2;
  const palette = [inks.stamp, inks.ink, ...mixColors(inks)];

  const tileNodes = tiles.flatMap((t, i) => {
    const full = tiles.length % 2 === 1 && i === tiles.length - 1;
    const tw = full ? WIDTH : w;
    const tx = PAD + (i % 2) * (w + gap);
    const ty = top + Math.floor(i / 2) * (h + gap);
    const pad = story ? 22 : 14;
    const stripe = palette[i % palette.length]!;
    const cardSvg = drawing(
      { x: tx, y: ty, width: tw, height: h },
      `<rect x="1.5" y="1.5" width="${r1(tw - 3)}" height="${r1(h - 3)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="2.5"/><rect x="3" y="3" width="${r1(tw - 6)}" height="10" fill="${stripe}"/>`,
    );
    const lblSize = Math.max(MIN_TEXT, fitType(t.label.toUpperCase(), 'courier', tw - pad * 2, story ? 26 : MIN_TEXT));
    const lblText = cutType(t.label.toUpperCase(), 'courier', lblSize, tw - pad * 2);
    const lblH = inkHeight(lblText, 'courier', lblSize);
    const valRoomH = Math.max(32, h - 14 - pad * 2 - lblH - 12);
    const valStr = t.big.toUpperCase();
    const valSize = Math.max(MIN_TEXT, Math.min(fitType(valStr, 'mega', tw - pad * 2, story ? 120 : 72), Math.floor(valRoomH / 0.85)));
    const valText = cutType(valStr, 'mega', valSize, tw - pad * 2);
    return [
      withLoop(withAnim(cardSvg, 'fade'), 'glow', -i / tiles.length),
      ...set(lblText, 'courier', lblSize, tx + pad, ty + 16 + pad * 0.5, inks.ink).nodes,
      ...set(valText, 'mega', valSize, tx + pad, ty + h - pad - inkHeight(valText, 'mega', valSize), inks.ink).nodes,
    ];
  });

  return {
    ground: inks.sleeve,
    nodes: [...chrome.nodes, ...title.nodes, ...host.nodes, ...tileNodes],
  };
}
