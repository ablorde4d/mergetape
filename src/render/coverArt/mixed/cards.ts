import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import * as facts from '../facts.js';
import { dataOf, n } from '../frame.js';
import type { MixedKit } from '../kit.js';
import { comeOn, eachOf, mark, pack, partOf, r1, scaled } from '../marks.js';
import { moving } from '../loops.js';
import { barcode, box, drawing, MIN_TEXT, paragraph, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, textWidth } from '../type.js';
import { cap, MONTH, roundShare, singleCaption } from '../words.js';
import {
  handLine, label, LINE, mixColors, mixStripe, MONTH_NAMES, notepad, PAD, panel, pressing, roundStamp, rubberStamp, set, sheetList, sleeveChrome, stampedBig, WIDTH,
  type Area, type MixedInput, type MixedScenes, type Scene,
} from './frame.js';

const hatch = (id: string, ink: string, step = 14, w = 5, turn = 45) =>
  `<pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(${turn})"><rect width="${w}" height="${step}" fill="${ink}"/></pattern>`;

const hourTicks = (area: Area, y: number, ink: string): Node[] =>
  ([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, t]) => set(t, 'courier', MIN_TEXT, area.x + (area.width / 24) * h, y, ink).nodes);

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
  const cap = (y: number) => paragraph(said, 'voice', capSize, PAD, y, WIDTH, 2, { color: inks.ink, leading: 1.15 });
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

/** 2. The Credits: typed label strips on a pressing sheet, each as long as its share of commits. */
function linerCredits(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'credits');
  const { inks } = input.kit;
  const story = input.format === 'story';
  return panel(card, input, {
    title: 'Liner credits',
    big: null,
    ...facts.credits(card, d),
    key: 'a tape strip right across would be every commit',
    art: (area) => {
      const list = d.shares.slice(0, 7);
      const slot = Math.min(200, area.height / Math.max(1, list.length));
      const top = area.y + (area.height - slot * list.length) / 2;
      const size = Math.max(MIN_TEXT, Math.min(story ? 38 : 28, Math.floor(slot * 0.34)));
      return list.flatMap((r, i) => {
        const y = top + i * slot;
        const share = set(r.label, 'wide', Math.max(MIN_TEXT, Math.round(size * 0.85)), area.x + area.width, y, i === 0 ? inks.stampInk : inks.ink, 'right');
        const nameW = area.width - share.width - 26;
        const nameSize = Math.max(MIN_TEXT, fitType(r.name, 'courier', nameW, size));
        const nameText = cutType(r.name, 'courier', nameSize, nameW);
        const barH = Math.max(12, Math.min(28, slot * 0.25));
        const barY = y + Math.max(inkHeight(nameText, 'courier', nameSize), share.bottom - y) + Math.max(8, slot * 0.12);
        const w = scaled(r.share, 1, area.width, input.progress);
        return [
          ...set(nameText, 'courier', nameSize, area.x, y, inks.ink).nodes,
          ...share.nodes,
          box(area.x, barY + barH / 2 - 1, area.width, 3, { backgroundColor: inks.rule }),
          ...(w > 0 ? [withLoop(withAnim(drawing({ x: area.x, y: barY, width: area.width, height: barH }, `<rect ${mark('share', w)} x="0" y="0" width="${r1(w)}" height="${r1(barH)}" fill="${i === 0 ? inks.stamp : inks.ink}"/>`), 'fill'), 'shimmer', -i / list.length)] : []),
        ];
      });
    },
  });
}

/** 3. Biggest Day: daily pressing-log columns for your busiest week. */
function biggestDay(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'biggest-day');
  const { inks } = input.kit;
  const f = facts.bigDay(d);
  return panel(card, input, {
    title: 'Biggest day',
    big: { value: n(d.commits), count: true },
    label: f.label,
    said: `${f.when} Your busiest pressing day.`,
    note: card.footer,
    key: 'a bar a day, as tall as its commits',
    art: (area) => {
      const labelH = d.week.length ? 40 : 0;
      const chartH = Math.max(50, area.height - labelH);
      const slot = area.width / f.week.length;
      const barW = Math.min(slot * 0.72, 160);
      const bars = f.week.map((x, i) => {
        const h = scaled(x.commits, f.peak, chartH, input.progress);
        if (!h) return '';
        const bx = slot * (i + 0.5) - barW / 2;
        return `<g ${mark('day', h)}><rect x="${r1(bx)}" y="${r1(chartH - h)}" width="${r1(barW)}" height="${r1(h)}" fill="${x.peak ? inks.stamp : inks.ink}"/></g>`;
      });
      return [
        ...comeOn({ ...area, height: chartH }, bars, { layers: 4 }),
        box(area.x, area.y + chartH, area.width, 3, { backgroundColor: inks.ink }),
        ...(labelH ? f.week.flatMap((x, i) => set(x.day.toUpperCase(), 'courier', MIN_TEXT, area.x + slot * (i + 0.5), area.y + chartH + 12, x.peak ? inks.stampInk : inks.ink, 'center').nodes) : []),
      ];
    },
  });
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
      const topPad = story ? 80 : 58;
      const tickH = 42;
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
      // Keep the oval clear of `peak!` above and the clock ticks below.
      const rx = Math.max(barW * 0.85, 26);
      const ovalTop = chartY + chartH - peakBarH - 6;
      const ovalBot = chartY + chartH + 2;
      const ry = Math.max(20, (ovalBot - ovalTop) / 2);
      const swayPad = Math.ceil(ry * Math.sin((3 * Math.PI) / 180)) + 10;
      const svgW = Math.ceil((rx + swayPad) * 2);
      const svgH = Math.ceil((ry + 6) * 2);
      const ovalCy = (ovalTop + ovalBot) / 2;
      const circleSvg = drawing(
        { x: peakCx - svgW / 2, y: ovalCy - svgH / 2, width: svgW, height: svgH },
        `<ellipse cx="${r1(svgW / 2)}" cy="${r1(svgH / 2)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="none" stroke="${inks.pen}" stroke-width="5" transform="rotate(3 ${r1(svgW / 2)} ${r1(svgH / 2)})"/>`,
      );
      const noteX = Math.max(area.x + 64, Math.min(area.x + area.width - 64, peakCx));
      const peakTag = handLine('peak!', story ? 48 : 32, noteX, area.y, 160, inks.pen, { tilt: -6, align: 'center', anim: 'fade' });
      const ticks: [number, string][] = [[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P'], [23, '11P']];
      return [
        ...comeOn({ x: area.x, y: chartY, width: area.width, height: chartH }, bars, { layers: 4 }),
        box(area.x, chartY + chartH, area.width, 3, { backgroundColor: inks.ink }),
        withAnim(circleSvg, 'fade'),
        ...peakTag.nodes,
        ...ticks.flatMap(([h, t]) => {
          const tx = area.x + h * (barW + gap) + (h === 0 ? 0 : h === 23 ? barW : barW / 2);
          const align = h === 0 ? 'left' : h === 23 ? 'right' : 'center';
          return set(t, 'courier', MIN_TEXT, tx, chartY + chartH + 16, inks.ink, align).nodes;
        }),
      ];
    },
  });
}

/** 5. Night Owl: 24-hour tape waveform centered on a track, midnight to 5 AM stamped in red. */
function afterHours(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'night-owl');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.hourly);
  return panel(card, input, {
    title: 'After hours',
    big: { value: n(d.commits), count: true },
    ...facts.lateNight(d),
    key: peak ? 'a bar an hour; red is midnight to 5 AM' : null,
    art: (area) => {
      if (!peak) {
        const d0 = Math.min(area.width, area.height);
        return pressing(d0, area.x + (area.width - d0) / 2, area.y + (area.height - d0) / 2, input.kit, 'NIGHT CUT', 'late');
      }
      const h0 = area.height - 42;
      const slot = area.width / 24;
      const w = slot * 0.72;
      return [
        drawing({ ...area, height: h0 }, `<rect x="0" y="${r1(h0 / 2 - 1.5)}" width="${area.width}" height="3" fill="${inks.rule}"/>`),
        ...comeOn(
          { ...area, height: h0 },
          d.hourly.map((v, i) => {
            const h = scaled(v, peak, h0, input.progress);
            return h ? `<rect ${mark(i < 5 ? 'late' : 'hour', h)} x="${r1(slot * i + (slot - w) / 2)}" y="${r1((h0 - h) / 2)}" width="${r1(w)}" height="${r1(h)}" rx="2" fill="${i < 5 ? inks.stamp : inks.ink}"/>` : '';
          }),
          { layers: 4 },
        ),
        ...hourTicks(area, area.y + area.height - 24, inks.ink),
      ];
    },
  });
}

/** 6. Longest Streak: pressing-plant punch card, one stamped mark per day. */
function punchCard(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'streak');
  const { inks } = input.kit;
  return panel(card, input, {
    title: 'Longest streak',
    big: { value: n(d.days), count: true },
    ...facts.streak(d),
    key: 'a punch a day',
    art: (area) => {
      const inset = 16;
      const inner: Area = { x: area.x + inset, y: area.y + inset, width: area.width - inset * 2, height: area.height - inset * 2 };
      const spot = pack(d.days, inner, 1, 150);
      const s = spot.size * 0.76;
      const r = Math.min(10, s * 0.16);
      const frame = drawing(area, `<rect x="1.5" y="1.5" width="${r1(area.width - 3)}" height="${r1(area.height - 3)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="3"/>`);
      return [
        frame,
        ...comeOn(
          inner,
          Array.from({ length: d.days }, (_, i) => {
            const { x, y } = spot.at(i);
            return `<rect ${mark('streak')} x="${r1(x - s / 2)}" y="${r1(y - s / 2)}" width="${r1(s)}" height="${r1(s)}" rx="${r1(r)}" fill="${(i + 1) % 7 === 0 ? inks.stamp : inks.ink}"/>`;
          }),
          { layers: 4 },
        ),
      ];
    },
  });
}

/** 7. Commit Kinds: the signature mix stripe with real commit-kind shares, "other" part, legend and sliding crossfader. */
function commitMix(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'genre');
  const { inks } = input.kit;
  const f = facts.kinds(d);
  const story = input.format === 'story';
  const palette = mixColors(inks);
  return panel(card, input, {
    title: 'Commit mix',
    big: { value: d.top.toUpperCase(), max: story ? 220 : 120 },
    label: 'is what you pressed most',
    said: f.said,
    note: f.note,
    key: 'a band right across is all your changes',
    art: (area) => {
      const parts = d.rows.map((r, i) => ({ label: r.prefix, pct: r.pct, color: palette[i % palette.length]!, isKind: true }));
      const barH = story ? 74 : 52;
      const stripe = mixStripe(parts, { x: area.x, y: area.y + (story ? 18 : 6), width: area.width }, input.kit, input.progress, {
        headerLeft: 'COMMIT KINDS', headerRight: '100% MIX', barH, addOther: true, legend: true, markKind: true,
      });
      // On story, add a clean typed pressing-sheet breakdown below the stripe if room permits.
      const rows = d.rows.slice(0, 5);
      const listTop = stripe.bottom + 36;
      const room = area.y + area.height - listTop;
      const rowH = Math.min(60, Math.floor(room / Math.max(1, rows.length)));
      if (!story || rowH < 44) return stripe.nodes;
      const listNodes = rows.flatMap((r, i) => {
        const y = listTop + i * rowH;
        const pct = roundShare(r.pct).replace('under ', '<');
        const mid = (t: string, role: 'courier' | 'wide', sz: number) => y + (rowH - 4 - inkHeight(t, role, sz)) / 2;
        return [
          drawing({ x: area.x, y: y + (rowH - 22) / 2, width: 22, height: 22 }, `<rect width="22" height="22" fill="${palette[i % palette.length]}" stroke="${inks.ink}" stroke-width="1.5"/>`),
          ...set(r.prefix.toUpperCase(), 'courier', 30, area.x + 36, mid(r.prefix.toUpperCase(), 'courier', 30), inks.ink).nodes,
          ...set(pct, 'wide', 30, area.x + area.width, mid(pct, 'wide', 30), i === 0 ? inks.stampInk : inks.ink, 'right').nodes,
          box(area.x, y + rowH - 3, area.width, 2, { backgroundColor: inks.rule }),
        ];
      });
      return [...stripe.nodes, ...listNodes];
    },
  });
}

/** 8. Top Folders: archival crate divider tabs, most-touched folder on top. */
function sleeveTabs(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'areas');
  const { inks } = input.kit;
  return panel(card, input, {
    title: 'Crate dividers',
    big: null,
    said: 'The folder you touched most sits right at the front.',
    note: card.footer,
    art: (area) => {
      const list = d.rows.slice(0, Math.max(1, Math.min(7, Math.floor(area.height / 76))));
      const gap = 14;
      const unit = Math.min(132, (area.height - gap * (list.length - 1)) / (list.length + 0.5));
      let y = area.y + (area.height - (unit * (list.length + 0.5) + gap * (list.length - 1))) / 2;
      return list.flatMap((r, i) => {
        const h = Math.round(unit * (i === 0 ? 1.5 : 1));
        const indent = Math.min(i * 18, 90);
        const x = area.x + indent;
        const w = area.width - indent;
        const tabW = Math.min(110, w * 0.2);
        const cardSvg = drawing(
          { x, y, width: w, height: h },
          `<path d="M0 12H${r1(tabW)}L${r1(tabW + 14)} 0H${r1(w)}V${r1(h)}H0Z" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="2.5"/><rect x="0" y="12" width="12" height="${r1(h - 12)}" fill="${i === 0 ? inks.stamp : inks.ink}"/>`,
        );
        const size = Math.max(MIN_TEXT, Math.min(Math.floor(h * 0.44), fitType(r.name, i === 0 ? 'wide' : 'courier', w - 54, i === 0 ? 54 : 34)));
        const role = i === 0 ? 'wide' : 'courier';
        const name = cutType(r.name, role, size, w - 54);
        const out = [
          withLoop(withAnim(cardSvg, 'fade'), 'glow', -i / list.length),
          ...set(name, role, size, x + 28, y + 6 + (h - 6 - inkHeight(name, role, size)) / 2, i === 0 ? inks.stampInk : inks.ink).nodes,
        ];
        y += h + gap;
        return out;
      });
    },
  });
}

/** 9. Projects: plain record sleeves with vinyl discs peeking out, packed in a crate. */
function recordCrates(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'projects');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const shown = d.rows.slice(0, story ? 5 : 3);
  const line = story ? 62 : 48;
  const each = eachOf(d.total, 80);
  return panel(card, input, {
    title: 'Record crates',
    big: story ? { value: n(d.total), count: true, max: 160 } : null,
    ...(story ? { label: d.total === 1 ? 'record' : 'records' } : {}),
    said: story ? 'Where your year went.' : `${n(d.total)} ${d.total === 1 ? 'record' : 'records'}. Where your year went.`,
    note: card.footer,
    key: each === 1 ? 'a sleeve a project' : `a sleeve for every ${each} projects`,
    list: { height: shown.length * line, draw: (area) => sheetList(shown, area, input.kit, line) },
    art: (area) => {
      const count = Math.ceil(d.total / each);
      const spot = pack(count, area, 1.15, 220);
      const w = spot.size * 0.8;
      const h = w * 0.82;
      const discR = w * 0.36;
      return comeOn(
        area,
        Array.from({ length: count }, (_, i) => {
          const { x, y } = spot.at(i);
          const left = x - w / 2;
          const sleeveTop = y - h * 0.32;
          const accent = i < shown.length ? inks.stamp : inks.ink;
          const stroke = Math.max(1.5, w * 0.035);
          const sleeve = `<g ${mark('project')}>` +
            `<circle cx="${r1(x)}" cy="${r1(sleeveTop + discR * 0.2)}" r="${r1(discR)}" fill="${inks.vinyl}" stroke="${inks.ink}" stroke-width="${r1(stroke * 0.8)}"/>` +
            `<circle cx="${r1(x)}" cy="${r1(sleeveTop + discR * 0.2)}" r="${r1(discR * 0.34)}" fill="${accent}"/>` +
            `<rect x="${r1(left)}" y="${r1(sleeveTop)}" width="${r1(w)}" height="${r1(h)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="${r1(stroke)}"/>` +
            `<rect x="${r1(left + w * 0.14)}" y="${r1(sleeveTop + h * 0.22)}" width="${r1(w * 0.72)}" height="${r1(Math.max(2, h * 0.1))}" fill="${accent}"/>` +
            `</g>`;
          return partOf(i === count - 1 ? d.total / each - i : 1, { x: left - stroke, y: sleeveTop - discR, width: w + stroke * 2, height: h + discR + stroke }, sleeve);
        }),
        { mix: true, layers: 4 },
      );
    },
  });
}

/** 10. Lines Written vs Cut: twin master-tape strips on one shared scale. */
function tapeEdit(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'lines');
  const { inks } = input.kit;
  const f = facts.lines(d);
  return panel(card, input, {
    title: 'Master tape edit',
    big: { value: n(d.written), count: true },
    label: f.label,
    said: f.said,
    note: card.footer,
    key: 'both strips are on one scale',
    art: (area) => {
      const peak = Math.max(1, d.written, d.deleted);
      const gap = 44;
      const w = (area.width - gap) / 2;
      const base = area.height - 48;
      const pair = [['written', d.written, inks.stamp], ['cut', d.deleted, 'url(#cut)']] as const;
      return [
        ...comeOn(
          area,
          pair.map(([, v, fill], i) => {
            const h = scaled(v, peak, base, input.progress);
            return h ? `<rect ${mark('line', h)} x="${r1(i * (w + gap))}" y="${r1(base - h)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}" stroke="${inks.ink}" stroke-width="2.5"/>` : '';
          }),
          { defs: hatch('cut', inks.ink, 18, 9) },
        ),
        box(area.x, area.y + base, area.width, 4, { backgroundColor: inks.ink }),
        ...pair.flatMap(([word, v], i) => label(`${n(v)} ${word}`, w, input.format === 'story' ? 32 : 26, area.x + i * (w + gap), area.y + area.height - 16, inks.ink)),
      ];
    },
  });
}

/** 11. First & Last Commit: two typed tape-box index cards (run-in and run-out). */
function runInRunOut(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'opening-closing');
  const { inks } = input.kit;
  const story = input.format === 'story';
  return panel(card, input, {
    title: 'First & last cut',
    big: null,
    said: 'Your first and last commits of the year.',
    note: card.footer,
    art: (area) => {
      const gap = story ? 30 : 16;
      const h = (area.height - gap) / 2;
      const rows = story ? 2 : 1;
      return ([['FIRST CUT', d.opening, inks.stamp], ['LAST CUT', d.closing, inks.ink]] as const).flatMap(([word, m, stripe], i) => {
        const y = area.y + i * (h + gap);
        const date = m.date.toUpperCase();
        const under = m.subject ? rows * 32 + 18 : 0;
        const size = Math.max(MIN_TEXT, Math.min(fitType(date, 'mega', area.width - 72, story ? 150 : 92), Math.floor((h - 92 - under) / 0.85)));
        const cardSvg = drawing(
          { x: area.x, y, width: area.width, height: h },
          `<rect x="1.5" y="1.5" width="${r1(area.width - 3)}" height="${r1(h - 3)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="3"/><rect x="3" y="3" width="${r1(area.width - 6)}" height="12" fill="${stripe}"/>`,
        );
        return [
          withLoop(withAnim(cardSvg, 'fade'), 'glow', -i / 2),
          ...set(`${word} · ${m.time}`, 'courier', MIN_TEXT, area.x + 28, y + 26, i === 0 ? inks.stampInk : inks.ink).nodes,
          ...set(date, 'mega', size, area.x + 28, y + h - under - 28 - inkHeight(date, 'mega', size), inks.ink).nodes,
          ...(m.subject ? paragraph(m.subject, 'courier', MIN_TEXT, area.x + 28, y + h - under - 4, area.width - 56, rows, { color: inks.ink, leading: 1.25 }).nodes : []),
        ];
      });
    },
  });
}

/** 12. Reverts: twin tape spools rewinding back to the last good master. */
function recuts(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'remixes');
  const { inks } = input.kit;
  const story = input.format === 'story';
  return panel(card, input, {
    title: 'Re-cuts',
    big: { value: n(d.count), count: true },
    label: d.count === 1 ? 'change undone' : 'changes undone',
    said: 'Back to the last good master.',
    note: `reverts: ${card.footer}`,
    stamp: { top: 'RE-CUT', sub: 'UNDO CUT', turn: -3.5 },
    art: (area) => {
      const reelD = Math.min(area.height * 0.82, area.width * 0.42, story ? 360 : 210);
      const cy = area.y + area.height / 2;
      const leftX = area.x + area.width * 0.27;
      const rightX = area.x + area.width * 0.73;
      const tapeLine = drawing(
        area,
        `<path d="M${r1(leftX - area.x)} ${r1(cy - area.y - reelD * 0.44)}H${r1(rightX - area.x)}M${r1(leftX - area.x)} ${r1(cy - area.y + reelD * 0.44)}H${r1(rightX - area.x)}" stroke="${inks.ink}" stroke-width="5" stroke-dasharray="14 8"/>` +
          `<path d="M${r1(area.width / 2 - 28)} ${r1(cy - area.y)}L${r1(area.width / 2 + 8)} ${r1(cy - area.y - 24)}V${r1(cy - area.y + 24)}Z" fill="${inks.stamp}"/>` +
          `<path d="M${r1(area.width / 2 + 6)} ${r1(cy - area.y)}L${r1(area.width / 2 + 42)} ${r1(cy - area.y - 24)}V${r1(cy - area.y + 24)}Z" fill="${inks.stamp}"/>`,
      );
      const spool = (cx: number, accent: string) => {
        const holes = [0, 120, 240].map((a) => `<path d="M100 100L${r1(100 + 68 * Math.cos(((a - 24) * Math.PI) / 180))} ${r1(100 + 68 * Math.sin(((a - 24) * Math.PI) / 180))}A68 68 0 0 1 ${r1(100 + 68 * Math.cos(((a + 24) * Math.PI) / 180))} ${r1(100 + 68 * Math.sin(((a + 24) * Math.PI) / 180))}Z" fill="${inks.sleeve}"/>`).join('');
        return withLoop(
          drawing(
            { x: cx - reelD / 2, y: cy - reelD / 2, width: reelD, height: reelD },
            `<g transform="scale(${r1(reelD / 200)})"><circle cx="100" cy="100" r="96" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="6"/>${holes}<circle cx="100" cy="100" r="24" fill="${accent}" stroke="${inks.ink}" stroke-width="5"/><circle cx="100" cy="100" r="8" fill="${inks.sleeve}"/></g>`,
          ),
          'rewind',
        );
      };
      return [tapeLine, spool(leftX, inks.stamp), spool(rightX, inks.ink)];
    },
  });
}

/** 13. Pull Requests Closed Without Merging: rejected blank labels slashed in red. */
function testRejects(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'b-sides');
  const { inks } = input.kit;
  const f = facts.closed(d);
  const each = eachOf(d.count, 120);
  return panel(card, input, {
    title: 'Test rejects',
    big: { value: n(d.count), count: true },
    label: f.label,
    said: 'Pressed, checked, and left in the crate.',
    note: f.note,
    key: each === 1 ? 'a label a pull request' : `a label for every ${each} pull requests`,
    art: (area) => {
      const count = Math.ceil(d.count / each);
      const spot = pack(count, area, 1, 180);
      const r = spot.size * 0.42;
      const line = Math.max(2, r * 0.09);
      return comeOn(
        area,
        Array.from({ length: count }, (_, i) => {
          const { x, y } = spot.at(i);
          const slash = i % 4 === 0 ? inks.stamp : inks.ink;
          return partOf(
            i === count - 1 ? d.count / each - i : 1,
            { x: x - r, y: y - r, width: r * 2, height: r * 2 },
            `<g ${mark('closed')}><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r - line / 2)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="${r1(line)}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.16)}" fill="${inks.sleeve}" stroke="${inks.ink}" stroke-width="${r1(line * 0.7)}"/><line x1="${r1(x - r * 0.68)}" y1="${r1(y + r * 0.68)}" x2="${r1(x + r * 0.68)}" y2="${r1(y - r * 0.68)}" stroke="${slash}" stroke-width="${r1(line * 1.15)}"/></g>`,
          );
        }),
        { mix: true, layers: 4 },
      );
    },
  });
}

/** 14. Tickets Shipped: pressing-plant packing slip with barcode and SHIPPED stamp. */
function packingSlip(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'tickets');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const f = facts.tickets(d);
  const list = story ? d.projects.slice(0, 4) : [];
  return panel(card, input, {
    title: 'Packing slips',
    big: { value: n(d.completed), count: true, max: story ? 220 : 140 },
    label: f.label,
    said: f.said,
    note: card.footer,
    ...(list.length ? { list: { height: list.length * LINE, draw: (area) => sheetList(list.map((p) => ({ name: p.name, share: n(p.tickets) })), area, input.kit) } } : {}),
    art: (area) => {
      const h = Math.min(story ? 360 : 250, area.height);
      const y = area.y + (area.height - h) / 2;
      const slipSvg = drawing(
        { x: area.x, y, width: area.width, height: h },
        `<rect x="1.5" y="1.5" width="${r1(area.width - 3)}" height="${r1(h - 3)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="3"/><line x1="24" y1="${r1(h * 0.34)}" x2="${r1(area.width - 24)}" y2="${r1(h * 0.34)}" stroke="${inks.rule}" stroke-width="2" stroke-dasharray="8 6"/>`,
      );
      const stamp = rubberStamp('SHIPPED', `${card.place!.year} RUN`, area.x + area.width - 260, y + 14, input.kit, { turn: -3.5, topSize: 36, maxW: 236, progress: input.progress });
      const itemsText = `${n(d.completed)} ${d.completed === 1 ? 'ITEM' : 'ITEMS'} CLEARED`;
      const itemsSize = Math.max(MIN_TEXT, fitType(itemsText, 'wide', area.width - 310, story ? 36 : 26));
      return [
        withAnim(slipSvg, 'fade'),
        ...set(`PACKING SLIP · #${card.hash.toUpperCase()}`, 'courier', MIN_TEXT, area.x + 28, y + 28, inks.ink).nodes,
        ...set(cutType(itemsText, 'wide', itemsSize, area.width - 310), 'wide', itemsSize, area.x + 28, y + h * 0.42, inks.ink).nodes,
        withLoop(barcode(card.hash, area.x + 28, y + h * 0.66, area.width - 56, h * 0.22, inks.ink), 'shimmer'),
        ...stamp.nodes,
      ];
    },
  });
}

const DAYS = 28;
/** 15. Ticket Cycle Time: 28-day pressing-plant turnaround calendar, stamped proportionally for each day. */
function turnaround(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'cycle');
  const { inks } = input.kit;
  return panel(card, input, {
    title: 'Pressing turnaround',
    big: { value: card.big.toLowerCase(), max: 200 },
    label: 'from ticket to done',
    said: `${cap(card.caption)}.`,
    note: card.footer,
    key: d.days <= DAYS ? `a square a day: stamped for the days it takes, out of ${DAYS}` : `the first ${DAYS} days`,
    art: (area) => {
      const gap = 12;
      const [cols, rows] = [7, 4];
      const w = (area.width - gap * (cols - 1)) / cols;
      const h = Math.min((area.height - gap * (rows - 1)) / rows, w * 1.15);
      const top = (area.height - h * rows - gap * (rows - 1)) / 2;
      const at = (i: number) => [(i % cols) * (w + gap), top + Math.floor(i / cols) * (h + gap)] as const;
      const used = Array.from({ length: DAYS }, (_, i) => Math.max(0, Math.min(1, d.days - i)));
      return [
        drawing(area, used.map((_, i) => `<rect x="${r1(at(i)[0] + 1)}" y="${r1(at(i)[1] + 1)}" width="${r1(w - 2)}" height="${r1(h - 2)}" fill="${inks.paper}" stroke="${inks.rule}" stroke-width="2.5"/>`).join('')),
        ...comeOn(
          area,
          used.map((s, i) => (s > 0 ? `<rect ${mark('workday', s)} x="${r1(at(i)[0])}" y="${r1(at(i)[1])}" width="${r1(w * s)}" height="${r1(h)}" fill="${inks.stamp}"/>` : '')).filter(Boolean),
          { layers: 4 },
        ),
      ];
    },
  });
}

/** 16. Bugs vs Features: two acetates sized by area (bugs scratched, features clean grooves). */
function fixesVsCuts(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'bug-feature');
  const { inks } = input.kit;
  return panel(card, input, {
    title: 'Fixes vs new cuts',
    big: { value: `${n(d.bugs)}:${n(d.features)}`, max: 210 },
    label: 'bugs fixed : features shipped',
    said: d.bugs === 0 ? 'No bugs. All fresh cuts.' : d.features === 0 ? 'All bugs. Fresh cuts can wait.' : `${cap(d.bugShare!)} bugs. The rest was new cuts.`,
    note: card.footer,
    key: 'each disc is as big as its count',
    art: (area) => {
      const peak = Math.max(d.bugs, d.features);
      const [a, b] = [d.bugs, d.features].map((v) => Math.sqrt(v / peak)) as [number, number];
      const gap = a && b ? 36 : 0;
      const scale = Math.min((area.height - 46) / 2, (area.width - gap) / 2 / (a + b));
      const base = (area.height - 46) / 2 + scale * Math.max(a, b);
      let x = (area.width - (a + b) * scale * 2 - gap) / 2;
      const out: string[] = [];
      const words: Node[] = [];
      for (const [word, k] of [['BUGS', a], ['FEATURES', b]] as const) {
        if (!k) continue;
        const r = k * scale;
        const [cx, cy] = [x + r, base - r];
        const rings = [0.76, 0.56, 0.36].map((q) => `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * q)}" fill="none" stroke="${inks.sleeve}" stroke-width="${r1(Math.max(1, r * 0.025))}" stroke-opacity="0.45"/>`).join('');
        out.push(
          word === 'BUGS'
            ? `<g ${mark('bugs', r)}><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${inks.ink}"/>${r > 18 ? rings + `<path d="M${r1(cx - r * 0.52)} ${r1(cy - r * 0.52)}L${r1(cx + r * 0.52)} ${r1(cy + r * 0.52)}M${r1(cx + r * 0.52)} ${r1(cy - r * 0.52)}L${r1(cx - r * 0.52)} ${r1(cy + r * 0.52)}" stroke="${inks.stamp}" stroke-width="${r1(Math.max(2, r * 0.08))}"/>` : ''}<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.14)}" fill="${inks.sleeve}"/></g>`
            : `<g ${mark('features', r)}><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${inks.stamp}"/>${r > 18 ? rings : ''}<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.14)}" fill="${inks.sleeve}"/></g>`,
        );
        const half = textWidth(word, 'courier', 26) / 2;
        words.push(...set(word, 'courier', 26, area.x + Math.min(area.width - half, Math.max(half, cx)), area.y + base + 18, inks.ink, 'center').nodes);
        x += r * 2 + gap;
      }
      return [...comeOn(area, out), ...words];
    },
  });
}

/** 17. Reviews Given: pressing-plant QC inspection stamps. */
function testListen(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'reviews');
  const { inks } = input.kit;
  const f = facts.reviews(d, 100);
  return panel(card, input, {
    title: 'Test listen',
    big: { value: n(d.given), count: true },
    label: f.label,
    said: d.given === 0 ? f.by! : [`You listened back to ${d.given === 1 ? "someone else's cut" : "other people's cuts"}.`, f.by].filter(Boolean).join(' '),
    note: card.footer,
    key: d.given === 0 ? null : f.each === 1 ? 'a check a pull request' : `a check for every ${f.each} pull requests`,
    art: (area) => {
      if (!d.given) {
        const stamp = rubberStamp('QC CHECK', 'TEST PRESSING', area.x + (area.width - 340) / 2, area.y + (area.height - 140) / 2, input.kit, { turn: -3, topSize: 44, maxW: 340, progress: input.progress });
        return [drawing(area, `<rect x="1.5" y="1.5" width="${r1(area.width - 3)}" height="${r1(area.height - 3)}" fill="${inks.paper}" stroke="${inks.rule}" stroke-width="3"/>`), ...stamp.nodes];
      }
      const count = Math.ceil(d.given / f.each);
      const spot = pack(count, area, 1, 220);
      const r = spot.size * 0.42;
      const line = Math.max(2, r * 0.12);
      return comeOn(
        area,
        Array.from({ length: count }, (_, i) => {
          const { x, y } = spot.at(i);
          const ink = (i * 7 + (i >> 3)) % 6 === 0 ? inks.stamp : inks.ink;
          return partOf(
            i === count - 1 ? d.given / f.each - i : 1,
            { x: x - r, y: y - r, width: r * 2, height: r * 2 },
            `<g ${mark('review')} fill="none" stroke="${ink}" stroke-width="${r1(line)}" stroke-linecap="round" stroke-linejoin="round"><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r - line / 2)}"/><path d="M${r1(x - r * 0.36)} ${r1(y + r * 0.04)}L${r1(x - r * 0.08)} ${r1(y + r * 0.32)}L${r1(x + r * 0.4)} ${r1(y - r * 0.28)}"/></g>`,
          );
        }),
        { mix: true, layers: 4 },
      );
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
  const ratio = 1.28;
  const layout = (c: number) => {
    const litRows = Math.ceil(litGroups / c);
    const dimRows = dimGroups ? Math.ceil(dimGroups / c) : 0;
    const totalRows = litRows + dimRows;
    return { litRows, totalRows, gw: Math.min(area.width / c, (area.height / Math.max(1, totalRows)) * ratio, 188) };
  };
  let cols = Math.max(1, Math.min(Math.max(1, litGroups + dimGroups), 4));
  for (let c = 1; c <= Math.max(litGroups, dimGroups, 1); c++) if (layout(c).gw > layout(cols).gw) cols = c;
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

/** 19. Hours with an Agent Open: 24-hour studio time-card rack, stamped for your average day. */
function studioClock(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'hours-with');
  const { inks } = input.kit;
  const f = facts.openHours(d);
  const story = input.format === 'story';
  const list = story ? f.rows.slice(0, 4) : [];
  const p = Math.min(1, input.progress);
  return panel(card, input, {
    title: 'Studio clock',
    big: { value: f.value, count: f.count, max: story ? 220 : 140 },
    label: f.label,
    said: f.said,
    note: card.footer,
    key: 'a slot an hour, stamped for your average day',
    ...(list.length ? { list: { height: list.length * 60, draw: (area) => sheetList(list, area, input.kit, 60) } } : {}),
    art: (area) => {
      const gap = 10;
      const rowGap = 20;
      const w = (area.width - gap * 11) / 12;
      const h = Math.min((area.height - rowGap) / 2, w * 1.9);
      const top = (area.height - h * 2 - rowGap) / 2;
      const at = (i: number) => [(i % 12) * (w + gap), top + Math.floor(i / 12) * (h + rowGap)] as const;
      const lit = Array.from({ length: 24 }, (_, i) => Math.max(0, Math.min(1, d.perDay * p - i)));
      return [
        drawing(area, lit.map((_, i) => `<rect x="${r1(at(i)[0] + 1)}" y="${r1(at(i)[1] + 1)}" width="${r1(w - 2)}" height="${r1(h - 2)}" rx="4" fill="${inks.paper}" stroke="${inks.rule}" stroke-width="2.5"/>`).join('')),
        ...comeOn(
          area,
          lit.flatMap((s, i) => (s > 0 ? [`<rect ${mark('open', s)} x="${r1(at(i)[0])}" y="${r1(at(i)[1])}" width="${r1(w * s)}" height="${r1(h)}" rx="${r1(Math.min(4, (w * s) / 2))}" fill="${inks.stamp}"/>`] : [])),
          { layers: 4 },
        ),
      ];
    },
  });
}

/** 20. Total Agent Hours: master tape reel boxes, each standing for a year (or N years) of nonstop work. */
function tapeTime(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'studio-time');
  const { inks } = input.kit;
  const f = facts.agentHours(d, 12);
  const p = Math.min(1, input.progress);
  return panel(card, input, {
    title: 'Tape time',
    big: { value: f.value, count: f.count },
    label: f.label,
    said: f.said,
    note: card.footer,
    key: `one full reel box = ${f.unit} of hours`,
    art: (area) => {
      const count = Math.max(1, Math.ceil(f.years / f.each - 1e-9));
      const spot = pack(count, area, 1.45, 320);
      const [w, h] = [spot.size * 0.82, spot.size * 1.24];
      const line = Math.max(2.5, w * 0.045);
      const inner = h - line * 4;
      const at = (i: number) => ({ x: spot.at(i).x - w / 2, y: spot.at(i).y - h / 2 });
      return [
        drawing(
          area,
          Array.from({ length: count }, (_, i) => {
            const { x, y } = at(i);
            return `<rect x="${r1(x + line / 2)}" y="${r1(y + line / 2)}" width="${r1(w - line)}" height="${r1(h - line)}" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="${r1(line)}"/>` +
              `<circle cx="${r1(x + w * 0.34)}" cy="${r1(y + h * 0.24)}" r="${r1(w * 0.1)}" fill="none" stroke="${inks.rule}" stroke-width="${r1(Math.max(1.5, line * 0.7))}"/>` +
              `<circle cx="${r1(x + w * 0.66)}" cy="${r1(y + h * 0.24)}" r="${r1(w * 0.1)}" fill="none" stroke="${inks.rule}" stroke-width="${r1(Math.max(1.5, line * 0.7))}"/>`;
          }).join(''),
        ),
        ...comeOn(
          area,
          Array.from({ length: count }, (_, i) => {
            const q = scaled(Math.max(0, Math.min(1, (f.years / f.each) * p - i)), 1, inner);
            return q ? `<rect ${mark('year', q)} x="${r1(at(i).x + line * 2)}" y="${r1(at(i).y + h - line * 2 - q)}" width="${r1(w - line * 4)}" height="${r1(q)}" fill="${inks.stamp}"/>` : '';
          }),
        ),
      ];
    },
  });
}

/** 21. Who Started the Work: a real share mix stripe with crossfader and hour legend. */
function whoPressedStart(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'factory');
  const { inks } = input.kit;
  const f = facts.factory(d);
  const story = input.format === 'story';
  const look: Record<string, string> = { you: inks.ink, 'your agents': inks.stamp, automatic: 'url(#auto)', unknown: 'url(#unk)' };
  return panel(card, input, {
    title: 'Who pressed start?',
    big: { value: f.value },
    label: f.label,
    said: f.said,
    note: f.note,
    key: 'the wider the band, the more hours',
    art: (area) => {
      const defs = hatch('auto', inks.pen, 18, 8) + hatch('unk', inks.muted, 18, 5, -45);
      const row = story ? 58 : 42;
      const cols = story ? 1 : 2;
      const below = Math.ceil(f.parts.length / cols) * row + 24;
      const barH = Math.max(48, Math.min(story ? 160 : 88, area.height - below - 28));
      const barY = area.y + Math.max(12, (area.height - below - barH) / 2);
      const innerW = area.width - 6;
      const innerH = barH - 6;
      let sx = 0;
      const bands = f.parts.map((p) => {
        const w = innerW * p.share;
        const out = `<rect ${mark('who', w)} x="${sx.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${r1(innerH)}" fill="${look[p.name]}"/>`;
        sx += w;
        return out;
      });
      const knobW = 30;
      const knobH = barH + 24;
      const knob = drawing(
        { x: area.x + area.width / 2 - knobW / 2, y: barY - 12, width: knobW, height: knobH },
        `<rect x="2" y="2" width="${knobW - 4}" height="${knobH - 4}" rx="4" fill="${inks.sleeve}" stroke="${inks.ink}" stroke-width="4"/><rect x="${knobW / 2 - 2}" y="12" width="4" height="${knobH - 24}" rx="1" fill="${inks.stamp}"/>`,
      );
      return [
        drawing({ x: area.x, y: barY, width: area.width, height: barH }, `<rect width="${area.width}" height="${barH}" fill="${inks.paper}"/>`),
        ...comeOn({ x: area.x + 3, y: barY + 3, width: innerW, height: innerH }, bands, { layers: 4, defs }),
        drawing({ x: area.x, y: barY, width: area.width, height: barH }, `<rect x="1.5" y="1.5" width="${area.width - 3}" height="${barH - 3}" fill="none" stroke="${inks.ink}" stroke-width="3"/>`),
        withLoop(knob, 'xfade'),
        ...f.parts.flatMap((p, i) => {
          const kx = area.x + (i % cols) * (area.width / cols);
          const mid = barY + barH + 28 + (Math.floor(i / cols) + 0.5) * row;
          return [
            drawing({ x: kx, y: mid - 14, width: 28, height: 28 }, `<defs>${defs}</defs><rect width="28" height="28" fill="${inks.paper}" stroke="${inks.ink}" stroke-width="2"/><rect x="2" y="2" width="24" height="24" fill="${look[p.name]}"/>`),
            ...label(p.label, area.width / cols - 48, story ? 34 : 26, kx + 40, mid, inks.ink),
          ];
        }),
      ];
    },
  });
}

/** 22. Models New to Your Record: colored test-pressing center labels, one per debut model. */
function newPressings(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'discography');
  const { inks } = input.kit;
  const f = facts.models(d);
  const story = input.format === 'story';
  const recent = story ? d.models.slice(-4).reverse() : [];
  const palette = mixColors(inks);
  const colorOf = (maker: string) => palette[Math.max(0, d.makers.findIndex((m) => m.name === maker)) % palette.length]!;
  const discLabel = (x: number, y: number, r: number, maker: string, tag: string) =>
    `<g ${tag}><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${colorOf(maker)}" stroke="${inks.ink}" stroke-width="${r1(Math.max(1.5, r * 0.08))}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.62)}" fill="none" stroke="${inks.sleeve}" stroke-width="${r1(Math.max(1, r * 0.04))}" stroke-opacity="0.55"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.2)}" fill="${inks.sleeve}" stroke="${inks.ink}" stroke-width="${r1(Math.max(1, r * 0.06))}"/></g>`;
  return panel(card, input, {
    title: 'New pressings',
    big: { value: n(d.models.length), count: true, max: story ? 170 : 120 },
    label: f.label,
    said: f.said,
    note: card.footer,
    ...(recent.length ? { list: { height: recent.length * 58, draw: (area) => sheetList(recent.map((m) => ({ name: m.name, share: m.date })), area, input.kit, 58) } } : {}),
    art: (area) => {
      let [x, line] = [0, 0];
      const spots = d.makers.map((m) => {
        const word = `${m.name} ${m.count}`;
        const w = 34 + textWidth(word, 'courier', MIN_TEXT) + 24;
        if (x + w - 24 > area.width && x > 0) [x, line] = [0, line + 1];
        const at = { x, line, word, maker: m.name };
        x += w;
        return at;
      });
      const keyH = (line + 1) * 38;
      const room: Area = { ...area, height: Math.max(50, area.height - keyH - 12) };
      const spot = pack(f.ordered.length, room, 1, 200);
      const r = spot.size * 0.42;
      return [
        ...comeOn(room, f.ordered.map((m, i) => discLabel(spot.at(i).x, spot.at(i).y, r, m.maker, mark('model'))), { mix: true, layers: 4 }),
        ...spots.flatMap((q) => {
          const y = area.y + area.height - keyH + q.line * 38 + 10;
          return [
            drawing({ x: area.x + q.x, y: y - 2, width: 26, height: 26 }, discLabel(13, 13, 11, q.maker, '')),
            ...set(q.word, 'courier', MIN_TEXT, area.x + q.x + 34, y, inks.ink).nodes,
          ];
        }),
      ];
    },
  });
}

/** 23. Prompts Sent: ruled studio cue sheet with blinking cursor block. */
function cueSheet(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'prompts');
  const { inks } = input.kit;
  const f = facts.prompts(d);
  return panel(card, input, {
    title: 'Cue sheet',
    big: { value: n(d.total), count: true },
    label: f.label,
    said: f.said,
    note: card.footer,
    art: (area) => {
      const pad = notepad(area, input.kit, `PROMPT CUE SHEET · ${n(d.total)} SENT`);
      const h = Math.min(pad.inner.height * 0.68, 280);
      const y = (pad.inner.height - h) / 2;
      const x = Math.max(16, (pad.inner.width - h * 1.45) / 2);
      const stroke = Math.max(12, h * 0.14);
      const chevron = `<path d="M${r1(x)} ${r1(y + h * 0.12)}L${r1(x + h * 0.46)} ${r1(y + h / 2)}L${r1(x)} ${r1(y + h * 0.88)}" fill="none" stroke="${inks.stamp}" stroke-width="${r1(stroke)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      const cursor = `<rect x="${r1(x + h * 0.72)}" y="${r1(y + h * 0.76)}" width="${r1(Math.min(h * 0.65, pad.inner.width - x - h * 0.72))}" height="${r1(stroke)}" fill="${inks.ink}"/>`;
      return [...pad.nodes, ...comeOn(pad.inner, [chevron]), ...comeOn(pad.inner, [cursor], { loop: 'blink' })];
    },
  });
}

/** 24. Band Roles: studio session sheet, % of sessions by first prompt per agent. */
function sessionSheet(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'band-roles');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const shown = d.players.slice(0, story ? 4 : 2);
  return panel(card, input, {
    title: 'Session sheet',
    big: null,
    ...facts.players(card, d, 'crew'),
    key: '% of sessions, by their first prompt',
    art: (area) => {
      const slot = Math.min(430, area.height / shown.length);
      const top = area.y + (area.height - slot * shown.length) / 2;
      return shown.flatMap((p, i) => {
        const y = top + i * slot;
        const size = Math.max(28, Math.min(Math.floor(slot * 0.15), fitType(p.agent.toUpperCase(), 'wide', area.width, 46)));
        const name = set(cutType(p.agent.toUpperCase(), 'wide', size, area.width), 'wide', size, area.x, y + 14, inks.ink);
        const about = set(cutType(p.about, 'courier', MIN_TEXT, area.width), 'courier', MIN_TEXT, area.x, name.bottom + 10, inks.ink);
        const cell = area.width / p.shares.length;
        const labels = y + slot - 32;
        const base = labels - 12;
        const room = Math.max(24, base - about.bottom - 42);
        return [
          box(area.x, y, area.width, 3, { backgroundColor: inks.ink }),
          ...name.nodes,
          ...about.nodes,
          ...p.shares.flatMap((s, k) => {
            const main = s.role === p.role;
            const x = area.x + cell * k;
            const h = scaled(s.pct, 100, room, input.progress);
            return [
              ...(h ? [withLoop(withAnim(drawing({ x, y: base - room, width: cell - 14, height: room }, `<rect ${mark('role', h)} x="0" y="${r1(room - h)}" width="${r1(cell - 14)}" height="${r1(h)}" fill="${main ? inks.stamp : inks.ink}"/>`), 'fade'), 'shimmer', -k / p.shares.length)] : []),
              ...set(facts.rolePct(s, p.role), 'courier', MIN_TEXT, x, base - scaled(s.pct, 100, room) - 28, inks.ink).nodes,
              ...set(s.role.toUpperCase(), 'courier', MIN_TEXT, x, labels, main ? inks.stampInk : inks.ink).nodes,
            ];
          }),
        ];
      });
    },
  });
}

/** 25. API Spend: pressing-plant studio invoice table. */
function pressingInvoice(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'spend');
  const { inks } = input.kit;
  const story = input.format === 'story';
  return panel(card, input, {
    title: 'Pressing invoice',
    big: { value: d.total, count: true, max: story ? 220 : 140 },
    ...facts.bill(d),
    note: card.footer,
    art: (area) => {
      const rows = story || !d.rows.length ? [...d.rows, { label: 'total', value: d.total }] : d.rows;
      const gap = 14;
      const rowH = Math.min(160, (area.height - gap * (rows.length - 1)) / rows.length);
      const top = area.y + (area.height - rowH * rows.length - gap * (rows.length - 1)) / 2;
      return rows.flatMap((r, i) => {
        const y = top + i * (rowH + gap);
        const last = r.label === 'total';
        const valSize = Math.max(MIN_TEXT, Math.min(Math.floor(rowH * 0.42), fitType(r.value, 'wide', area.width * 0.46, 52)));
        const rowSvg = drawing(
          { x: area.x, y, width: area.width, height: rowH },
          `<rect x="1.5" y="1.5" width="${r1(area.width - 3)}" height="${r1(rowH - 3)}" fill="${inks.paper}" stroke="${last ? inks.stamp : inks.ink}" stroke-width="${last ? 4 : 2.5}"/>`,
        );
        return [
          withAnim(rowSvg, 'fade'),
          ...label(r.label.toUpperCase(), area.width * 0.44, Math.min(36, Math.floor(rowH * 0.36)), area.x + 26, y + rowH / 2, last ? inks.stampInk : inks.ink),
          moving(set(r.value, 'wide', valSize, area.x + area.width - 26, y + (rowH - inkHeight(r.value, 'wide', valSize)) / 2, last ? inks.stampInk : inks.ink, 'right'), 'step', -i / rows.length),
        ];
      });
    },
  });
}

/** 26. Magnum Opus: master reel week-by-week activity bars for your biggest project. */
function masterReel(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'magnum-opus');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const f = facts.opus(d);
  return panel(card, input, {
    title: 'Master reel',
    big: { value: n(d.commits), count: true },
    label: f.label,
    said: f.said,
    note: d.note,
    key: f.key,
    art: (area) => {
      const named = d.title ? paragraph(d.title, 'courier', story ? 36 : 26, area.x, area.y, area.width, story ? 2 : 1, { color: inks.pen, leading: 1.2 }) : null;
      const y = named ? named.bottom + (story ? 24 : 12) : area.y;
      const plot: Area = { ...area, y, height: Math.max(40, area.y + area.height - 38 - y) };
      const slot = area.width / Math.max(6, d.weekly.length);
      const left = (area.width - slot * d.weekly.length) / 2;
      const bg = drawing(
        plot,
        `<rect x="1" y="1" width="${r1(plot.width - 2)}" height="${r1(plot.height - 2)}" fill="${inks.paper}" stroke="${inks.rule}" stroke-width="2"/>`,
      );
      return [
        bg,
        ...comeOn(
          plot,
          d.weekly.map((v, i) => {
            const h = scaled(v, f.peak, plot.height, input.progress);
            const x = left + slot * i;
            return h ? `<g ${mark('week', h)}><rect x="${r1(x)}" y="${r1(plot.height - h)}" width="${r1(Math.max(2, slot - 1.5))}" height="${r1(h)}" fill="${v === f.peak ? inks.stamp : inks.ink}"/></g>` : '';
          }),
          { layers: 4 },
        ),
        box(area.x, plot.y + plot.height, area.width, 3, { backgroundColor: inks.ink }),
        ...(named?.nodes ?? []),
        ...set(d.first.toUpperCase(), 'courier', MIN_TEXT, area.x, area.y + area.height - 24, inks.ink).nodes,
        ...set(f.last.toUpperCase(), 'courier', MIN_TEXT, area.x + area.width, area.y + area.height - 24, inks.ink, 'right').nodes,
      ];
    },
  });
}

/** 29. Back Cover: plain sleeve tracklist sheet with stamped track numbers. */
function tracklist(card: Card, input: MixedInput): Scene {
  const d = dataOf(card, 'back-cover');
  const { inks } = input.kit;
  return panel(card, input, {
    title: 'Tracklist',
    big: null,
    said: `That's the pressing, ${card.place!.year}. Now cut your own.`,
    note: 'all commits reserved',
    stamp: { top: 'END OF SIDE', sub: `${d.tracks.length} TRACKS`, turn: -3.5 },
    art: (area) => {
      const slot = Math.min(130, area.height / Math.max(1, d.tracks.length));
      const top = area.y + (area.height - slot * d.tracks.length) / 2;
      return d.tracks.flatMap((t, i) => {
        const mid = top + slot * (i + 0.5);
        const no = String(i + 1).padStart(2, '0');
        return [
          box(area.x, top + slot * i, area.width, 2, { backgroundColor: inks.rule }),
          moving(set(no, 'wide', 30, area.x, mid - inkHeight(no, 'wide', 30) / 2, inks.stampInk), 'step', -i / d.tracks.length),
          ...label(t, area.width - 104, Math.min(40, Math.floor(slot * 0.44)), area.x + 88, mid, inks.ink),
        ].map((x) => withAnim(x, 'fade'));
      });
    },
  });
}

export const MIXED_CARDS: MixedScenes = {
  hero: theSingle,
  credits: linerCredits,
  'biggest-day': biggestDay,
  'golden-hour': whenYouPeak,
  'night-owl': afterHours,
  streak: punchCard,
  genre: commitMix,
  areas: sleeveTabs,
  projects: recordCrates,
  lines: tapeEdit,
  'opening-closing': runInRunOut,
  remixes: recuts,
  'b-sides': testRejects,
  tickets: packingSlip,
  cycle: turnaround,
  'bug-feature': fixesVsCuts,
  reviews: testListen,
  orchestra: mostAgents,
  'hours-with': studioClock,
  'studio-time': tapeTime,
  factory: whoPressedStart,
  discography: newPressings,
  prompts: cueSheet,
  'band-roles': sessionSheet,
  spend: pressingInvoice,
  'magnum-opus': masterReel,
  'back-cover': tracklist,
};
