import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import * as facts from '../facts.js';
import { dataOf, n } from '../frame.js';
import { moving } from '../loops.js';
import { comeOn, eachOf, mark, pack, partOf, r1, scaled } from '../marks.js';
import { barcode, box, drawing, MIN_TEXT, paragraph, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, textWidth } from '../type.js';
import { cap, singleCaption } from '../words.js';
import { meters, moire } from './cover.js';
import { crosses, grid, label, LINE, MONTH_NAMES, panel, readout, ruled, set, type Area, type MetalInput, type MetalScenes, type Scene, type Tone } from './frame.js';

/** Every card but the musician and the battle jacket. One mark a card, sized by its numbers. */
const part = (p: number) => Math.min(1, p);
const hourMarks = (area: Area, y: number, ink: string): Node[] => ([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, t]) => set(t, 'mono', MIN_TEXT, area.x + (area.width / 24) * h, y, ink).nodes);

/** 1. The single: a spire a month. */
function signal(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'hero');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.monthly);
  const any = d.monthly.length === 12 && peak > 0;
  return panel(card, input, {
    ground: 'bone', title: 'The Onslaught', big: { value: n(d.commits), count: true }, label: d.commits === 1 ? 'commit' : 'commits', said: singleCaption(d), note: card.footer, key: any ? 'a spire a month: the taller, the busier' : null,
    art: (area, tone) => {
      if (!any) return comeOn(area, moire(area.width / 2, area.height / 2, Math.min(area.width / 2 - 60, area.height / 2), tone.ink, tone.hot));
      const room = { ...area, height: area.height - 42 };
      return [...comeOn(room, meters(d.monthly, room, peak, input.progress, tone.ink, tone.hot, inks.red, 'month'), { layers: 4 }), ...d.monthly.flatMap((_, i) => set(MONTH_NAMES[i]![0]!, 'mono', MIN_TEXT, area.x + (area.width / 12) * (i + 0.5), area.y + area.height - 24, tone.ink, 'center').nodes)];
    },
  });
}

/** 2. The credits: blades, as long as each name's share. */
function patchBay(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'credits');
  return panel(card, input, {
    ground: 'black', title: 'The Lineup', big: null, ...facts.credits(card, d), key: 'a blade right across would be every commit',
    art: (area, tone) => {
      const list = d.shares.slice(0, 7);
      const slot = Math.min(230, area.height / Math.max(1, list.length));
      const top = area.y + (area.height - slot * list.length) / 2;
      const size = Math.min(input.format === 'story' ? 52 : 34, slot * 0.36);
      return list.flatMap((r, i) => {
        const y = top + i * slot;
        const share = set(r.label, 'mega', size * 0.72, area.x + area.width, y, tone.loud, 'right');
        const w = scaled(r.share, 1, area.width, input.progress);
        const h = Math.max(12, slot * 0.24);
        const plug = Math.min(h / 2, w / 2);
        return [
          ...label(r.name, area.width - share.width - 30, size, area.x, y + size * 0.36, tone.ink), ...share.nodes, box(area.x, y + slot * 0.56 + h / 2 - 1, area.width, 3, { backgroundColor: tone.dim }),
          withLoop(withAnim(drawing({ x: area.x, y: y + slot * 0.56, width: area.width, height: h }, `<path ${mark('share', w)} d="M0 ${r1(h * 0.3)}H${r1(Math.max(0, w - plug * 2))}L${r1(w)} ${r1(h / 2)}L${r1(Math.max(0, w - plug * 2))} ${r1(h * 0.7)}H0Z" fill="${i % 2 ? tone.ink : tone.hot}"/>${w > plug * 2 + 4 ? `<rect x="${r1(plug * 1.4)}" y="0" width="${r1(Math.max(3, plug * 0.4))}" height="${r1(h)}" fill="${i % 2 ? tone.ink : tone.hot}"/>` : ''}`), 'fill'), 'shimmer', -i / list.length),
        ];
      });
    },
  });
}

/** 3. The biggest day: a fang a day. */
function peakTime(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'biggest-day');
  const { inks } = input.kit;
  const f = facts.bigDay(d);
  return panel(card, input, {
    ground: 'black', title: 'Blood Moon', big: { value: n(d.commits), count: true }, label: f.label, said: `${f.when} No day peaked higher.`, note: card.footer, key: 'a fang a day, as long as its commits',
    art: (area, tone) => {
      const head = d.week.length ? 44 : 0;
      const room = area.height - head;
      const slot = area.width / f.week.length;
      const beams = f.week.map((x, i) => {
        const h = scaled(x.commits, f.peak, room, input.progress);
        if (!h) return '';
        const w = Math.min(slot * 0.82, 260);
        const cx = slot * (i + 0.5);
        const ink = x.peak ? inks.red : inks.bone;
        return `<g ${mark('day', h)}><path d="M${r1(cx - w / 2)} 0H${r1(cx + w / 2)}Q${r1(cx + w * 0.3)} ${r1(h * 0.55)} ${r1(cx)} ${r1(h)}Q${r1(cx - w * 0.3)} ${r1(h * 0.55)} ${r1(cx - w / 2)} 0Z" fill="${ink}"/></g>`;
      });
      return [...comeOn({ ...area, y: area.y + head, height: room }, beams), ...(head ? [...f.week.flatMap((x, i) => set(x.day.toUpperCase(), 'mono', MIN_TEXT, area.x + slot * (i + 0.5), area.y, x.peak ? inks.red : tone.ink, 'center').nodes), box(area.x, area.y + 32, area.width, 4, { backgroundColor: tone.ink })] : [])];
    },
  });
}

/** 4. The hour you commit most: the day down the page, a scar an hour. */
function sync(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'golden-hour');
  const peak = Math.max(0, ...d.hourly);
  return panel(card, input, {
    ground: 'steel', title: 'Witching Hour', big: { value: card.big.toUpperCase() }, label: 'when you peak', ...facts.peakHour(d), key: peak ? 'a scar an hour, midnight at the top, as long as its commits' : null,
    art: (area, tone) => {
      if (!peak) return comeOn(area, moire(area.width / 2, area.height / 2, Math.min(area.width / 2 - 60, area.height / 2), tone.ink, tone.hot));
      const left = 74;
      const slot = area.height / 24;
      const thick = Math.max(3, slot * 0.66);
      return [
        ...comeOn({ ...area, x: area.x + left, width: area.width - left }, d.hourly.map((v, i) => { const w = scaled(v, peak, area.width - left, input.progress); return w ? `<rect ${mark('hour', w)} x="0" y="${r1(slot * i + (slot - thick) / 2)}" width="${r1(w)}" height="${r1(thick)}" fill="${i === d.hour ? tone.hot : tone.ink}"/>` : ''; }), { layers: 4 }),
        ...([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, t]) => set(t, 'mono', MIN_TEXT, area.x, area.y + slot * (h + 0.5) - 9, tone.ink).nodes),
      ];
    },
  });
}

/** 5. Commits between midnight and 5 AM: a pulse an hour. */
function afterhours(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'night-owl');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.hourly);
  return panel(card, input, {
    ground: 'black', title: 'Nocturnal', big: { value: n(d.commits), count: true }, ...facts.lateNight(d), key: peak ? 'a pulse an hour; red is midnight to 5 AM' : null,
    art: (area, tone) => {
      const h0 = area.height - (peak ? 42 : 0);
      const slot = area.width / 24;
      if (!peak) return comeOn(area, moire(area.width / 2, area.height / 2, Math.min(area.width / 2 - 60, area.height / 2), inks.bone, inks.red));
      return [
        drawing({ ...area, height: h0 }, `<rect x="0" y="${r1(h0 / 2 - 1)}" width="${area.width}" height="3" fill="${tone.dim}"/>`),
        ...comeOn({ ...area, height: h0 }, d.hourly.map((v, i) => { const h = scaled(v, peak, h0, input.progress); const w = slot * 0.7; return h ? `<rect ${mark(i < 5 ? 'late' : 'hour', h)} x="${r1(slot * i + slot * 0.15)}" y="${r1((h0 - h) / 2)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(Math.min(w, h) / 2)}" fill="${i < 5 ? inks.red : inks.blood}"/>` : ''; }), { layers: 4 }),
        ...hourMarks(area, area.y + area.height - 22, tone.ink),
      ];
    },
  });
}

/** 6. The longest run of days: a candle a day. */
function vigil(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'streak');
  const { inks } = input.kit;
  return panel(card, input, {
    ground: 'black', title: 'The Vigil', big: { value: n(d.days), count: true }, ...facts.streak(d), key: 'a candle a day',
    art: (area) => {
      const spot = pack(d.days, area, 1, 170);
      const z = spot.size;
      const cols = Math.max(1, Math.round(area.width / spot.size));
      // A candle: a stub of wax and its flame, the whole thing inside its own cell.
      return comeOn(area, Array.from({ length: d.days }, (_, i) => {
        const { x, y } = spot.at(i);
        const wave = Math.floor(i / cols) + (i % cols);
        const wax = wave % 5 === 0 ? inks.red : inks.bone;
        return `<g ${mark('streak')}><rect x="${r1(x - z * 0.15)}" y="${r1(y - z * 0.06)}" width="${r1(z * 0.3)}" height="${r1(z * 0.48)}" fill="${wax}"/><path d="M${r1(x)} ${r1(y - z * 0.44)}Q${r1(x + z * 0.15)} ${r1(y - z * 0.2)} ${r1(x)} ${r1(y - z * 0.1)}Q${r1(x - z * 0.15)} ${r1(y - z * 0.2)} ${r1(x)} ${r1(y - z * 0.44)}Z" fill="${inks.red}"/></g>`;
      }), { layers: 4 });
    },
  });
}

/** Four classic oscillator shapes, `w` long and `h` tall, drawn as one thick line. */
function wave(kind: number, w: number, h: number, y: number, ink: string, thick: number): string {
  const period = Math.min(130, Math.max(20, w));
  const steps = Math.max(1, Math.round(w / period));
  const p = w / steps;
  const [t, b, m] = [y + thick / 2, y + h - thick / 2, y + h / 2];
  const one = (x: number) => [
    `C${r1(x + p * 0.18)} ${r1(t - h * 0.14)} ${r1(x + p * 0.32)} ${r1(t - h * 0.14)} ${r1(x + p / 2)} ${r1(m)}C${r1(x + p * 0.68)} ${r1(b + h * 0.14)} ${r1(x + p * 0.82)} ${r1(b + h * 0.14)} ${r1(x + p)} ${r1(m)}`,
    `V${r1(t)}H${r1(x + p / 2)}V${r1(b)}H${r1(x + p)}V${r1(m)}`, `L${r1(x + p / 2)} ${r1(t)}V${r1(b)}L${r1(x + p)} ${r1(m)}`, `L${r1(x + p / 4)} ${r1(t)}L${r1(x + (p * 3) / 4)} ${r1(b)}L${r1(x + p)} ${r1(m)}`,
  ][kind % 4]!;
  return `<path d="M0 ${r1(m)}${Array.from({ length: steps }, (_, i) => one(i * p)).join('')}" fill="none" stroke="${ink}" stroke-width="${thick}" stroke-linejoin="round"/>`;
}

/** 7. The kinds of commit you make: a riff each, running for its share. */
function waveforms(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'genre');
  const f = facts.kinds(d);
  return panel(card, input, {
    ground: 'bone', title: 'Subgenres', big: { value: d.top, max: 230 }, label: 'is what you play most', said: f.said, note: f.note, key: 'a riff right across would be all your changes',
    art: (area, tone) => {
      const slot = area.height / d.rows.length;
      const line = input.format === 'story' ? 40 : 30;
      const h = Math.min(150, slot - line - 26);
      return d.rows.flatMap((r, i) => {
        const w = scaled(r.pct, 100, area.width, input.progress);
        const y = slot * i + (slot - h - line - 14) / 2;
        const ink = i ? tone.ink : tone.hot;
        return [
          box(area.x, area.y + y + h / 2 - 1, area.width, 3, { backgroundColor: tone.dim }),
          ...(w ? [withLoop(withAnim(drawing({ x: area.x - 8, y: area.y + y - 8, width: area.width + 16, height: h + 16 }, `<g ${mark('kind', w)} transform="translate(8 8)">${w > 34 ? wave(i, w, h, 0, ink, 12) : `<rect x="0" y="0" width="${r1(w)}" height="${r1(h)}" fill="${ink}"/>`}</g>`), 'fade'), 'shimmer', -i / d.rows.length)] : []),
          ...label(f.labels[i]!, area.width, line, area.x, area.y + y + h + 14 + line / 2, tone.ink),
        ];
      });
    },
  });
}

/** Your top-level folders (from the standard level): the address, line by line. */
function homeAddress(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'areas');
  const { inks } = input.kit;
  return panel(card, input, {
    ground: 'steel', title: 'The Crypt', big: null, said: 'The folder you touched most is at the top.', note: card.footer,
    art: (area) => {
      const list = d.rows.slice(0, Math.max(1, Math.min(8, Math.floor(area.height / 84) - 1)));
      const unit = Math.min(170, area.height / (list.length + 1));
      let y = area.y + (area.height - unit * (list.length + 1)) / 2;
      return list.flatMap((r, i) => {
        const h = unit * (i ? 1 : 2) - 12;
        const x = area.x + (i ? 70 : 0);
        const w = area.width - (i ? 70 : 0);
        const size = Math.max(MIN_TEXT, Math.min(h * 0.46, fitType(r.name, i ? 'typed' : 'mega', w - 60, i ? 56 : 110)));
        const name = cutType(r.name, i ? 'typed' : 'mega', size, w - 60);
        const out = [withAnim(box(x, y, w, h, { backgroundColor: i ? inks.black : inks.blood }), 'fade'), ...(i ? [box(area.x + 24, y - 12, 6, h / 2 + 15, { backgroundColor: inks.black }), box(area.x + 24, y + h / 2 - 3, 46, 6, { backgroundColor: inks.black })] : []), moving(set(name, i ? 'typed' : 'mega', size, x + 30, y + (h - inkHeight(name, i ? 'typed' : 'mega', size)) / 2, i ? inks.red : inks.bone), 'shake')];
        y += h + 12;
        return out;
      });
    },
  });
}

/** 8. Your projects: a box each, stacked in the catacombs. */
function warehouse(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'projects');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const shown = d.rows.slice(0, story ? 5 : 3);
  const line = story ? 64 : 50;
  const each = eachOf(d.total, 80);
  return panel(card, input, {
    ground: 'black', title: 'The Catacombs', big: story ? { value: n(d.total), count: true, max: 150 } : null, ...(story ? { label: d.total === 1 ? 'album' : 'albums' } : {}), said: story ? 'Where your year went.' : `${n(d.total)} ${d.total === 1 ? 'album' : 'albums'}. Where your year went.`, note: card.footer,
    key: each === 1 ? 'a box a project' : `a box for every ${each} projects`, list: { height: shown.length * line, draw: (area, tone) => readout(shown, area, tone, line) },
    art: (area) => {
      const count = Math.ceil(d.total / each);
      const spot = pack(count, area, 1.12, 260);
      const r = spot.size * 0.46;
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const [a, b, c] = i < shown.length ? [inks.red, '#9e0f16', '#5e070d'] : [inks.bone, inks.steel, '#8b909c'];
        const k = r * 0.87;
        return partOf(i === count - 1 ? d.total / each - i : 1, { x: x - k, y: y - r, width: k * 2, height: r * 2 }, `<g ${mark('project')}><path d="M${r1(x)} ${r1(y - r)}L${r1(x + k)} ${r1(y - r / 2)}L${r1(x)} ${r1(y)}L${r1(x - k)} ${r1(y - r / 2)}Z" fill="${a}"/><path d="M${r1(x - k)} ${r1(y - r / 2)}L${r1(x)} ${r1(y)}V${r1(y + r)}L${r1(x - k)} ${r1(y + r / 2)}Z" fill="${b}"/><path d="M${r1(x + k)} ${r1(y - r / 2)}L${r1(x)} ${r1(y)}V${r1(y + r)}L${r1(x + k)} ${r1(y + r / 2)}Z" fill="${c}"/></g>`);
      }), { mix: true });
    },
  });
}

/** 9. Lines written against lines deleted: forged and burned, on one scale. */
function readWrite(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'lines');
  const f = facts.lines(d);
  return panel(card, input, {
    ground: 'steel', title: 'Forge / Burn', big: { value: n(d.written), count: true }, label: f.label, said: f.said, note: card.footer, key: 'both are on one scale',
    art: (area, tone) => {
      const peak = Math.max(1, d.written, d.deleted);
      const gap = 40;
      const w = (area.width - gap) / 2;
      const base = area.height - 54;
      const pair = [['written', d.written, tone.hot], ['cut', d.deleted, 'url(#cut)']] as const;
      return [
        drawing(area, grid({ width: area.width, height: base }, tone.dim, 8, 6)),
        ...comeOn(area, pair.map(([, v, fill], i) => { const h = scaled(v, peak, base, input.progress); return h ? `<rect ${mark('line', h)} x="${r1(i * (w + gap))}" y="${r1(base - h)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}"/>` : ''; }), { defs: ruled('cut', tone.ink, 22, 13) }), box(area.x, area.y + base, area.width, 5, { backgroundColor: tone.ink }),
        ...pair.flatMap(([word, v], i) => label(`${n(v)} ${word}`, w, input.format === 'story' ? 40 : 30, area.x + i * (w + gap), area.y + area.height - 20, tone.ink)),
      ];
    },
  });
}

/** 10. The first and last commits of the year: first blood and last rites. */
function powerOnOff(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'opening-closing');
  const { inks } = input.kit;
  return panel(card, input, {
    ground: 'black', title: 'First Blood, Last Rites', big: null, said: 'Your first and last commits of the year.', note: card.footer,
    art: (area) => {
      const gap = input.format === 'story' ? 36 : 18;
      const h = (area.height - gap) / 2;
      const rows = input.format === 'story' ? 2 : 1;
      return ([['FIRST', d.opening, inks.red, inks.black], ['LAST', d.closing, inks.steel, inks.black]] as const).flatMap(([word, m, back, ink], i) => {
        const y = area.y + i * (h + gap);
        const date = m.date.toUpperCase();
        const under = m.subject ? rows * 32 + 24 : 0;
        const icon = Math.min(120, h * 0.3);
        const size = Math.min(fitType(date, 'mega', area.width - 80, 200), Math.floor((h - 110 - under) / 0.8));
        return [
          withAnim(box(area.x, y, area.width, h, { backgroundColor: back }), 'fade'), ...set(`${word} / ${m.time}`, 'mono', 30, area.x + 36, y + 34, ink).nodes, ...set(date, 'mega', size, area.x + 34, y + h - under - 40 - inkHeight(date, 'mega', size), ink).nodes,
          withLoop(drawing({ x: area.x + area.width - icon - 24, y: y + 22, width: icon, height: icon }, `<path d="M${r1(icon * 0.3)} ${r1(icon * 0.26)}A${r1(icon * 0.36)} ${r1(icon * 0.36)} 0 1 0 ${r1(icon * 0.7)} ${r1(icon * 0.26)}" fill="none" stroke="${i ? '#8b909c' : inks.blood}" stroke-width="${r1(icon * 0.11)}"/><path d="M${r1(icon / 2)} ${r1(icon * 0.08)}V${r1(icon * 0.46)}" stroke="${i ? '#8b909c' : inks.blood}" stroke-width="${r1(icon * 0.11)}"/>`), 'blink', i / 2),
          ...(m.subject ? paragraph(m.subject, 'mono', MIN_TEXT, area.x + 36, y + h - under - 4, area.width - 72, rows, { color: ink, leading: 1.3 }).nodes : []),
        ];
      });
    },
  });
}

/** 11. Reverts: back from the dead. */
function rewind(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'remixes');
  return panel(card, input, {
    ground: 'bone', title: 'Resurrection', big: { value: n(d.count), count: true }, label: d.count === 1 ? 'change undone' : 'changes undone', said: 'Raised from the dead: back to the last good state.', note: `reverts: ${card.footer}`,
    art: (area, tone) => {
      const h = Math.min(area.height, 620);
      const w = Math.min(area.width, h * 1.35);
      const [x, y] = [(area.width - w) / 2, (area.height - h) / 2];
      const arrow = (i: number, ink: string) => `<path d="M${r1(x + (i * w) / 2)} ${r1(y + h / 2)}L${r1(x + ((i + 1) * w) / 2)} ${r1(y)}V${r1(y + h)}Z" fill="${ink}"/>`;
      return [drawing(area, crosses({ x: 14, y: 14, width: area.width - 28, height: area.height - 28 }, tone.ink)), ...comeOn(area, [arrow(1, tone.hot), arrow(0, tone.ink)])];
    },
  });
}

/** A headstone with its epitaph worn to lines, standing on its mound. */
function grave(x: number, y: number, w: number, h: number, stone: string, back: string): string {
  const [l, s, r] = [x + w * 0.14, w * 0.72, w * 0.36];
  const line = (k: number, wide: number) => `<rect x="${r1(x + w / 2 - (s * wide) / 2)}" y="${r1(y + h * k)}" width="${r1(s * wide)}" height="${r1(h * 0.06)}" fill="${back}"/>`;
  return `<path d="M${r1(l)} ${r1(y + h)}V${r1(y + r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(l + s)} ${r1(y + r)}V${r1(y + h)}Z" fill="${stone}"/>${line(0.34, 0.5)}${line(0.48, 0.64)}${line(0.62, 0.4)}<rect x="${r1(x)}" y="${r1(y + h * 0.88)}" width="${r1(w)}" height="${r1(h * 0.12)}" rx="${r1(h * 0.05)}" fill="${stone}"/>`;
}

/** 12. Pull requests closed without merging: a grave each. */
function dropped(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'b-sides');
  const { inks } = input.kit;
  const f = facts.closed(d);
  const each = eachOf(d.count, 120);
  return panel(card, input, {
    ground: 'black', title: 'Buried Alive', big: { value: n(d.count), count: true }, label: f.label, said: 'Not every riff makes the album.', note: f.note, key: each === 1 ? 'a grave a pull request' : `a grave for every ${each} pull requests`,
    art: (area) => {
      const count = Math.ceil(d.count / each);
      const spot = pack(count, area, 1.1, 230);
      const [w, h] = [spot.size * 0.8, spot.size * 0.94];
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const [x, y] = [spot.at(i).x - w / 2, spot.at(i).y - h / 2];
        return partOf(i === count - 1 ? d.count / each - i : 1, { x, y, width: w, height: h }, `<g ${mark('closed')}>${grave(x, y, w, h, i % 5 === 3 ? inks.red : inks.bone, inks.black)}</g>`);
      }), { mix: true, layers: 4 });
    },
  });
}

/** 13. Tickets finished: an all-access pass. */
function accessPass(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'tickets');
  const { inks } = input.kit;
  const f = facts.tickets(d);
  const list = input.format === 'story' ? d.projects.slice(0, 4) : [];
  return panel(card, input, {
    ground: 'steel', title: 'All Access', big: { value: n(d.completed), count: true, max: 220 }, label: f.label, said: f.said, note: card.footer, ...(list.length ? { list: { height: list.length * LINE, draw: (area: Area, tone: Tone) => readout(list.map((p) => ({ name: p.name, share: n(p.tickets) })), area, tone) } } : {}),
    art: (area) => {
      const h = Math.min(420, area.height);
      const w = area.width;
      const y = area.y + (area.height - h) / 2;
      const size = fitType('ALL ZONES', 'mega', w - 80, h * 0.26);
      return [
        withAnim(box(area.x, y, w, h, { backgroundColor: inks.black, borderRadius: 26 }), 'fade'), box(area.x + w / 2 - 70, y + h * 0.07, 140, Math.max(12, h * 0.05), { backgroundColor: inks.steel, borderRadius: 20 }),
        moving(set('ALL ZONES', 'mega', size, area.x + 40, y + h * 0.22, inks.red), 'glow'), ...set(`SEASON ${card.place!.year}`, 'mono', 28, area.x + 42, y + h * 0.22 + inkHeight('ALL ZONES', 'mega', size) + h * 0.07, inks.bone).nodes, withLoop(barcode(card.hash, area.x + 40, y + h * 0.7, w - 80, h * 0.2, inks.bone), 'shimmer'),
      ];
    },
  });
}

const DAYS = 28;
/** 14. How long a ticket takes: a notch a day. */
function latency(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'cycle');
  const { inks } = input.kit;
  return panel(card, input, {
    ground: 'black', title: 'The Grind', big: { value: card.big.toLowerCase(), max: 200 }, label: 'from ticket to done', said: `${cap(card.caption)}.`, note: card.footer, key: d.days <= DAYS ? `a notch a day: cut for the days it takes, out of ${DAYS}` : `the first ${DAYS} days`,
    art: (area, tone) => {
      const gap = 12;
      const [cols, rows] = [7, 4];
      const w = (area.width - gap * (cols - 1)) / cols;
      const h = Math.min((area.height - gap * (rows - 1)) / rows, w * 1.5);
      const top = (area.height - h * rows - gap * (rows - 1)) / 2;
      const at = (i: number) => [(i % cols) * (w + gap), top + Math.floor(i / cols) * (h + gap)] as const;
      const used = Array.from({ length: DAYS }, (_, i) => Math.max(0, Math.min(1, d.days - i)));
      return [drawing(area, used.map((_, i) => `<rect x="${r1(at(i)[0])}" y="${r1(at(i)[1])}" width="${r1(w)}" height="${r1(h)}" rx="8" fill="${tone.dim}"/>`).join('')), ...comeOn(area, used.map((s, i) => (s > 0 ? `<rect ${mark('workday', s)} x="${r1(at(i)[0])}" y="${r1(at(i)[1])}" width="${r1(w * s)}" height="${r1(h)}" rx="${r1(Math.min(8, (w * s) / 2))}" fill="${inks.red}"/>` : '')).filter(Boolean), { layers: 4 })];
    },
  });
}

/** 15. Bugs against features: beasts slain against relics forged, each as big as its count. */
function noiseSignal(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'bug-feature');
  return panel(card, input, {
    ground: 'bone', title: 'Slain / Forged', big: { value: `${n(d.bugs)}:${n(d.features)}`, max: 220 }, label: 'bugs fixed : features shipped', said: d.bugs === 0 ? 'No beasts to slay. All forging.' : d.features === 0 ? 'All slaying. The forge can wait.' : `${cap(d.bugShare!)} bugs. The rest was forged new.`, note: card.footer, key: 'each is as big as its count',
    art: (area, tone) => {
      const peak = Math.max(d.bugs, d.features);
      const [a, b] = [d.bugs, d.features].map((v) => Math.sqrt(v / peak)) as [number, number];
      const gap = a && b ? 30 : 0;
      const scale = Math.min((area.height - 44) / 2, (area.width - gap) / 2 / (a + b));
      const base = (area.height - 44) / 2 + scale * Math.max(a, b);
      let x = (area.width - (a + b) * scale * 2 - gap) / 2;
      const out: string[] = [];
      const words: Node[] = [];
      for (const [word, k] of [['BUGS', a], ['FEATURES', b]] as const) {
        if (!k) continue;
        const r = k * scale;
        const [cx, cy] = [x + r, base - r];
        out.push(word === 'BUGS'
          ? `<g ${mark('bugs', r)}><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${tone.ink}"/>${r > 20 ? Array.from({ length: 90 }, (_, i) => { const [q, t] = [r * 0.9 * Math.sqrt(((i * 61) % 97) / 97), i * 2.4]; return `<rect x="${r1(cx + q * Math.cos(t) - r * 0.03)}" y="${r1(cy + q * Math.sin(t) - r * 0.012)}" width="${r1(r * (0.03 + (i % 4) * 0.02))}" height="${r1(Math.max(1, r * 0.025))}" fill="${input.kit.inks.red}"/>`; }).join('') : ''}</g>`
          : `<g ${mark('features', r)}><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${tone.hot}"/>${[0.76, 0.52, 0.28].map((q) => `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * q)}" fill="none" stroke="${input.kit.inks.red}" stroke-width="${r1(Math.max(1, r * 0.04))}"/>`).join('')}</g>`);
        const half = textWidth(word, 'mono', 28) / 2;
        words.push(...set(word, 'mono', 28, area.x + Math.min(area.width - half, Math.max(half, cx)), area.y + base + 20, tone.ink, 'center').nodes);
        x += r * 2 + gap;
      }
      return [...comeOn(area, out), ...words];
    },
  });
}

/** 16. Other people's pull requests you reviewed: an eye each. */
function pings(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'reviews');
  const { inks } = input.kit;
  const f = facts.reviews(d, 100);
  return panel(card, input, {
    ground: 'black', title: 'The Tribunal', big: { value: n(d.given), count: true }, label: f.label, said: d.given === 0 ? f.by! : [`You sat in judgment on ${d.given === 1 ? "someone else's work" : "other people's work"}.`, f.by].filter(Boolean).join(' '), note: card.footer,
    key: d.given === 0 ? null : f.each === 1 ? 'an eye a pull request' : `an eye for every ${f.each} pull requests`,
    art: (area) => {
      if (!d.given) return [drawing(area, grid(area, '#2e2b29', 10, 8) + crosses({ x: 14, y: 14, width: area.width - 28, height: area.height - 28 }, inks.bone))];
      const count = Math.ceil(d.given / f.each);
      const spot = pack(count, area, 1, 280);
      const r = spot.size * 0.44;
      const line = Math.max(1.5, r * 0.13);
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const ink = (i * 7 + (i >> 3)) % 6 === 0 ? inks.red : inks.bone;
        return partOf(i === count - 1 ? d.given / f.each - i : 1, { x: x - r, y: y - r, width: r * 2, height: r * 2 }, `<g ${mark('review')} fill="none" stroke="${ink}" stroke-width="${r1(line)}"><path d="M${r1(x - r + line)} ${r1(y)}Q${r1(x)} ${r1(y - r * 1.1)} ${r1(x + r - line)} ${r1(y)}Q${r1(x)} ${r1(y + r * 1.1)} ${r1(x - r + line)} ${r1(y)}Z"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.3)}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.13)}" fill="${ink}"/></g>`);
      }), { mix: true, layers: 4 });
    },
  });
}

/** 17. The most agents at once: an amp knob each, turned up. */
function polyphony(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'orchestra');
  const { inks } = input.kit;
  const f = facts.agentPeak(d, 80);
  return panel(card, input, {
    ground: 'steel', title: 'The Horde', big: { value: n(d.peak), count: true }, label: f.label, said: f.said, note: card.footer, key: [f.each > 1 ? `an amp knob for every ${f.each}` : f.extra ? null : 'an amp knob an agent', f.extra ? 'filled: agents, all: the peak with subagents' : null].filter(Boolean).join(' · '),
    art: (area) => {
      const total = Math.ceil((d.peak + f.extra) / f.each);
      const spot = pack(total, area, 1, 280);
      const r = spot.size * 0.43;
      return comeOn(area, Array.from({ length: total }, (_, i) => {
        const { x, y } = spot.at(i);
        const face = { x: x - r, y: y - r, width: r * 2, height: r * 2 };
        const [lit, full] = [d.peak, d.peak + f.extra].map((v) => Math.max(0, Math.min(1, v / f.each - i))) as [number, number];
        const line = Math.max(2, r * 0.1);
        const ink = (i * 5 + (i >> 2)) % 4 === 0 ? inks.blood : inks.black;
        return `${lit < full ? partOf(full, face, `<circle ${mark('dim')} cx="${r1(x)}" cy="${r1(y)}" r="${r1(r - line / 2)}" fill="none" stroke="${inks.black}" stroke-width="${r1(line)}"/>`) : ''}${lit > 0 ? partOf(lit, face, `<g ${mark('lit')}><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${ink}"/><rect x="${r1(x - r * 0.07)}" y="${r1(y - r * 0.86)}" width="${r1(r * 0.14)}" height="${r1(r * 0.6)}" fill="${inks.red}" transform="rotate(45 ${r1(x)} ${r1(y)})"/></g>`) : ''}`;
      }), { layers: 4 });
    },
  });
}

/** 18. Hours with an agent open: a row of 24 segments, lit for the average day. */
function uptime(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'hours-with');
  const { inks } = input.kit;
  const f = facts.openHours(d);
  const list = input.format === 'story' ? f.rows.slice(0, 4) : [];
  return panel(card, input, {
    ground: 'black', title: 'The Long Night', big: { value: f.value, count: f.count, max: 200 }, label: f.label, said: f.said, note: card.footer, key: 'a segment an hour, lit for your average day', ...(list.length ? { list: { height: list.length * 64, draw: (area: Area, tone: Tone) => readout(list, area, tone, 64) } } : {}),
    art: (area, tone) => {
      // Two banks of twelve, leaning like a segment display.
      const gap = 14;
      const h = (area.height - 26) / 2;
      const lean = Math.min(40, h * 0.16);
      const w = (area.width - lean - gap * 11) / 12;
      const cell = (i: number, s: number, ink: string, tag = '') => { const x = (i % 12) * (w + gap); const y = Math.floor(i / 12) * (h + 26); return `<path ${tag} d="M${r1(x + lean)} ${r1(y)}h${r1(w * s)}L${r1(x + w * s)} ${r1(y + h)}H${r1(x)}Z" fill="${ink}"/>`; };
      const lit = Array.from({ length: 24 }, (_, i) => Math.max(0, Math.min(1, d.perDay * part(input.progress) - i)));
      return [drawing(area, lit.map((_, i) => cell(i, 1, tone.dim)).join('')), ...comeOn(area, lit.flatMap((s, i) => (s > 0 ? [cell(i, s, inks.red, mark('open', s))] : [])), { layers: 4 })];
    },
  });
}

/** 19. All agent hours added up: a battery a year, charged for the hours. */
function runtime(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'studio-time');
  const f = facts.agentHours(d, 12);
  return panel(card, input, {
    ground: 'bone', title: 'The Abyss', big: { value: f.value, count: f.count }, label: f.label, said: f.said, note: card.footer, key: `one full battery = ${f.unit} of hours`,
    art: (area, tone) => {
      const count = Math.max(1, Math.ceil(f.years / f.each - 1e-9));
      const spot = pack(count, area, 1.8, 330);
      const [w, h] = [spot.size * 0.82, spot.size * 1.56];
      const line = Math.max(3, w * 0.06);
      const inner = h - line * 4;
      const at = (i: number) => ({ x: spot.at(i).x - w / 2, y: spot.at(i).y - h / 2 + w * 0.06 });
      return [
        drawing(area, Array.from({ length: count }, (_, i) => `<rect x="${r1(at(i).x + w * 0.32)}" y="${r1(at(i).y - w * 0.12)}" width="${r1(w * 0.36)}" height="${r1(w * 0.14)}" fill="${tone.ink}"/><rect x="${r1(at(i).x + line / 2)}" y="${r1(at(i).y + line / 2)}" width="${r1(w - line)}" height="${r1(h - line)}" fill="none" stroke="${tone.ink}" stroke-width="${r1(line)}"/>`).join('')),
        ...comeOn(area, Array.from({ length: count }, (_, i) => { const q = scaled(Math.max(0, Math.min(1, (f.years / f.each) * part(input.progress) - i)), 1, inner); return q ? `<rect ${mark('year', q)} x="${r1(at(i).x + line * 2)}" y="${r1(at(i).y + h - line * 2 - q)}" width="${r1(w - line * 4)}" height="${r1(q)}" fill="${tone.hot}"/>` : ''; })),
      ];
    },
  });
}

/** 20. Who started the work: one band, split between them by hours. */
function automation(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'factory');
  const { inks } = input.kit;
  const f = facts.factory(d);
  const look: Record<string, string> = { you: inks.bone, 'your agents': inks.red, automatic: 'url(#auto)', unknown: 'url(#none)' };
  return panel(card, input, {
    ground: 'black', title: 'Who Summoned Them?', big: { value: f.value }, label: f.label, said: f.said, note: f.note, key: 'the wider the band, the more hours',
    art: (area) => {
      const defs = ruled('auto', inks.bone, 20, 9) + ruled('none', inks.red, 20, 5, -45);
      const row = input.format === 'story' ? 66 : 46;
      const cols = input.format === 'story' ? 1 : 2;
      const below = Math.ceil(f.parts.length / cols) * row + 16;
      const room = { ...area, height: area.height - below };
      let x = 0;
      const bands = f.parts.map((p) => { const w = area.width * p.share; const out = `<rect ${mark('who', w)} x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${r1(room.height)}" fill="${look[p.name]}"/>`; x += w; return out; });
      return [
        drawing(room, `<rect width="${area.width}" height="${r1(room.height)}" fill="${inks.black}"/>`), ...comeOn(room, bands, { layers: 4, defs }),
        ...f.parts.flatMap((p, i) => { const [kx, mid] = [area.x + (i % cols) * (area.width / cols), area.y + room.height + 20 + (Math.floor(i / cols) + 0.5) * row]; return [drawing({ x: kx, y: mid - 18, width: 36, height: 36 }, `<defs>${defs}</defs><rect width="36" height="36" fill="${inks.black}"/><rect width="36" height="36" fill="${look[p.name]}"/>`), ...label(p.label, area.width / cols - 66, input.format === 'story' ? 42 : 30, kx + 52, mid, inks.bone)]; }),
      ];
    },
  });
}

/** 21. Models new to your record: a line each, in its maker's colour. */
function newModules(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'discography');
  const { inks } = input.kit;
  const f = facts.models(d);
  const recent = input.format === 'story' ? d.models.slice(-4).reverse() : [];
  const looks = [[inks.blood, inks.bone], [inks.black, inks.red], [inks.bone, inks.black], [inks.gore, inks.black], [inks.red, inks.black], ['#7b808c', inks.bone]] as const;
  const lookOf = (maker: string) => looks[Math.max(0, d.makers.findIndex((m) => m.name === maker)) % looks.length]!;
  const module = (x: number, y: number, s: number, maker: string, tag: string) => { const [back, ink] = lookOf(maker); const [l, t, w, h] = [x - s * 0.36, y - s * 0.48, s * 0.72, s * 0.96]; return `<g ${tag}><rect x="${r1(l)}" y="${r1(t)}" width="${r1(w)}" height="${r1(h)}" fill="${back}"/><circle cx="${r1(x)}" cy="${r1(t + h * 0.28)}" r="${r1(w * 0.28)}" fill="none" stroke="${ink}" stroke-width="${r1(Math.max(1.5, w * 0.07))}"/><circle cx="${r1(l + w * 0.28)}" cy="${r1(t + h * 0.76)}" r="${r1(w * 0.11)}" fill="${ink}"/><circle cx="${r1(l + w * 0.72)}" cy="${r1(t + h * 0.76)}" r="${r1(w * 0.11)}" fill="${ink}"/></g>`; };
  return panel(card, input, {
    ground: 'steel', title: 'New Blood', big: { value: n(d.models.length), count: true, max: 170 }, label: f.label, said: f.said, note: card.footer, ...(recent.length ? { list: { height: recent.length * 62, draw: (area: Area, tone: Tone) => readout(recent.map((m) => ({ name: m.name, share: m.date })), area, tone, 62) } } : {}),
    art: (area, tone) => {
      let [x, line] = [0, 0];
      const spots = d.makers.map((m) => { const word = `${m.name} ${m.count}`; const w = 36 + textWidth(word, 'mono', MIN_TEXT) + 26; if (x + w - 26 > area.width && x > 0) [x, line] = [0, line + 1]; const at = { x, line, word, maker: m.name }; x += w; return at; });
      const keyH = (line + 1) * 42;
      const room = { ...area, height: area.height - keyH - 10 };
      const spot = pack(f.ordered.length, { width: room.width, height: room.height }, 1.28, 220);
      return [
        ...comeOn(room, f.ordered.map((m, i) => module(spot.at(i).x, spot.at(i).y, spot.size * 1.24, m.maker, mark('model'))), { mix: true, layers: 4 }),
        ...spots.flatMap((q) => { const y = area.y + area.height - keyH + q.line * 42 + 16; return [drawing({ x: area.x + q.x, y: y - 8, width: 28, height: 34 }, module(14, 17, 34, q.maker, '')), ...set(q.word, 'mono', MIN_TEXT, area.x + q.x + 36, y, tone.ink).nodes]; }),
      ];
    },
  });
}

/** 22. Prompts you sent: incantations. */
function commandLine(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'prompts');
  const { inks } = input.kit;
  const f = facts.prompts(d);
  return panel(card, input, {
    ground: 'black', title: 'Incantations', big: { value: n(d.total), count: true }, label: f.label, said: f.said, note: card.footer,
    art: (area, tone) => {
      const h = Math.min(area.height - 40, 520);
      const y = (area.height - h) / 2;
      const x = Math.max(20, (area.width - h * 1.4) / 2);
      return [drawing(area, grid(area, tone.dim, 10, 8)), ...comeOn(area, [`<path d="M${r1(x)} ${r1(y + h * 0.08)}L${r1(x + h * 0.5)} ${r1(y + h / 2)}L${r1(x)} ${r1(y + h * 0.92)}" fill="none" stroke="${inks.red}" stroke-width="${r1(h * 0.15)}"/>`]), ...comeOn(area, [`<rect x="${r1(x + h * 0.72)}" y="${r1(y + h * 0.8)}" width="${r1(Math.min(h * 0.68, area.width - x - h * 0.72))}" height="${r1(h * 0.15)}" fill="${inks.bone}"/>`], { loop: 'blink' })];
    },
  });
}

/** 23. What you use each agent for. */
function theRig(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'band-roles');
  const story = input.format === 'story';
  const shown = d.players.slice(0, story ? 4 : 2);
  return panel(card, input, {
    ground: 'bone', title: 'The Coven', big: null, ...facts.players(card, d, 'coven'), key: '% of sessions, by their first prompt',
    art: (area, tone) => {
      const slot = Math.min(460, area.height / shown.length);
      const top = area.y + (area.height - slot * shown.length) / 2;
      return shown.flatMap((p, i) => {
        const y = top + i * slot;
        const size = Math.max(30, Math.min(slot * 0.15, fitType(p.agent, 'mega', area.width, 58)));
        const name = set(cutType(p.agent, 'mega', size, area.width), 'mega', size, area.x, y + 18, tone.ink);
        const about = set(cutType(p.about, 'mono', MIN_TEXT, area.width), 'mono', MIN_TEXT, area.x, name.bottom + 14, tone.ink);
        const cell = area.width / p.shares.length;
        const labels = y + slot - 34;
        const base = labels - 14;
        const room = base - about.bottom - 46;
        return [
          box(area.x, y, area.width, 4, { backgroundColor: tone.ink }), ...name.nodes, ...about.nodes,
          ...p.shares.flatMap((s, k) => {
            const main = s.role === p.role;
            const x = area.x + cell * k;
            const h = scaled(s.pct, 100, room, input.progress);
            return [...(h ? [withLoop(withAnim(drawing({ x, y: base - room, width: cell - 14, height: room }, `<rect ${mark('role', h)} x="0" y="${r1(room - h)}" width="${r1(cell - 14)}" height="${r1(h)}" fill="${main ? tone.hot : tone.ink}"/>`), 'fade'), 'shimmer', -k / p.shares.length)] : []), ...set(facts.rolePct(s, p.role), 'mono', MIN_TEXT, x, base - scaled(s.pct, 100, room) - 30, tone.ink).nodes, ...set(s.role.toUpperCase(), 'mono', MIN_TEXT, x, labels, main ? tone.hot : tone.ink).nodes];
          }),
        ];
      });
    },
  });
}

/** 24. The bill: the toll. */
function powerBill(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'spend');
  const { inks } = input.kit;
  const story = input.format === 'story';
  return panel(card, input, {
    ground: 'steel', title: 'The Toll', big: { value: d.total, count: true, max: 230 }, ...facts.bill(d), note: card.footer,
    art: (area) => {
      const rows = story || !d.rows.length ? [...d.rows, { label: 'total', value: d.total }] : d.rows;
      const gap = 16;
      const row = Math.min(190, (area.height - gap * (rows.length - 1)) / rows.length);
      const top = area.y + (area.height - row * rows.length - gap * (rows.length - 1)) / 2;
      return rows.flatMap((r, i) => {
        const y = top + i * (row + gap);
        const last = r.label === 'total';
        const size = Math.min(row * 0.34, fitType(r.value, 'mega', area.width * 0.48, 60));
        return [withAnim(box(area.x, y, area.width, row, { backgroundColor: last ? inks.blood : inks.black }), 'fade'), ...label(r.label, area.width * 0.4, Math.min(44, row * 0.34), area.x + 30, y + row / 2, inks.bone), moving(set(r.value, 'mega', size, area.x + area.width - 30, y + (row - inkHeight(r.value, 'mega', size)) / 2, last ? inks.bone : inks.red, 'right'), 'step', -i / rows.length)];
      });
    },
  });
}

/** 25. The project that took the most out of you: its weeks, as a step curve. */
function magnumOpus(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'magnum-opus');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const f = facts.opus(d);
  return panel(card, input, {
    ground: 'black', title: 'Magnum Opus', big: { value: n(d.commits), count: true }, label: f.label, said: f.said, note: d.note, key: f.key,
    art: (area, tone) => {
      const named = d.title ? paragraph(d.title, 'typed', story ? 52 : 32, area.x, area.y, area.width, story ? 2 : 1, { color: inks.red, leading: 1.15 }) : null;
      const y = named ? named.bottom + (story ? 32 : 14) : area.y;
      const plot = { ...area, y, height: area.y + area.height - 40 - y };
      const slot = area.width / Math.max(6, d.weekly.length);
      const left = (area.width - slot * d.weekly.length) / 2;
      return [
        drawing(plot, grid(plot, tone.dim, 10, 6)),
        ...comeOn(plot, d.weekly.map((v, i) => { const h = scaled(v, f.peak, plot.height, input.progress); const x = left + slot * i; return h ? `<g ${mark('week', h)}><rect x="${r1(x)}" y="${r1(plot.height - h)}" width="${r1(slot + 0.5)}" height="${r1(h)}" fill="${v === f.peak ? inks.red : inks.bone}"/></g>` : ''; }), { layers: 4 }),
        ...(named?.nodes ?? []), ...set(d.first.toUpperCase(), 'mono', MIN_TEXT, area.x, area.y + area.height - 22, tone.ink).nodes, ...set(f.last.toUpperCase(), 'mono', MIN_TEXT, area.x + area.width, area.y + area.height - 22, tone.ink, 'right').nodes,
      ];
    },
  });
}

/** 28. The tracks, as a setlist. */
function queue(card: Card, input: MetalInput): Scene {
  const d = dataOf(card, 'back-cover');
  return panel(card, input, {
    ground: 'bone', title: 'The Setlist', big: null, said: `That's the record, ${card.place!.year}. Now make your own.`, note: 'all commits reserved',
    art: (area, tone) => {
      const slot = Math.min(150, area.height / Math.max(1, d.tracks.length));
      const top = area.y + (area.height - slot * d.tracks.length) / 2;
      return d.tracks.flatMap((t, i) => {
        const mid = top + slot * (i + 0.5);
        const no = String(i + 1).padStart(2, '0');
        return [box(area.x, top + slot * i, area.width, 4, { backgroundColor: tone.ink }), moving(set(no, 'mega', 34, area.x, mid - inkHeight(no, 'mega', 34) / 2, tone.hot), 'step', -i / d.tracks.length), ...label(t, area.width - 120, Math.min(52, slot * 0.46), area.x + 110, mid, tone.ink)].map((x) => withAnim(x, 'fade'));
      });
    },
  });
}

export const METAL_CARDS: MetalScenes = {
  hero: signal, credits: patchBay, 'biggest-day': peakTime, 'golden-hour': sync, 'night-owl': afterhours, streak: vigil, genre: waveforms, areas: homeAddress, projects: warehouse, lines: readWrite, 'opening-closing': powerOnOff, remixes: rewind, 'b-sides': dropped,
  tickets: accessPass, cycle: latency, 'bug-feature': noiseSignal, reviews: pings, orchestra: polyphony, 'hours-with': uptime, 'studio-time': runtime, factory: automation, discography: newModules, prompts: commandLine, 'band-roles': theRig, spend: powerBill,
  'magnum-opus': magnumOpus, 'back-cover': queue,
};
