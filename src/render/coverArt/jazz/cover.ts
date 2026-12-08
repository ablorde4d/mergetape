import type { Card, CardData, Side } from '../../../cards.js';
import { COMMAND, dataOf, n, type DataOf } from '../frame.js';
import type { JazzKit } from '../kit.js';
import { comeOn, r1 } from '../marks.js';
import { drawing, MIN_TEXT, offsetText, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, STACK_GAP, stackName } from '../type.js';
import { band, block, foot, LINE, MONTH_NAMES, on, PAD, personnel, set, title, WIDTH, type JazzInput, type Scene } from './frame.js';

/** The cover: a bar a month, hung from the top like piano hammers, and who played. */
export function jazzCover(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<JazzInput, 'format'>): Scene {
  const { black, cream, teal, orange, mustard } = kit.inks;
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const agents = find('credits')?.agents ?? [];
  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const peak = months ? Math.max(...months) : 0;
  const top = band(`MT ${meta.year}`, null, 'story', kit.inks);
  const [w, from, room] = [90, 216, 730];
  const inks = [teal, orange, cream, teal, cream, orange, teal, cream, orange, teal, orange, cream];
  const bars = months
    ? comeOn({ x: 0, y: from, width: 1080, height: room }, months.map((v, i) => (v ? `<rect class="month" x="${i * w}" y="0" width="${w}" height="${r1(Math.max(2, (room * v * Math.min(1, progress)) / peak))}" fill="${v === peak ? black : inks[i]}"/>` : '')))
    : [drawing({ x: 0, y: 152, width: 1080, height: room + 64 }, `<circle cx="1080" cy="0" r="720" fill="${orange}"/><circle cx="1080" cy="0" r="430" fill="${teal}"/><circle cx="1080" cy="0" r="170" fill="${cream}"/>`)];
  const logo = set('Mergetape', 'slab', fitType('Mergetape', 'slab', WIDTH + 24, 250), PAD - 12, from + room + 64, black);
  const line = hero ? `${n(hero.commits)} ${hero.commits === 1 ? 'commit' : 'commits'}, live in ${meta.year}` : `live in ${meta.year}`;
  const aside = set(line, 'voice', fitType(line, 'voice', WIDTH, 96), PAD, logo.bottom + 22, black);
  const shown = agents.slice(0, agents.length > 3 ? 2 : 3);
  const players = [
    { name: meta.displayName, share: 'leader' }, ...shown.map((name) => ({ name, share: 'in the band' })),
    ...(agents.length > shown.length ? [{ name: `and ${agents.length - shown.length} more`, share: 'in the band' }] : []),
    ...(agents.length ? [] : [hero && hero.agentShare === null ? { name: 'nobody else', share: 'solo' } : { name: 'your agents', share: 'in the band' }]),
  ];
  return {
    ground: mustard,
    nodes: [
      ...bars, ...top.nodes, ...(months ?? []).flatMap((_, i) => set(MONTH_NAMES[i]!, 'mono', MIN_TEXT, i * w + w / 2, 176, black, 'center').nodes),
      ...logo.nodes.map((x) => withAnim(x, 'slide')), ...aside.nodes, ...personnel(players, { x: PAD, y: aside.bottom + 46, width: WIDTH, height: players.length * LINE }, black, black),
      ...(months ? set('the longer the bar, the busier the month', 'mono', MIN_TEXT, PAD, 1790, black).nodes : []), ...set(COMMAND, 'mono', 28, PAD, 1840, black).nodes,
    ],
  };
}

/** The slide before each side: one enormous letter, and who is up next. */
export function jazzDivider(side: Side, cards: Card[], kit: JazzKit): Scene {
  const { black, cream, teal, orange, mustard, blue } = kit.inks;
  const of = { A: { name: 'side a', who: 'the leader', letter: 'a', ground: orange, shape: mustard }, B: { name: 'side b', who: 'the band', letter: 'b', ground: teal, shape: kit.inks.rust }, bonus: { name: 'bonus', who: 'the encore', letter: '+', ground: blue, shape: mustard } }[side];
  const nos = cards.filter((c) => c.side === side).flatMap((c) => (c.place ? [c.place.no] : []));
  const two = (v: number) => String(v).padStart(2, '0');
  const tracks = nos.length > 1 ? `TRACKS ${two(Math.min(...nos))}–${two(Math.max(...nos))}` : nos.length ? `TRACK ${two(nos[0]!)}` : '';
  const top = band(`MT ${cards.find((c) => c.place)?.place!.year ?? ''}`.trim(), null, 'story', kit.inks);
  const size = fitType(of.letter, 'slab', 760, 1100);
  const name = set(of.name, 'slab', fitType(of.name, 'slab', WIDTH, 170), PAD - 6, 1400, black);
  const who = set(of.who, 'voice', 140, PAD, name.bottom + 18, kit.inks.rust);
  return {
    ground: cream,
    nodes: [
      block(0, 152, 1080, 1180, of.ground), ...comeOn({ x: 0, y: 142, width: 1080, height: 1200 }, [`<circle cx="540" cy="600" r="520" fill="${of.shape}"/>`, `<circle cx="540" cy="600" r="400" fill="${black}"/>`]),
      ...set(of.letter, 'slab', size, 540, 742 - inkHeight(of.letter, 'slab', size) / 2, cream, 'center').nodes.map((x) => withLoop(x, 'bob')), ...top.nodes, ...[...name.nodes, ...who.nodes].map((x) => withAnim(x, 'slide')),
      ...(tracks ? set(tracks, 'mono', 34, 1080 - PAD, who.bottom - 40, black, 'right').nodes : []), ...set(COMMAND, 'mono', 28, PAD, 1840, black).nodes,
    ],
  };
}

/** Your match: the name is the picture, with a trumpet across it. */
export function mostLike(card: Card, { format, kit, progress }: JazzInput): Scene {
  const d = dataOf(card, 'musician');
  const { inks } = kit;
  const story = format === 'story';
  const { no, year } = card.place!;
  const top = band(`MT ${String(year).slice(-2)} · X${String(no).padStart(2, '0')}`, card.hash, format, inks);
  const name = title(['most like', 'your sound'], format, top.bottom + (story ? 50 : 22), inks.black, inks.black, 120);
  const end = foot(format, inks.cream, card.footer);

  const line = story ? 68 : 54;
  let y = end.top - (story ? 46 : 18) - d.runnersUp.length * line;
  const runners = personnel(d.runnersUp.map((r) => ({ name: r.name, share: `${r.match}% match` })), { x: PAD, y, width: WIDTH, height: d.runnersUp.length * line }, inks.cream, inks.mustard, line);
  const size = story ? 54 : 34;
  const said = set(cutType(card.caption, 'voice', Math.max(30, fitType(card.caption, 'voice', WIDTH, size)), WIDTH), 'voice', Math.max(30, fitType(card.caption, 'voice', WIDTH, size)), PAD, 0, inks.cream);
  y -= said.bottom + (story ? 40 : 16);
  const caption = said.nodes.map((x) => ({ ...x, props: { ...x.props, style: { ...x.props.style, top: (x.props.style!.top as number) + y } } }));
  const tagSize = d.archetype ? fitType(d.archetype, 'voice', WIDTH, story ? 96 : 60) : 0;
  if (d.archetype) y -= inkHeight(d.archetype, 'voice', tagSize) + (story ? 34 : 14);
  const tag = d.archetype ? set(d.archetype, 'voice', tagSize, PAD, y, inks.mustard).nodes : [];

  const hornH = story ? 380 : 170;
  const room = y - name.bottom - hornH - (story ? 110 : 34);
  const stack = stackName(card.big.toLowerCase(), 'slab', WIDTH - 12, room, story ? 290 : 170);
  let at = y - (story ? 46 : 16) - stack.height - 10;
  const floor = at - (story ? 40 : 14) - hornH * 0.42;
  const names = stack.lines.flatMap((l) => {
    const t = offsetText(l, stack.size, PAD - 6, at, { color: inks.cream, under: inks.rust, progress, role: 'slab' });
    at += inkHeight(l, 'slab', stack.size) + STACK_GAP * stack.size;
    return t.nodes;
  });
  const k = hornH / 380;
  const ink = inks.cream;
  const horn = `<g transform="translate(0 ${r1(112 * k)}) scale(${k.toFixed(3)})"><path d="M${r1(-200 / k)} 78H${r1(1080 / k - 440)}C${r1(1080 / k - 280)} 78 ${r1(1080 / k - 220)} 40 ${r1(1080 / k - 120)} -70V250C${r1(1080 / k - 220)} 140 ${r1(1080 / k - 280)} 102 ${r1(1080 / k - 440)} 102H${r1(-200 / k)}Z" fill="${ink}"/><rect x="${r1(1080 / k - 128)}" y="-84" width="24" height="348" rx="12" fill="${ink}"/><g transform="translate(${r1(1080 / k - 830)} 0)"><rect x="0" y="20" width="350" height="190" rx="95" fill="none" stroke="${ink}" stroke-width="24"/>${[80, 160, 240].map((x) => `<rect x="${x}" y="-40" width="44" height="230" rx="10" fill="${ink}"/><rect x="${x + 14}" y="-92" width="16" height="60" fill="${ink}"/><rect x="${x - 4}" y="-112" width="52" height="24" rx="12" fill="${ink}"/>`).join('')}</g></g>`;
  return {
    ground: inks.blue,
    nodes: [
      block(0, top.bottom, 1080, floor - top.bottom, inks.mustard), block(760, name.bottom + (story ? 30 : 10), 320, floor - name.bottom - (story ? 30 : 10), inks.orange),
      withLoop(withAnim(drawing({ x: 0, y: floor - hornH * 0.53, width: 1080, height: hornH }, horn), 'fade'), 'bob'), ...top.nodes, ...name.nodes, ...names, ...tag, ...caption, ...runners, ...end.nodes,
    ],
  };
}

/** The whole year: the back of the sleeve. */
export function linerNotes(card: Card, { format, kit }: JazzInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { inks } = kit;
  const story = format === 'story';
  const { no, year } = card.place!;
  const top = band(`MT ${String(year).slice(-2)} · X${String(no).padStart(2, '0')}`, card.hash, format, inks);
  const name = title(['liner notes', story ? `by ${d.host}` : 'the whole year'], format, top.bottom + (story ? 56 : 26), inks.black, on(inks, 'cream').loud, 140);
  const end = foot(format, inks.black, 'a twelve-inch long-playing year');
  const tiles = d.tiles.slice(0, 8);
  const cols = story ? 1 : 2;
  const lines = Math.ceil(tiles.length / cols);
  const first = name.bottom + (story ? 64 : 30);
  const bottom = end.top - (story ? 54 : 28);
  const row = Math.min(story ? 190 : 200, (bottom - first) / Math.max(1, lines));
  const gap = 40;
  const w = (WIDTH - gap * (cols - 1)) / cols;
  const colors = [inks.teal, inks.orange, inks.mustard, inks.blue];
  return {
    ground: inks.cream,
    nodes: [
      ...top.nodes, ...name.nodes,
      ...tiles.flatMap((t, i) => {
        const x = PAD + (i % cols) * (w + gap);
        const y = first + Math.floor(i / cols) * row;
        const size = Math.max(30, fitType(t.big, 'slab', w * (story ? 0.48 : 0.86), story ? 86 : 64));
        const big = cutType(t.big, 'slab', size, w * (story ? 0.5 : 0.86));
        const label = t.label.toLowerCase();
        const small = Math.max(26, fitType(label, 'lower', story ? w * 0.42 : w - 50, story ? 40 : 28));
        const cut = cutType(label, 'lower', small, story ? w * 0.42 : w - 50);
        const tall = story ? 0 : inkHeight(cut, 'lower', small) + 20;
        const by = y + (row - inkHeight(big, 'slab', size) - tall) / 2;
        return [
          block(x, y, w, 3, inks.black), withLoop(withAnim(block(x, y + 3, 24, row - 3, colors[i % 4]!), 'fade'), 'shimmer', -i / tiles.length), ...set(big, 'slab', size, x + 50, by, inks.black).nodes,
          ...(story ? set(cut, 'lower', small, x + w, y + (row - inkHeight(cut, 'lower', small)) / 2, inks.black, 'right') : set(cut, 'lower', small, x + 50, by + inkHeight(big, 'slab', size) + 20, inks.black)).nodes,
        ];
      }),
      ...(story ? [block(PAD, first + lines * row, WIDTH, 3, inks.black)] : []), ...end.nodes,
    ],
  };
}
