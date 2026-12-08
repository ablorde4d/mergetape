import type { Card, CardData, Side } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import * as facts from '../facts.js';
import { COMMAND, type DataOf } from '../frame.js';
import type { MixedKit } from '../kit.js';
import { comeOn, mark, r1, scaled } from '../marks.js';
import { barcode, box, MIN_TEXT, paragraph, ringArc } from '../parts.js';
import { cutType, fitType, inkHeight } from '../type.js';
import {
  catalogCode, editionName, handLine, mixColors, mixStripe, PAD, pressing, rubberStamp, set, stampedBig, WIDTH,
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
