import type { Card, CardId } from '../../cards.js';
import type { Node } from '../nodes.js';
import { dataOf, n, poster, type Area, type Scene, type SceneInput } from './frame.js';
import type { Kit } from './kit.js';
import { box, cone, drawing, graffiti, MIN_TEXT, paragraph, ringArc, text, vinyl, withAnim } from './parts.js';
import { cutType, fitType, inkHeight, textWidth } from './type.js';

/** Side A, tracks 2 on: you. Each scene is the shared poster with its own artwork, drawn from the card's numbers. */
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Columns for 24 hours or any run of numbers, the tallest filling the area. Zero draws nothing. */
export function columns(values: number[], area: Area, gap: number, colorOf: (i: number) => string, progress: number): Node[] {
  const peak = Math.max(0, ...values);
  const w = (area.width - gap * (values.length - 1)) / values.length;
  return values.flatMap((v, i) => {
    const h = peak > 0 ? Math.max(v > 0 ? 4 : 0, (area.height * v * Math.min(1, progress)) / peak) : 0;
    return h > 0 ? [withAnim(box(area.x + i * (w + gap), area.y + area.height - h, w, h, { backgroundColor: colorOf(i) }), 'grow')] : [];
  });
}

/** Hour marks under 24 columns. */
const hourMarks = (area: Area, y: number, color: string): Node[] =>
  ([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, label]) => text(label, 'mono', MIN_TEXT, area.x + (area.width * h) / 24, y, { color }).nodes);

export type Row = { name: string; about?: string; share?: string };
export const ROW = 74;
/** Rows with a rule above each, numbered unless told not to: name, a word about it, and its share. */
export function rows(list: Row[], area: Area, color: string, accent: string, rule: string, numbered = true): Node[] {
  return list.flatMap((r, i) => {
    const y = area.y + i * ROW;
    const mid = y + 24;
    const share = text(r.share ?? '', 'mega', 44, area.x + area.width, mid, { color, align: 'right' });
    const name = cutType(r.name.toUpperCase(), 'wide', 28, r.about ? 400 : area.width - 190);
    const about = r.about ? cutType(r.about, 'mono', MIN_TEXT, area.width - 60 - 420 - share.width - 24) : null;
    return [
      box(area.x, y, area.width, 2, { backgroundColor: rule }),
      ...(numbered ? text(String(i + 1), 'mega', 44, area.x, mid, { color: accent }).nodes : []),
      ...text(name, 'wide', 28, area.x + (numbered ? 46 : 0), mid + 5, { color }).nodes,
      ...(about ? text(about, 'mono', MIN_TEXT, area.x + 46 + 420, mid + 7, { color }).nodes : []),
      ...(r.share ? share.nodes : []),
    ];
  });
}

/** 2. The credits: one ring of the record per name, lit for its share of the commits. */
function credits(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'credits');
  const { black, paper, red, blue, yellow, rim, tile1, pad } = input.kit.inks;
  const inks = [red, blue, yellow, paper, rim, tile1, pad];
  const top = d.shares[0];
  const named = top && d.agents.includes(top.name);
  return poster(card, input, {
    ground: paper, color: black, title: 'The Credits', titleInks: { fill: red, block: black },
    big: { value: top?.label ?? '0%', under: red, max: 330 }, label: top?.name.toUpperCase(),
    said: named ? `${top.name} is on ${top.label.replace('<', 'under ')} of the record.` : `Feat. ${d.agents.join(', ')}.`,
    note: d.shares.some((r) => r.name === 'No agent on record') ? 'no agent on record = no co-author line, agent branch or agent session at commit time' : card.footer,
    art: (area) => {
      const size = Math.min(area.height, 500);
      const y = area.y + (area.height - size) / 2;
      const list = d.shares.slice(0, 7);
      const step = Math.min(44, 260 / list.length);
      const rings = list.map((r, i) => ringArc(500, 460 - i * step, step - 8, r.share * Math.min(1, input.progress), inks[i]!)).join('');
      const x = area.x + size + 44;
      const line = Math.min(64, size / list.length);
      return [
        ...vinyl(size, area.x, y, input.kit, { label: yellow, labelSize: 130, rings }),
        ...list.flatMap((r, i) => {
          const ly = area.y + (area.height - line * list.length) / 2 + i * line + (line - 18) / 2;
          const share = text(r.label, 'mono', MIN_TEXT, area.x + area.width, ly, { color: black, align: 'right' });
          return [
            box(x, ly - 4, 26, 26, { backgroundColor: black }), box(x + 3, ly - 1, 20, 20, { backgroundColor: inks[i]! }),
            ...text(cutType(r.name, 'mono', MIN_TEXT, area.x + area.width - x - 40 - share.width - 14), 'mono', MIN_TEXT, x + 40, ly, { color: black }).nodes, ...share.nodes,
          ];
        }),
      ];
    },
  });
}

/** 3. The biggest day, between the three before it and the three after. */
function hitSingle(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'biggest-day');
  const { black, paper, red, blue, yellow, casing } = input.kit.inks;
  const date = new Date(`${d.date}T00:00:00Z`);
  return poster(card, input, {
    ground: red, color: black, title: 'Hit Single', titleInks: { fill: yellow, block: black },
    big: { value: n(d.commits), under: blue, count: true }, label: d.commits === 1 ? 'COMMIT IN ONE DAY' : 'COMMITS IN ONE DAY',
    said: `${WEEKDAY[date.getUTCDay()]}, ${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}. No day was louder.`,
    note: card.footer, badge: [{ text: 'NO.', role: 'mono', max: 26 }, { text: '1', role: 'mega', max: 110 }],
    art: (area) => {
      const h = Math.min(area.height, 460);
      const y = area.y + (area.height - h) / 2;
      const peak = Math.max(1, ...d.week.map((x) => x.commits));
      const slot = (area.width - 40) / 7;
      // Seven cones side by side: as big as fits the widest pair, area in proportion to the day.
      const widths = d.week.map((x) => Math.sqrt(x.commits / peak));
      const scale = Math.min(h - 120, (area.width - 60 - 7 * 12) / Math.max(1, widths.reduce((s, w) => s + Math.max(w, 0.12), 0)));
      let x = area.x + 30 + (area.width - 60 - widths.reduce((s, w) => s + Math.max(w, 0.12) * scale + 12, -12)) / 2;
      return [
        box(area.x, y, area.width, h, { backgroundColor: casing, borderRadius: 16 }),
        ...(d.week.length
          ? d.week.flatMap((day, i) => {
              const size = widths[i]! * scale;
              const room = Math.max(size, 0.12 * scale);
              const cx = x + room / 2;
              x += room + 12;
              const label = Math.max(room, 48) >= 44 ? day.day.toUpperCase() : day.day[0]!;
              return [
                ...(size > 6 ? [cone(size, cx, y + (h - 56) / 2, input.kit, day.peak ? red : undefined)] : []),
                ...text(room < 56 ? label[0]! : label, 'mono', MIN_TEXT, cx, y + h - 46, { color: day.peak ? yellow : paper, align: 'center' }).nodes,
              ];
            })
          : [cone(Math.min(h - 60, slot * 3), area.x + area.width / 2, y + h / 2, input.kit, red)]),
      ];
    },
  });
}

const hourName = (h: number) => (h % 24 === 0 ? 'midnight' : h === 12 ? 'noon' : String(h % 12 || 12));

/** 4. The hour you commit most, on a radio tuned to it. */
function peakHour(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'golden-hour');
  const { black, paper, red, blue, yellow, casing, cone: grille } = input.kit.inks;
  return poster(card, input, {
    ground: blue, color: paper, title: 'When You Peak', titleInks: { fill: yellow, block: red },
    big: { value: card.big.toUpperCase(), under: red },
    said: `Golden hour. ${n(d.commits)} ${d.commits === 1 ? 'commit' : 'commits'} landed between ${hourName(d.hour)} and ${hourName(d.hour + 1)}.`, note: 'by your own clock; commits an agent authored are left out',
    art: (area) => {
      const pad = input.format === 'story' ? 44 : 26;
      const knobs = area.height > 460 ? 120 : 0;
      const face = { x: area.x + pad, y: area.y + pad + 44, width: area.width - pad * 2, height: area.height - pad * 2 - 44 - knobs };
      const plot = { x: face.x + 18, y: face.y + 18, width: face.width - 36, height: face.height - 36 - 40 };
      const knob = (x: number) => drawing({ x, y: area.y + area.height - 136, width: 110, height: 110 }, `<circle cx="55" cy="55" r="52" fill="${grille}"/>${Array.from({ length: 12 }, (_, k) => `<rect x="53" y="6" width="4" height="26" fill="${black}" transform="rotate(${k * 30} 55 55)"/>`).join('')}<circle cx="55" cy="55" r="18" fill="${yellow}"/>`);
      return [
        box(area.x, area.y, area.width, area.height, { backgroundColor: black, borderRadius: 28 }),
        ...text('MT · FM · STEREO', 'mono', MIN_TEXT, area.x + pad, area.y + pad, { color: yellow }).nodes,
        ...text(`TUNED TO ${card.big.toUpperCase()}`, 'mono', MIN_TEXT, area.x + area.width - pad, area.y + pad, { color: red, align: 'right' }).nodes,
        box(face.x, face.y, face.width, face.height, { backgroundColor: casing }),
        ...columns(d.hourly, plot, 6, (i) => (i === d.hour ? red : paper), input.progress),
        ...hourMarks(plot, plot.y + plot.height + 18, paper),
        ...(knobs ? [knob(area.x + 90), knob(area.x + area.width - 200)] : []),
      ];
    },
  });
}

/** 5. Commits between midnight and 5 AM, under a moon. */
function afterHours(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'night-owl');
  const { black, paper, red, yellow, pad } = input.kit.inks;
  return poster(card, input, {
    ground: black, color: paper, title: 'After Hours', titleInks: { fill: yellow, block: red },
    big: { value: n(d.commits), under: red, count: true }, label: d.commits === 1 ? 'COMMIT AFTER MIDNIGHT' : 'COMMITS AFTER MIDNIGHT',
    said: `${cap(d.share)} of your year happened while the city slept.`, note: 'midnight to 5 AM by your own clock, agents excluded',
    art: (area) => {
      const sky = area.height * 0.36;
      const plot = { ...area, y: area.y + sky, height: area.height - sky - 44 };
      const r = Math.min(110, sky / 2);
      const star = (x: number, y: number, s: number) => `<path d="M${x} ${y - s}L${x + s / 5} ${y - s / 5}L${x + s} ${y}L${x + s / 5} ${y + s / 5}L${x} ${y + s}L${x - s / 5} ${y + s / 5}L${x - s} ${y}L${x - s / 5} ${y - s / 5}Z" fill="${paper}"/>`;
      const cx = area.width * 0.76;
      return [
        drawing({ ...area, height: sky + 20 }, `<circle cx="${cx}" cy="${r + 4}" r="${r}" fill="${yellow}"/><circle cx="${cx + r * 0.42}" cy="${r * 0.72}" r="${r * 0.86}" fill="${black}"/>${star(120, sky * 0.3, 16)}${star(330, sky * 0.66, 11)}${star(520, sky * 0.22, 13)}${star(60, sky * 0.8, 9)}`),
        ...columns(d.hourly, plot, 6, (i) => (i < 5 ? red : pad), input.progress), ...hourMarks(plot, plot.y + plot.height + 18, paper),
      ];
    },
  });
}

/** 6. The longest run of days with a commit, with every day of the year as a tile. */
function streak(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'streak');
  const { black, paper, red, blue, yellow, tile0, tile1 } = input.kit.inks;
  const shades = [tile0, tile1, blue, red, black];
  return poster(card, input, {
    ground: paper, color: black, title: 'Longest Streak', titleInks: { fill: red, block: black },
    big: null, label: d.days === 1 ? 'DAY IN A ROW' : 'DAYS IN A ROW',
    said: d.days === 1 ? `${d.start}. ${n(d.activeDays)} active ${d.activeDays === 1 ? 'day' : 'days'} in all.` : `${d.start} to ${d.end}. ${n(d.activeDays)} active days in all.`,
    note: 'one tile a day: pale is quiet, then blue, red and black for the busiest',
    art: (area) => {
      const story = input.format === 'story';
      const weeks = d.grid.length;
      const bands = weeks ? (story ? 2 : 1) : 0;
      const per = Math.ceil(weeks / Math.max(1, bands));
      const gap = story ? 5 : 3;
      const cell = weeks ? (area.width - gap * (per - 1)) / per : 0;
      const band = cell * 7 + gap * 6;
      const tiles = Array.from({ length: bands }, (_, b) =>
        d.grid.slice(b * per, (b + 1) * per).flatMap((week, w) => week.map((shade, k) => `<rect x="${(w * (cell + gap)).toFixed(1)}" y="${(b * (band + 34) + k * (cell + gap)).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" rx="3" fill="${shades[shade] ?? tile0}"/>`))).flat().join('');
      const height = bands * band + Math.max(0, bands - 1) * 34;
      const room = area.height - height - (story ? 56 : 24);
      const number = n(d.days);
      const inks = { fill: yellow, block: red, outline: black, lean: 5 };
      const at = (size: number) => graffiti(number, size, area.x - 16, 0, inks);
      const unit = at(400);
      const size = Math.floor(400 * Math.min(1.15, room / unit.bottom, area.width / unit.width));
      return [...(weeks ? [withAnim(drawing({ ...area, height }, tiles), 'fade')] : []), ...graffiti(number, size, area.x - 16, area.y + area.height - at(size).bottom, inks).nodes];
    },
  });
}

const KIND: Record<string, string> = { feat: 'features', fix: 'fixes', test: 'tests', docs: 'docs', chore: 'chores', refactor: 'refactors', perf: 'speed-ups', style: 'style', ci: 'CI', build: 'builds', revert: 'reverts' };

/** A percentage in words that never rounds up to all or down to none. */
const roundShare = (pct: number) => (pct < 1 ? 'under 1%' : pct >= 99.5 && pct < 100 ? `${Math.min(99.9, Math.floor(pct * 10) / 10)}%` : `${Math.round(pct)}%`);

/** 7. The kind of commit you make most, in spray paint. */
function genre(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'genre');
  const { black, paper, red, blue, yellow } = input.kit.inks;
  const inks = [black, red, blue, paper];
  return poster(card, input, {
    ground: yellow, color: black, title: 'Your Genre', titleInks: { fill: red, block: black }, big: { value: d.top, under: red, max: 440 },
    said: `${cap(roundShare(d.pct))} of your changes were ${KIND[d.top] ?? d.top}.${d.language ? ` Top language: ${d.language}.` : ''}`,
    note: 'by the word each commit starts with; a squash merge counts once',
    art: (area) => {
      const slot = Math.min(150, area.height / d.rows.length);
      const thick = slot * 0.62;
      const top = area.y + (area.height - slot * d.rows.length) / 2;
      const most = Math.max(...d.rows.map((r) => r.pct));
      const size = input.format === 'story' ? 34 : 28;
      const labels = d.rows.map((r) => `${r.prefix.toUpperCase()} ${roundShare(r.pct).replace('under ', '<')}`);
      const room = area.width - Math.max(...labels.map((l) => textWidth(l, 'mono', size))) - 28;
      return d.rows.flatMap((r, i) => {
        const w = Math.max(8, (room * r.pct * Math.min(1, input.progress)) / most);
        const y = top + i * slot;
        const drip = w > 90 ? [box(area.x + w - 52, y + thick - 8, 10, slot * (0.2 + i * 0.05), { backgroundColor: inks[i]!, borderRadius: 5 })] : [];
        return [
          ...drip, withAnim(box(area.x, y, w, thick, { backgroundColor: inks[i]!, borderRadius: thick / 2 }), 'fill'),
          ...text(labels[i]!, 'mono', size, area.x + w + 24, y + (thick - inkHeight(labels[i]!, 'mono', size)) / 2, { color: black }).nodes,
        ];
      });
    },
  });
}

/** The most sleeves the crate holds. */
const CRATE = 27;

/** 8. Your projects: a crate of sleeves, one per project, and the biggest five. */
function albums(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'projects');
  const { black, paper, red, blue, yellow, pad } = input.kit.inks;
  const story = input.format === 'story';
  const shown = d.rows.slice(0, story ? 5 : 4);
  const list = (area: Area) => rows(shown, area, paper, yellow, pad);
  return poster(card, input, {
    ground: black, color: paper, title: 'Your Albums', titleInks: { fill: yellow, block: red },
    big: { value: n(d.total), under: red, count: true, max: 330 }, label: d.total === 1 ? 'ALBUM' : 'ALBUMS', said: 'Where your year went.', note: d.total > CRATE && story ? `${CRATE} of ${n(d.total)} sleeves shown; ${card.footer}` : card.footer,
    ...(story ? { list: { height: shown.length * ROW, draw: list } } : {}),
    art: (area) => {
      if (!story) return list({ ...area, y: area.y + (area.height - shown.length * ROW) / 2 });
      const covers = Math.min(d.total, CRATE);
      const gap = 10;
      const per = covers <= 4 ? covers : covers <= 10 ? Math.ceil(covers / 2) : 9;
      const lines = Math.ceil(covers / per);
      const cell = Math.min((area.width - gap * (per - 1)) / per, (area.height - gap * (lines - 1)) / lines, 320);
      const left = (area.width - per * cell - (per - 1) * gap) / 2;
      const faces: [string, string][] = [[red, black], [blue, paper], [paper, red], [yellow, black], [paper, blue]];
      const top = (area.height - lines * cell - (lines - 1) * gap) / 2;
      const body = Array.from({ length: covers }, (_, i) => {
        const [back, mark] = i < shown.length ? faces[i]! : [pad, black];
        const x = left + (i % per) * (cell + gap);
        const y = top + Math.floor(i / per) * (cell + gap);
        const c = cell / 2;
        const shape = i % 3 === 0 ? `<circle cx="${x + c}" cy="${y + c}" r="${c * 0.45}" fill="${mark}"/>` : i % 3 === 1 ? `<rect x="${x + c * 0.5}" y="${y + c * 0.5}" width="${c}" height="${c}" fill="${mark}"/>` : `<path d="M${x + c * 0.4} ${y + c * 1.5}L${x + c} ${y + c * 0.45}L${x + c * 1.6} ${y + c * 1.5}Z" fill="${mark}"/>`;
        return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${back}"/>${shape}`;
      }).join('');
      return [withAnim(drawing(area, body), 'fade')];
    },
  });
}

/** Your top-level folders (from the standard level). */
function areas(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'areas');
  const { black, paper, red, yellow, pad } = input.kit.inks;
  const top = d.rows[0]!;
  const max = fitType(top.name, 'mega', 922, 400);
  return poster(card, input, {
    ground: black, color: paper, title: 'Where You Lived', titleInks: { fill: yellow, block: red },
    big: { value: max < 90 ? cutType(top.name, 'mega', 90, 922) : top.name, under: red }, said: 'The folder you touched most.', note: card.footer,
    art: (area) => {
      const list = d.rows.slice(0, Math.max(1, Math.min(8, Math.floor(area.height / ROW))));
      return rows(list, { ...area, y: area.y + (area.height - list.length * ROW) / 2 }, paper, yellow, pad);
    },
  });
}

/** 9. Lines written against lines deleted, as two level meters on one scale. */
function lines(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'lines');
  const { paper, red, blue, yellow, black } = input.kit.inks;
  const ratio = d.deleted ? d.written / d.deleted : 0;
  const said = d.deleted === 0 ? (d.written ? 'And not one of them cut.' : 'Nothing written, nothing cut.') : d.written > d.deleted ? `${ratio < 100 ? ratio.toFixed(1) : n(Math.round(ratio))} lines written for every one you cut.` : d.written === d.deleted ? 'One line cut for every one you wrote.' : 'You cut more than you wrote.';
  return poster(card, input, {
    ground: blue, color: paper, title: 'Lines on the Record', titleInks: { fill: yellow, block: red },
    big: { value: n(d.written), under: red, count: true }, label: d.written === 1 ? 'LINE WRITTEN' : 'LINES WRITTEN', said, note: card.footer,
    art: (area) => {
      const peak = Math.max(1, d.written, d.deleted);
      const gap = 40;
      const w = (area.width - gap) / 2;
      return ([['WRITTEN', d.written, paper], ['DELETED', d.deleted, yellow]] as const).flatMap(([label, value, color], i) => {
        const x = area.x + i * (w + gap);
        const plot = area.height - 56;
        const h = value > 0 ? Math.max(4, (plot * value * Math.min(1, input.progress)) / peak) : 0;
        // Cut into bars like a level meter; the height is the number, the cuts are only style.
        const cuts = Array.from({ length: Math.floor(h / 34) }, (_, k) => box(x, area.y + plot - (k + 1) * 34, w, 6, { backgroundColor: blue }));
        return [
          ...(h > 0 ? [withAnim(box(x, area.y + plot - h, w, h, { backgroundColor: color }), 'grow')] : []), ...cuts, box(x, area.y + plot, w, 4, { backgroundColor: black }),
          ...text(`${n(value)} ${label}`, 'mono', fitType(`${n(value)} ${label}`, 'mono', w, 30), x, area.y + plot + 26, { color }).nodes,
        ];
      });
    },
  });
}

/** 10. The first and last commits of the year, on a cassette. */
function openingClosing(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'opening-closing');
  const { black, paper, red, blue, yellow, cone: inner } = input.kit.inks;
  const story = input.format === 'story';
  const size = Math.min(...[d.opening.date, d.closing.date].map((v) => fitType(v.toUpperCase(), 'mega', 440, story ? 230 : 170)));
  const subjects = !!(d.opening.subject || d.closing.subject);
  const height = 24 + 26 + inkHeight('DEC 30', 'mega', size) + 10 + (subjects ? 110 : 0);
  return poster(card, input, {
    ground: red, color: black, title: 'Opening & Closing', titleInks: { fill: yellow, block: black }, big: null,
    said: 'Your first and last commits of the year.', note: card.footer,
    list: {
      height,
      draw: (area) => ([['OPENING', d.opening, blue], ['CLOSING', d.closing, yellow]] as const).flatMap(([label, m, under], i) => {
        const x = area.x + i * 496;
        const tag = text(`${label} · ${m.time}`, 'mono', MIN_TEXT, x, area.y, { color: black });
        const date = text(m.date.toUpperCase(), 'mega', size, x - 4, tag.bottom + 26, { color: black });
        const second = text(m.date.toUpperCase(), 'mega', size, x + 4, tag.bottom + 32, { color: under }).nodes.map((node) => ({ ...node, props: { ...node.props, hidden: true } }));
        return [...tag.nodes, ...second, ...date.nodes, ...(m.subject ? paragraph(m.subject, 'mono', MIN_TEXT, x, date.bottom + 34, 440, 2, { color: black, leading: 1.3 }).nodes : [])];
      }),
    },
    art: (area) => {
      const w = Math.min(area.width, area.height * 1.58);
      const h = w / 1.58;
      const at = { x: area.x + (area.width - w) / 2, y: area.y + (area.height - h) / 2 };
      const k = w / 940;
      const reel = (x: number) => withAnim(drawing({ x: at.x + (x - 62) * k, y: at.y + (296 - 62) * k, width: 124 * k, height: 124 * k }, `<g transform="scale(${k})"><circle cx="62" cy="62" r="60" fill="${paper}"/>${[0, 120, 240].map((a) => `<circle cx="62" cy="28" r="15" fill="${black}" transform="rotate(${a} 62 62)"/>`).join('')}<circle cx="62" cy="62" r="13" fill="${black}"/></g>`), 'spin');
      const shell = `<g transform="scale(${k})"><rect width="940" height="595" rx="34" fill="${black}"/><rect x="50" y="44" width="840" height="366" rx="10" fill="${paper}"/><rect x="50" y="44" width="840" height="70" rx="10" fill="${yellow}"/><rect x="238" y="214" width="464" height="164" rx="82" fill="${black}"/><path d="M230 595L275 478H665L710 595Z" fill="${inner}"/></g>`;
      const yy = String(card.place!.year);
      const label = Math.max(MIN_TEXT, Math.round(34 * k));
      return [drawing({ ...at, width: w, height: h }, shell), reel(330), reel(610), ...text(`MERGETAPE ${yy}`, 'wide', label, at.x + 78 * k, at.y + (79 * k - label * 0.35), { color: black }).nodes];
    },
  });
}

/** 11. Reverts, on a turntable. */
function remixes(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'remixes');
  const { black, paper, red, yellow, casing } = input.kit.inks;
  return poster(card, input, {
    ground: black, color: paper, title: 'Remixes', titleInks: { fill: yellow, block: red }, big: { value: n(d.count), under: red, count: true },
    label: d.count === 1 ? 'REVERT' : 'REVERTS', said: d.count === 1 ? 'A take you sent back to the studio.' : 'Takes you sent back to the studio.', note: card.footer,
    art: (area) => {
      const size = area.height - 40;
      const arm = area.x + area.width - 110;
      return [
        box(area.x, area.y, area.width, area.height, { backgroundColor: casing, borderRadius: 24 }),
        ...vinyl(size, area.x + Math.max(20, (area.width - 180 - size) / 2), area.y + 20, input.kit, { label: red }),
        drawing({ x: arm - 130, y: area.y + 20, width: 220, height: area.height - 40 }, `<g transform="rotate(14 160 40)"><rect x="151" y="36" width="18" height="${(area.height - 40) * 0.68}" rx="9" fill="${paper}"/><rect x="140" y="${(area.height - 40) * 0.68}" width="40" height="${(area.height - 40) * 0.13}" rx="6" fill="${yellow}"/></g><circle cx="160" cy="44" r="36" fill="${black}"/><circle cx="160" cy="44" r="18" fill="${paper}"/>`),
      ];
    },
  });
}

/** 12. Pull requests that were closed, not merged. */
function bSides(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'b-sides');
  const { black, paper, red, blue, yellow } = input.kit.inks;
  return poster(card, input, {
    ground: paper, color: black, title: 'B-Sides', titleInks: { fill: red, block: black }, big: { value: n(d.count), under: blue, count: true },
    label: `PULL ${d.count === 1 ? 'REQUEST' : 'REQUESTS'} NEVER MERGED`, said: 'Not every song makes the album.', note: 'pull requests you opened this year that were closed without merging',
    art: (area) => {
      const size = Math.min(area.height, 900);
      const x = area.x + (area.width - size) / 2;
      const y = area.y + (area.height - size) / 2;
      const letter = graffiti('B', size * 0.26, 0, 0, { fill: yellow, block: red, outline: black, lean: 8 });
      return [...vinyl(size, x, y, input.kit, { label: blue, labelSize: 215, plain: true }), ...graffiti('B', size * 0.26, x + (size - letter.width) / 2, y + (size - letter.bottom) / 2, { fill: yellow, block: red, outline: black, lean: 8 }).nodes];
    },
  });
}

/** 13. Tickets finished, as concert stubs. */
function tickets(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'tickets');
  const { black, paper, red, blue, yellow } = input.kit.inks;
  const story = input.format === 'story';
  const list = story ? d.projects.slice(0, 4) : [];
  return poster(card, input, {
    ground: blue, color: paper, title: 'Tickets Shipped', titleInks: { fill: yellow, block: red }, big: { value: n(d.completed), under: red, count: true },
    label: d.completed === 1 ? 'TICKET SHIPPED' : 'TICKETS SHIPPED', said: d.completed === 1 ? (d.agentShare ? 'Shipped with your agents.' : 'No agent on record.') : d.agentShare ? `${cap(d.agentShare)} of them with your agents.` : 'None with an agent on record.', note: card.footer,
    ...(list.length ? { list: { height: list.length * ROW, draw: (area: Area) => rows(list.map((p) => ({ name: p.name, share: n(p.tickets) })), area, paper, yellow, paper) } } : {}),
    art: (area) => {
      const stub = (w: number, h: number, fill: string) => `<path d="M0 0H${w * 0.72 - 20}A20 20 0 0 0 ${w * 0.72 + 20} 0H${w}V${h}H${w * 0.72 + 20}A20 20 0 0 0 ${w * 0.72 - 20} ${h}H0Z" fill="${fill}"/>${Array.from({ length: Math.floor((h - 60) / 22) }, (_, i) => `<rect x="${w * 0.72 - 2}" y="${36 + i * 22}" width="4" height="12" fill="${black}"/>`).join('')}`;
      const h = Math.min(300, area.height * 0.56);
      const w = Math.min(area.width - 60, h * 2.9);
      const x = area.x + (area.width - w) / 2;
      const spread = (area.height - h - 90) / 2;
      const front = area.y + 45 + spread * 2;
      const no = n(d.completed);
      const inner = w * 0.28 - 50;
      return [
        ...([[yellow, 5, 0], [paper, -4, 1]] as const).map(([fill, turn, i]) => box(x, area.y + 45 + spread * i, w, h, { transform: `rotate(${turn}deg)` }, [drawing({ x: 0, y: 0, width: w, height: h }, stub(w, h, fill))])),
        drawing({ x, y: front, width: w, height: h }, stub(w, h, red)),
        box(x + 24, front + 24, w * 0.72 - 60, h - 48, { backgroundColor: red }), box(x + w * 0.72 + 22, front + 24, w * 0.28 - 40, h - 48, { backgroundColor: red }),
        ...text('ADMIT ONE', 'mono', MIN_TEXT, x + 34, front + 32, { color: black, tracking: 2 }).nodes,
        ...text('SHIPPED', 'wide', fitType('SHIPPED', 'wide', w * 0.72 - 80, Math.round(h * 0.34)), x + 34, front + h * 0.38, { color: black }).nodes,
        ...text('NO.', 'mono', MIN_TEXT, x + w * 0.72 + 26, front + 32, { color: black }).nodes,
        ...text(no, 'mega', fitType(no, 'mega', inner, Math.round(h * 0.5)), x + w * 0.72 + 24, front + h * 0.38, { color: black }).nodes,
      ];
    },
  });
}

/** 14. How long a ticket takes, on a drum machine: one pad a day. */
function cycle(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'cycle');
  const { black, paper, red, blue, yellow, pad } = input.kit.inks;
  const fits = d.days <= 16;
  return poster(card, input, {
    ground: yellow, color: black, title: 'Ticket to Merge', titleInks: { fill: red, block: black }, big: { value: card.big.toUpperCase(), under: red, max: 330 },
    said: `${cap(card.caption)}. That's your tempo.`, note: card.footer,
    art: (area) => {
      const story = input.format === 'story';
      const [cols, lines] = story ? [4, 4] : [8, 2];
      const edge = 36;
      const bar = 52;
      const gap = 16;
      const cell = Math.min((area.width - edge * 2 - gap * (cols - 1)) / cols, (area.height - edge * 2 - bar - gap * (lines - 1)) / lines);
      const w = cell * cols + gap * (cols - 1) + edge * 2;
      const h = cell * lines + gap * (lines - 1) + edge * 2 + bar;
      const x = area.x + (area.width - w) / 2;
      const y = area.y + (area.height - h) / 2;
      const inks = [red, blue, paper, yellow];
      return [
        box(x, y, w, h, { backgroundColor: black, borderRadius: 26 }),
        ...text(fits ? 'ONE PAD A DAY' : 'FIRST 16 DAYS', 'mono', MIN_TEXT, x + edge, y + edge - 4, { color: yellow }).nodes,
        ...Array.from({ length: 16 }, (_, i) => {
          // Half a day lights half a pad.
          const share = Math.max(0, Math.min(1, d.days - i));
          const at = [x + edge + (i % cols) * (cell + gap), y + edge + bar + Math.floor(i / cols) * (cell + gap)] as const;
          return [box(...at, cell, cell, { borderRadius: 12, backgroundColor: pad }), ...(share > 0 ? [withAnim(box(...at, cell * share, cell, { borderRadius: 12, backgroundColor: inks[i % 4]! }), 'fade')] : [])];
        }).flat(),
      ];
    },
  });
}

/** 15. Bugs against features: two records, each as big as its count. */
function bugsFeatures(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'bug-feature');
  const { black, red, blue, yellow, paper } = input.kit.inks;
  return poster(card, input, {
    ground: red, color: black, title: 'Bugs vs Features', titleInks: { fill: yellow, block: black }, big: { value: `${n(d.bugs)} : ${n(d.features)}`, under: blue },
    label: 'BUGS FIXED : FEATURES SHIPPED', said: d.bugs === 0 ? 'No bugs. All new music.' : d.features === 0 ? 'All bugs. The new music can wait.' : `${cap(d.bugShare!)} bugs. The rest was new music.`, note: card.footer,
    art: (area) => {
      const peak = Math.max(d.bugs, d.features);
      const [a, b] = [d.bugs, d.features].map((v) => Math.sqrt(v / peak)) as [number, number];
      const scale = Math.min(area.height - 50, (area.width - 30) / (a + b));
      const sizes = [a * scale, b * scale] as const;
      const base = area.y + (area.height - 50 - Math.max(...sizes)) / 2 + Math.max(...sizes);
      let x = area.x + (area.width - sizes[0] - sizes[1] - 30) / 2;
      return ([['BUGS', blue], ['FEATURES', yellow]] as const).flatMap(([label, ink], i) => {
        const size = sizes[i]!;
        const cx = x + size / 2;
        x += size + 30;
        if (size === 0) return [];
        const half = textWidth(label, 'mono', 28) / 2;
        return [...vinyl(size, cx - size / 2, base - size, input.kit, { label: ink }), ...text(label, 'mono', 28, Math.min(area.x + area.width - half, Math.max(area.x + half, cx)), base + 24, { color: black, align: 'center' }).nodes];
      });
    },
  });
}

/** 16. Other people's pull requests you reviewed: a record each, or one for several when there are many. */
function reviews(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'reviews');
  const { black, paper, red, yellow } = input.kit.inks;
  const each = d.given <= 200 ? 1 : d.given <= 1000 ? 5 : d.given <= 2000 ? 10 : Math.ceil(d.given / 200 / 10) * 10;
  const by = d.topReviewer ? `${d.topReviewer.agent} reviewed ${n(d.topReviewer.prs)} of yours.` : null;
  const key = each > 1 && input.format === 'square' ? `One dot for every ${each}.` : null;
  const said = d.given === 0 ? by! : [`You jumped on ${d.given === 1 ? "someone else's record" : `${n(d.given)} other people's records`}.`, key ?? by].filter(Boolean).join(' ');
  return poster(card, input, {
    ground: black, color: paper, title: 'Reviews', titleInks: { fill: yellow, block: red }, big: { value: n(d.given), under: red, count: true },
    label: d.given === 1 ? 'PULL REQUEST REVIEWED' : 'PULL REQUESTS REVIEWED', said, note: each > 1 ? `one dot for every ${each} reviews; ${card.footer}` : card.footer,
    art: (area) => {
      const dots = Math.ceil(d.given / each);
      if (!dots) {
        const size = Math.min(area.width, area.height);
        return vinyl(size, area.x + (area.width - size) / 2, area.y + (area.height - size) / 2, input.kit, { label: red });
      }
      let cols = 1;
      while (Math.ceil(dots / cols) * (area.width / cols) > area.height && cols < dots) cols++;
      const step = Math.min(area.width / cols, area.height / Math.ceil(dots / cols), dots <= 12 ? 420 : 130);
      const lines = Math.ceil(dots / cols);
      const top = (area.height - lines * step) / 2;
      const left = (area.width - Math.min(cols, dots) * step) / 2;
      const body = Array.from({ length: dots }, (_, i) => {
        const cx = left + (i % cols) * step + step / 2;
        const cy = top + Math.floor(i / cols) * step + step / 2;
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(step * 0.41).toFixed(1)}" fill="${i % 7 === 0 ? yellow : paper}"/><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(step * 0.08).toFixed(1)}" fill="${black}"/>`;
      }).join('');
      return [withAnim(drawing(area, body), 'fade')];
    },
  });
}

export const SIDE_A: Partial<Record<CardId, (card: Card, input: SceneInput) => Scene>> = {
  credits, 'biggest-day': hitSingle, 'golden-hour': peakHour, 'night-owl': afterHours, streak, genre, areas, projects: albums, lines,
  'opening-closing': openingClosing, remixes, 'b-sides': bSides, tickets, cycle, 'bug-feature': bugsFeatures, reviews,
};
