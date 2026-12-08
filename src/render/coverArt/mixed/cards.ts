import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import * as facts from '../facts.js';
import { dataOf, n } from '../frame.js';
import type { MixedKit } from '../kit.js';
import { comeOn, mark, partOf, r1, scaled } from '../marks.js';
import { box, drawing, MIN_TEXT, paragraph, withAnim } from '../parts.js';
import { textWidth } from '../type.js';
import { MONTH, singleCaption } from '../words.js';
import {
  handLine, MONTH_NAMES, notepad, PAD, panel, pressing, roundStamp, set, sleeveChrome, stampedBig, WIDTH,
  type Area, type MixedInput, type MixedScenes, type Scene,
} from './frame.js';

/** 1. The Single (designed: W1 / K1): stamped total commits, monthly bars, peak note and real badge. */
function theSingle(card: Card, { format, kit, progress }: MixedInput): Scene {
  const d = dataOf(card, 'hero');
  const { inks } = kit;
  const story = format === 'story';
  const chrome = sleeveChrome(card, format, kit, card.footer);
  const badgeD = story ? 226 : 198;
  const title = handLine('The Single', story ? 116 : 76, PAD - 4, chrome.headBottom + (story ? 14 : 6), WIDTH, inks.pen, { tilt: -3, anim: 'slide' });

  const badge = card.badge
    ? roundStamp(card.badge.top, card.badge.big, badgeD, 1080 - PAD - badgeD + 8, title.bottom + (story ? 4 : -6), kit, 10, progress)
    : null;

  const bigRoom = badge ? WIDTH - badgeD - 20 : WIDTH;
  const bigVal = n(d.commits);
  const big = stampedBig(bigVal, story ? 340 : 185, PAD - 4, title.bottom + (story ? 36 : 8), bigRoom, kit, { count: true, progress });
  const unit = set(d.commits === 1 ? 'COMMIT' : 'COMMITS', 'wide', story ? 54 : 34, PAD, big.bottom + (story ? 22 : 10), inks.ink);

  const said = singleCaption(d);
  const capSize = story ? 52 : 34;
  const cap = (y: number) => paragraph(said, 'voice', capSize, PAD, y, WIDTH, story ? 2 : 2, { color: inks.ink, leading: 1.15 });
  let bottom = chrome.footTop - (story ? 28 : 14) - cap(0).bottom;
  const capNodes = cap(bottom).nodes;

  const peak = Math.max(0, ...d.monthly);
  const any = d.monthly.length === 12 && peak > 0;
  const keyText = any ? 'a bar a month: taller means more commits' : null;
  const keyNodes: Node[] = [];
  if (keyText) {
    bottom -= story ? 30 : 16;
    const k = paragraph(keyText, 'courier', MIN_TEXT, PAD, 0, WIDTH, 2, { color: inks.ink, leading: 1.25 });
    bottom -= k.bottom;
    keyNodes.push(...paragraph(keyText, 'courier', MIN_TEXT, PAD, bottom, WIDTH, 2, { color: inks.ink, leading: 1.25 }).nodes);
  }

  const artTop = Math.max(unit.bottom, badge?.bottom ?? 0) + (story ? 42 : 18);
  const artBottom = bottom - (story ? 30 : 14);
  const artArea: Area = { x: PAD, y: artTop, width: WIDTH, height: Math.max(60, artBottom - artTop) };

  const artNodes: Node[] = [];
  if (any) {
    const peakIdx = d.monthly.indexOf(peak);
    const noteRoom = story ? 64 : 0;
    const labelH = 38;
    const chartY = artArea.y + noteRoom;
    const chartH = Math.max(40, artArea.height - noteRoom - labelH);
    const gap = 12;
    const barW = (WIDTH - gap * 11) / 12;
    const bars = d.monthly.map((v, i) => {
      const h = scaled(v, peak, chartH, progress);
      if (!h) return '';
      const bx = i * (barW + gap);
      return `<rect ${mark('month', h)} x="${r1(bx)}" y="${r1(chartH - h)}" width="${r1(barW)}" height="${r1(h)}" fill="${v === peak ? inks.stamp : inks.ink}"/>`;
    });
    artNodes.push(
      ...comeOn({ x: PAD, y: chartY, width: WIDTH, height: chartH }, bars, { layers: 4 }),
      box(PAD, chartY + chartH, WIDTH, 3, { backgroundColor: inks.ink }),
      ...d.monthly.flatMap((v, i) =>
        set(MONTH_NAMES[i]![0]!, 'courier', MIN_TEXT, PAD + i * (barW + gap) + barW / 2, chartY + chartH + 12, v === peak ? inks.stampInk : inks.ink, 'center').nodes,
      ),
    );
    if (story) {
      const peakCx = PAD + peakIdx * (barW + gap) + barW / 2;
      const peakLabel = `${MONTH[peakIdx]!.toLowerCase()}, peak`;
      const goLeft = peakCx > 540;
      const textStr = goLeft ? `${peakLabel} →` : `← ${peakLabel}`;
      const note = handLine(textStr, 46, goLeft ? Math.min(1080 - PAD, peakCx + 24) : Math.max(PAD, peakCx - 24), artArea.y, 440, inks.pen, {
        tilt: -4, align: goLeft ? 'right' : 'left', anim: 'fade',
      });
      artNodes.push(...note.nodes);
    }
  } else {
    const d0 = Math.min(artArea.width, artArea.height);
    artNodes.push(...pressing(d0, artArea.x + (artArea.width - d0) / 2, artArea.y + (artArea.height - d0) / 2, kit, 'SIDE A', 'single'));
  }

  return {
    ground: inks.sleeve,
    nodes: [...chrome.nodes, ...title.nodes, ...big.nodes, ...unit.nodes, ...(badge?.nodes ?? []), ...artNodes, ...keyNodes, ...capNodes],
  };
}

/** 4. When You Peak (designed: W2 / K2): 24-hour bars, hand-circled peak hour, stamped time. */
function whenYouPeak(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'golden-hour');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const peak = Math.max(0, ...d.hourly);
  const f = facts.peakHour(d);
  return panel(card, input, {
    title: 'When you peak',
    at: 'below',
    big: { value: card.big.toUpperCase(), max: story ? 360 : 160 },
    said: f.said,
    note: f.note,
    key: peak ? 'a bar an hour, midnight to 11 PM; peak hour circled' : null,
    art: (area) => {
      if (!peak) {
        const d0 = Math.min(area.width, area.height);
        return pressing(d0, area.x + (area.width - d0) / 2, area.y + (area.height - d0) / 2, input.kit, card.big.toUpperCase(), 'peak');
      }
      const topPad = story ? 76 : 52;
      const tickH = 38;
      const chartY = area.y + topPad;
      const chartH = Math.max(50, area.height - topPad - tickH);
      const gap = 8;
      const barW = (area.width - gap * 23) / 24;
      const bars = d.hourly.map((v, i) => {
        const h = scaled(v, peak, chartH, input.progress);
        if (!h) return '';
        const bx = i * (barW + gap);
        return `<rect ${mark('hour', h)} x="${r1(bx)}" y="${r1(chartH - h)}" width="${r1(barW)}" height="${r1(h)}" fill="${i === d.hour ? inks.stamp : inks.ink}"/>`;
      });
      const peakCx = area.x + d.hour * (barW + gap) + barW / 2;
      const peakBarH = scaled(d.hourly[d.hour] ?? peak, peak, chartH, input.progress);
      // Generous SVG viewport around the tilted ellipse so its strokes are never clipped at the sides.
      const rx = Math.max(barW * 0.9, 28);
      const ry = peakBarH / 2 + 16;
      const swayPad = Math.ceil(ry * Math.sin((3 * Math.PI) / 180)) + 12;
      const svgW = Math.ceil((rx + swayPad) * 2);
      const svgH = Math.ceil((ry + 12) * 2);
      const ovalCy = chartY + chartH - peakBarH / 2;
      const circleSvg = drawing(
        { x: peakCx - svgW / 2, y: ovalCy - svgH / 2, width: svgW, height: svgH },
        `<ellipse cx="${r1(svgW / 2)}" cy="${r1(svgH / 2)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="none" stroke="${inks.pen}" stroke-width="5" transform="rotate(3 ${r1(svgW / 2)} ${r1(svgH / 2)})"/>`,
      );
      const noteX = Math.max(area.x + 64, Math.min(area.x + area.width - 64, peakCx));
      const peakTag = handLine('peak!', story ? 50 : 34, noteX, area.y, 160, inks.pen, { tilt: -7, align: 'center', anim: 'fade' });
      const ticks: [number, string][] = [[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P'], [23, '11P']];
      return [
        ...comeOn({ x: area.x, y: chartY, width: area.width, height: chartH }, bars, { layers: 4 }),
        box(area.x, chartY + chartH, area.width, 3, { backgroundColor: inks.ink }),
        withAnim(circleSvg, 'fade'),
        ...peakTag.nodes,
        ...ticks.flatMap(([h, t]) => {
          const tx = area.x + h * (barW + gap) + (h === 0 ? 0 : h === 23 ? barW : barW / 2);
          const align = h === 0 ? 'left' : h === 23 ? 'right' : 'center';
          return set(t, 'courier', MIN_TEXT, tx, chartY + chartH + 12, inks.ink, align).nodes;
        }),
      ];
    },
  });
}

/** Tally marks grouped in fives (4 verticals + 1 diagonal slash), each stroke tagged for proportion/count tests. */
function tallyMarks(litTotal: number, dimTotal: number, each: number, area: Area, kit: MixedKit): string[] {
  const { inks } = kit;
  const litN = Math.ceil(litTotal / each);
  const dimN = Math.ceil(dimTotal / each);
  const litGroups = Math.ceil(litN / 5);
  const dimGroups = Math.ceil(dimN / 5);
  // Fit 5-stroke gates cleanly across the notepad width (at least 4 per row when there are multiple groups).
  const ratio = 1.28;
  const maxPerRow = Math.max(1, Math.min(totalGroups(litGroups, dimGroups), 4));
  const layout = (c: number) => {
    const litRows = Math.ceil(litGroups / c);
    const dimRows = dimGroups ? Math.ceil(dimGroups / c) : 0;
    const totalRows = litRows + dimRows;
    return { litRows, totalRows, gw: Math.min(area.width / c, (area.height / Math.max(1, totalRows)) * ratio, 188) };
  };
  let cols = maxPerRow;
  for (let c = 1; c <= Math.max(litGroups, dimGroups, 1); c++) if (layout(c).gw > layout(cols).gw) cols = c;
  // Prefer filling the notepad across rather than stacking a narrow column when it stays generous.
  if (cols < 4 && layout(Math.min(4, Math.max(litGroups, dimGroups))).gw >= 120) cols = Math.min(4, Math.max(litGroups, dimGroups));
  const { litRows, totalRows, gw } = layout(cols);
  const gh = gw / ratio;
  const topY = (area.height - totalRows * gh) / 2;
  const strokeW = Math.max(3, Math.min(9, gw * 0.052));
  const out: string[] = [];

  const drawGroup = (row: number, col: number, count: number, startIdx: number, totalExact: number, color: string, kind: 'lit' | 'dim') => {
    const gx = col * gw + gw * 0.1;
    const gy = topY + row * gh + gh * 0.14;
    const w = gw * 0.78;
    const h = gh * 0.72;
    const step = w / 4.2;
    const tilts = [-3, -1, 1, 3];
    for (let k = 0; k < count; k++) {
      const idx = startIdx + k;
      const share = Math.max(0, Math.min(1, totalExact / each - idx));
      if (share <= 0) continue;
      if (k < 4) {
        const sx = gx + (k + 0.45) * step;
        const rect = `<rect ${mark(kind)} x="${r1(sx - strokeW / 2)}" y="${r1(gy)}" width="${r1(strokeW)}" height="${r1(h)}" rx="${r1(strokeW / 2)}" fill="${color}" transform="rotate(${tilts[k]} ${r1(sx)} ${r1(gy + h / 2)})"/>`;
        out.push(partOf(share, { x: sx - strokeW * 2, y: gy, width: strokeW * 4, height: h }, rect));
      } else {
        const slash = `<line ${mark(kind)} x1="${r1(gx - strokeW * 0.3)}" y1="${r1(gy + h * 0.82)}" x2="${r1(gx + w + strokeW * 0.3)}" y2="${r1(gy + h * 0.18)}" stroke="${color}" stroke-width="${r1(strokeW)}" stroke-linecap="round"/>`;
        out.push(partOf(share, { x: gx - strokeW, y: gy, width: w + strokeW * 2, height: h }, slash));
      }
    }
  };

  for (let g = 0; g < litGroups; g++) drawGroup(Math.floor(g / cols), g % cols, Math.min(5, litN - g * 5), g * 5, litTotal, inks.ink, 'lit');
  for (let g = 0; g < dimGroups; g++) drawGroup(litRows + Math.floor(g / cols), g % cols, Math.min(5, dimN - g * 5), g * 5, dimTotal, inks.muted, 'dim');
  return out;
}
const totalGroups = (a: number, b: number) => Math.max(1, a + b);

/** 18. Most Agents at Once (designed: W3 / K3): ruled session notepad with hand-drawn tally marks. */
function mostAgents(card: Card, { format, kit, progress }: MixedInput): Scene {
  const d = dataOf(card, 'orchestra');
  const { inks } = kit;
  const story = format === 'story';
  const f = facts.agentPeak(d, 80);
  const chrome = sleeveChrome(card, format, kit, card.footer);
  const title = handLine('Most agents at once', story ? 112 : 74, PAD - 4, chrome.headBottom + (story ? 14 : 6), WIDTH, inks.pen, { tilt: -2.5, anim: 'slide' });

  const keyStr = [f.each > 1 ? `a tally for every ${f.each}` : f.extra ? null : 'a tally an agent', f.extra ? 'solid: agents, faded: the peak with subagents' : null].filter(Boolean).join(' · ');
  const keyMeasure = paragraph(keyStr, 'courier', MIN_TEXT, PAD, 0, WIDTH, 2, { color: inks.ink, leading: 1.25 });
  const keyTop = chrome.footTop - (story ? 26 : 14) - keyMeasure.bottom;
  const keyNodes = paragraph(keyStr, 'courier', MIN_TEXT, PAD, keyTop, WIDTH, 2, { color: inks.ink, leading: 1.25 }).nodes;

  const bigStr = n(d.peak);
  const bigMax = story ? 330 : 156;
  const bigW = textWidth(bigStr, 'mega', bigMax);
  const sideBySide = bigW < (story ? 430 : 380);

  let numberNodes: Node[];
  let numberTop: number;
  if (sideBySide) {
    const big = stampedBig(bigStr, bigMax, PAD - 4, 0, story ? 430 : 380, kit, { count: true, progress });
    const bigH = big.bottom;
    numberTop = keyTop - (story ? 36 : 16) - bigH;
    const placedBig = stampedBig(bigStr, bigMax, PAD - 4, numberTop, story ? 430 : 380, kit, { count: true, progress });
    const rightX = placedBig.x + placedBig.width + 32;
    const rightW = 1080 - PAD - rightX;
    const handLbl = handLine(f.label, story ? 74 : 46, rightX, numberTop + (story ? 18 : 6), rightW, inks.pen, { tilt: -2.5 });
    const subLine = paragraph(f.said, 'courier', MIN_TEXT, rightX, handLbl.bottom + (story ? 20 : 10), rightW, story ? 3 : 2, { color: inks.ink, leading: 1.3 });
    numberNodes = [...placedBig.nodes, ...handLbl.nodes, ...subLine.nodes];
  } else {
    const saidP = paragraph(f.said, 'voice', story ? 46 : 32, PAD, 0, WIDTH, 2, { color: inks.ink, leading: 1.15 });
    let y = keyTop - (story ? 28 : 14) - saidP.bottom;
    const saidNodes = paragraph(f.said, 'voice', story ? 46 : 32, PAD, y, WIDTH, 2, { color: inks.ink, leading: 1.15 }).nodes;
    const handLbl = handLine(f.label, story ? 62 : 38, PAD, 0, WIDTH, inks.pen, { tilt: -2 });
    y -= handLbl.bottom + (story ? 16 : 8);
    const placedLbl = handLine(f.label, story ? 62 : 38, PAD, y, WIDTH, inks.pen, { tilt: -2 });
    const big = stampedBig(bigStr, story ? 260 : 132, PAD - 4, 0, WIDTH, kit, { count: true, progress });
    y -= big.bottom + (story ? 18 : 8);
    const placedBig = stampedBig(bigStr, story ? 260 : 132, PAD - 4, y, WIDTH, kit, { count: true, progress });
    numberTop = y;
    numberNodes = [...placedBig.nodes, ...placedLbl.nodes, ...saidNodes];
  }

  const padTop = title.bottom + (story ? 28 : 14);
  const padArea: Area = { x: PAD, y: padTop, width: WIDTH, height: Math.max(120, numberTop - (story ? 36 : 18) - padTop) };
  const pad = notepad(padArea, kit, `SESSION LOG · ${d.date.toUpperCase()} · AGENTS IN THE ROOM`);
  const tallies = comeOn(pad.inner, tallyMarks(d.peak, f.extra, f.each, pad.inner, kit), { layers: 4 });

  return {
    ground: inks.sleeve,
    nodes: [...chrome.nodes, ...title.nodes, ...pad.nodes, ...tallies, ...numberNodes, ...keyNodes],
  };
}

export const MIXED_CARDS: MixedScenes = {
  hero: theSingle,
  'golden-hour': whenYouPeak,
  orchestra: mostAgents,
};
