import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import * as facts from '../facts.js';
import { dataOf, n } from '../frame.js';
import { moving } from '../loops.js';
import { comeOn, eachOf, mark, pack, partOf, r1, scaled } from '../marks.js';
import { box, drawing, MIN_TEXT, paragraph, ringArc, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, textWidth } from '../type.js';
import { cap, singleCaption } from '../words.js';
import { skyline } from './cover.js';
import { flyer, halftone, label, LINE, MONTH_NAMES, odd, PAD, set, strip, tape, torn, typedList, WIDTH, type Area, type RockInput, type RockScenes, type Scene } from './frame.js';

/** Every card but the musician and the zine. Each is a flyer with its own cut-and-paste artwork, sized by the card's numbers. */
const part = (p: number) => Math.min(1, p);

/** 1. The single: the year as a torn skyline. */
function single(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'hero');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.monthly);
  const any = d.monthly.length === 12 && peak > 0;
  return flyer(card, input, {
    paper: 'white', title: 'THE SINGLE', big: n(d.commits), label: d.commits === 1 ? 'commit' : 'commits', said: singleCaption(d), note: card.footer, key: any ? 'a peak a month: the taller, the louder' : null,
    art: (area) => (any
      ? [...comeOn({ ...area, height: area.height - 44 }, skyline(d.monthly, { width: area.width, height: area.height - 44 }, peak, input.progress, inks.black, inks.pink)), ...d.monthly.flatMap((v, i) => set(MONTH_NAMES[i]![0]!, 'mono', MIN_TEXT, area.x + (area.width / 12) * (i + 0.5), area.y + area.height - 24, v === peak ? inks.hot : inks.black, 'center').nodes)]
      : [drawing(area, `<defs>${halftone(inks.black, 20, 7)}</defs><path d="${torn(0, 0, area.width, area.height, 4)}" fill="url(#halftone)"/>`)]),
  });
}

/** 2. The credits: a spray-painted line a name; all the way across is every commit. */
function lineUp(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'credits');
  const { inks } = input.kit;
  return flyer(card, input, {
    paper: 'yellow', title: 'THE LINE-UP', big: null, ...facts.credits(card, d), key: 'a line right across the flyer would be every commit',
    art: (area) => {
      const list = d.shares.slice(0, 7);
      const slot = Math.min(230, area.height / Math.max(1, list.length));
      const top = area.y + (area.height - slot * list.length) / 2;
      const size = Math.min(input.format === 'story' ? 68 : 40, slot * 0.4);
      return list.flatMap((r, i) => {
        const y = top + i * slot;
        const share = set(r.label, 'poster', size * 0.9, area.x + area.width, y, inks.black, 'right');
        const s = Math.max(MIN_TEXT, fitType(r.name.toUpperCase(), 'marker', area.width - share.width - 30, size));
        const w = scaled(r.share, 1, area.width, input.progress);
        const thick = Math.max(8, slot * 0.24);
        return [
          ...share.nodes, ...set(cutType(r.name.toUpperCase(), 'marker', s, area.width - share.width - 30), 'marker', s, area.x, y, inks.black).nodes,
          withLoop(withAnim(drawing({ x: area.x, y: y + slot * 0.56, width: area.width, height: thick + 4 }, `<rect ${mark('share', w)} x="0" y="2" width="${r1(w)}" height="${r1(thick)}" fill="${i % 2 ? inks.pink : inks.black}"/>`), 'fill'), 'shimmer', -i / list.length),
        ];
      });
    },
  });
}

/** A guitar amp, w×h, with its speaker. */
const amp = (x: number, y: number, w: number, h: number, body: string, cone: string, trim: string) => {
  const r = Math.min(w * 0.36, h * 0.36);
  return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${body}"/>${r > 6 ? `<circle cx="${r1(x + w / 2)}" cy="${r1(y + h * 0.56)}" r="${r1(r)}" fill="${cone}"/><circle cx="${r1(x + w / 2)}" cy="${r1(y + h * 0.56)}" r="${r1(r * 0.4)}" fill="${body}"/><rect x="${r1(x + w * 0.1)}" y="${r1(y + h * 0.06)}" width="${r1(w * 0.8)}" height="${r1(Math.max(2, h * 0.06))}" fill="${trim}"/>` : ''}`;
};

/** 3. The biggest day: a stack of amps a day. */
function bigShow(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'biggest-day');
  const { inks } = input.kit;
  const f = facts.bigDay(d);
  return flyer(card, input, {
    paper: 'pink', title: 'THE BIG SHOW', at: 'below', big: n(d.commits), label: f.label, said: `${f.when} No day was louder.`, note: card.footer, key: 'a stack a day, as tall as its commits',
    art: (area) => {
      const base = area.height - (d.week.length ? 40 : 0);
      const slot = area.width / f.week.length;
      const w = Math.min(slot - 12, 260);
      const stacks = f.week.map((x, i) => {
        const h = scaled(x.commits, f.peak, base, input.progress);
        if (!h) return '';
        const left = slot * i + (slot - w) / 2;
        const count = Math.max(1, Math.round(h / (w * 1.02)));
        return `<g ${mark('day', h)}>${Array.from({ length: count }, (_, k) => amp(left, base - h + (h / count) * k, w, Math.max(1, h / count - 3), inks.black, x.peak ? inks.yellow : inks.grey, x.peak ? inks.yellow : inks.white)).join('')}</g>`;
      });
      return [...comeOn(area, stacks), ...(d.week.length ? f.week.flatMap((x, i) => (x.peak ? strip(x.day.toUpperCase(), 'mono', MIN_TEXT, area.x + slot * (i + 0.5) - textWidth(x.day.toUpperCase(), 'mono', MIN_TEXT) / 2 - 7, area.y + base + 9, inks.yellow, inks.black, 0, false) : set(x.day.toUpperCase(), 'mono', MIN_TEXT, area.x + slot * (i + 0.5), area.y + base + 15, inks.black, 'center')).nodes) : [])];
    },
  });
}

const hourMarks = (area: Area, y: number, ink: string): Node[] => ([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, t]) => set(t, 'mono', MIN_TEXT, area.x + (area.width / 24) * h, y, ink).nodes);

/** 4. The hour you commit most: marker strokes, a stroke an hour. */
function doorsAt(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'golden-hour');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.hourly);
  return flyer(card, input, {
    paper: 'yellow', title: 'IT KICKS OFF AT', big: card.big.toUpperCase(), label: 'when you peak', ...facts.peakHour(d), key: peak ? 'a stroke an hour, as long as its commits' : null,
    art: (area) => {
      if (!peak) return [drawing(area, `<defs>${halftone(inks.black, 24, 8)}</defs><circle cx="${area.width / 2}" cy="${r1(area.height / 2)}" r="${r1(Math.min(area.width, area.height) / 2)}" fill="url(#halftone)"/>`)];
      const base = area.height - 44;
      const slot = area.width / 24;
      const strokes = d.hourly.map((v, i) => {
        const h = scaled(v, peak, base, input.progress);
        const [x, w] = [slot * i + 5, slot - 10];
        return h ? `<path ${mark('hour', h)} d="M${r1(x + odd(i, 3) * 5)} ${r1(base - h)}L${r1(x + w + odd(i, 5) * 5)} ${r1(base - h + Math.min(6, h * 0.1))}L${r1(x + w)} ${r1(base)}H${r1(x)}Z" fill="${i === d.hour ? inks.pink : inks.black}"/>` : '';
      });
      return [...comeOn(area, strokes), ...hourMarks(area, area.y + base + 20, inks.black)];
    },
  });
}

/** 5. Commits between midnight and 5 AM: fists in the air, an arm an hour. */
function lightsOut(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'night-owl');
  const { inks } = input.kit;
  const peak = Math.max(0, ...d.hourly);
  return flyer(card, input, {
    paper: 'white', title: 'LIGHTS OUT', at: 'below', big: n(d.commits), ...facts.lateNight(d), key: peak ? 'an arm an hour; pink is midnight to 5 AM' : null,
    art: (area) => {
      const base = area.height - (peak ? 44 : 0);
      const slot = area.width / 24;
      const arms = d.hourly.map((v, i) => {
        const h = scaled(v, peak, base, input.progress);
        if (!h) return '';
        const x = slot * (i + 0.5);
        const ink = i < 5 ? inks.pink : inks.black;
        const fist = Math.min(slot * 1.05, h);
        return `<g ${mark(i < 5 ? 'late' : 'hour', h)}><rect x="${r1(x - slot * 0.2)}" y="${r1(base - h + fist * 0.6)}" width="${r1(slot * 0.4)}" height="${r1(Math.max(0, h - fist * 0.6))}" fill="${ink}"/><rect x="${r1(x - slot * 0.4)}" y="${r1(base - h)}" width="${r1(slot * 0.8)}" height="${r1(fist * 0.8)}" rx="${r1(Math.min(8, fist * 0.2))}" fill="${ink}"/>${fist > 20 ? [0.3, 0.52].map((k) => `<rect x="${r1(x - slot * 0.4 + slot * 0.8 * k)}" y="${r1(base - h)}" width="2.5" height="${r1(fist * 0.42)}" fill="${inks.white}"/>`).join('') : ''}</g>`;
      });
      return [...(peak ? [...comeOn(area, arms, { mix: true }), ...hourMarks(area, area.y + base + 20, inks.black)] : [drawing(area, `<defs>${halftone(inks.black, 20, 8)}</defs><rect width="${area.width}" height="${r1(area.height)}" fill="url(#halftone)"/>`)])];
    },
  });
}

/** 6. The longest run of days, counted on the wall in fives. */
function noDaysOff(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'streak');
  const { inks } = input.kit;
  return flyer(card, input, {
    paper: 'pink', title: 'NO DAYS OFF', big: n(d.days), ...facts.streak(d), key: 'a stroke a day',
    art: (area) => {
      const gates = Math.ceil(d.days / 5);
      const spot = pack(gates, area, 0.86, 210);
      const s = spot.size * 0.82;
      const tally = Array.from({ length: gates }, (_, g) => {
        const { x, y } = spot.at(g);
        const [l, t, h] = [x - s / 2, y - s * 0.34, s * 0.68];
        return Array.from({ length: Math.min(5, d.days - g * 5) }, (_, k) => {
          const wob = odd(g * 5 + k, 3) * s * 0.06;
          const line = k < 4 ? `M${r1(l + s * (0.14 + k * 0.22) + wob)} ${r1(t)}L${r1(l + s * (0.12 + k * 0.22) - wob)} ${r1(t + h)}` : `M${r1(l)} ${r1(t + h * 0.82)}L${r1(l + s * 0.96)} ${r1(t + h * 0.16)}`;
          return `<path ${mark('streak')} d="${line}" stroke="${k === 4 ? inks.white : inks.black}" stroke-width="${r1(Math.max(2, s * 0.085))}" stroke-linecap="round"/>`;
        });
      }).flat();
      return comeOn(area, tally, { layers: 4 });
    },
  });
}

/** 7. The kinds of commit you make: button badges, each as big as its share. */
function whatYouPlay(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'genre');
  const { inks } = input.kit;
  const f = facts.kinds(d);
  const looks = [[inks.black, inks.yellow], [inks.pink, inks.black], [inks.white, inks.black], [inks.black, inks.pink]] as const;
  return flyer(card, input, {
    paper: 'yellow', title: 'WHAT YOU PLAY', big: d.top.toUpperCase(), label: 'is what you play most', said: f.said, note: f.note, key: 'each badge is as big as its share of your changes',
    art: (area) => {
      const r = d.rows.map((row) => Math.sqrt(row.pct / Math.max(...d.rows.map((q) => q.pct))));
      const text = 46;
      const scale = Math.min((area.height - text) / 2, (area.width - 24 * (r.length - 1)) / 2 / r.reduce((a, b) => a + Math.max(b, 0.14), 0));
      let x = (area.width - r.reduce((a, b) => a + Math.max(b, 0.14) * scale * 2 + 24, -24)) / 2;
      const base = (area.height - text) / 2 + scale;
      const words: Node[] = [];
      const badges = r.map((k, i) => {
        const room = Math.max(k, 0.14) * scale;
        const [cx, size] = [x + room, k * scale];
        x += room * 2 + 24;
        const [back, ring] = looks[i % 4]!;
        const name = f.labels[i]!;
        const half = textWidth(name, 'mono', MIN_TEXT) / 2;
        words.push(...set(name, 'mono', MIN_TEXT, Math.min(area.x + area.width - half, Math.max(area.x + half, area.x + cx)), area.y + base + 20 + (i % 2) * (r.length > 2 ? 30 : 0), inks.black, 'center').nodes);
        return `<g ${mark('kind', size)}><circle cx="${r1(cx)}" cy="${r1(base - size)}" r="${r1(size)}" fill="${back}"/><circle cx="${r1(cx)}" cy="${r1(base - size)}" r="${r1(size * 0.84)}" fill="none" stroke="${ring}" stroke-width="${r1(Math.max(1, size * 0.05))}"/><path transform="translate(${r1(cx)} ${r1(base - size)}) scale(${(size / 180).toFixed(4)})" d="M18 -100L-52 12H-8L-30 100L56 -22H8L34 -100Z" fill="${ring}"/></g>`;
      });
      return [...comeOn(area, badges, { layers: 4 }), ...words];
    },
  });
}

/** Your top-level folders (from the standard level): stickers on a lamp post. */
function homeTurf(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'areas');
  const { inks } = input.kit;
  const top = d.rows[0]!;
  const looks = [[inks.pink, inks.black], [inks.yellow, inks.black], [inks.white, inks.black], [inks.black, inks.yellow]] as const;
  return flyer(card, input, {
    paper: 'white', title: 'HOME TURF', big: null, said: 'The folder you touched most is at the top.', note: card.footer,
    art: (area) => {
      const list = d.rows.slice(0, Math.max(1, Math.min(8, Math.floor(area.height / 90))));
      const first = Math.min(210, area.height * 0.28);
      const step = list.length > 1 ? Math.min(150, (area.height - first) / (list.length - 1)) : 0;
      const y0 = area.y + (area.height - first - step * (list.length - 1)) / 2;
      return [
        drawing(area, `<defs>${halftone(inks.black, 16, 5)}</defs><rect x="${area.width / 2 - 60}" y="0" width="120" height="${r1(area.height)}" fill="url(#halftone)"/>`),
        ...list.flatMap((r, i) => {
          const h = (i ? step : first) - 14;
          const w = i ? area.width * (0.82 + odd(i, 3) * 0.12) : area.width;
          const [back, ink] = looks[i % 4]!;
          const size = Math.max(MIN_TEXT, Math.min(h * 0.5, fitType(r.name, i % 2 ? 'typed' : 'poster', w - 70, 110)));
          const name = cutType(r.name, i % 2 ? 'typed' : 'poster', size, w - 70);
          const y = i ? y0 + first + step * (i - 1) : y0;
          return [withLoop(withAnim(box(area.x + (area.width - w) / 2, y, w, h, { backgroundColor: back, border: `5px solid ${inks.black}`, transform: `rotate(${r1(odd(i, 5) * 1.4)}deg)` }, set(name, i % 2 ? 'typed' : 'poster', size, 30, (h - inkHeight(name, i % 2 ? 'typed' : 'poster', size)) / 2 - 5, ink).nodes), 'fade'), 'jitter', (i * 3) / 8)];
        }),
      ];
    },
  });
}

/** 8. Your projects: a record each. */
function backCatalog(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'projects');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const shown = d.rows.slice(0, story ? 5 : 3);
  const line = story ? LINE : 54;
  const each = eachOf(d.total, 80);
  return flyer(card, input, {
    paper: 'white', title: 'THE BACK CATALOG', big: story ? n(d.total) : null, bigMax: 200, ...(story ? { label: d.total === 1 ? 'album' : 'albums' } : {}), said: story ? 'Where your year went.' : `${n(d.total)} ${d.total === 1 ? 'album' : 'albums'}. Where your year went.`, note: card.footer,
    key: each === 1 ? 'a record a project' : `a record for every ${each} projects`, list: { height: shown.length * line, draw: (area) => typedList(shown, area, inks, line) },
    art: (area) => {
      const count = Math.ceil(d.total / each);
      const spot = pack(count, area, 1, 260);
      const r = spot.size * 0.46;
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        return partOf(i === count - 1 ? d.total / each - i : 1, { x: x - r, y: y - r, width: r * 2, height: r * 2 }, `<g ${mark('project')}><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${inks.black}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.46)}" fill="${[inks.pink, inks.yellow, inks.white][i % 3]}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.17)}" fill="${inks.black}"/></g>`);
      }), { mix: true });
    },
  });
}

/** 9. Lines written against lines deleted: two strips of typing, one of them cut. */
function writeCut(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'lines');
  const { inks } = input.kit;
  const f = facts.lines(d);
  return flyer(card, input, {
    paper: 'pink', title: 'WRITE. CUT. REPEAT.', big: n(d.written), label: f.label, said: f.said, note: card.footer, key: 'both strips are on one scale',
    art: (area) => {
      const peak = Math.max(1, d.written, d.deleted);
      const slot = area.height / 2;
      const tall = Math.min(190, slot - 70);
      return ([['written', d.written, inks.white], ['cut', d.deleted, inks.yellow]] as const).flatMap(([word, v, back], i) => {
        const w = scaled(v, peak, area.width, input.progress);
        const y = slot * i + (slot - tall - 46) / 2;
        const rules = Array.from({ length: Math.floor((tall - 20) / 24) }, (_, k) => `<rect x="18" y="${r1(y + 18 + k * 24)}" width="${r1(Math.max(0, w - 36 - Math.abs(odd(k + i * 9, 3)) * Math.min(120, w * 0.3)))}" height="7" fill="${inks.black}" fill-opacity=".75"/>`).join('');
        return [
          ...(w ? [withLoop(withAnim(drawing(area, `<rect ${mark('line', w)} x="0" y="${r1(y)}" width="${r1(w)}" height="${r1(tall)}" fill="${back}" stroke="${inks.black}" stroke-width="${Math.min(4, w / 4)}"/>${w > 60 ? rules : ''}`), 'fade'), 'shimmer', -i / 2)] : []),
          ...label(`${n(v)} ${word}`, area.width, 42, area.x, area.y + y + tall + 32, inks.black),
        ];
      });
    },
  });
}

/** 10. The first and last commits of the year: two shows. */
function firstLast(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'opening-closing');
  const { inks } = input.kit;
  return flyer(card, input, {
    paper: 'yellow', title: 'FIRST & LAST SHOWS', big: null, said: 'Your first and last commits of the year.', note: card.footer,
    art: (area) => {
      const gap = input.format === 'story' ? 50 : 22;
      const h = (area.height - gap) / 2;
      return ([['FIRST', d.opening, inks.black, inks.white, -2], ['LAST', d.closing, inks.white, inks.black, 1.6]] as const).flatMap(([word, m, back, ink, turn], i) => {
        const w = area.width - 90;
        const x = area.x + i * 90;
        const y = area.y + i * (h + gap);
        const date = m.date.toUpperCase();
        const subject = m.subject ? (input.format === 'story' ? 2 : 1) * 32 + 10 : 0;
        const size = Math.min(fitType(date, 'poster', w - 100, 210), Math.floor((h - 100 - subject) / 0.8));
        return [withLoop(withAnim(box(x, y, w, h, { backgroundColor: back, border: `6px solid ${inks.black}`, transform: `rotate(${turn}deg)` }, [
          ...set(`${word} · ${m.time}`, 'mono', 30, 36, 28, ink).nodes, ...set(date, 'poster', size, 34, 74 + (h - 104 - subject - inkHeight(date, 'poster', size)) / 2, i ? inks.hot : inks.yellow).nodes,
          ...(m.subject ? paragraph(m.subject, 'mono', MIN_TEXT, 36, h - 30 - subject, w - 80, input.format === 'story' ? 2 : 1, { color: ink, leading: 1.3 }).nodes : []),
        ]), 'fade'), 'jitter', (i * 3) / 8)];
      }).concat([drawing(area, tape(area.width * 0.3, 4, 130, -6) + tape(area.width * 0.72, h + gap + 4, 130, 8))]);
    },
  });
}

/** 11. Reverts: the page, ripped in half. */
function scrapThat(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'remixes');
  const { inks } = input.kit;
  return flyer(card, input, {
    paper: 'white', title: 'SCRAP THAT', big: n(d.count), at: 'below', label: d.count === 1 ? 'change undone' : 'changes undone', said: 'Rip it up and start again.', note: `reverts: ${card.footer}`,
    art: (area) => {
      const [w, h] = [area.width, area.height];
      const rip = Array.from({ length: 13 }, (_, i) => [w * 0.5 + odd(i, 3) * w * 0.12, (h * i) / 12] as const);
      const half = (side: -1 | 1) => `<g transform="translate(${side * 34} ${side * 10}) rotate(${side * 4} ${w / 2} ${r1(h / 2)})"><path d="M${side < 0 ? w * 0.1 : w * 0.9} ${r1(h * 0.06)}L${rip.map(([x, y]) => `${r1(x)} ${r1(h * 0.06 + y * 0.88)}`).join('L')}L${side < 0 ? w * 0.1 : w * 0.9} ${r1(h * 0.94)}Z" fill="${side < 0 ? inks.pink : inks.yellow}" stroke="${inks.black}" stroke-width="5"/>${Array.from({ length: Math.floor(h / 70) - 1 }, (_, k) => `<rect x="${side < 0 ? w * 0.15 : w * 0.62}" y="${r1(h * 0.14 + k * 62)}" width="${r1(w * 0.23)}" height="14" fill="${inks.black}"/>`).join('')}</g>`;
      return comeOn(area, [half(-1), half(1)]);
    },
  });
}

/** 12. Pull requests closed without merging: balls of paper on the floor. */
function leftOff(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'b-sides');
  const { inks } = input.kit;
  const f = facts.closed(d);
  const each = eachOf(d.count, 100);
  return flyer(card, input, {
    paper: 'yellow', title: 'LEFT ON THE FLOOR', big: n(d.count), label: f.label, said: 'Not every song makes the album.', note: f.note, key: each === 1 ? 'a ball of paper a pull request' : `a ball of paper for every ${each} pull requests`,
    art: (area) => {
      const count = Math.ceil(d.count / each);
      const spot = pack(count, area, 1, 240);
      const r = spot.size * 0.4;
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const edge = Array.from({ length: 11 }, (_, k) => { const a = (k * 2 * Math.PI) / 11; const q = r * (0.86 + odd(i * 11 + k, 3) * 0.26); return [r1(x + q * Math.sin(a)), r1(y - q * Math.cos(a))] as const; });
        const folds = [0, 4, 7].map((k) => `M${edge[k]!.join(' ')}L${r1(x + odd(i + k, 5) * r * 0.7)} ${r1(y + odd(i + k, 7) * r * 0.7)}L${edge[(k + 3) % 11]!.join(' ')}`).join('');
        return partOf(i === count - 1 ? d.count / each - i : 1, { x: x - r, y: y - r, width: r * 2, height: r * 2 }, `<g ${mark('closed')}><path d="M${edge.map((q) => q.join(' ')).join('L')}Z" fill="${i % 4 === 2 ? inks.pink : inks.white}" stroke="${inks.black}" stroke-width="${r1(Math.max(1.5, r * 0.06))}"/><path d="${folds}" fill="none" stroke="${inks.black}" stroke-width="${r1(Math.max(1, r * 0.04))}"/></g>`);
      }), { mix: true });
    },
  });
}

/** 13. Tickets finished: wristbands. */
function wristbands(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'tickets');
  const { inks } = input.kit;
  const f = facts.tickets(d);
  const list = input.format === 'story' ? d.projects.slice(0, 4) : [];
  return flyer(card, input, {
    paper: 'pink', title: 'TICKETS SHIPPED', big: n(d.completed), label: f.label, said: f.said, note: card.footer, ...(list.length ? { list: { height: list.length * LINE, draw: (area: Area) => typedList(list.map((p) => ({ name: p.name, share: n(p.tickets) })), area, inks) } } : {}),
    art: (area) => {
      const h = Math.min(120, area.height / 3.6);
      const bands = [[inks.black, inks.yellow, 'ALL AGES'], [inks.yellow, inks.black, 'NO SKIPS'], [inks.white, inks.black, 'ACCESS ALL AREAS']] as const;
      const step = Math.min(area.height / 3, h * 1.5);
      const top = area.y + (area.height - step * 2 - h) / 2;
      return bands.map(([back, ink, word], i) => {
        const size = Math.min(h * 0.46, fitType(word, 'poster', area.width * 0.7, 80));
        return withAnim(box(area.x + 10, top + i * step, area.width - 20, h, { backgroundColor: back, border: `4px solid ${inks.black}`, borderRadius: h / 2, transform: `rotate(${[-2, 1.4, -1][i]}deg)` }, [...set(word, 'poster', size, h * 0.6, (h - inkHeight(word, 'poster', size)) / 2 - 4, ink).nodes, box(area.width - 20 - h * 0.9, h * 0.28, h * 0.44, h * 0.44, { backgroundColor: ink, borderRadius: h })]), 'fade');
      });
    },
  });
}

const DAYS = 28;
/** 14. How long a ticket takes: drumsticks, one a day. */
function countIn(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'cycle');
  const { inks } = input.kit;
  return flyer(card, input, {
    paper: 'white', title: 'COUNT IT IN', big: card.big.toUpperCase(), label: 'from ticket to done', said: `${cap(card.caption)}.`, note: card.footer, key: d.days <= DAYS ? `pink sticks are the days it takes, out of ${DAYS}` : `the first ${DAYS} days`,
    art: (area) => {
      const rows = input.format === 'story' ? 2 : 1;
      const per = DAYS / rows;
      const slot = area.width / per;
      const tall = Math.min(area.height / rows - 24, 420);
      const top = (area.height - (tall + 24) * rows + 24) / 2;
      const stick = (i: number, share: number, kind: string, ink: string) => {
        const x = (i % per) * slot + slot / 2;
        const y = top + Math.floor(i / per) * (tall + 24);
        const w = Math.min(22, slot * 0.46);
        // Part of a day is part of the stick's length, from the bottom: across it, a sliver would fall beside the wood.
        const id = `s${kind}${i}`;
        const whole = `<g ${mark(kind, share)}><ellipse cx="${r1(x)}" cy="${r1(y + w * 0.9)}" rx="${r1(w * 0.62)}" ry="${r1(w * 0.9)}" fill="${ink}"/><path d="M${r1(x - w * 0.28)} ${r1(y + w * 1.4)}H${r1(x + w * 0.28)}L${r1(x + w * 0.5)} ${r1(y + tall)}H${r1(x - w * 0.5)}Z" fill="${ink}"/></g>`;
        const h = Math.max(4, tall * share);
        return share >= 1 ? whole : `<clipPath id="${id}"><rect x="${r1(x - w)}" y="${r1(y + tall - h)}" width="${r1(w * 2)}" height="${r1(h)}"/></clipPath><g clip-path="url(#${id})">${whole}</g>`;
      };
      const used = Array.from({ length: DAYS }, (_, i) => Math.max(0, Math.min(1, d.days - i)));
      return [drawing(area, used.map((_, i) => stick(i, 1, 'rest', inks.grey)).join('')), ...comeOn(area, used.map((s, i) => (s > 0 ? stick(i, s, 'workday', inks.hot) : '')).filter(Boolean), { layers: 4 })];
    },
  });
}

/** A splat of paint reaching out to r. */
const splat = (cx: number, cy: number, r: number, ink: string, seed: number, kind: string) => {
  const p = Array.from({ length: 36 }, (_, i) => { const a = (i * Math.PI) / 18; const q = r * (i % 2 ? 0.72 : i % 6 === 0 ? 1 : 0.84 + odd(i, seed) * 0.12); return `${r1(cx + q * Math.sin(a))} ${r1(cy - q * Math.cos(a))}`; });
  return `<path ${mark(kind, r)} d="M${p.join('L')}Z" fill="${ink}"/>`;
};

/** 15. Bugs against features: two splats of paint, each as big as its count. */
function versus(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'bug-feature');
  const { inks } = input.kit;
  return flyer(card, input, {
    paper: 'yellow', title: 'BUGS VS FEATURES', at: 'below', big: `${n(d.bugs)}:${n(d.features)}`, label: 'bugs fixed : features shipped', said: d.bugs === 0 ? 'No bugs. All new songs.' : d.features === 0 ? 'All bugs. The new songs can wait.' : `${cap(d.bugShare!)} bugs. The rest was new songs.`, note: card.footer, key: 'each splat is as big as its count',
    art: (area) => {
      const peak = Math.max(d.bugs, d.features);
      const [a, b] = [d.bugs, d.features].map((v) => Math.sqrt(v / peak)) as [number, number];
      const gap = a && b ? 30 : 0;
      const scale = Math.min((area.height - 44) / 2, (area.width - gap) / 2 / (a + b));
      const base = (area.height - 44) / 2 + scale * Math.max(a, b);
      let x = (area.width - (a + b) * scale * 2 - gap) / 2;
      const out: string[] = [];
      const words: Node[] = [];
      for (const [word, k, ink, seed] of [['BUGS', a, inks.black, 3], ['FEATURES', b, inks.pink, 3]] as const) {
        if (!k) continue;
        const r = k * scale;
        out.push(splat(x + r, base - r, r, ink, seed, word.toLowerCase()));
        const half = textWidth(word, 'mono', 28) / 2;
        words.push(...set(word, 'mono', 28, area.x + Math.min(area.width - half, Math.max(half, x + r)), area.y + base + 18, inks.black, 'center').nodes);
        x += r * 2 + gap;
      }
      return [...comeOn(area, out), ...words];
    },
  });
}

/** 16. Other people's pull requests you reviewed: a guitar pick each. */
function guestSpots(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'reviews');
  const { inks } = input.kit;
  const f = facts.reviews(d, 120);
  return flyer(card, input, {
    paper: 'pink', title: 'GUEST SPOTS', big: n(d.given), label: f.label, said: d.given === 0 ? f.by! : [`You got up on ${d.given === 1 ? "someone else's stage" : "other people's stages"}.`, f.by].filter(Boolean).join(' '), note: card.footer,
    key: d.given === 0 ? null : f.each === 1 ? 'a guitar pick a pull request' : `a guitar pick for every ${f.each} pull requests`,
    art: (area) => {
      if (!d.given) return [drawing(area, `<defs>${halftone(inks.black, 24, 9)}</defs><path d="${torn(0, 0, area.width, area.height, 6)}" fill="url(#halftone)"/>`)];
      const count = Math.ceil(d.given / f.each);
      const spot = pack(count, area, 1.06, 260);
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const r = spot.size * 0.42;
        return partOf(i === count - 1 ? d.given / f.each - i : 1, { x: x - r, y: y - r * 1.1, width: r * 2, height: r * 2.2 }, `<path ${mark('review')} d="M${r1(x - r)} ${r1(y - r * 0.6)}C${r1(x - r * 0.9)} ${r1(y - r * 1.12)} ${r1(x + r * 0.9)} ${r1(y - r * 1.12)} ${r1(x + r)} ${r1(y - r * 0.6)}C${r1(x + r * 0.95)} ${r1(y + r * 0.1)} ${r1(x + r * 0.35)} ${r1(y + r * 1.05)} ${r1(x)} ${r1(y + r * 1.05)}C${r1(x - r * 0.35)} ${r1(y + r * 1.05)} ${r1(x - r * 0.95)} ${r1(y + r * 0.1)} ${r1(x - r)} ${r1(y - r * 0.6)}Z" fill="${[inks.black, inks.yellow, inks.black, inks.white][(i * 3 + (i >> 2)) % 4]}"/>`);
      }), { mix: true });
    },
  });
}

/** 17. The most agents at once: an amp each. */
function wallOfNoise(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'orchestra');
  const { inks } = input.kit;
  const f = facts.agentPeak(d, 80);
  return flyer(card, input, {
    paper: 'yellow', title: 'WALL OF NOISE', at: 'below', big: n(d.peak), label: f.label, said: f.said, note: card.footer, key: [f.each > 1 ? `an amp for every ${f.each}` : f.extra ? null : 'an amp an agent', f.extra ? 'black: agents, all: the peak with subagents' : null].filter(Boolean).join(' · '),
    art: (area) => {
      const total = Math.ceil((d.peak + f.extra) / f.each);
      const spot = pack(total, area, 1, 300);
      const s = spot.size * 0.94;
      return comeOn(area, Array.from({ length: total }, (_, i) => {
        const { x, y } = spot.at(i);
        const [l, t] = [x - s / 2, y - s / 2];
        const face = { x: l, y: t, width: s, height: s };
        const [lit, full] = [d.peak, d.peak + f.extra].map((v) => Math.max(0, Math.min(1, v / f.each - i))) as [number, number];
        const line = Math.max(2, s * 0.04);
        return `${lit < full ? partOf(full, face, `<g ${mark('dim')} fill="none" stroke="${inks.black}" stroke-width="${r1(line)}"><rect x="${r1(l + line / 2)}" y="${r1(t + line / 2)}" width="${r1(s - line)}" height="${r1(s - line)}"/><circle cx="${r1(x)}" cy="${r1(y + s * 0.06)}" r="${r1(s * 0.32)}"/></g>`) : ''}${lit > 0 ? partOf(lit, face, `<g ${mark('lit')}>${amp(l, t, s, s, inks.black, inks.pink, inks.white)}</g>`) : ''}`;
      }), { layers: 4 });
    },
  });
}

/** 18. Hours with an agent open: the amp's dial, which goes to 24. */
function goesTo24(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'hours-with');
  const { inks } = input.kit;
  const f = facts.openHours(d);
  const list = input.format === 'story' ? f.rows.slice(0, 4) : [];
  return flyer(card, input, {
    paper: 'white', title: 'THIS ONE GOES TO 24', big: f.value, label: f.label, said: f.said, note: card.footer, key: 'the dial is at the hours of your average day', bigMax: 200, ...(list.length ? { list: { height: list.length * 66, draw: (area: Area) => typedList(list, area, inks, 66) } } : {}),
    art: (area) => {
      const r = Math.min(area.height / 2, area.width / 2) - 4;
      const [cx, cy] = [area.width / 2, area.height / 2];
      const share = Math.min(1, Math.max(0, d.perDay / 24)) * part(input.progress);
      const SWEEP = 300;
      const from = -SWEEP / 2;
      const ticks = Array.from({ length: 25 }, (_, i) => `<rect x="${i % 6 ? -3 : -6}" y="${r1(-r)}" width="${i % 6 ? 6 : 12}" height="${r1(r * (i % 6 ? 0.1 : 0.17))}" fill="${i / 24 <= share + 1e-9 ? inks.pink : inks.black}" transform="rotate(${r1(from + (SWEEP * i) / 24)})"/>`).join('');
      const turn = from + SWEEP * share;
      return [
        drawing(area, `<g transform="translate(${r1(cx)} ${r1(cy)})">${ticks}<g transform="rotate(${from})">${ringArc(0, r1(r * 0.74), r1(r * 0.07), (SWEEP / 360) * share, inks.pink)}</g></g>`),
        withAnim(drawing(area, `<g ${mark('open', share * 24)} transform="translate(${r1(cx)} ${r1(cy)}) rotate(${turn.toFixed(2)})"><circle r="${r1(r * 0.64)}" fill="${inks.black}"/>${Array.from({ length: 18 }, (_, i) => `<rect x="${r1(-r * 0.03)}" y="${r1(-r * 0.69)}" width="${r1(r * 0.06)}" height="${r1(r * 0.12)}" fill="${inks.black}" transform="rotate(${i * 20})"/>`).join('')}<rect x="${r1(-r * 0.035)}" y="${r1(-r * 0.58)}" width="${r1(r * 0.07)}" height="${r1(r * 0.36)}" fill="${inks.yellow}"/></g>`), 'fade'),
      ];
    },
  });
}

/** 19. All agent hours added up: a strip of gaffer tape a year. */
function nonStop(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'studio-time');
  const { inks } = input.kit;
  const f = facts.agentHours(d, 12);
  return flyer(card, input, {
    paper: 'pink', title: 'NONSTOP', big: f.value, label: f.label, said: f.said, note: card.footer, key: `tape right across = ${f.unit} of hours`,
    art: (area) => {
      const count = Math.max(1, Math.ceil(f.years / f.each - 1e-9));
      const slot = area.height / count;
      const tall = Math.min(slot * 0.7, 170);
      return [
        drawing(area, Array.from({ length: count }, (_, i) => `<rect x="2" y="${r1(slot * (i + 0.5) - tall / 2 + 2)}" width="${area.width - 4}" height="${r1(tall - 4)}" fill="none" stroke="${inks.black}" stroke-width="4" stroke-dasharray="14 10"/>`).join('')),
        ...comeOn(area, Array.from({ length: count }, (_, i) => {
          const w = scaled(Math.max(0, Math.min(1, (f.years / f.each) * part(input.progress) - i)), 1, area.width);
          const y = slot * (i + 0.5) - tall / 2;
          return w ? `<rect ${mark('year', w)} x="0" y="${r1(y)}" width="${r1(w)}" height="${r1(tall)}" fill="${inks.black}"/>${w > 40 ? `<rect x="14" y="${r1(y + tall * 0.2)}" width="${r1(w - 28)}" height="${r1(Math.max(2, tall * 0.07))}" fill="${[inks.yellow, inks.white][i % 2]}"/>` : ''}` : '';
        })),
      ];
    },
  });
}

/** 20. Who started the work: posters pasted over each other, as tall as their share of the hours. */
function runsItself(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'factory');
  const { inks } = input.kit;
  const f = facts.factory(d);
  const look: Record<string, string> = { you: inks.black, 'your agents': inks.pink, automatic: inks.yellow, unknown: inks.grey };
  return flyer(card, input, {
    paper: 'white', title: 'WHO STARTED IT?', big: f.value, label: f.label, said: f.said, note: f.note, key: 'the taller the poster, the more hours',
    art: (area) => {
      const w = area.width * 0.46;
      let y = 0;
      const spots = f.parts.map((p) => { const h = area.height * p.share; const at = { ...p, y, h }; y += h; return at; });
      // Names stand in order beside the posters, each tied to its own.
      const row = Math.min(110, area.height / spots.length);
      const first = (area.height - row * spots.length) / 2;
      return [
        ...comeOn(area, spots.map((p) => `<rect ${mark('who', p.h)} x="0" y="${p.y.toFixed(2)}" width="${r1(w)}" height="${p.h.toFixed(2)}" fill="${look[p.name]!}"/>`), { layers: 4 }),
        drawing(area, `<rect x="2.5" y="2.5" width="${r1(w - 5)}" height="${r1(area.height - 5)}" fill="none" stroke="${inks.black}" stroke-width="5"/>${spots.map((p, i) => `<path d="M${r1(w)} ${r1(p.y + p.h / 2)}L${r1(w + 50)} ${r1(first + row * (i + 0.5))}" stroke="${inks.black}" stroke-width="4"/>`).join('')}`),
        ...spots.flatMap((p, i) => { const mid = area.y + first + row * (i + 0.5); return [box(area.x + w + 56, mid - 16, 32, 32, { backgroundColor: look[p.name]!, border: `3px solid ${inks.black}` }), ...label(p.label, area.width - w - 106, 42, area.x + w + 104, mid, inks.black)]; }),
      ];
    },
  });
}

/** 21. Models new to your record: a star patch each, in its maker's colour. */
function newBlood(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'discography');
  const { inks } = input.kit;
  const f = facts.models(d);
  const recent = input.format === 'story' ? d.models.slice(-4).reverse() : [];
  // Filled, outlined or dotted: six makers have to be told apart in three inks.
  const looks = [[inks.black, inks.black], [inks.pink, inks.black], [inks.white, inks.black], ['url(#halftone)', inks.black], [inks.grey, inks.black], [inks.hot, inks.hot]] as const;
  const lookOf = (maker: string) => looks[Math.max(0, d.makers.findIndex((m) => m.name === maker)) % looks.length]!;
  const star = (x: number, y: number, r: number, maker: string, kind: string) => `<path ${kind} d="M${Array.from({ length: 10 }, (_, k) => { const a = (k * Math.PI) / 5; const q = k % 2 ? r * 0.44 : r; return `${r1(x + q * Math.sin(a))} ${r1(y - q * Math.cos(a))}`; }).join('L')}Z" fill="${lookOf(maker)[0]}" stroke="${lookOf(maker)[1]}" stroke-width="${r1(Math.max(1.5, r * 0.06))}"/>`;
  return flyer(card, input, {
    paper: 'yellow', title: 'NEW BLOOD', big: n(d.models.length), label: f.label, said: f.said, note: card.footer, bigMax: 220, ...(recent.length ? { list: { height: recent.length * 66, draw: (area: Area) => typedList(recent.map((m) => ({ name: m.name, share: m.date })), area, inks, 66) } } : {}),
    art: (area) => {
      let [x, line] = [0, 0];
      const spots = d.makers.map((m) => { const word = `${m.name} ${m.count}`; const w = 42 + textWidth(word, 'mono', MIN_TEXT) + 28; if (x + w - 28 > area.width && x > 0) [x, line] = [0, line + 1]; const at = { x, line, word, maker: m.name }; x += w; return at; });
      const keyH = (line + 1) * 42;
      const room = { ...area, height: area.height - keyH - 10 };
      const spot = pack(f.ordered.length, room, 1, 300);
      const defs = halftone(inks.black, 9, 3);
      return [
        ...comeOn(room, f.ordered.map((m, i) => star(spot.at(i).x, spot.at(i).y + spot.size * 0.03, spot.size * 0.46, m.maker, mark('model'))), { mix: true, defs }),
        ...spots.flatMap((q) => { const y = area.y + area.height - keyH + q.line * 42 + 16; return [drawing({ x: area.x + q.x, y: y - 8, width: 34, height: 34 }, `<defs>${defs}</defs>${star(17, 18, 15, q.maker, '')}`), ...set(q.word, 'mono', MIN_TEXT, area.x + q.x + 42, y, inks.black).nodes]; }),
      ];
    },
  });
}

/** 22. Prompts you sent: a megaphone. */
function shoutIt(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'prompts');
  const { inks } = input.kit;
  const f = facts.prompts(d);
  return flyer(card, input, {
    paper: 'pink', title: 'SHOUT IT', big: n(d.total), at: 'below', label: f.label, said: f.said, note: card.footer,
    art: (area) => {
      const k = Math.min(area.width / 900, area.height / 560);
      const g = (body: string) => `<g transform="translate(${r1((area.width - 900 * k) / 2)} ${r1((area.height - 560 * k) / 2)}) scale(${k.toFixed(3)})">${body}</g>`;
      return [...comeOn(area, [
        g(`<path d="M70 230H230L560 70V490L230 330H70Z" fill="${inks.black}"/><rect x="545" y="50" width="42" height="460" rx="20" fill="${inks.yellow}" stroke="${inks.black}" stroke-width="10"/><path d="M150 330H250L290 520H190Z" fill="${inks.black}"/><rect x="40" y="250" width="50" height="60" fill="${inks.yellow}"/>`),
      ], { loop: 'shake' }), ...comeOn(area, [
        g(`<path d="M650 280H850M635 170L810 70M635 390L810 490" stroke="${inks.black}" stroke-width="30" stroke-linecap="round"/>`),
      ], { loop: 'blink' })];
    },
  });
}

/** 23. What you use each agent for: a fader a role. */
function theBand(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'band-roles');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const shown = d.players.slice(0, story ? 4 : 2);
  return flyer(card, input, {
    paper: 'white', title: 'THE BAND', big: null, ...facts.players(card, d, 'band'), key: '% of sessions, by their first prompt',
    art: (area) => {
      const slot = Math.min(440, area.height / shown.length);
      const top = area.y + (area.height - slot * shown.length) / 2;
      return shown.flatMap((p, i) => {
        const y = top + i * slot;
        const size = Math.max(34, Math.min(slot * 0.2, fitType(p.agent.toUpperCase(), 'marker', area.width, 84)));
        const name = set(cutType(p.agent.toUpperCase(), 'marker', size, area.width), 'marker', size, area.x, y + 10, i % 2 ? inks.black : inks.hot);
        const about = set(cutType(p.about, 'mono', MIN_TEXT, area.width), 'mono', MIN_TEXT, area.x, name.bottom + 12, inks.black);
        const cell = area.width / p.shares.length;
        const labels = y + slot - 36;
        const base = labels - 14;
        const room = base - about.bottom - 44;
        return [
          ...name.nodes, ...about.nodes,
          ...p.shares.flatMap((s, k) => {
            const main = s.role === p.role;
            const x = area.x + cell * k;
            const h = scaled(s.pct, 100, room, input.progress);
            const still = scaled(s.pct, 100, room);
            return [
              withLoop(withAnim(drawing({ x, y: base - room - 4, width: cell - 16, height: room + 8 }, `<rect x="2" y="2" width="${r1(cell - 20)}" height="${r1(room + 2)}" fill="none" stroke="${inks.grey}" stroke-width="3"/>${h ? `<rect ${mark('role', h)} x="0" y="${r1(room + 4 - h)}" width="${r1(cell - 16)}" height="${r1(h)}" fill="${main ? inks.pink : inks.black}"/>` : ''}`), 'fade'), 'shimmer', -k / p.shares.length),
              ...set(facts.rolePct(s, p.role), 'mono', MIN_TEXT, x + 6, Math.max(about.bottom + 12, base - still - 30), inks.black).nodes, ...set(s.role.toUpperCase(), 'mono', MIN_TEXT, x, labels, main ? inks.hot : inks.black).nodes,
            ];
          }),
        ];
      });
    },
  });
}

/** 24. The bill: the damage. */
function theDamage(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'spend');
  const { inks } = input.kit;
  const story = input.format === 'story';
  return flyer(card, input, {
    paper: 'yellow', title: 'THE DAMAGE', big: d.total, ...facts.bill(d), note: card.footer,
    art: (area) => {
      const rows = story || !d.rows.length ? [...d.rows, { label: 'total', value: d.total }] : d.rows;
      const w = area.width - 80;
      const head = story ? 120 : 50;
      const row = Math.min(128, (area.height - head - 20) / rows.length);
      const h = head + row * rows.length + 20;
      const size = Math.min(40, row * 0.5);
      return [withAnim(box(area.x + 40, area.y + (area.height - h) / 2, w, h, { transform: `rotate(${story ? -2 : -1}deg)` }, [
        drawing({ x: 0, y: 0, width: w, height: h }, `<path d="${torn(0, 0, w, h, 3, 5)}" fill="${inks.white}"/>${tape(w / 2, 4, 150, 4, inks.pink)}`), ...set(`INVOICE · ${card.place!.year}`, 'typed', story ? 40 : 26, 40, story ? 50 : 24, inks.black).nodes,
        ...rows.flatMap((r, i) => {
          const y = head + i * row;
          const last = r.label === 'total';
          const value = set(r.value, last ? 'poster' : 'typed', size, w - 40, y + (row - inkHeight(r.value, 'typed', size)) / 2, last ? inks.hot : inks.black, 'right');
          const name = cutType(r.label, 'typed', size, w - 100 - value.width);
          return [box(40, y, w - 80, last ? 5 : 3, { backgroundColor: inks.black }), ...set(name, 'typed', size, 40, y + (row - inkHeight(name, 'typed', size)) / 2, inks.black).nodes, ...value.nodes];
        }),
      ]), 'fade')];
    },
  });
}

/** 25. The project that took the most out of you: its weeks, as noise. */
function magnumOpus(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'magnum-opus');
  const { inks } = input.kit;
  const story = input.format === 'story';
  const f = facts.opus(d);
  return flyer(card, input, {
    paper: 'pink', title: 'MAGNUM OPUS', at: 'below', big: n(d.commits), label: f.label, said: f.said, note: d.note, key: f.key,
    art: (area) => {
      const named = d.title ? paragraph(d.title.toUpperCase(), 'marker', story ? 50 : 32, area.x, area.y, area.width, story ? 2 : 1, { color: inks.black, leading: 1.15 }) : null;
      const y = named ? named.bottom + (story ? 30 : 14) : area.y;
      const plot = { ...area, y, height: area.y + area.height - 36 - y };
      const slot = Math.min(150, area.width / d.weekly.length);
      const left = (area.width - slot * d.weekly.length) / 2;
      return [
        ...comeOn(plot, d.weekly.map((v, i) => { const h = scaled(v, f.peak, plot.height, input.progress); const w = Math.max(3, slot - Math.min(10, slot * 0.2)); return h ? `<path ${mark('week', h)} d="M${r1(left + slot * i)} ${r1(plot.height)}V${r1(plot.height - h + Math.min(8, h * 0.08))}L${r1(left + slot * i + w * 0.4)} ${r1(plot.height - h)}L${r1(left + slot * i + w)} ${r1(plot.height - h + Math.min(14, h * 0.12))}V${r1(plot.height)}Z" fill="${v === f.peak ? inks.yellow : inks.black}"/>` : ''; }), { layers: 4 }),
        ...(named?.nodes ?? []), ...set(d.first.toUpperCase(), 'mono', MIN_TEXT, area.x, area.y + area.height - 22, inks.black).nodes, ...set(f.last.toUpperCase(), 'mono', MIN_TEXT, area.x + area.width, area.y + area.height - 22, inks.black, 'right').nodes,
      ];
    },
  });
}

/** 28. The setlist, taped to the floor. */
function setlist(card: Card, input: RockInput): Scene {
  const d = dataOf(card, 'back-cover');
  const { inks } = input.kit;
  return flyer(card, input, {
    paper: 'white', title: 'SETLIST', big: null, said: `That's the record, ${card.place!.year}. Now make your own.`, note: 'all commits reserved',
    art: (area) => {
      const slot = Math.min(140, area.height / Math.max(1, d.tracks.length));
      const top = area.y + (area.height - slot * d.tracks.length) / 2;
      return d.tracks.flatMap((t, i) => {
        const value = t.toUpperCase();
        const size = Math.max(30, Math.min(Math.floor(slot * 0.56), fitType(value, 'marker', area.width, 78)));
        const line = cutType(value, 'marker', size, area.width);
        return [withAnim(moving(set(line, 'marker', size, area.x, top + i * slot + (slot - inkHeight(line, 'marker', size)) / 2, i === d.tracks.length - 1 ? inks.hot : inks.black), 'jitter', (i * 3) / 8), 'fade')];
      });
    },
  });
}

export const ROCK_CARDS: RockScenes = {
  hero: single, credits: lineUp, 'biggest-day': bigShow, 'golden-hour': doorsAt, 'night-owl': lightsOut, streak: noDaysOff, genre: whatYouPlay, areas: homeTurf, projects: backCatalog, lines: writeCut, 'opening-closing': firstLast, remixes: scrapThat,
  'b-sides': leftOff, tickets: wristbands, cycle: countIn, 'bug-feature': versus, reviews: guestSpots, orchestra: wallOfNoise, 'hours-with': goesTo24, 'studio-time': nonStop, factory: runsItself, discography: newBlood, prompts: shoutIt, 'band-roles': theBand,
  spend: theDamage, 'magnum-opus': magnumOpus, 'back-cover': setlist,
};
