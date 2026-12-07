import type { Card, CardData, CardId } from '../../cards.js';
import type { Node } from '../nodes.js';
import type { Kit } from './kit.js';
import { barcode, box, cone, fitGraffiti, glow, graffiti, MIN_TEXT, offsetText, paragraph, rim, sticker, text, withAnim, type Placed } from './parts.js';
import { cutType, fitType, inkHeight, inkSpan, STACK_GAP, stackName, textWidth } from './type.js';

/**
 * Cover Art scenes: one drawing per card, on a 1080×1920 or 1080×1080 artboard, used as it is by the
 * PNGs, the video and the page. Every mark that looks like a chart is drawn from a number in the card.
 */
export type Format = 'story' | 'square';
export const ARTBOARD: Record<Format, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
};
export type Scene = { ground: string; nodes: Node[] };
export type SceneInput = { format: Format; kit: Kit; progress: number };

/** How people make their own, as it runs today. */
export const COMMAND = 'npx github:ablorde4d/mergetape';
const PAD = 72;
const WIDTH = 1080 - PAD * 2;
const TRACK = 1.5;
const SIDE_NAME: Record<Card['side'], string> = { A: 'SIDE A', B: 'SIDE B', bonus: 'BONUS' };
const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const n = (v: number) => v.toLocaleString('en-US');

/** The line across the top: the record, the side and the track. */
function header(card: Card, kit: Kit, format: Format, color: string): Placed {
  const { no, year } = card.place!;
  const y = format === 'story' ? 92 : 52;
  const yy = String(year).slice(-2);
  const left = text(`MERGETAPE '${yy} · ${SIDE_NAME[card.side]} · ${String(no).padStart(2, '0')}`, 'mono', MIN_TEXT, PAD, y, { color, tracking: TRACK });
  const right = text(`MT-${yy}-HH`, 'mono', MIN_TEXT, 1080 - PAD, y, { color, tracking: TRACK, align: 'right' });
  return { ...left, nodes: [...left.nodes, ...right.nodes] };
}

/** The foot of a card: how to make your own, a barcode, and how the number was counted. Returns where it starts. */
function footer(card: Card, format: Format, color: string, note: string): { nodes: Node[]; top: number } {
  if (format === 'square') {
    const y = 1004;
    return { nodes: [...text(COMMAND, 'mono', MIN_TEXT, PAD, y, { color }).nodes, barcode(card.hash, 848, y - 8, 160, 36, color)], top: y - 8 };
  }
  const small = paragraph(note, 'mono', MIN_TEXT, PAD, 0, WIDTH, 2, { color, leading: 1.35 });
  const noteTop = 1920 - 72 - small.bottom;
  const command = noteTop - 62;
  return {
    nodes: [
      ...text('MAKE YOUR OWN', 'mono', MIN_TEXT, PAD, command - 42, { color, tracking: TRACK }).nodes,
      ...text(COMMAND, 'mono', 30, PAD, command, { color }).nodes,
      barcode(card.hash, 798, command - 42, 210, 66, color),
      ...paragraph(note, 'mono', MIN_TEXT, PAD, noteTop, WIDTH, 2, { color, leading: 1.35 }).nodes,
    ],
    top: command - 42,
  };
}

type DataOf<K extends CardData['id']> = Extract<CardData, { id: K }>;
const dataOf = <K extends CardData['id']>(card: Card, id: K): DataOf<K> => {
  if (card.data?.id !== id) throw new Error(`The ${id} card has no scene data`);
  return card.data as DataOf<K>;
};

function singleCaption(d: DataOf<'hero'>): string {
  if (d.commits === 1) return d.agentShare ? 'One take, feat. your agents.' : 'One take, on the record.';
  const pace = d.everyMinutes === null ? null : d.everyMinutes === 1 ? 'One every minute' : `One every ${n(d.everyMinutes)} minutes`;
  const share = d.agentShare && `${d.agentShare} of them feat. your agents.`;
  if (pace) return share ? `${pace}, ${share}` : `${pace}.`;
  return share ? share[0]!.toUpperCase() + share.slice(1) : 'Your year, on the record.';
}

/** Track 1: the year's commits, and the months they landed in. */
function single(card: Card, { format, kit, progress }: SceneInput): Scene {
  const d = dataOf(card, 'hero');
  const { black, paper, red, yellow } = kit.inks;
  const story = format === 'story';
  const head = header(card, kit, format, paper);
  const foot = footer(card, format, paper, card.footer);
  const title = graffiti('The Single', story ? 132 : 92, PAD - 14, head.bottom + 22, { fill: yellow, block: red, outline: black });
  const burst = card.badge
    ? sticker(
        [{ text: card.badge.top, role: 'mono', max: 24 }, { text: card.badge.big, role: 'wide', max: 44 }, ...(story ? [{ text: card.badge.sub, role: 'mono' as const, max: 24 }] : [])],
        story ? 290 : 226, 1080 - (story ? 290 : 226) - 40, head.bottom + (story ? 22 : 12), { fill: yellow, color: black, turn: 10, progress },
      )
    : null;
  const top = Math.max(title.bottom, burst?.bottom ?? 0) + (story ? 44 : 16);
  const number = n(d.commits);
  const big = offsetText(number, fitType(number, 'mega', WIDTH - 14, story ? 430 : 300), PAD - 6, top, { color: paper, under: red, count: true, progress });
  const label = text(d.commits === 1 ? 'COMMIT' : 'COMMITS', 'wide', story ? 62 : 40, PAD, big.bottom + (story ? 34 : 18), { color: paper });

  const said = singleCaption(d);
  const capSize = story ? 66 : 42;
  const measured = paragraph(said, 'voice', capSize, PAD, 0, WIDTH, 2, { color: paper });
  const capTop = foot.top - (story ? 76 : 30) - measured.bottom;
  const caption = paragraph(said, 'voice', capSize, PAD, capTop, WIDTH, 2, { color: paper });

  const peak = Math.max(0, ...d.monthly);
  const chart: Node[] = [];
  const chartTop = label.bottom + (story ? 56 : 26);
  const chartBottom = capTop - (story ? 110 : 58);
  if (d.monthly.length === 12 && peak > 0 && chartBottom - chartTop > 50) {
    const gap = 12;
    const w = (WIDTH - gap * 11) / 12;
    d.monthly.forEach((v, i) => {
      const h = Math.max(v > 0 ? 4 : 0, ((chartBottom - chartTop) * v * Math.min(1, progress)) / peak);
      const color = v === peak ? red : paper;
      const x = PAD + i * (w + gap);
      if (h > 0) chart.push(withAnim(box(x, chartBottom - h, w, h, { backgroundColor: color }), 'grow'));
      chart.push(...text(MONTH_NAMES[i]![0]!, 'mono', MIN_TEXT, x + w / 2, chartBottom + 16, { color, align: 'center' }).nodes);
    });
  }
  return { ground: black, nodes: [...head.nodes, ...title.nodes, ...big.nodes, ...label.nodes, ...chart, ...caption.nodes, ...(burst?.nodes ?? []), ...foot.nodes] };
}

/** The musician you're most like. */
function mostLike(card: Card, { format, kit }: SceneInput): Scene {
  const d = dataOf(card, 'musician');
  const { black, red, blue, yellow } = kit.inks;
  const story = format === 'story';
  const head = header(card, kit, format, black);
  const foot = footer(card, format, black, card.footer);
  const title = graffiti('Most Like', story ? 132 : 92, PAD - 14, head.bottom + 22, { fill: yellow, block: black, outline: black });

  const capSize = story ? 62 : 40;
  const capHeight = paragraph(card.caption, 'voice', capSize, PAD, 0, WIDTH, 2, { color: black }).bottom;
  const capTop = foot.top - (story ? 70 : 28) - capHeight;
  const caption = paragraph(card.caption, 'voice', capSize, PAD, capTop, WIDTH, 2, { color: black });

  // The archetype on a strip of tape, above the caption.
  const strip: Node[] = [];
  let nameBottom = capTop - (story ? 60 : 26);
  if (d.archetype) {
    const value = d.archetype.toUpperCase();
    const size = fitType(value, 'wide', WIDTH - 80, story ? 54 : 36);
    const ink = inkSpan(value, 'wide', size);
    const h = ink.bottom - ink.top + (story ? 48 : 32);
    const w = textWidth(value, 'wide', size) + 64;
    const y = nameBottom - h - 14;
    strip.push(withAnim(box(PAD, y, w, h, { backgroundColor: yellow, transform: 'rotate(-1.5deg)' }, text(value, 'wide', size, 32, (h - ink.bottom + ink.top) / 2, { color: black }).nodes), 'fade'));
    nameBottom = y - (story ? 56 : 28);
  }

  const artTop = title.bottom + (story ? 20 : 0);
  const artHeight = story ? 640 : 230;
  const name = card.big.toUpperCase();
  const stack = stackName(name, 'mega', WIDTH - 14, nameBottom - artTop - artHeight - (story ? 40 : 10), 330);
  const nameTop = nameBottom - stack.height;
  let lineTop = nameTop;
  const names = stack.lines.flatMap((l) => {
    const line = offsetText(l, stack.size, PAD - 6, lineTop, { color: black, under: blue });
    lineTop += inkHeight(l, 'mega', stack.size) + STACK_GAP * stack.size;
    return line.nodes;
  });

  // In the square the wheel takes what the name leaves, so the two never meet.
  const wheelTop = head.bottom + 30;
  const wheel = story ? 700 : Math.min(400, nameTop - wheelTop - 16);
  const wheelX = story ? 470 : 740;
  const wheelY = story ? Math.max(title.bottom - 30, nameTop - wheel - 36) : wheelTop;
  const column = wheelX - PAD - (story ? 24 : 40);
  const runners: Node[] = [];
  let y = story ? wheelY + 120 : title.bottom + 14;
  if (d.runnersUp.length) {
    const lead = text('RUNNERS-UP', 'mono', MIN_TEXT, PAD, y, { color: black, tracking: TRACK });
    runners.push(...lead.nodes);
    y = lead.bottom + (story ? 34 : 20);
    for (const r of d.runnersUp) {
      const who = cutType(r.name.toUpperCase(), 'wide', story ? 34 : 30, column);
      const line = text(who, 'wide', story ? 34 : 30, PAD, y, { color: black });
      const about = paragraph(`${r.match}% match${r.archetype ? ` · ${r.archetype}` : ''}`, 'mono', MIN_TEXT, PAD, line.bottom + 14, column, story ? 2 : 1, { color: black, leading: 1.3 });
      runners.push(...line.nodes, ...about.nodes);
      y = about.bottom + (story ? 40 : 22);
    }
  }
  return { ground: red, nodes: [...head.nodes, ...rim(wheel, wheelX, wheelY, kit), ...title.nodes, ...runners, ...names, ...strip, ...caption.nodes, ...foot.nodes] };
}

/** The whole year on one flyer. */
function blockParty(card: Card, { format, kit, progress }: SceneInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { black, paper, red, blue, yellow } = kit.inks;
  const story = format === 'story';
  const head = header(card, kit, format, black);
  const foot = footer(card, format, black, 'everything on one sheet');
  const title = graffiti(kit.words.flyer, fitGraffiti(kit.words.flyer, story ? WIDTH + 40 : 700, story ? 240 : 150), PAD - 24, head.bottom + (story ? 30 : 14), { fill: red, block: black, outline: black });
  const line = story ? text(kit.words.flyerLine, 'mono', fitType(kit.words.flyerLine, 'mono', WIDTH, 34), PAD, title.bottom + 30, { color: black }) : null;

  const said = `Your whole year on one flyer. Hosted by ${d.host.replace(/\.$/, '')}.`;
  const capSize = story ? 58 : 36;
  const capHeight = paragraph(said, 'voice', capSize, PAD, 0, WIDTH, story ? 2 : 1, { color: black }).bottom;
  const capTop = foot.top - (story ? 64 : 24) - capHeight;
  const caption = paragraph(said, 'voice', capSize, PAD, capTop, WIDTH, story ? 2 : 1, { color: black });

  const inks: [string, string][] = [[black, paper], [red, black], [blue, paper], [paper, black], [black, yellow], [red, black], [blue, paper], [paper, black]];
  const turns = [-1.5, 1, 1.5, -1, 1, -1.5, -1, 1.5];
  const top = (line?.bottom ?? title.bottom) + (story ? 56 : 22);
  const bottom = capTop - (story ? 62 : 26);
  const gap = story ? 24 : 16;
  const tiles = d.tiles.slice(0, 8);
  const rows = Math.ceil(tiles.length / 2);
  const h = Math.min(story ? 330 : 260, (bottom - top - gap * (rows - 1)) / rows);
  const w = (WIDTH - gap) / 2;
  const nodes = tiles.map((t, i) => {
    const wide = tiles.length % 2 === 1 && i === tiles.length - 1;
    const width = wide ? WIDTH : w;
    const [back, front] = inks[i]!;
    const pad = story ? 28 : 18;
    const label = t.label.toUpperCase();
    const labelSize = Math.max(MIN_TEXT, fitType(label, 'mono', width - pad * 2, story ? 30 : 24));
    const small = cutType(label, 'mono', labelSize, width - pad * 2);
    const smallInk = inkSpan(small, 'mono', labelSize);
    const smallTop = h - pad - (smallInk.bottom - smallInk.top);
    const value = t.big.toUpperCase();
    // Letters are 0.7 of their size tall, plus a comma's tail.
    const size = fitType(value, 'mega', width - pad * 2, Math.floor((smallTop - pad - 12) / 0.9));
    const shown = withAnim(
      box(0, 0, width, h, { transform: `rotate(${wide ? 0 : turns[i]}deg)`, ...(progress < 1 ? { opacity: Math.min(1, Math.max(0, progress * 2 - i / 8)) } : {}) }, [
        box(0, 0, width, h, { backgroundColor: black }),
        box(4, 4, width - 8, h - 8, { backgroundColor: back }, [
          ...text(value, 'mega', size, pad - 4, pad - 4, { color: front }).nodes,
          ...text(small, 'mono', labelSize, pad - 4, smallTop - 4, { color: front }).nodes,
        ]),
      ]),
      'fade',
    );
    return box(PAD + (i % 2) * (w + gap), top + Math.floor(i / 2) * (h + gap), width, h, {}, [shown]);
  });
  return { ground: yellow, nodes: [...head.nodes, ...title.nodes, ...(line?.nodes ?? []), ...nodes, ...caption.nodes, ...foot.nodes] };
}

/** The front cover: a wall of speakers, one per month, each as big as that month was loud. */
export function coverScene(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<SceneInput, 'format'>): Scene {
  const { black, paper, red, blue, yellow, casing, rim: edge } = kit.inks;
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const agents = find('credits')?.agents ?? [];
  const rest = textWidth(kit.words.presents(''), 'mono', 32, 2);
  const top = text(agents.length ? kit.words.presents(cutType(agents[0]!, 'mono', 32, WIDTH - rest, 2)) : 'THE YEAR IN CODE', 'mono', 32, 540, 92, { color: yellow, align: 'center', tracking: 2 });

  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const peak = months ? Math.max(...months) : 0;
  const wall = { y: top.bottom + 40, gap: 16, w: (WIDTH - 48) / 4, h: 258 };
  const speakers = Array.from({ length: 12 }, (_, i) => {
    const x = PAD + (i % 4) * (wall.w + wall.gap);
    const y = wall.y + Math.floor(i / 4) * (wall.h + wall.gap);
    const loud = months !== null && months[i] === peak;
    // Area follows the month's commits, so twice the commits is twice the speaker (a very quiet month keeps a small one).
    const size = months ? (months[i]! > 0 ? Math.max(30, 196 * Math.sqrt(months[i]! / peak)) : 0) : 130;
    return [
      box(x, y, wall.w, wall.h, { backgroundColor: casing, border: `3px solid ${edge}`, borderRadius: 10 }),
      ...(months ? text(MONTH_NAMES[i]!, 'mono', MIN_TEXT, x + 18, y + 16, { color: loud ? yellow : paper }).nodes : []),
      ...(size > 0 ? [cone(size, x + wall.w / 2, y + 148, kit, loud ? red : undefined)] : []),
    ];
  }).flat();
  const wallBottom = wall.y + wall.h * 3 + wall.gap * 2;

  const logo = graffiti('Mergetape', fitGraffiti('Mergetape', 960, 260), 50, wallBottom - 34, { fill: yellow, block: red, outline: black });
  const name = meta.displayName.toUpperCase();
  // Letters from other alphabets stand taller in their line, so height is capped as well as width.
  const nameSize = Math.min(fitType(name, 'mega', WIDTH - 10, 190), Math.floor((165 / inkHeight(name, 'mega', 1000)) * 1000));
  const artist = offsetText(nameSize < 56 ? cutType(name, 'mega', 56, WIDTH - 10) : name, Math.max(56, nameSize), PAD - 4, logo.bottom + 30, { color: paper, under: red });
  const feat = agents.length > 3 ? `${agents.slice(0, 3).join(', ')} & more` : agents.length > 1 ? `${agents.slice(0, -1).join(', ')} & ${agents.at(-1)}` : agents[0];
  const guests = paragraph(feat ? `feat. ${feat}` : hero && hero.agentShare === null ? 'No features. All you.' : 'feat. your agents', 'voice', 60, PAD, artist.bottom + 28, WIDTH, 1, { color: paper });

  const yy = String(meta.year).slice(-2);
  const stamp = `VOL. ${yy} · ${kit.words.stamp}`;
  const tracks = `${cards.length} ${cards.length === 1 ? 'TRACK' : 'TRACKS'} · ${meta.year}`;
  const stampTop = 1650;
  const stampW = Math.max(textWidth(stamp, 'wide', 30), textWidth(tracks, 'mono', MIN_TEXT)) + 52;
  const burst = hero
    ? sticker([{ text: 'EXCLUSIVE', role: 'mono', max: 24 }, { text: n(hero.commits), role: 'mega', max: 96 }, { text: hero.commits === 1 ? 'COMMIT' : 'COMMITS', role: 'mono', max: 28 }], 290, 742, 1570, { fill: red, color: black, turn: -10, progress })
    : null;
  return {
    ground: black,
    nodes: [
      glow(540, 560, 760, 700, red, 0.5), glow(540, logo.bottom - 130, 620, 260, blue, 0.6),
      ...top.nodes, ...speakers, ...logo.nodes, ...artist.nodes, ...guests.nodes,
      box(PAD, stampTop, stampW, 112, { border: `4px solid ${paper}` }),
      ...text(stamp, 'wide', 30, PAD + 26, stampTop + 26, { color: paper }).nodes,
      ...text(tracks, 'mono', MIN_TEXT, PAD + 26, stampTop + 68, { color: paper }).nodes,
      ...(burst?.nodes ?? []),
      ...text(COMMAND, 'mono', 28, PAD, 1806, { color: paper }).nodes,
    ],
  };
}

type Draw = (card: Card, input: SceneInput) => Scene;
/** The cards drawn so far. A card with no scene, or without the data for one, keeps the original drawing. */
export const SCENES: Partial<Record<CardId, Draw>> = { hero: single, musician: mostLike, 'liner-sheet': blockParty };

export const sceneFor = (card: Card, input: SceneInput): Scene | null => {
  const draw = SCENES[card.id];
  if (card.data?.id === 'liner-sheet' && card.data.tiles.length === 0) return null;
  return draw && card.data && card.place ? draw(card, input) : null;
};

/** The artboard itself: the scene's nodes on its ground. */
export function artboard(scene: Scene, format: Format): Node {
  const { width, height } = ARTBOARD[format];
  return { type: 'div', props: { style: { display: 'flex', position: 'relative', width, height, overflow: 'hidden', backgroundColor: scene.ground }, children: scene.nodes } };
}
