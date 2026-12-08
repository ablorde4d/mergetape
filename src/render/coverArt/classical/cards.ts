import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import * as facts from '../facts.js';
import { dataOf, n } from '../frame.js';
import { moving } from '../loops.js';
import { comeOn, eachOf, mark, pack, partOf, r1, scaled } from '../marks.js';
import { box, drawing, MIN_TEXT, paragraph, ringArc, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, textWidth } from '../type.js';
import { cap, singleCaption } from '../words.js';
import { laurel, pipes } from './cover.js';
import { hatch, label, LEAF, LINE, listing, MONTH_NAMES, on, program, set, swatch, type Area, type ClassicalInput, type ClassicalScenes, type Scene } from './frame.js';

/** Every card but the musician and the program. Engravings on the centre line, sized by the card's numbers. */
const part = (p: number) => Math.min(1, p);
const hourMarks = (area: Area, y: number, ink: string): Node[] => ([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, t]) => set(t, 'mono', MIN_TEXT, area.x + (area.width / 24) * h, y, ink).nodes);

/** 1. The single: an organ with a pipe a month. */
function overture(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'hero');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.monthly);
  const any = d.monthly.length === 12 && peak > 0;
  return program(card, input, {
    ground: 'ivory', title: 'OVERTURE', big: { value: n(d.commits), count: true }, label: d.commits === 1 ? 'commit' : 'commits', said: singleCaption(d), note: card.footer, key: any ? 'a pipe a month: the taller, the busier' : null,
    art: (area) => {
      if (!any) return [drawing(area, laurel(area.width / 2, area.height * 0.46, Math.min(area.height * 0.4, 300), 9, inks.green, inks.green))];
      const room = { ...area, height: area.height - 44 };
      return [...comeOn(room, pipes(d.monthly, room, peak, input.progress, inks, 'month'), { defs: hatch(inks.ink, 7, 2) }), box(area.x, area.y + room.height, area.width, 5, { backgroundColor: inks.ink }), ...d.monthly.flatMap((v, i) => set(MONTH_NAMES[i]![0]!, 'mono', MIN_TEXT, area.x + (area.width / 12) * (i + 0.5), area.y + area.height - 24, v === peak ? inks.burgundy : inks.ink, 'center').nodes)];
    },
  });
}

/** 2. The credits: a crescendo a name, as long as its share. */
function soloists(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'credits');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'navy', title: 'THE SOLOISTS', big: null, ...facts.credits(card, d), key: 'a crescendo right across the page would be every commit',
    art: (area) => {
      const list = d.shares.slice(0, 7);
      const slot = Math.min(220, area.height / Math.max(1, list.length));
      const top = area.y + (area.height - slot * list.length) / 2;
      const size = Math.min(input.format === 'story' ? 62 : 40, slot * 0.44);
      return list.flatMap((r, i) => {
        const y = top + i * slot;
        const share = set(r.label, 'figures', size * 0.8, area.x + area.width, y, inks.gilt, 'right');
        const w = scaled(r.share, 1, area.width, input.progress);
        const h = Math.max(10, slot * 0.3);
        return [
          ...label(r.name, area.width - share.width - 30, size, area.x, y + size * 0.36, inks.ivory), ...share.nodes,
          withLoop(withAnim(drawing({ x: area.x, y: y + slot * 0.54, width: area.width, height: h + 4 }, `<path ${mark('share', w)} d="M0 ${r1(h / 2 + 2)}L${r1(w)} 2V${r1(h + 2)}Z" fill="${i % 2 ? inks.pale : inks.gilt}"/>`), 'fill'), 'shimmer', -i / list.length),
        ];
      });
    },
  });
}

/** 3. The biggest day: a temple front, with a column a day. */
function fortissimo(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'biggest-day');
  const { inks } = input.kit;
  const f = facts.bigDay(d);
  return program(card, input, {
    ground: 'ivory', title: 'FORTISSIMO', at: 'below', big: { value: n(d.commits), count: true }, label: f.label, said: `${f.when} No day was grander.`, note: card.footer, key: 'a column a day, as tall as its commits',
    art: (area) => {
      const base = area.height - (d.week.length ? 48 : 12);
      const slot = area.width / f.week.length;
      const w = Math.min(slot * 0.72, 220);
      const columns = f.week.map((x, i) => {
        const h = scaled(x.commits, f.peak, base, input.progress);
        if (!h) return '';
        const [cx, top] = [slot * (i + 0.5), base - h];
        const cap = Math.min(26, h * 0.2);
        const shaft = w * 0.74;
        const body = x.peak ? inks.burgundy : inks.pale;
        return `<g ${mark('day', h)}><rect x="${r1(cx - w / 2)}" y="${r1(top)}" width="${r1(w)}" height="${r1(cap)}" fill="${body}" stroke="${inks.ink}" stroke-width="2"/><rect x="${r1(cx - w / 2)}" y="${r1(base - cap)}" width="${r1(w)}" height="${r1(cap)}" fill="${body}" stroke="${inks.ink}" stroke-width="2"/><rect x="${r1(cx - shaft / 2)}" y="${r1(top + cap)}" width="${r1(shaft)}" height="${r1(Math.max(0, h - cap * 2))}" fill="${body}" stroke="${inks.ink}" stroke-width="2"/>${[0.2, 0.4, 0.6, 0.8].map((k) => `<rect x="${r1(cx - shaft / 2 + shaft * k - 2)}" y="${r1(top + cap + 4)}" width="4" height="${r1(Math.max(0, h - cap * 2 - 8))}" fill="${x.peak ? inks.gilt : inks.bronze}" fill-opacity=".7"/>`).join('')}</g>`;
      });
      return [...comeOn(area, columns), box(area.x, area.y + base, area.width, 8, { backgroundColor: inks.ink }), ...(d.week.length ? f.week.flatMap((x, i) => set(x.day.toUpperCase(), 'mono', MIN_TEXT, area.x + slot * (i + 0.5), area.y + base + 26, x.peak ? inks.burgundy : inks.ink, 'center').nodes) : [])];
    },
  });
}

/** 4. The hour you commit most: harp strings, one an hour. */
function goldenHour(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'golden-hour');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.hourly);
  return program(card, input, {
    ground: 'green', title: 'THE GOLDEN HOUR', big: { value: card.big.toUpperCase() }, label: 'when you peak', ...facts.peakHour(d), key: peak ? 'a string an hour, as long as its commits' : null,
    art: (area) => {
      if (!peak) return [drawing(area, laurel(area.width / 2, area.height * 0.46, Math.min(area.height * 0.4, 300), 9, inks.gilt, inks.gilt))];
      const base = area.height - 48;
      const slot = area.width / 24;
      const strings = d.hourly.map((v, i) => {
        const h = scaled(v, peak, base, input.progress);
        const x = slot * (i + 0.5);
        const r = Math.min(11, h / 2);
        return h ? `<g ${mark('hour', h)}><rect x="${r1(x - (i === d.hour ? 6 : 2.5))}" y="${r1(base - h)}" width="${i === d.hour ? 12 : 5}" height="${r1(h)}" fill="${i === d.hour ? inks.gilt : inks.ivory}"/><circle cx="${r1(x)}" cy="${r1(base - h + r)}" r="${r1(r)}" fill="${i === d.hour ? inks.gilt : inks.ivory}"/></g>` : '';
      });
      return [...comeOn(area, strings, { layers: 4 }), box(area.x, area.y + base, area.width, 10, { backgroundColor: inks.gilt }), ...hourMarks(area, area.y + base + 26, inks.ivory)];
    },
  });
}

/** 5. Commits between midnight and 5 AM: an avenue of cypresses by moonlight. */
function nocturne(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'night-owl');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.hourly);
  return program(card, input, {
    ground: 'navy', title: 'NOCTURNE', at: 'below', big: { value: n(d.commits), count: true }, ...facts.lateNight(d), key: peak ? 'a tree an hour; gold is midnight to 5 AM' : null,
    art: (area) => {
      const base = area.height - (peak ? 48 : 0);
      const slot = area.width / 24;
      // The moon has the sky to itself: no tree reaches it.
      const r = Math.min(80, base * 0.13);
      const room = peak ? base - r * 2 - 20 : base;
      const trees = d.hourly.map((v, i) => {
        const h = scaled(v, peak, room, input.progress);
        if (!h) return '';
        const [x, top, w] = [slot * (i + 0.5), base - h, slot * 0.84];
        const trunk = Math.min(14, h * 0.15);
        return `<g ${mark(i < 5 ? 'late' : 'hour', h)} fill="${i < 5 ? inks.gilt : '#6d7fa6'}"><path d="M${r1(x)} ${r1(top)}C${r1(x + w * 0.5)} ${r1(top + h * 0.3)} ${r1(x + w * 0.62)} ${r1(base - trunk - h * 0.1)} ${r1(x)} ${r1(base - trunk)}C${r1(x - w * 0.62)} ${r1(base - trunk - h * 0.1)} ${r1(x - w * 0.5)} ${r1(top + h * 0.3)} ${r1(x)} ${r1(top)}Z"/><rect x="${r1(x - 2)}" y="${r1(base - trunk - 1)}" width="4" height="${r1(trunk + 1)}"/></g>`;
      });
      return [withLoop(drawing({ x: area.x + area.width / 2 - r, y: area.y, width: r * 2, height: r * 2 }, `<circle cx="${r1(r)}" cy="${r1(r)}" r="${r1(r)}" fill="${inks.ivory}"/>`), 'breathe'), ...comeOn(area, trees), ...(peak ? [box(area.x, area.y + base, area.width, 5, { backgroundColor: inks.ivory }), ...hourMarks(area, area.y + base + 22, inks.ivory)] : [])];
    },
  });
}

/** 6. The longest run of days: the same note, day after day. */
function ostinato(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'streak');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'ivory', title: 'OSTINATO', big: { value: n(d.days), count: true }, ...facts.streak(d), key: 'a note a day',
    art: (area) => {
      // As few staves as let every note stand apart.
      let staves = 1;
      const per = () => Math.ceil(d.days / staves);
      while (area.width / per() < Math.min(60, (area.height / staves) * 0.2) && staves < 12) staves++;
      const slot = area.height / staves;
      const gap = Math.min(slot * 0.14, 30);
      const step = Math.min(area.width / per(), 110);
      const lines = Array.from({ length: staves }, (_, s) => Array.from({ length: 5 }, (_, k) => `<rect x="0" y="${r1(slot * (s + 0.5) + (k - 2) * gap - 1)}" width="${area.width}" height="2" fill="${inks.ink}" fill-opacity=".55"/>`).join('')).join('');
      const notes = Array.from({ length: d.days }, (_, i) => {
        const s = Math.floor(i / per());
        const here = Math.min(per(), d.days - s * per());
        const x = (area.width - here * step) / 2 + ((i % per()) + 0.5) * step;
        const rise = [0, 1, 2, 1][i % 4]!;
        const y = slot * (s + 0.5) + gap * (1 - rise * 0.5);
        const rx = Math.min(step * 0.4, gap * 0.62);
        return `<g ${mark('streak')} fill="${i % 4 === 0 ? inks.burgundy : inks.ink}"><ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(rx * 0.74)}" transform="rotate(-20 ${r1(x)} ${r1(y)})"/><rect x="${r1(x + rx * 0.72)}" y="${r1(y - gap * 2.6)}" width="${r1(Math.max(1.5, rx * 0.2))}" height="${r1(gap * 2.6)}"/></g>`;
      });
      return [drawing(area, lines), ...comeOn(area, notes, { layers: 4 })];
    },
  });
}

/** 7. The kinds of commit you make: a fan, opened to each one's share. */
function theTheme(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'genre');
  const { inks } = input.kit;
  const f = facts.kinds(d);
  const looks = [inks.gilt, inks.ivory, inks.green, inks.navy];
  return program(card, input, {
    ground: 'burgundy', title: 'THE THEME', big: { value: d.top, max: 240 }, label: 'is what you play most', said: f.said, note: f.note, key: 'the whole fan is all your changes',
    art: (area) => {
      const rows = Math.ceil(f.labels.length / 2);
      const line = input.format === 'story' ? 56 : 38;
      const below = rows * line + 10;
      const r = Math.min(area.width / 2, area.height - below - 10);
      const [cx, cy] = [area.width / 2, (area.height - below + r) / 2];
      const at = (t: number, q: number) => `${r1(cx - q * Math.cos(Math.PI * t))} ${r1(cy - q * Math.sin(Math.PI * t))}`;
      const blade = (from: number, to: number, ink: string, tag = '') => `<path ${tag} d="M${at(from, r * 0.3)}L${at(from, r)}A${r1(r)} ${r1(r)} 0 0 1 ${at(to, r)}L${at(to, r * 0.3)}A${r1(r * 0.3)} ${r1(r * 0.3)} 0 0 0 ${at(from, r * 0.3)}Z" fill="${ink}"/>`;
      let from = 0;
      const blades = d.rows.map((row, i) => { const to = Math.min(1, from + row.pct / 100); const out = to > from ? blade(from, to, looks[i % 4]!, mark('kind', (to - from) * 1000)) : ''; from = to; return out; });
      const folds = Array.from({ length: 21 }, (_, i) => `M${at(i / 20, r * 0.3)}L${at(i / 20, r)}`).join('');
      const size = input.format === 'story' ? 44 : 32;
      return [
        drawing(area, blade(0, 1, '#8b3a49')), ...comeOn(area, blades, { layers: 4 }), drawing(area, `<path d="${folds}" stroke="${inks.burgundy}" stroke-width="3" fill="none"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.05)}" fill="${inks.gilt}"/><path d="M${r1(cx)} ${r1(cy)}L${at(0, r * 0.3)}M${r1(cx)} ${r1(cy)}L${at(0.25, r * 0.3)}M${r1(cx)} ${r1(cy)}L${at(0.5, r * 0.3)}M${r1(cx)} ${r1(cy)}L${at(0.75, r * 0.3)}M${r1(cx)} ${r1(cy)}L${at(1, r * 0.3)}" stroke="${inks.gilt}" stroke-width="5"/>`),
        ...f.labels.flatMap((word, i) => { const x = area.x + (i % 2) * (area.width / 2) + 20; const mid = area.y + area.height - below + 14 + (Math.floor(i / 2) + 0.5) * line; return [swatch(x, mid - 14, 28, looks[i % 4]!, inks.ivory), ...label(word, area.width / 2 - 70, size, x + 44, mid, inks.ivory)]; }),
      ];
    },
  });
}

/** Your top-level folders (from the standard level): the floors of a townhouse. */
function residence(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'areas');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'green', title: 'THE RESIDENCE', big: null, said: 'The folder you touched most has the grandest floor.', note: card.footer,
    art: (area) => {
      const roof = Math.min(170, area.height * 0.18);
      const list = d.rows.slice(0, Math.max(1, Math.min(8, Math.floor((area.height - roof) / 84) - 1)));
      const unit = Math.min(190, (area.height - roof) / (list.length + 0.8));
      const top = (area.height - roof - unit * (list.length + 0.8)) / 2;
      let y = top + roof;
      const floors = list.map((r, i) => { const h = unit * (i ? 1 : 1.8); const at = { r, y, h }; y += h; return at; });
      return [
        ...comeOn(area, [`<path d="M20 ${r1(top + roof)}L${r1(area.width / 2)} ${r1(top)}L${area.width - 20} ${r1(top + roof)}Z" fill="${inks.ivory}" stroke="${inks.gilt}" stroke-width="6"/><circle cx="${r1(area.width / 2)}" cy="${r1(top + roof * 0.66)}" r="${r1(roof * 0.17)}" fill="${inks.burgundy}"/>`, ...floors.map((q, i) => `<rect x="${i ? 44 : 30}" y="${r1(q.y)}" width="${area.width - (i ? 88 : 60)}" height="${r1(q.h - 8)}" fill="${i ? inks.ivory : inks.gilt}"/>`)]),
        ...floors.flatMap((q, i) => { const size = Math.max(MIN_TEXT, Math.min((q.h - 8) * 0.5, fitType(q.r.name, 'figures', area.width - 150, i ? 62 : 110))); const name = cutType(q.r.name, 'figures', size, area.width - 150); return set(name, 'figures', size, area.x + area.width / 2, area.y + q.y + (q.h - 8 - inkHeight(name, 'figures', size)) / 2, inks.ink, 'center').nodes; }),
      ];
    },
  });
}

/** 8. Your projects: a laurel leaf each. */
function collectedWorks(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'projects');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const shown = d.rows.slice(0, story ? 5 : 3);
  const line = story ? 68 : 50;
  const each = eachOf(d.total, 60);
  const tone = on(inks, 'ivory');
  return program(card, input, {
    ground: 'ivory', title: 'COLLECTED WORKS', big: story ? { value: n(d.total), count: true, max: 190 } : null, ...(story ? { label: d.total === 1 ? 'album' : 'albums' } : {}), said: story ? 'Where your year went.' : `${n(d.total)} ${d.total === 1 ? 'album' : 'albums'}. Where your year went.`, note: card.footer,
    key: each === 1 ? 'a leaf a project' : `a leaf for every ${each} projects`, list: { height: shown.length * line, draw: (area) => listing(shown, area, tone, line) },
    art: (area) => {
      const count = Math.ceil(d.total / each);
      // A branch along the middle, leaves paired above and below it.
      const pairs = Math.ceil(count / 2);
      const step = Math.min(area.width / (pairs + 0.6), 150);
      const long = Math.min(area.height * 0.46, step * 1.5);
      const left = (area.width - step * pairs) / 2;
      const mid = area.height / 2;
      const leaves = Array.from({ length: count }, (_, i) => {
        const [x, up] = [left + step * (Math.floor(i / 2) + 0.3), i % 2 === 0];
        const leaf = `<path ${mark('project')} d="${LEAF}" fill="${i < shown.length ? inks.burgundy : inks.green}" transform="translate(${r1(x)} ${r1(mid)}) rotate(${up ? 34 : 146}) scale(${(long / 100).toFixed(4)})"/>`;
        return partOf(i === count - 1 ? d.total / each - i : 1, { x: x - long * 0.2, y: up ? mid - long : mid, width: long, height: long }, leaf);
      });
      return [drawing(area, `<rect x="${r1(left - 10)}" y="${r1(mid - 3)}" width="${r1(step * pairs + 20)}" height="6" rx="3" fill="${inks.bronze}"/>`), ...comeOn(area, leaves)];
    },
  });
}

/** 9. Lines written against lines deleted: two quills on one scale. */
function counterpoint(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'lines');
  const { inks } = input.kit;
  const f = facts.lines(d);
  return program(card, input, {
    ground: 'navy', title: 'COUNTERPOINT', big: { value: n(d.written), count: true }, label: f.label, said: f.said, note: card.footer, key: 'both quills are on one scale',
    art: (area) => {
      const peak = Math.max(1, d.written, d.deleted);
      const slot = area.height / 2;
      const tall = Math.min(150, slot - 80);
      return ([['written', d.written, inks.gilt], ['cut', d.deleted, inks.ivory]] as const).flatMap(([word, v, ink], i) => {
        const w = scaled(v, peak, area.width, input.progress);
        const y = slot * i + (slot - tall - 60) / 2;
        const m = y + tall / 2;
        // A short quill is a small one: the vane narrows with the length.
        const vane = Math.min(tall, w * 0.3);
        const [up, down] = [m - vane / 2, m + vane / 2];
        const stem = Math.min(8, w * 0.03 + 1);
        const nib = Math.min(w * 0.24, 150);
        const feather = `<path d="M${r1(w)} ${r1(m)}C${r1(w * 0.9)} ${r1(up - 4)} ${r1(nib + (w - nib) * 0.4)} ${r1(up)} ${r1(nib)} ${r1(m)}C${r1(nib + (w - nib) * 0.4)} ${r1(down)} ${r1(w * 0.9)} ${r1(down + 4)} ${r1(w)} ${r1(m)}Z" fill="${ink}"/><path d="M0 ${r1(m)}L${r1(nib * 0.3)} ${r1(m - stem)}H${r1(w * 0.94)}V${r1(m + 2)}H${r1(nib * 0.3)}Z" fill="${i ? inks.gilt : inks.ivory}"/>${w > 300 ? Array.from({ length: 9 }, (_, k) => { const x = nib + (w - nib) * (0.2 + k * 0.08); return `<path d="M${r1(x)} ${r1(m - 8)}l${r1(tall * 0.3)} ${r1(-tall * 0.28)}M${r1(x)} ${r1(m + 2)}l${r1(tall * 0.3)} ${r1(tall * 0.28)}" stroke="${inks.navy}" stroke-width="3"/>`; }).join('') : ''}`;
        return [...(w ? [withLoop(withAnim(drawing(area, `<g ${mark('line', w)}>${w > 14 ? feather : `<rect x="0" y="${r1(y)}" width="${r1(w)}" height="${r1(tall)}" fill="${ink}"/>`}</g>`), 'fade'), 'shimmer', -i / 2)] : []), ...label(`${n(v)} ${word}`, area.width, 48, area.x + area.width / 2, area.y + y + tall + 36, inks.ivory, 'center')];
      });
    },
  });
}

/** 10. The first and last commits of the year: two cameos. */
function preludeFinale(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'opening-closing');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'burgundy', title: 'PRELUDE & FINALE', big: null, said: 'Your first and last commits of the year.', note: card.footer,
    art: (area) => {
      const story = input.format === 'story';
      const subjects = !!(d.opening.subject || d.closing.subject);
      const words = subjects ? 90 : 0;
      const w = story ? Math.min(area.width, 620) : area.width / 2 - 14;
      const slotH = story ? area.height / 2 : area.height;
      const h = Math.min(slotH - 24 - words, w * 0.86);
      return ([['PRELUDE', d.opening], ['FINALE', d.closing]] as const).flatMap(([word, m], i) => {
        const cx = story ? area.x + area.width / 2 : area.x + area.width * (i ? 0.75 : 0.25);
        const top = area.y + (story ? i * slotH : 0) + (slotH - h - words) / 2;
        const size = fitType(m.date, 'figures', w * 0.68, story ? 120 : 84);
        const mid = top + h / 2;
        return [
          ...comeOn({ x: cx - w / 2, y: top, width: w, height: h }, [`<ellipse cx="${r1(w / 2)}" cy="${r1(h / 2)}" rx="${r1(w / 2 - 4)}" ry="${r1(h / 2 - 4)}" fill="${inks.gilt}"/><ellipse cx="${r1(w / 2)}" cy="${r1(h / 2)}" rx="${r1(w / 2 - 20)}" ry="${r1(h / 2 - 20)}" fill="${inks.ivory}"/><ellipse cx="${r1(w / 2)}" cy="${r1(h / 2)}" rx="${r1(w / 2 - 30)}" ry="${r1(h / 2 - 30)}" fill="none" stroke="${inks.bronze}" stroke-width="2.5"/>`]),
          ...set(word, 'capitals', story ? 38 : 28, cx, mid - inkHeight(m.date, 'figures', size) / 2 - (story ? 64 : 46), inks.burgundy, 'center').nodes, ...set(m.date, 'figures', size, cx, mid - inkHeight(m.date, 'figures', size) / 2, inks.ink, 'center').nodes, ...set(m.time, 'mono', MIN_TEXT, cx, mid + inkHeight(m.date, 'figures', size) / 2 + (story ? 32 : 22), inks.ink, 'center').nodes,
          ...(m.subject ? paragraph(m.subject, 'mono', MIN_TEXT, cx, top + h + 18, story ? area.width : w - 10, 2, { color: inks.ivory, align: 'center', leading: 1.3 }).nodes : []),
        ];
      });
    },
  });
}

/** 11. Reverts: the sign that sends you back to the start. */
function daCapo(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'remixes');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'ivory', title: 'DA CAPO', at: 'below', big: { value: n(d.count), count: true }, label: d.count === 1 ? 'change undone' : 'changes undone', said: 'Back to the beginning, and again.', note: `reverts: ${card.footer}`,
    art: (area) => {
      const h = Math.min(area.height, 620);
      const top = (area.height - h) / 2;
      const gap = h / 5;
      const x = area.width / 2 + h * 0.18;
      return [
        drawing(area, Array.from({ length: 5 }, (_, k) => `<rect x="0" y="${r1(top + gap * (k + 0.5) - 2)}" width="${area.width}" height="4" fill="${inks.ink}" fill-opacity=".6"/>`).join('')),
        ...comeOn(area, [`<rect x="${r1(x)}" y="${r1(top + gap * 0.5)}" width="${r1(h * 0.1)}" height="${r1(gap * 4)}" fill="${inks.burgundy}"/><rect x="${r1(x - h * 0.08)}" y="${r1(top + gap * 0.5)}" width="${r1(h * 0.025)}" height="${r1(gap * 4)}" fill="${inks.burgundy}"/>`, `<circle cx="${r1(x - h * 0.2)}" cy="${r1(top + gap * 2)}" r="${r1(gap * 0.24)}" fill="${inks.burgundy}"/><circle cx="${r1(x - h * 0.2)}" cy="${r1(top + gap * 3)}" r="${r1(gap * 0.24)}" fill="${inks.burgundy}"/>`]),
      ];
    },
  });
}

/** 12. Pull requests closed without merging: an unfinished page each. */
function unfinished(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'b-sides');
  const { inks } = input.kit;
  const f = facts.closed(d);
  const each = eachOf(d.count, 100);
  return program(card, input, {
    ground: 'green', title: 'UNFINISHED', big: { value: n(d.count), count: true }, label: f.label, said: 'Some pieces stay in the drawer.', note: f.note, key: each === 1 ? 'a page a pull request' : `a page for every ${each} pull requests`,
    art: (area) => {
      const count = Math.ceil(d.count / each);
      const spot = pack(count, area, 1.28, 230);
      const [w, h] = [spot.size * 0.82, spot.size * 1.1];
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const at = spot.at(i);
        const [x, y] = [at.x - w / 2, at.y - h / 2];
        // Two lines written, the rest blank.
        const staves = [0.18, 0.42, 0.66, 0.88].map((k, s) => `<rect x="${r1(x + w * 0.12)}" y="${r1(y + h * k)}" width="${r1(w * 0.76)}" height="${r1(Math.max(1, h * 0.015))}" fill="${inks.bronze}"/>${s < 2 ? [0.2, 0.36, 0.52, 0.68].slice(0, s ? 2 : 4).map((q) => `<circle cx="${r1(x + w * q)}" cy="${r1(y + h * (k - 0.03 + ((q * 100) % 3) * 0.015))}" r="${r1(w * 0.045)}" fill="${inks.ink}"/>`).join('') : ''}`).join('');
        return partOf(i === count - 1 ? d.count / each - i : 1, { x, y, width: w, height: h }, `<g ${mark('closed')}><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${inks.ivory}"/>${staves}</g>`);
      }), { mix: true });
    },
  });
}

/** 13. Tickets finished: at the box office. */
function boxOffice(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'tickets');
  const { inks } = input.kit;
  const f = facts.tickets(d);
  const list = input.format === 'story' ? d.projects.slice(0, 4) : [];
  return program(card, input, {
    ground: 'burgundy', title: 'THE BOX OFFICE', big: { value: n(d.completed), count: true, max: 240 }, label: f.label, said: f.said, note: card.footer, ...(list.length ? { list: { height: list.length * LINE, draw: (area: Area) => listing(list.map((p) => ({ name: p.name, share: n(p.tickets) })), area, on(inks, 'burgundy')) } } : {}),
    art: (area) => {
      const h = Math.min(260, area.height - 20);
      const w = Math.min(area.width, h * 2.7);
      const [x, y] = [(area.width - w) / 2, (area.height - h) / 2];
      const size = fitType('ORCHESTRA', 'capitals', w * 0.6, h * 0.26);
      const [cx, top] = [area.x + area.width / 2, area.y + y];
      return [
        ...comeOn(area, [`<path d="M${r1(x + 30)} ${r1(y)}H${r1(x + w - 30)}A30 30 0 0 0 ${r1(x + w)} ${r1(y + 30)}V${r1(y + h - 30)}A30 30 0 0 0 ${r1(x + w - 30)} ${r1(y + h)}H${r1(x + 30)}A30 30 0 0 0 ${r1(x)} ${r1(y + h - 30)}V${r1(y + 30)}A30 30 0 0 0 ${r1(x + 30)} ${r1(y)}Z" fill="${inks.ivory}"/><path d="M${r1(x + 44)} ${r1(y + 16)}H${r1(x + w - 44)}M${r1(x + 44)} ${r1(y + h - 16)}H${r1(x + w - 44)}M${r1(x + 16)} ${r1(y + 44)}V${r1(y + h - 44)}M${r1(x + w - 16)} ${r1(y + 44)}V${r1(y + h - 44)}" stroke="${inks.gilt}" stroke-width="5"/>`]),
        ...set('ADMIT THE BEARER', 'mono', MIN_TEXT, cx, top + h * 0.2, inks.ink, 'center').nodes, ...set('ORCHESTRA', 'capitals', size, cx, top + h * 0.5 - inkHeight('ORCHESTRA', 'capitals', size) / 2, inks.burgundy, 'center').nodes, ...set(`SEASON ${card.place!.year}`, 'mono', MIN_TEXT, cx, top + h * 0.8 - 18, inks.ink, 'center').nodes,
      ];
    },
  });
}

const DAYS = 28;
/** 14. How long a ticket takes: measures on a score, one a day. */
function measures(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'cycle');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'ivory', title: 'COUNTING MEASURES', big: { value: card.big.toLowerCase(), max: 220 }, label: 'from ticket to done', said: `${cap(card.caption)}.`, note: card.footer, key: d.days <= DAYS ? `a measure a day: the filled ones are the days it takes, out of ${DAYS}` : `the first ${DAYS} days`,
    art: (area) => {
      const rows = 4;
      const slot = area.height / rows;
      const tall = Math.min(slot * 0.68, 120);
      const w = area.width / 7;
      const at = (i: number) => [(i % 7) * w, slot * (Math.floor(i / 7) + 0.5) - tall / 2] as const;
      const score = Array.from({ length: rows }, (_, r) => `${[0, 1, 2, 3, 4].map((k) => `<rect x="0" y="${r1(slot * (r + 0.5) - tall / 2 + (tall * k) / 4 - 1)}" width="${area.width}" height="2" fill="${inks.ink}" fill-opacity=".5"/>`).join('')}${Array.from({ length: 8 }, (_, k) => `<rect x="${r1(Math.min(area.width - 4, k * w))}" y="${r1(slot * (r + 0.5) - tall / 2)}" width="4" height="${r1(tall)}" fill="${inks.ink}"/>`).join('')}`).join('');
      const used = Array.from({ length: DAYS }, (_, i) => Math.max(0, Math.min(1, d.days - i)));
      return [...comeOn(area, used.map((s, i) => (s > 0 ? `<rect ${mark('workday', s)} x="${r1(at(i)[0] + 2)}" y="${r1(at(i)[1])}" width="${r1((w - 2) * s)}" height="${r1(tall)}" fill="${inks.burgundy}"/>` : '')).filter(Boolean), { layers: 4 }), drawing(area, score)];
    },
  });
}

/** 15. Bugs against features: a moon and a sun, each as big as its count. */
function minorMajor(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'bug-feature');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'navy', title: 'MINOR & MAJOR', at: 'below', big: { value: `${n(d.bugs)} : ${n(d.features)}`, max: 230 }, label: 'bugs fixed : features shipped', said: d.bugs === 0 ? 'No bugs. All in a major key.' : d.features === 0 ? 'All bugs. The major key can wait.' : `${cap(d.bugShare!)} bugs. The rest was new music.`, note: card.footer, key: 'each is as big as its count',
    art: (area) => {
      const peak = Math.max(d.bugs, d.features);
      const [a, b] = [d.bugs, d.features].map((v) => Math.sqrt(v / peak)) as [number, number];
      const gap = a && b ? 40 : 0;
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
          ? `<g ${mark('bugs', r)}><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${inks.ivory}"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.92)}" fill="url(#hatch)"/><path d="M${r1(cx - r * 0.1)} ${r1(cy - r * 0.9)}A${r1(r * 0.9)} ${r1(r * 0.9)} 0 0 0 ${r1(cx - r * 0.1)} ${r1(cy + r * 0.9)}A${r1(r * 1.1)} ${r1(r * 1.1)} 0 0 1 ${r1(cx - r * 0.1)} ${r1(cy - r * 0.9)}Z" fill="${inks.ivory}"/></g>`
          : `<g ${mark('features', r)}><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${inks.gilt}"/>${Array.from({ length: 24 }, (_, i) => `<path d="M${r1(cx - r * 0.05)} ${r1(cy - r * 0.64)}L${r1(cx)} ${r1(cy - r * 0.95)}L${r1(cx + r * 0.05)} ${r1(cy - r * 0.64)}Z" fill="${inks.burgundy}" transform="rotate(${i * 15} ${r1(cx)} ${r1(cy)})"/>`).join('')}<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.54)}" fill="none" stroke="${inks.burgundy}" stroke-width="${r1(Math.max(1, r * 0.03))}"/></g>`);
        const half = textWidth(word, 'mono', 28) / 2;
        words.push(...set(word, 'mono', 28, area.x + Math.min(area.width - half, Math.max(half, cx)), area.y + base + 20, inks.ivory, 'center').nodes);
        x += r * 2 + gap;
      }
      return [...comeOn(area, out, { defs: hatch(inks.navy, 9, 2.4) }), ...words];
    },
  });
}

/** 16. Other people's pull requests you reviewed: opera glasses. */
function inTheAudience(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'reviews');
  const { inks } = input.kit;
  const f = facts.reviews(d, 100);
  return program(card, input, {
    ground: 'burgundy', title: 'IN THE AUDIENCE', big: { value: n(d.given), count: true }, label: f.label, said: d.given === 0 ? f.by! : [`You were there for ${d.given === 1 ? "someone else's premiere" : "other people's premieres"}.`, f.by].filter(Boolean).join(' '), note: card.footer,
    key: d.given === 0 ? null : f.each === 1 ? 'a pair of opera glasses a pull request' : `a pair of opera glasses for every ${f.each} pull requests`,
    art: (area) => {
      if (!d.given) return [drawing(area, laurel(area.width / 2, area.height * 0.46, Math.min(area.height * 0.4, 260), 9, inks.gilt, inks.gilt))];
      const count = Math.ceil(d.given / f.each);
      const spot = pack(count, area, 0.8, 320);
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const k = (spot.size * 0.86) / 100;
        return partOf(i === count - 1 ? d.given / f.each - i : 1, { x: x - 50 * k, y: y - 40 * k, width: 100 * k, height: 80 * k }, `<g ${mark('review')} transform="translate(${r1(x)} ${r1(y)}) scale(${k.toFixed(4)})"><path d="M-40 -30H-14L-6 30H-48Z" fill="${inks.gilt}"/><path d="M40 -30H14L6 30H48Z" fill="${inks.gilt}"/><rect x="-16" y="-10" width="32" height="16" fill="${inks.ivory}"/><ellipse cx="-27" cy="31" rx="21" ry="7" fill="${inks.ivory}"/><ellipse cx="27" cy="31" rx="21" ry="7" fill="${inks.ivory}"/></g>`);
      }), { mix: true });
    },
  });
}

/** Seats in curved rows, like an orchestra's: rows of growing arcs, as large as lets everyone sit. */
export function seats(count: number, width: number, height: number): { r: number; at: { x: number; y: number }[] } {
  for (let r = 60; ; r -= 0.5) {
    const at: { x: number; y: number }[] = [];
    const cy = height - r;
    for (let row = 0; at.length < count; row++) {
      const R = r * 3 + row * r * 2.5;
      if (R + r > width / 2 || R + r > height) break;
      const fit = Math.floor((Math.PI * R) / (r * 2.35)) + 1;
      const here = Math.min(fit, count - at.length);
      // A row that isn't full sits in the middle of its arc.
      const from = ((fit - here) / 2 / (fit - 1)) * Math.PI;
      for (let i = 0; i < here; i++) { const a = from + (i / (fit - 1)) * Math.PI; at.push({ x: width / 2 - R * Math.cos(a), y: cy - R * Math.sin(a) }); }
    }
    if (at.length >= count || r <= 2) return { r, at };
  }
}

/** 17. The most agents at once: the seating plan. */
function tutti(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'orchestra');
  const { inks } = input.kit;
  const f = facts.agentPeak(d, 100);
  return program(card, input, {
    ground: 'green', title: 'TUTTI', at: 'below', big: { value: n(d.peak), count: true }, label: f.label, said: f.said, note: card.footer, key: [f.each > 1 ? `a chair for every ${f.each}` : f.extra ? null : 'a chair an agent', f.extra ? 'gold: agents, all: the peak with subagents' : null].filter(Boolean).join(' · '),
    art: (area) => {
      const total = Math.ceil((d.peak + f.extra) / f.each);
      const { r, at } = seats(total, area.width, area.height);
      const tall = Math.max(...at.map((q) => q.y)) - Math.min(...at.map((q) => q.y));
      const lift = (area.height - tall - r * 2) / 2 - (Math.min(...at.map((q) => q.y)) - r);
      const q = r * 0.96;
      return [
        ...comeOn(area, at.slice(0, total).map((p, i) => {
          const [x, y] = [p.x, p.y + lift];
          const face = { x: x - q, y: y - q, width: q * 2, height: q * 2 };
          const [lit, full] = [d.peak, d.peak + f.extra].map((v) => Math.max(0, Math.min(1, v / f.each - i))) as [number, number];
          const line = Math.max(1.5, q * 0.14);
          return `${lit < full ? partOf(full, face, `<circle ${mark('dim')} cx="${r1(x)}" cy="${r1(y)}" r="${r1(q - line / 2)}" fill="none" stroke="${inks.ivory}" stroke-width="${r1(line)}"/>`) : ''}${lit > 0 ? partOf(lit, face, `<circle ${mark('lit')} cx="${r1(x)}" cy="${r1(y)}" r="${r1(q)}" fill="${inks.gilt}"/>`) : ''}`;
        }), { layers: 4 }),
        ...(at.length > 2 ? [drawing(area, `<rect x="${r1(area.width / 2 - r * 0.9)}" y="${r1(Math.max(...at.map((p) => p.y)) + lift - r * 0.8)}" width="${r1(r * 1.8)}" height="${r1(r * 1.4)}" fill="${inks.burgundy}" stroke="${inks.gilt}" stroke-width="3"/>`)] : []),
      ];
    },
  });
}

/** 18. Hours with an agent open: a palace with 24 windows, lit for the average day. */
function inResidence(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'hours-with');
  const { inks } = input.kit;
  const f = facts.openHours(d);
  const list = input.format === 'story' ? f.rows.slice(0, 4) : [];
  return program(card, input, {
    ground: 'navy', title: 'THE PALACE LIGHTS', big: { value: f.value, count: f.count, max: 200 }, label: f.label, said: f.said, note: card.footer, key: 'a window an hour, lit for your average day', ...(list.length ? { list: { height: list.length * 66, draw: (area: Area) => listing(list, area, on(inks, 'navy'), 66) } } : {}),
    art: (area) => {
      const [cols, rows] = [8, 3];
      const roof = Math.min(60, area.height * 0.14);
      const h = (area.height - roof - 14) / rows;
      const w = Math.min((area.width - 28) / cols, h * 1.1);
      const left = (area.width - w * cols) / 2;
      const [pw, ph] = [w * 0.56, h * 0.72];
      const pane = (i: number) => [left + w * ((i % cols) + 0.5) - pw / 2, roof + h * (Math.floor(i / cols) + 0.5) - ph / 2 + 3] as const;
      const arch = (x: number, y: number) => `M${r1(x)} ${r1(y + ph)}V${r1(y + pw / 2)}A${r1(pw / 2)} ${r1(pw / 2)} 0 0 1 ${r1(x + pw)} ${r1(y + pw / 2)}V${r1(y + ph)}Z`;
      const lit = Array.from({ length: 24 }, (_, i) => Math.max(0, Math.min(1, d.perDay * part(input.progress) - i)));
      return [
        drawing(area, `<path d="M${r1(left - 14)} ${r1(roof)}L${r1(area.width / 2)} 0L${r1(area.width - left + 14)} ${r1(roof)}Z" fill="${inks.gilt}"/><rect x="${r1(left)}" y="${r1(roof)}" width="${r1(w * cols)}" height="${r1(area.height - roof)}" fill="#34466f"/><rect x="${r1(left - 14)}" y="${r1(area.height - 10)}" width="${r1(w * cols + 28)}" height="10" fill="${inks.gilt}"/>${lit.map((_, i) => `<path d="${arch(...pane(i))}" fill="${inks.navy}"/>`).join('')}`),
        ...comeOn(area, lit.flatMap((s, i) => (s > 0 ? [partOf(s, { x: pane(i)[0], y: pane(i)[1], width: pw, height: ph }, `<path ${mark('open', s)} d="${arch(...pane(i))}" fill="#ffe2a0"/>`)] : [])), { layers: 4 }),
      ];
    },
  });
}

/** A violin, 100 wide and 250 tall from 0,0. */
const VIOLIN = 'M43 4C43 -2 57 -2 57 4L54 18V84C78 80 92 98 86 120L77 127C66 138 66 154 78 166L90 172C104 204 92 250 50 250C8 250 -4 204 10 172L22 166C34 154 34 138 23 127L14 120C8 98 22 80 46 84V18Z';
/** 19. All agent hours added up: a violin a year. */
function longProgram(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'studio-time');
  const { inks } = input.kit;
  const f = facts.agentHours(d, 12);
  return program(card, input, {
    ground: 'ivory', title: 'THE LONG PROGRAM', at: 'below', big: { value: f.value, count: f.count }, label: f.label, said: f.said, note: card.footer, key: `one whole violin = ${f.unit} of hours`,
    art: (area) => {
      const count = Math.max(1, Math.ceil(f.years / f.each - 1e-9));
      const spot = pack(count, area, 2.6, 260);
      const k = (spot.size * 0.9) / 100;
      const at = (i: number) => ({ x: spot.at(i).x - 50 * k, y: spot.at(i).y - 125 * k });
      const shape = (i: number, fill: string, more = '') => `<path d="${VIOLIN}" fill="${fill}" ${more} transform="translate(${r1(at(i).x)} ${r1(at(i).y)}) scale(${k.toFixed(4)})"/>`;
      return [
        drawing(area, Array.from({ length: count }, (_, i) => shape(i, inks.pale, `stroke="${inks.bronze}" stroke-width="2"`)).join('')),
        // Filled from the foot up, so its height is the part of the year.
        ...comeOn(area, Array.from({ length: count }, (_, i) => {
          const s = Math.max(0, Math.min(1, (f.years / f.each) * part(input.progress) - i));
          const h = s > 0 ? Math.max(2, 250 * k * s) : 0;
          const id = `v${i}`;
          return h ? `<clipPath id="${id}"><rect ${mark('year', h)} x="${r1(at(i).x)}" y="${r1(at(i).y + 250 * k - h)}" width="${r1(100 * k)}" height="${r1(h)}"/></clipPath><g clip-path="url(#${id})">${shape(i, inks.burgundy)}<rect x="${r1(at(i).x + 47 * k)}" y="${r1(at(i).y)}" width="${r1(6 * k)}" height="${r1(166 * k)}" fill="${inks.ink}"/><g transform="translate(${r1(at(i).x)} ${r1(at(i).y)}) scale(${k.toFixed(4)})" fill="none" stroke="${inks.gilt}" stroke-width="3"><path d="M33 152C27 160 39 178 32 190M67 152C73 160 61 178 68 190M38 196H62"/></g></g>` : '';
        })),
      ];
    },
  });
}

/** 20. Who started the work: a wreath of hours. */
function whoConducts(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'factory');
  const { inks } = input.kit;
  const f = facts.factory(d);
  const look: Record<string, string> = { you: inks.navy, 'your agents': inks.burgundy, automatic: inks.gilt, unknown: inks.pale };
  return program(card, input, {
    ground: 'ivory', title: 'WHO CONDUCTS?', big: { value: f.value }, label: f.label, said: f.said, note: f.note, key: 'who started it: the whole ring is all the hours',
    art: (area) => {
      const story = input.format === 'story';
      const row = story ? 62 : 46;
      const below = story ? Math.ceil(f.parts.length / 2) * row + 10 : 0;
      const r = Math.min((area.height - below) / 2, story ? 330 : 200);
      const cx = story ? area.width / 2 : r + 30;
      const cy = (area.height - below) / 2;
      const thick = r * 0.34;
      let from = 0;
      const arcs = f.parts.map((p) => { const out = `<g ${mark('who', p.share * 1000)} transform="translate(${r1(cx)} ${r1(cy)}) rotate(${(from * 360).toFixed(3)})">${ringArc(0, r1(r - thick / 2), r1(thick), p.share, look[p.name]!)}</g>`; from += p.share; return out; });
      const at = (i: number) => (story ? [area.x + (i % 2) * (area.width / 2) + 10, area.y + area.height - below + 14 + (Math.floor(i / 2) + 0.5) * row] : [area.x + r * 2 + 80, area.y + area.height / 2 + (i - (f.parts.length - 1) / 2) * row * 1.2]) as [number, number];
      return [
        ...comeOn(area, arcs, { layers: 4 }), drawing(area, `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r - 2)}" fill="none" stroke="${inks.ink}" stroke-width="3"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r - thick)}" fill="${inks.ivory}" stroke="${inks.ink}" stroke-width="3"/><g transform="translate(${r1(cx)} ${r1(cy)}) rotate(38)"><rect x="${r1(-r * 0.02)}" y="${r1(-r * 0.5)}" width="${r1(r * 0.04)}" height="${r1(r * 0.84)}" fill="${inks.ink}"/><ellipse cx="0" cy="${r1(r * 0.4)}" rx="${r1(r * 0.07)}" ry="${r1(r * 0.12)}" fill="${inks.burgundy}"/></g>`),
        ...f.parts.flatMap((p, i) => [swatch(at(i)[0], at(i)[1] - 15, 30, look[p.name]!, inks.ink), ...label(p.label, story ? area.width / 2 - 70 : area.width - r * 2 - 130, story ? 44 : 36, at(i)[0] + 46, at(i)[1], inks.ink)]),
      ];
    },
  });
}

/** 21. Models new to your record: a rosette each, in its maker's colour. */
function debuts(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'discography');
  const { inks } = input.kit;
  const f = facts.models(d);
  const recent = input.format === 'story' ? d.models.slice(-4).reverse() : [];
  const looks = [inks.burgundy, inks.navy, inks.green, inks.gilt, inks.ink, inks.pale];
  const inkOf = (maker: string) => looks[Math.max(0, d.makers.findIndex((m) => m.name === maker)) % looks.length]!;
  const rosette = (x: number, y: number, r: number, maker: string, tag: string) => `<g ${tag} transform="translate(${r1(x)} ${r1(y)}) scale(${(r / 50).toFixed(4)})">${[0, 45, 90, 135].map((a) => `<ellipse rx="49" ry="19" fill="${inkOf(maker)}" stroke="${inks.ivory}" stroke-width="1.5" transform="rotate(${a})"/>`).join('')}<circle r="14" fill="${inks.ivory}"/><circle r="8" fill="${inkOf(maker)}"/></g>`;
  return program(card, input, {
    ground: 'ivory', title: 'DEBUTS', big: { value: n(d.models.length), count: true, max: 200 }, label: f.label, said: f.said, note: card.footer, ...(recent.length ? { list: { height: recent.length * 66, draw: (area: Area) => listing(recent.map((m) => ({ name: m.name, share: m.date })), area, on(inks, 'ivory'), 66) } } : {}),
    art: (area) => {
      let [x, line] = [0, 0];
      const spots = d.makers.map((m) => { const word = `${m.name} ${m.count}`; const w = 40 + textWidth(word, 'mono', MIN_TEXT) + 28; if (x + w - 28 > area.width && x > 0) [x, line] = [0, line + 1]; const at = { x, line, word, maker: m.name, right: x + w - 28 }; x += w; return at; });
      const keyH = (line + 1) * 42;
      const shift = (l: number) => (area.width - Math.max(...spots.filter((s) => s.line === l).map((s) => s.right))) / 2;
      const room = { ...area, height: area.height - keyH - 10 };
      const spot = pack(f.ordered.length, room, 1, 280);
      return [
        ...comeOn(room, f.ordered.map((m, i) => rosette(spot.at(i).x, spot.at(i).y, spot.size * 0.46, m.maker, mark('model'))), { mix: true }),
        ...spots.flatMap((q) => { const [kx, y] = [area.x + shift(q.line) + q.x, area.y + area.height - keyH + q.line * 42 + 16]; return [drawing({ x: kx, y: y - 7, width: 32, height: 32 }, rosette(16, 16, 15, q.maker, '')), ...set(q.word, 'mono', MIN_TEXT, kx + 40, y, inks.ink).nodes]; }),
      ];
    },
  });
}

/** 22. Prompts you sent: a sealed request. */
function byRequest(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'prompts');
  const { inks } = input.kit;
  const f = facts.prompts(d);
  return program(card, input, {
    ground: 'burgundy', title: 'BY REQUEST', at: 'below', big: { value: n(d.total), count: true }, label: f.label, said: f.said, note: card.footer,
    art: (area) => {
      const h = Math.min(area.height, 520);
      const w = Math.min(area.width, h * 1.5);
      const [x, y] = [(area.width - w) / 2, (area.height - h) / 2];
      return comeOn(area, [
        `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${inks.ivory}"/><path d="M${r1(x)} ${r1(y + h)}L${r1(x + w * 0.42)} ${r1(y + h * 0.48)}M${r1(x + w)} ${r1(y + h)}L${r1(x + w * 0.58)} ${r1(y + h * 0.48)}" stroke="${inks.bronze}" stroke-width="5"/><path d="M${r1(x)} ${r1(y)}H${r1(x + w)}L${r1(x + w / 2)} ${r1(y + h * 0.6)}Z" fill="${inks.pale}" stroke="${inks.bronze}" stroke-width="5"/>`,
        `<circle cx="${r1(x + w / 2)}" cy="${r1(y + h * 0.58)}" r="${r1(h * 0.15)}" fill="${inks.gilt}"/><circle cx="${r1(x + w / 2)}" cy="${r1(y + h * 0.58)}" r="${r1(h * 0.115)}" fill="none" stroke="${inks.burgundy}" stroke-width="4"/><g transform="translate(${r1(x + w / 2)} ${r1(y + h * 0.58)}) scale(${(h / 1000).toFixed(3)})"><ellipse cx="-18" cy="40" rx="30" ry="22" fill="${inks.burgundy}" transform="rotate(-18 -18 40)"/><rect x="6" y="-66" width="10" height="106" fill="${inks.burgundy}"/><path d="M11 -66C20 -40 52 -36 44 0C40 -18 24 -24 11 -26Z" fill="${inks.burgundy}"/></g>`,
      ]);
    },
  });
}

/** 23. What you use each agent for. */
function ensemble(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'band-roles');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const shown = d.players.slice(0, story ? 4 : 2);
  return program(card, input, {
    ground: 'green', title: 'THE ENSEMBLE', big: null, ...facts.players(card, d, 'ensemble'), key: '% of sessions, by their first prompt',
    art: (area) => {
      const slot = Math.min(440, area.height / shown.length);
      const top = area.y + (area.height - slot * shown.length) / 2;
      return shown.flatMap((p, i) => {
        const y = top + i * slot;
        const size = Math.max(34, Math.min(slot * 0.2, fitType(p.agent, 'figures', area.width, 72)));
        const name = set(cutType(p.agent, 'figures', size, area.width), 'figures', size, area.x + area.width / 2, y + 8, inks.gilt, 'center');
        const about = set(cutType(p.about, 'mono', MIN_TEXT, area.width), 'mono', MIN_TEXT, area.x + area.width / 2, name.bottom + 12, inks.ivory, 'center');
        const cell = area.width / p.shares.length;
        const labels = y + slot - 38;
        const base = labels - 14;
        const room = base - about.bottom - 46;
        return [
          ...name.nodes, ...about.nodes, box(area.x, base, area.width, 3, { backgroundColor: inks.ivory }),
          ...p.shares.flatMap((s, k) => {
            const main = s.role === p.role;
            const cx = area.x + cell * (k + 0.5);
            const h = scaled(s.pct, 100, room, input.progress);
            return [...(h ? [withLoop(withAnim(drawing({ x: cx - cell * 0.3, y: base - room, width: cell * 0.6, height: room }, `<rect ${mark('role', h)} x="0" y="${r1(room - h)}" width="${r1(cell * 0.6)}" height="${r1(h)}" fill="${main ? inks.gilt : inks.pale}"/>`), 'fade'), 'shimmer', -k / p.shares.length)] : []), ...set(facts.rolePct(s, p.role), 'mono', MIN_TEXT, cx, base - scaled(s.pct, 100, room) - 30, inks.ivory, 'center').nodes, ...set(s.role.toUpperCase(), 'mono', MIN_TEXT, cx, labels, main ? inks.gilt : inks.ivory, 'center').nodes];
          }),
        ];
      });
    },
  });
}

/** 24. The bill: the patron's ledger. */
function thePatron(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'spend');
  const { inks } = input.kit;
  const story = input.format === 'story';
  return program(card, input, {
    ground: 'green', title: "THE PATRON'S LEDGER", big: { value: d.total, count: true, max: 230 }, ...facts.bill(d), note: card.footer,
    art: (area) => {
      const rows = story || !d.rows.length ? [...d.rows, { label: 'total', value: d.total }] : d.rows;
      const row = Math.min(130, (area.height - 60) / rows.length);
      const h = row * rows.length + 60;
      const y = (area.height - h) / 2;
      const size = Math.min(50, row * 0.5);
      return [
        ...comeOn(area, [`<rect x="0" y="${r1(y)}" width="${area.width}" height="${r1(h)}" fill="${inks.ivory}"/><rect x="14" y="${r1(y + 14)}" width="${area.width - 28}" height="${r1(h - 28)}" fill="none" stroke="${inks.bronze}" stroke-width="3"/>`]),
        ...rows.flatMap((r, i) => {
          const ly = area.y + y + 30 + i * row;
          const last = r.label === 'total';
          const value = set(r.value, 'figures', size * 0.8, area.x + area.width - 44, ly + (row - inkHeight(r.value, 'figures', size * 0.8)) / 2, last ? inks.burgundy : inks.ink, 'right');
          return [...(i ? [box(area.x + 40, ly, area.width - 80, last ? 5 : 2, { backgroundColor: last ? inks.burgundy : inks.bronze })] : []), ...label(r.label, area.width - 120 - value.width, size, area.x + 44, ly + row / 2, inks.ink), ...value.nodes];
        }),
      ];
    },
  });
}

/** 25. The project that took the most out of you: its weeks, engraved. */
function magnumOpus(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'magnum-opus');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const f = facts.opus(d);
  return program(card, input, {
    ground: 'navy', title: 'MAGNUM OPUS', at: 'below', big: { value: n(d.commits), count: true }, label: f.label, said: f.said, note: d.note, key: f.key,
    art: (area) => {
      const named = d.title ? paragraph(d.title, 'garamond', story ? 62 : 38, area.x + area.width / 2, area.y, area.width, story ? 2 : 1, { color: inks.gilt, align: 'center', leading: 1.05 }) : null;
      const y = named ? named.bottom + (story ? 30 : 14) : area.y;
      const plot = { ...area, y, height: area.y + area.height - 40 - y };
      const slot = Math.min(130, area.width / d.weekly.length);
      const left = (area.width - slot * d.weekly.length) / 2;
      const w = Math.max(3, slot * 0.76);
      return [
        ...comeOn(plot, d.weekly.map((v, i) => { const h = scaled(v, f.peak, plot.height, input.progress); const x = left + slot * i + (slot - w) / 2; const body = v === f.peak ? inks.gilt : inks.ivory; return h ? `<g ${mark('week', h)}><rect x="${r1(x)}" y="${r1(plot.height - h)}" width="${r1(w)}" height="${r1(h)}" fill="${body}"/>${w > 12 && h > 12 ? `<rect x="${r1(x + w * 0.5)}" y="${r1(plot.height - h + 4)}" width="${r1(w * 0.4)}" height="${r1(h - 4)}" fill="url(#hatch)"/>` : ''}</g>` : ''; }), { layers: 4, defs: hatch(inks.navy, 8, 2.4) }),
        box(area.x, plot.y + plot.height, area.width, 4, { backgroundColor: inks.gilt }), ...(named?.nodes ?? []), ...set(d.first.toUpperCase(), 'mono', MIN_TEXT, area.x, area.y + area.height - 22, inks.ivory).nodes, ...set(f.last.toUpperCase(), 'mono', MIN_TEXT, area.x + area.width, area.y + area.height - 22, inks.ivory, 'right').nodes,
      ];
    },
  });
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
/** 28. The tracks, in movements. */
function movements(card: Card, input: ClassicalInput): Scene {
  const d = dataOf(card, 'back-cover');
  const { inks } = input.kit;
  return program(card, input, {
    ground: 'burgundy', title: 'THE MOVEMENTS', big: null, said: `That's the record, ${card.place!.year}. Now make your own.`, note: 'all commits reserved',
    art: (area) => {
      const slot = Math.min(140, area.height / Math.max(1, d.tracks.length));
      const top = area.y + (area.height - slot * d.tracks.length) / 2;
      const story = input.format === 'story';
      const size = Math.min(story ? 58 : 40, slot * 0.5);
      return d.tracks.flatMap((t, i) => {
        const no = ROMAN[i] ?? String(i + 1);
        const mid = top + slot * (i + 0.5);
        return [moving(set(no, 'capitals', size * 0.8, area.x + 70, mid - inkHeight(no, 'capitals', size * 0.8) / 2, inks.gilt, 'center'), 'step', -i / d.tracks.length), ...label(t, area.width - 170, size, area.x + 160, mid, inks.ivory)].map((x) => withAnim(x, 'fade'));
      });
    },
  });
}

export const CLASSICAL_CARDS: ClassicalScenes = {
  hero: overture, credits: soloists, 'biggest-day': fortissimo, 'golden-hour': goldenHour, 'night-owl': nocturne, streak: ostinato, genre: theTheme, areas: residence, projects: collectedWorks, lines: counterpoint, 'opening-closing': preludeFinale, remixes: daCapo,
  'b-sides': unfinished, tickets: boxOffice, cycle: measures, 'bug-feature': minorMajor, reviews: inTheAudience, orchestra: tutti, 'hours-with': inResidence, 'studio-time': longProgram, factory: whoConducts, discography: debuts, prompts: byRequest, 'band-roles': ensemble,
  spend: thePatron, 'magnum-opus': magnumOpus, 'back-cover': movements,
};
