import type { Card } from '../../../cards.js';
import { ARTBOARD, COMMAND, dataOf, header, n } from '../frame.js';
import { box, drawing, MIN_TEXT, offsetText, paragraph, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, STACK_GAP, stackName } from '../type.js';
import { singleCaption } from '../words.js';
import { across, bud, comeOn, dusk, eachOf, leaves, lin, pack, partOf, r1, rad, ROSE, satin } from './brush.js';
import { backdrop, foot, MONTH_NAMES, neon, PAD, set, still, WIDTH, type RnbInput, type Scene } from './frame.js';

/** 1. The single: a long-stemmed rose a month. */
export function theSingle(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'hero');
  const { wine, cream, amber, gold } = input.kit.inks;
  const peak = Math.max(0, ...d.monthly);
  const any = d.monthly.length === 12 && peak > 0;
  return still(card, input, {
    ground: wine, color: cream, titleColor: amber, accent: gold, title: 'The Single', big: { value: n(d.commits), under: wine, count: true, max: 350 },
    label: d.commits === 1 ? 'commit, with love' : 'commits, with love', said: singleCaption(d), key: any ? 'a rose a month: the longer the stem, the busier' : null, note: card.footer,
    paint: (_, { height }) => satin(height, '#20080a', '#6b1c1e', '#461012', '#f4ddc6', 0.22),
    art: (area) => {
      if (!any) return [drawing(area, `<path d="M${area.width / 2} ${area.height * 0.4}V${r1(area.height)}" stroke="#3c6847" stroke-width="12"/>${bud(area.width / 2, area.height * 0.34, (area.height * 0.6) / 76, ROSE.red)}`)];
      const base = area.height - 42;
      const slot = area.width / 12;
      const scale = input.format === 'story' ? 1 : 0.72;
      const room = base - 82 * scale;
      const roses = d.monthly.map((v, i) => {
        if (!v) return '';
        const x = i * slot + slot / 2;
        const stem = Math.max(2, (room * v * Math.min(1, input.progress)) / peak);
        const loud = v === peak;
        return `<rect class="stem" x="${r1(x - 3)}" y="${r1(base - stem)}" width="6" height="${r1(stem)}" fill="#3c6847"/>${stem > 120 ? leaves(x, base - stem + 50) : ''}${bud(x, base - stem - 34 * scale, scale * (loud ? 1.1 : 1), loud ? ROSE.red : ROSE.cream)}`;
      });
      return [
        ...comeOn(area, roses), box(area.x, area.y + base, area.width, 3, { backgroundColor: gold }),
        ...d.monthly.flatMap((v, i) => set(MONTH_NAMES[i]![0]!, 'mono', MIN_TEXT, area.x + i * slot + slot / 2, area.y + base + 20, v === peak ? gold : cream, 'center').nodes),
      ];
    },
  });
}

/** 17. The most agents at once: a microphone each. */
export function backingVocals(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'orchestra');
  const { plum, cream, amber, gold, violet } = input.kit.inks;
  const extra = d.all !== null && d.all > d.peak ? d.all - d.peak : 0;
  const each = eachOf(d.peak + extra, 60);
  // The two peaks can fall on different days, so the dim microphones are "up to the peak with subagents", not a count of them.
  const key = [each > 1 ? `one for every ${each}` : extra ? null : 'one microphone an agent', extra ? 'gold: agents, all: the peak with subagents' : null].filter(Boolean).join(' · ');
  return still(card, input, {
    ground: plum, color: cream, titleColor: amber, accent: gold, title: 'Backing Vocals', at: 'beside', big: { value: n(d.peak), under: violet, count: true, max: 400 },
    label: d.peak === 1 ? 'agent at once' : 'agents at once', said: `${d.date}.${extra ? ` The peak with subagents was ${n(d.all!)}.` : ''}`, key, note: card.footer,
    paint: (area, { height }) => `${dusk(height, '#12061f', '#3a1466', '#12061f')}<defs>${rad('g', '#ffd696', 0.28)}</defs><ellipse cx="540" cy="${r1(area.y + area.height / 2)}" rx="620" ry="${r1(area.height * 0.62)}" fill="url(#g)"/>`,
    art: (area) => {
      const total = Math.ceil((d.peak + extra) / each);
      const spot = pack(total, area, 1.85, 250);
      const mics = Array.from({ length: total }, (_, i) => {
        const { x, y } = spot.at(i);
        const half = spot.size / 2;
        const face = { x: x - half, y: y - spot.size, width: spot.size, height: spot.size * 2 };
        // Each microphone is gold for as much of its group as are agents, and only as wide as its group is full.
        const [lit, full] = [d.peak, d.peak + extra].map((v) => Math.max(0, Math.min(1, v / each - i))) as [number, number];
        const mic = (kind: string, metal: string, dark: string) => `<g class="${kind}" transform="translate(${r1(x)} ${r1(y - spot.size * 0.84)}) scale(${(spot.size / 92).toFixed(3)})"><rect x="-26" y="0" width="52" height="84" rx="26" fill="${metal}"/>${[16, 28, 40, 52, 64].map((v) => `<rect x="-26" y="${v}" width="52" height="4" fill="${dark}"/>`).join('')}<rect x="-3" y="0" width="6" height="84" fill="${dark}"/><path d="M-36 44v14a36 36 0 0 0 72 0v-14" fill="none" stroke="${metal}" stroke-width="5"/><rect x="-3" y="92" width="6" height="58" fill="${metal}"/><rect x="-26" y="148" width="52" height="7" rx="3" fill="${metal}"/></g>`;
        return `${lit < full ? partOf(full, face, mic('dim', '#6a3ba3', '#2f1554')) : ''}${lit > 0 ? partOf(lit, face, mic('lit', gold, '#7a4f12')) : ''}`;
      });
      return comeOn(area, mics, { layers: 4 });
    },
  });
}

/** Your match, in the spotlight between velvet curtains. */
export function mostLike(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'musician');
  const { deep, cream, amber, gold, wine } = input.kit.inks;
  const { format } = input;
  const story = format === 'story';
  const { height } = ARTBOARD[format];
  const head = header(card, format, cream);
  const title = neon('Most Like', story ? 176 : 112, PAD - 4, head.bottom + (story ? 36 : 24), amber);
  const end = foot(card, format, cream, card.footer);
  const caption = (y: number) => paragraph(card.caption, 'didoneText', story ? 50 : 36, 540, y, WIDTH, 2, { color: cream, align: 'center', leading: 1.25 });
  const captionTop = end.top - (story ? 56 : 22) - caption(0).bottom;
  const stage = captionTop - (story ? 50 : 22);
  const curtain = { y: title.bottom + (story ? 40 : 16), w: story ? 170 : 130 };
  const inner = 1080 - curtain.w * 2 - 60;

  let y = curtain.y + (story ? 110 : 22);
  const runners = d.runnersUp.length ? (() => {
    const lead = set('RUNNERS-UP', 'mono', MIN_TEXT, 540, y, gold, 'center');
    y = lead.bottom + (story ? 32 : 18);
    const size = story ? 44 : 32;
    return [...lead.nodes, ...d.runnersUp.flatMap((r) => {
      const share = `, ${r.match}% match`;
      const line = set(`${cutType(r.name, 'didoneText', size, inner - 240)}${share}`, 'didoneText', size, 540, y, cream, 'center');
      y = line.bottom + (story ? 24 : 14);
      return line.nodes;
    })];
  })() : [];

  let floor = stage - (story ? 150 : 44);
  const tag = d.archetype ? (() => { const size = fitType(d.archetype, 'script', inner, story ? 100 : 62); floor -= inkHeight(d.archetype, 'script', size); return set(d.archetype, 'script', size, 540, floor, gold, 'center'); })() : null;
  if (tag) floor -= story ? 48 : 24;
  const room = floor - y - (story ? 60 : 14);
  const stack = stackName(card.big, 'didone', inner, room * 0.96, story ? 260 : 170);
  let at = floor - stack.height - 8 - Math.max(0, (room - stack.height) * (story ? 0.3 : 0.45));
  const names = stack.lines.flatMap((l) => {
    const t = offsetText(l, stack.size, 540, at, { color: cream, under: wine, progress: input.progress, role: 'didone', align: 'center' });
    at += inkHeight(l, 'didone', stack.size) + STACK_GAP * stack.size;
    return t.nodes;
  });
  const drape = (flip: boolean) => Array.from({ length: 5 }, (_, i) => {
    const w = curtain.w / 5;
    const x = flip ? 1080 - (i + 1) * w : i * w;
    const sway = (flip ? -1 : 1) * (6 + i * 5);
    const h = stage - curtain.y;
    return `<path d="M${r1(x)} ${r1(curtain.y)}H${r1(x + w)}C${r1(x + w + sway)} ${r1(curtain.y + h * 0.35)} ${r1(x + w - sway / 2)} ${r1(curtain.y + h * 0.65)} ${r1(x + w)} ${r1(stage)}H${r1(x)}C${r1(x - sway / 2)} ${r1(curtain.y + h * 0.65)} ${r1(x + sway)} ${r1(curtain.y + h * 0.35)} ${r1(x)} ${r1(curtain.y)}Z" fill="url(#v)"/>`;
  }).join('');
  return {
    ground: deep,
    nodes: [
      backdrop(format, `<defs>${lin('v', [[0, '#370a0a'], [0.35, '#a02827'], [0.6, '#671616'], [1, '#280707']], across)}</defs><rect width="1080" height="${height}" fill="${deep}"/>${drape(false)}${drape(true)}<rect y="${r1(stage)}" width="1080" height="4" fill="${gold}"/>`),
      withAnim(drawing({ x: 0, y: curtain.y, width: 1080, height: stage - curtain.y }, `<defs>${lin('beam', [[0, '#ffe9c9', 0.24], [1, '#ffe9c9', 0.05]])}${rad('pool', '#ffe9c9', 0.4)}</defs><path d="M490 0H590L${1080 - curtain.w - 20} ${r1(stage - curtain.y - 30)}H${curtain.w + 20}Z" fill="url(#beam)"/><ellipse cx="540" cy="${r1(stage - curtain.y - 34)}" rx="${540 - curtain.w}" ry="30" fill="url(#pool)"/>`), 'fade'),
      ...head.nodes, ...title.nodes, ...runners, ...names, ...(tag?.nodes ?? []), ...caption(captionTop).nodes, ...end.nodes,
    ],
  };
}

/** The whole year: a love letter. */
export function letter(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'liner-sheet');
  const { wine, cream, plum, rose, violet, paper } = input.kit.inks;
  const { format } = input;
  const story = format === 'story';
  const { height } = ARTBOARD[format];
  const head = header(card, format, cream);
  const page = story ? { x: 64, y: 170, w: 952, h: 1560 } : { x: 64, y: 104, w: 952, h: 860 };
  const edge = 76;
  const inside = page.w - edge * 2;
  const hello = `Dear ${d.host},`;
  const helloSize = Math.max(story ? 64 : 48, fitType(hello, 'script', inside, story ? 150 : 92));
  const dear = set(cutType(hello, 'script', helloSize, inside), 'script', helloSize, edge - 6, story ? 80 : 40, rose);
  const open = set('This year, you gave me:', 'didoneText', story ? 48 : 34, edge, dear.bottom + (story ? 44 : 22), plum);
  const yoursSize = story ? 48 : 34;
  const signSize = story ? 130 : 76;
  const signTop = page.h - (story ? 76 : 34) - inkHeight('your commits', 'script', signSize);
  const yoursTop = signTop - (story ? 28 : 16) - inkHeight('Forever yours,', 'didoneText', yoursSize);
  const tiles = d.tiles.slice(0, 8);
  const two = !story;
  const lines = two ? Math.ceil(tiles.length / 2) : tiles.length;
  const first = open.bottom + (story ? 46 : 24);
  const row = Math.min(story ? 160 : 130, (yoursTop - (story ? 50 : 20) - first) / Math.max(1, lines));
  const colW = two ? (inside - 40) / 2 : inside;
  const rows = tiles.flatMap((t, i) => {
    const x = edge + (two ? (i % 2) * (colW + 40) : 0);
    const y = first + (two ? Math.floor(i / 2) : i) * row;
    const size = Math.max(30, fitType(t.big, 'didoneText', colW * 0.52, story ? 78 : 50));
    const shown = cutType(t.big, 'didoneText', size, colW * 0.6);
    const big = set(shown, 'didoneText', size, x, y + (row - inkHeight(shown, 'didoneText', size)) / 2, i % 2 ? violet : rose);
    const small = story ? 40 : 30;
    const label = cutType(t.label, 'didoneText', small, colW - big.width - 20);
    return [withLoop(withAnim(box(0, 0, page.w, page.h, {}, [box(x, y, colW, 2, { backgroundColor: '#d9c3ad' }), ...big.nodes, ...set(label, 'didoneText', small, x + colW, y + (row - inkHeight(label, 'didoneText', small)) / 2, plum, 'right').nodes]), 'fade'), 'glow', -i / tiles.length)];
  });
  const s = story ? 200 : 130;
  const seal = `<g transform="translate(${s / 2} ${s / 2}) scale(${s / 200})"><circle r="92" fill="#871d1d"/><circle cx="6" cy="4" r="86" fill="#aa2c2c"/><circle r="66" fill="none" stroke="#871d1d" stroke-width="5"/>${bud(0, 2, 1.1, ROSE.deep)}</g>`;
  return {
    ground: wine,
    nodes: [
      backdrop(format, satin(height, '#370d0f', '#872829', '#581517', '#f4ddc6', 0.2)), ...head.nodes,
      box(page.x, page.y, page.w, page.h, { transform: `rotate(${story ? -1.2 : -0.8}deg)` }, [
        box(12, 14, page.w, page.h, { backgroundColor: '#280708', opacity: 0.45 }), box(0, 0, page.w, page.h, { backgroundColor: paper }),
        ...dear.nodes, ...open.nodes, ...rows, ...set('Forever yours,', 'didoneText', yoursSize, edge, yoursTop, plum).nodes, ...set('your commits', 'script', signSize, edge - 6, signTop, rose).nodes,
        drawing({ x: page.w - edge - s + 10, y: page.h - s - (story ? 60 : 26), width: s, height: s }, seal),
      ]),
      ...set(COMMAND, 'mono', story ? 30 : MIN_TEXT, 540, story ? 1806 : 1008, cream, 'center').nodes,
    ],
  };
}
