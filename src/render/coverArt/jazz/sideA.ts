import type { Card } from '../../../cards.js';
import { dataOf, n } from '../frame.js';
import { comeOn, eachOf, pack, partOf, r1 } from '../marks.js';
import { box, drawing, MIN_TEXT, paragraph, ringArc, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight } from '../type.js';
import { cap, hourName, KIND, MONTH, roundShare, singleCaption, WEEKDAY } from '../words.js';
import { block, legend, LINE, MONTH_NAMES, on, PAD, personnel, set, sleeve, WIDTH, type Area, type JazzInput, type JazzScenes, type Scene } from './frame.js';

/** Side A, the leader. Each sleeve is one idea cut from flat blocks, sized by the card's numbers. */
const part = (p: number) => Math.min(1, p);

/** 1. The single: a note a month on the stave, as high as its month. */
function single(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'hero');
  const { black, rust, cream } = input.kit.inks;
  const peak = Math.max(0, ...d.monthly);
  const any = d.monthly.length === 12 && peak > 0;
  return sleeve(card, input, {
    plan: 'middle', ground: 'teal', panel: 'cream', title: ['the single', 'take one'], big: { value: n(d.commits), count: true, max: 320 }, label: d.commits === 1 ? 'commit' : 'commits', said: singleCaption(d), note: card.footer, key: any ? 'a note a month: the higher, the busier' : null,
    art: (area, panel) => {
      if (!any) return [drawing(panel, `<ellipse cx="${panel.width * 0.42}" cy="${r1(panel.height * 0.7)}" rx="150" ry="${r1(Math.min(110, panel.height * 0.2))}" fill="${black}"/><rect x="${panel.width * 0.42 + 128}" y="${r1(panel.height * 0.12)}" width="22" height="${r1(panel.height * 0.56)}" fill="${black}"/>`)];
      const base = area.height - (input.format === 'story' ? 58 : 46);
      const k = Math.min(1, area.height / 480);
      const room = base - 26 * k;
      const slot = WIDTH / 12;
      const stave = [0, 0.25, 0.5, 0.75, 1].map((f) => `<rect x="0" y="${r1(area.y - panel.y + base - room * f - 1)}" width="1080" height="3" fill="${black}" fill-opacity=".45"/>`).join('');
      const notes = d.monthly.map((v, i) => {
        if (!v) return '';
        const x = slot * (i + 0.5);
        const h = Math.max(2, (room * v * part(input.progress)) / peak);
        const ink = v === peak ? rust : black;
        return `<rect class="note" x="${r1(x + 21 * k)}" y="${r1(base - h)}" width="${r1(8 * k)}" height="${r1(h)}" fill="${ink}"/><ellipse cx="${r1(x)}" cy="${r1(base - h)}" rx="${r1(32 * k)}" ry="${r1(23 * k)}" fill="${ink}" stroke="${cream}" stroke-width="2" transform="rotate(-22 ${r1(x)} ${r1(base - h)})"/>`;
      });
      return [drawing(panel, stave), ...comeOn({ ...area, height: area.height + 10 }, notes), ...d.monthly.flatMap((v, i) => set(MONTH_NAMES[i]![0]!, 'mono', MIN_TEXT, area.x + slot * (i + 0.5), area.y + base + (input.format === 'story' ? 30 : 20), v === peak ? rust : black, 'center').nodes)];
    },
  });
}

/** 2. The credits: a bar a name; all the way across the sleeve would be every commit. */
function credits(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'credits');
  const { black, cream, teal, orange, blue, mustard, rust } = input.kit.inks;
  const top = d.shares[0];
  const named = top && d.agents.includes(top.name);
  const inks: [string, string][] = [[orange, black], [teal, cream], [blue, cream], [mustard, black], [rust, cream], [black, cream], [teal, cream]];
  return sleeve(card, input, {
    plan: 'top', ground: 'mustard', panel: 'cream', title: ['personnel', 'the credits'], big: null, said: named ? `${top.name} is on ${top.label.replace('<', 'under ')} of the record.` : `Feat. ${d.agents.join(', ')}.`, key: 'a bar right across the sleeve would be every commit',
    note: d.shares.some((r) => r.name === 'No agent on record') ? 'no agent on record = no co-author line, agent branch or agent session at commit time' : card.footer,
    art: (area, panel) => {
      const list = d.shares.slice(0, 7);
      const slot = Math.min(230, area.height / Math.max(1, list.length));
      const size = Math.min(input.format === 'story' ? 48 : 30, Math.floor(slot * 0.32));
      const top = area.y + (area.height - slot * list.length) / 2;
      return list.flatMap((r, i) => {
        const y = top + i * slot;
        const share = set(r.label, 'slab', size * 1.1, 1080 - PAD, y, black, 'right');
        const bar = y + size * 1.35;
        return [
          ...legend(r.name.toLowerCase(), WIDTH - share.width - 30, size, PAD, y + (share.bottom - y) / 2, black), ...share.nodes,
          withLoop(withAnim(block(0, bar, Math.max(2, panel.width * r.share * part(input.progress)), Math.max(10, slot - size * 1.35 - slot * 0.18), inks[i]![0]), 'fill'), 'shimmer', -i / list.length),
        ];
      });
    },
  });
}

/** 3. The biggest day, between the three before it and the three after: a spike a day. */
function gig(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'biggest-day');
  const { black, cream, mustard, orange } = input.kit.inks;
  const date = new Date(`${d.date}T00:00:00Z`);
  const week = d.week.length ? d.week : [{ day: '', commits: d.commits, peak: true }];
  const peak = Math.max(1, ...week.map((x) => x.commits));
  return sleeve(card, input, {
    plan: 'top', ground: 'cream', panel: 'blue', title: ['the gig', 'your biggest day'], big: { value: n(d.commits), count: true, max: 240 }, label: d.commits === 1 ? 'commit in one day' : 'commits in one day',
    said: `${WEEKDAY[date.getUTCDay()]}, ${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}. No day had more.`, note: card.footer, key: 'a spike a day, as tall as its commits',
    art: (area, panel) => {
      const base = area.height - (d.week.length ? 38 : 0);
      const slot = panel.width / week.length;
      const spikes = week.map((x, i) => {
        const h = x.commits ? Math.max(2, (base * x.commits * part(input.progress)) / peak) : 0;
        return h ? `<path class="spike" data-h="${r1(h)}" d="M${r1(i * slot + 6)} ${r1(base)}L${r1((i + 0.5) * slot)} ${r1(base - h)}L${r1((i + 1) * slot - 6)} ${r1(base)}Z" fill="${x.peak ? mustard : i % 2 ? orange : cream}"/>` : '';
      });
      return [...comeOn({ ...area, x: 0, width: panel.width }, spikes), box(0, area.y + base, panel.width, 4, { backgroundColor: black }), ...(d.week.length ? week.flatMap((x, i) => set(x.day.toUpperCase(), 'mono', MIN_TEXT, (i + 0.5) * slot, area.y + base + 18, x.peak ? mustard : cream, 'center').nodes) : [])];
    },
  });
}

/** 4. The hour you commit most: the day round a record, a ray an hour. */
function onTheHour(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'golden-hour');
  const { black, cream, mustard, orange, blue } = input.kit.inks;
  const peak = Math.max(0, ...d.hourly);
  return sleeve(card, input, {
    plan: 'top', ground: 'cream', panel: 'blue', title: ['on the hour', 'when you peak'], big: null, said: `${n(d.commits)} ${d.commits === 1 ? 'commit' : 'commits'} landed between ${hourName(d.hour)} and ${hourName(d.hour + 1)}.`,
    key: peak ? 'a ray an hour, as long as its commits' : null, note: 'by your own clock; commits an agent authored are left out',
    art: (area, panel) => {
      const [w, h] = [panel.width / 2, panel.height / 2];
      const [cx, cy] = [area.width / 2, area.height / 2];
      const outer = Math.min(cy, cx);
      const inner = outer * 0.46;
      const ray = Math.PI * 2 * inner / 24 * 0.74;
      const rays = d.hourly.map((v, i) => (v ? `<rect class="ray" x="${r1(cx - ray / 2)}" y="${r1(cy - inner - Math.max(2, ((outer - inner) * v * part(input.progress)) / peak))}" width="${r1(ray)}" height="${r1(Math.max(2, ((outer - inner) * v * part(input.progress)) / peak))}" fill="${i === d.hour ? mustard : cream}" transform="rotate(${i * 15} ${r1(cx)} ${r1(cy)})"/>` : ''));
      const value = card.big.toLowerCase();
      const size = fitType(value, 'slab', inner * 1.5, Math.round(inner * 0.62));
      const mid = area.y + cy;
      return [
        // The key sits on the blue half, so the orange blocks stop above it.
        block(w, panel.y, w, h, orange), block(0, panel.y + h, w, area.y + area.height - panel.y - h, orange), block(0, area.y + area.height, panel.width, panel.y + panel.height - area.y - area.height, blue),
        ...comeOn(area, rays, { layers: 4 }), drawing(area, `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(inner)}" fill="${black}"/>`), ...set(value, 'slab', size, 540, mid - inkHeight(value, 'slab', size) / 2, mustard, 'center').nodes,
        ...set('12A', 'mono', MIN_TEXT, 540, mid - inner + 14, cream, 'center').nodes, ...set('12P', 'mono', MIN_TEXT, 540, mid + inner - 32, cream, 'center').nodes,
      ];
    },
  });
}

/** 5. Commits between midnight and 5 AM: a pipe an hour, under a low moon. */
function lateSet(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'night-owl');
  const { cream, mustard, teal, black } = input.kit.inks;
  const peak = Math.max(0, ...d.hourly);
  return sleeve(card, input, {
    plan: 'middle', ground: 'blue', panel: 'black', title: ['the late set', 'after midnight'], big: { value: n(d.commits), count: true }, label: d.commits === 1 ? 'commit after midnight' : 'commits after midnight', said: `${cap(d.share)} of your year happened while the city slept.`,
    key: peak ? 'a pipe an hour; yellow is midnight to 5 AM' : null, note: 'midnight to 5 AM by your own clock, agents excluded',
    art: (area) => {
      const base = area.height - (peak ? 40 : 0);
      const slot = area.width / 24;
      // The moon has the sky to itself: no pipe, however tall, reaches it.
      const r = Math.min(120, base * 0.16);
      const room = peak ? base - r * 2 - 24 : base;
      const pipes = d.hourly.map((v, i) => (v ? `<rect class="${i < 5 ? 'late' : 'pipe'}" x="${r1(i * slot + 4)}" y="${r1(base - Math.max(2, (room * v * part(input.progress)) / peak))}" width="${r1(slot - 8)}" height="${r1(Math.max(2, (room * v * part(input.progress)) / peak))}" fill="${i < 5 ? mustard : teal}"/>` : ''));
      return [
        withLoop(drawing(area, `<circle cx="${r1(area.width * 0.2)}" cy="${r1(r)}" r="${r1(r)}" fill="${cream}"/><circle cx="${r1(area.width * 0.2 + r * 0.45)}" cy="${r1(r * 0.8)}" r="${r1(r * 0.86)}" fill="${black}"/>`), 'bob'), ...comeOn(area, pipes),
        ...(peak ? ([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, t]) => set(t, 'mono', MIN_TEXT, area.x + h * slot, area.y + base + 18, cream).nodes) : []),
      ];
    },
  });
}

/** 6. The longest run of days: a tile a day, like a club's floor. */
function residency(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'streak');
  const { black, orange, teal, mustard } = input.kit.inks;
  return sleeve(card, input, {
    plan: 'side', ground: 'mustard', panel: 'cream', beside: 'orange', title: ['the residency', 'longest streak'], big: { value: n(d.days), count: true }, label: d.days === 1 ? 'day in a row' : 'days in a row',
    said: d.days === 1 ? `${d.start}. ${n(d.activeDays)} active ${d.activeDays === 1 ? 'day' : 'days'} in all.` : `${d.start} to ${d.end}. ${n(d.activeDays)} active days in all.`, note: 'days in a row with a commit', key: 'a tile a day',
    art: (area) => {
      const spot = pack(d.days, area, 1, 180);
      const cols = Math.max(1, Math.round(area.width / spot.size));
      return comeOn(area, Array.from({ length: d.days }, (_, i) => {
        const { x, y } = spot.at(i);
        const k = (i + Math.floor(i / cols)) % 2 ? black : [orange, teal, mustard][Math.floor(i / 2) % 3]!;
        return `<rect class="tile" x="${r1(x - spot.size / 2)}" y="${r1(y - spot.size / 2)}" width="${r1(spot.size * 0.94)}" height="${r1(spot.size * 0.94)}" fill="${k}"/>`;
      }), { layers: 4 });
    },
  });
}

/** A wedge of a circle between two shares of the turn, from 12 o'clock. */
const wedge = (cx: number, cy: number, r: number, from: number, to: number, ink: string) => {
  if (to - from >= 0.9999) return `<circle class="wedge" data-share="1" cx="${cx}" cy="${cy}" r="${r}" fill="${ink}"/>`;
  const at = (t: number) => `${(cx + r * Math.sin(t * 2 * Math.PI)).toFixed(2)} ${(cy - r * Math.cos(t * 2 * Math.PI)).toFixed(2)}`;
  return `<path class="wedge" data-share="${(to - from).toFixed(4)}" d="M${cx} ${cy}L${at(from)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}Z" fill="${ink}"/>`;
};

/** 7. The kinds of commit you make: a record cut by share. */
function groove(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'genre');
  const { black, cream, mustard, orange, teal, blue } = input.kit.inks;
  const inks = [orange, mustard, cream, blue];
  return sleeve(card, input, {
    plan: 'top', ground: 'cream', panel: 'teal', title: ['your groove', 'kinds of commit'], big: { value: d.top, max: 230 }, said: `${cap(roundShare(d.pct))} of your changes were ${KIND[d.top] ?? d.top}.${d.language ? ` Top language: ${d.language}.` : ''}`, label: 'is what you play most',
    note: 'by the word each commit starts with; a squash merge counts once', key: 'the whole record is all your changes',
    art: (area) => {
      const r = r1(Math.min(area.height / 2, 300));
      const cy = r1(area.height / 2);
      let from = 0;
      const cuts = d.rows.map((row, i) => { const to = Math.min(1, from + row.pct / 100); const out = to > from ? wedge(r, cy, r, from, to, inks[i % 4]!) : ''; from = to; return out; });
      const left = r * 2 + 50;
      const slot = Math.min(110, area.height / Math.max(1, d.rows.length));
      const size = input.format === 'story' ? 42 : 30;
      const top = area.y + (area.height - slot * d.rows.length) / 2;
      return [
        drawing(area, `<circle cx="${r}" cy="${cy}" r="${r}" fill="${black}"/>`), ...comeOn(area, cuts, { layers: 4 }),
        drawing(area, `${[0.86, 0.7, 0.54].map((k) => `<circle cx="${r}" cy="${cy}" r="${r1(r * k)}" fill="none" stroke="${black}" stroke-opacity=".35" stroke-width="3"/>`).join('')}<circle cx="${r}" cy="${cy}" r="${r1(r * 0.24)}" fill="${teal}"/><circle cx="${r}" cy="${cy}" r="${r1(r * 0.05)}" fill="${cream}"/>`),
        ...d.rows.flatMap((row, i) => {
          const label = `${row.prefix} ${roundShare(row.pct).replace('under ', '<')}`;
          const y = top + slot * (i + 0.5);
          return [block(area.x + left - 3, y - 19, 38, 38, cream), block(area.x + left, y - 16, 32, 32, inks[i % 4]!), ...legend(label, area.width - left - 46, size, area.x + left + 46, y, cream)];
        }),
      ];
    },
  });
}

/** 8. Your projects: a stripe each, edge to edge. */
function catalog(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'projects');
  const { black, cream, mustard, orange, blue } = input.kit.inks;
  const story = input.format === 'story';
  const shown = d.rows.slice(0, story ? 5 : 4);
  const each = eachOf(d.total, 60);
  return sleeve(card, input, {
    plan: 'top', ground: 'teal', panel: 'black', title: ['the catalog', 'your albums'], big: story ? { value: n(d.total), count: true, max: 200 } : null, ...(story ? { label: d.total === 1 ? 'album' : 'albums' } : {}), said: story ? 'Where your year went.' : `${n(d.total)} ${d.total === 1 ? 'album' : 'albums'}. Where your year went.`, note: card.footer,
    key: each === 1 ? 'a stripe a project' : `a stripe for every ${each} projects`, list: { height: shown.length * (story ? LINE : 62), draw: (area: Area) => personnel(shown, area, cream, on(input.kit.inks, 'teal').loud, story ? LINE : 62) },
    art: (area, panel) => {
      const count = Math.ceil(d.total / each);
      const w = panel.width / count;
      const inks = [orange, mustard, cream, blue, orange, cream, mustard];
      const whole = { x: 0, y: panel.y, width: panel.width, height: area.y + area.height - panel.y };
      return comeOn(whole, Array.from({ length: count }, (_, i) => partOf(i === count - 1 ? d.total / each - i : 1, { x: i * w, y: 0, width: w, height: whole.height }, `<rect class="stripe" x="${r1(i * w)}" y="0" width="${r1(Math.max(2, w - (count > 1 ? Math.min(10, w * 0.16) : 0)))}" height="${r1(whole.height)}" fill="${inks[(i * 3 + (i >> 3)) % 7]}"/>`)));
    },
  });
}

/** Your top-level folders (from the standard level): the street you live on. */
function neighborhood(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'areas');
  const { black, mustard, cream, blue, teal } = input.kit.inks;
  const top = d.rows[0]!;
  const tiny = fitType(top.name, 'slab', WIDTH - 12, 260) < 80;
  return sleeve(card, input, {
    plan: 'top', ground: 'mustard', panel: 'orange', title: ['the neighborhood', 'where you lived'], big: { value: tiny ? cutType(top.name, 'slab', 80, WIDTH - 20) : top.name, max: 220 }, said: 'The folder you touched most.', note: card.footer,
    art: (area) => {
      const list = d.rows.slice(0, Math.max(1, Math.min(8, Math.floor(area.height / 84))));
      const h = Math.min(150, area.height / list.length);
      const y = area.y + (area.height - h * list.length) / 2;
      const doors = [blue, teal, black];
      return list.flatMap((r, i) => {
        const size = Math.min(46, h * 0.4);
        const name = cutType(r.name, 'lower', size, area.width - 170);
        return [block(area.x, y + i * h + 5, area.width, h - 10, i ? cream : mustard), withLoop(withAnim(block(area.x, y + i * h + 5, 100, h - 10, doors[i % 3]!), 'fade'), 'shimmer', -i / d.rows.length), ...set(name, 'lower', size, area.x + 136, y + i * h + (h - inkHeight(name, 'lower', size)) / 2, black).nodes];
      });
    },
  });
}

/** 9. Lines written against lines deleted: two columns on one scale. */
function chart(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'lines');
  const { black, mustard, teal } = input.kit.inks;
  const ratio = d.deleted ? d.written / d.deleted : 0;
  const said = d.deleted === 0 ? (d.written ? 'And not one of them cut.' : 'Nothing written, nothing cut.') : d.written > d.deleted ? `${ratio < 100 ? ratio.toFixed(1) : n(Math.round(ratio))} written for every one you cut.` : d.written === d.deleted ? 'One cut for every one you wrote.' : 'You cut more than you wrote.';
  return sleeve(card, input, {
    plan: 'top', ground: 'orange', panel: 'cream', title: ['the chart', 'line by line'], big: { value: n(d.written), count: true, max: 220 }, label: d.written === 1 ? 'line written' : 'lines written', said, note: card.footer, key: 'both columns are on one scale',
    art: (area, panel) => {
      const peak = Math.max(1, d.written, d.deleted);
      const base = area.height - 54;
      const pair = [['written', d.written, teal], ['cut', d.deleted, mustard]] as const;
      const half = panel.width / 2;
      const size = Math.min(...pair.map(([l, v]) => fitType(`${n(v)} ${l}`, 'lower', half - PAD - 40, input.format === 'story' ? 40 : 28)));
      return [
        ...comeOn({ ...area, x: 0, width: panel.width }, pair.map(([, v, ink], i) => (v ? `<rect class="column" x="${i * half}" y="${r1(base - Math.max(2, (base * v * part(input.progress)) / peak))}" width="${half}" height="${r1(Math.max(2, (base * v * part(input.progress)) / peak))}" fill="${ink}"/>` : ''))), block(0, area.y + base, panel.width, 4, black),
        ...pair.flatMap(([l, v], i) => legend(`${n(v)} ${l}`, half - PAD - 40, size, i * half + PAD * (i ? 0.5 : 1), area.y + base + 38, black)),
      ];
    },
  });
}

/** 10. The first and last commits of the year. */
function bookends(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'opening-closing');
  const { black, cream, mustard, teal } = input.kit.inks;
  return sleeve(card, input, {
    plan: 'top', ground: 'cream', panel: 'black', title: ['the bookends', 'first and last'], big: null, said: 'Your first and last commits of the year.', note: card.footer,
    art: (area, panel) => {
      const half = panel.width / 2;
      const r = Math.min(half, panel.height * 0.52);
      const size = Math.min(...[d.opening.date, d.closing.date].map((v) => fitType(v.toLowerCase(), 'slab', half - PAD - 34, input.format === 'story' ? 150 : 110)));
      const dateH = inkHeight('dec 30', 'slab', size);
      const subjects = !!(d.opening.subject || d.closing.subject);
      const top = panel.y + panel.height - (input.format === 'story' ? 60 : 30) - (subjects ? 110 : 0) - dateH;
      return [
        block(0, panel.y, half, panel.height, teal), block(half, panel.y, half, panel.height, input.kit.inks.blue),
        ...comeOn(panel, [`<path d="M${half} 0A${r1(r)} ${r1(r)} 0 0 0 ${half} ${r1(r * 2 > top - panel.y - 70 ? top - panel.y - 70 : r * 2)}Z" fill="${mustard}"/>`, `<path d="M${half} 0A${r1(r)} ${r1(r)} 0 0 1 ${half} ${r1(r * 2 > top - panel.y - 70 ? top - panel.y - 70 : r * 2)}Z" fill="${input.kit.inks.orange}"/>`]), box(half - 2, panel.y, 4, panel.height, { backgroundColor: black }),
        ...([['FIRST', d.opening], ['LAST', d.closing]] as const).flatMap(([label, m], i) => {
          const x = i * half + (i ? 34 : PAD);
          return [
            ...set(`${label} · ${m.time}`, 'mono', MIN_TEXT, x, top - 44, cream).nodes, ...set(m.date.toLowerCase(), 'slab', size, x - 2, top, cream).nodes,
            ...(m.subject ? paragraph(m.subject, 'mono', MIN_TEXT, x, top + dateH + 36, half - PAD - 34, 2, { color: cream, leading: 1.3 }).nodes : []),
          ];
        }),
      ];
    },
  });
}

/** 11. Reverts: back to the top. */
function takeTwo(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'remixes');
  const { black, cream, mustard } = input.kit.inks;
  return sleeve(card, input, {
    plan: 'side', ground: 'cream', panel: 'orange', beside: 'teal', title: ['take two', 'from the top'], big: { value: n(d.count), count: true }, label: d.count === 1 ? 'change undone' : 'changes undone', said: 'Some takes go back to the start.', note: `reverts: ${card.footer}`,
    art: (area) => {
      // Small enough to turn right round inside its panel.
      const r = Math.min(area.width, area.height) * 0.34;
      const [cx, cy] = [area.width / 2, area.height / 2];
      const w = r * 0.42;
      return [...comeOn(area, [
        `<g transform="translate(${r1(cx)} ${r1(cy)}) scale(-1 1)"><g transform="rotate(50)">${ringArc(0, r1(r), r1(w), 0.8, black)}</g></g>`,
        `<g transform="translate(${r1(cx)} ${r1(cy)}) rotate(22)"><path d="M2 ${r1(-r - w * 1.1)}V${r1(-r + w * 1.1)}L${r1(-w * 1.5)} ${r1(-r)}Z" fill="${black}"/></g><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.36)}" fill="${mustard}"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.07)}" fill="${cream}"/>`,
      ], { loop: 'rewind' })];
    },
  });
}

/** 12. Pull requests closed without merging: a cross each. */
function outtakes(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'b-sides');
  const { cream, mustard, orange } = input.kit.inks;
  const each = eachOf(d.count, 120);
  return sleeve(card, input, {
    plan: 'middle', ground: 'mustard', panel: 'black', title: ['the outtakes', 'left off the record'], big: { value: n(d.count), count: true, max: 260 }, label: `pull ${d.count === 1 ? 'request' : 'requests'} never merged`, said: 'Not every take makes the album.',
    key: each === 1 ? 'a cross a pull request' : `a cross for every ${each} pull requests`, note: 'pull requests you opened this year that were closed without merging',
    art: (area) => {
      const count = Math.ceil(d.count / each);
      const spot = pack(count, area, 1, 260);
      const k = spot.size * 0.34;
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        return partOf(i === count - 1 ? d.count / each - i : 1, { x: x - k * 1.2, y: y - k * 1.2, width: k * 2.4, height: k * 2.4 }, `<path class="cross" d="M${r1(x - k)} ${r1(y - k)}L${r1(x + k)} ${r1(y + k)}M${r1(x + k)} ${r1(y - k)}L${r1(x - k)} ${r1(y + k)}" stroke="${[cream, orange, cream, mustard][(i * 3 + (i >> 2)) % 4]}" stroke-width="${r1(k * 0.5)}"/>`);
      }), { mix: true, layers: 4 });
    },
  });
}

/** 13. Tickets finished: stubs from the door. */
function atTheDoor(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'tickets');
  const { black, cream, mustard, orange, teal } = input.kit.inks;
  const story = input.format === 'story';
  const list = story ? d.projects.slice(0, 4) : [];
  return sleeve(card, input, {
    plan: 'top', ground: 'blue', panel: 'teal', title: ['at the door', 'tickets shipped'], big: { value: n(d.completed), count: true, max: 220 }, label: d.completed === 1 ? 'ticket shipped' : 'tickets shipped',
    said: d.completed === 1 ? (d.agentShare ? 'Shipped with your agents.' : 'No agent on record.') : d.agentShare ? `${cap(d.agentShare)} of them with your agents.` : 'None with an agent on record.', note: card.footer,
    ...(list.length ? { list: { height: list.length * LINE, draw: (area: Area) => personnel(list.map((p) => ({ name: p.name, share: n(p.tickets) })), area, cream, mustard) } } : {}),
    art: (area) => {
      const h = Math.min(260, area.height * 0.62);
      const w = Math.min(area.width - 120, h * 3);
      const stub = w * 0.72;
      const shape = (x: number, y: number, ink: string) => `<g transform="translate(${r1(x)} ${r1(y)})"><path d="M0 0H${r1(stub - 18)}A18 18 0 0 0 ${r1(stub + 18)} 0H${r1(w)}V${r1(h)}H${r1(stub + 18)}A18 18 0 0 0 ${r1(stub - 18)} ${r1(h)}H0Z" fill="${ink}"/>${Array.from({ length: Math.floor((h - 50) / 22) }, (_, i) => `<rect x="${r1(stub - 2)}" y="${32 + i * 22}" width="4" height="12" fill="${black}"/>`).join('')}</g>`;
      const [dx, dy] = [(area.width - w) / 2, (area.height - h) / 2];
      const [x, y] = [area.x + area.width - w, area.y + area.height - h];
      const size = fitType('admit one', 'slab', stub - 80, Math.round(h * 0.34));
      const no = n(d.completed);
      // A number too long for the stub is left to the headline.
      const noSize = fitType(no, 'slab', w - stub - 58, Math.round(h * 0.28));
      return [
        ...comeOn(area, [shape(0, 0, orange), shape(dx, dy, cream), shape(dx * 2, dy * 2, mustard)]), ...set('admit one', 'slab', size, x + 40, y + (h - inkHeight('admit one', 'slab', size)) / 2, black).nodes,
        ...(noSize >= MIN_TEXT ? [...set('NO.', 'mono', MIN_TEXT, x + stub + 30, y + 32, black).nodes, ...set(no, 'slab', noSize, x + stub + 28, y + h * 0.42, black).nodes] : []),
      ];
    },
  });
}

const TICKS = 28;
/** 14. How long a ticket takes: a metronome, and a tick a day. */
function tempo(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'cycle');
  const { black, cream, mustard, orange } = input.kit.inks;
  return sleeve(card, input, {
    plan: 'top', ground: 'teal', panel: 'mustard', title: ['the tempo', 'ticket to done'], big: { value: card.big.toLowerCase(), max: 230 }, said: `${cap(card.caption)}.`, note: card.footer, key: d.days <= TICKS ? `a block a day, out of ${TICKS}` : `the first ${TICKS} days`,
    art: (area) => {
      const row = Math.min(90, area.height * 0.2);
      const h = area.height - row - 34;
      const w = Math.min(area.width * 0.6, h * 0.78);
      const cx = area.width / 2;
      const slot = area.width / TICKS;
      const arm = Math.ceil(h * 0.74);
      const days = Array.from({ length: TICKS }, (_, i) => Math.max(0, Math.min(1, d.days - i)));
      return [
        drawing(area, `<path d="M${r1(cx - w * 0.2)} 0H${r1(cx + w * 0.2)}L${r1(cx + w / 2)} ${r1(h)}H${r1(cx - w / 2)}Z" fill="${black}"/><path d="M${r1(cx - w * 0.14)} ${r1(h * 0.08)}H${r1(cx + w * 0.14)}L${r1(cx + w * 0.3)} ${r1(h * 0.7)}H${r1(cx - w * 0.3)}Z" fill="${cream}"/>${days.map((_, i) => `<rect x="${r1(i * slot + 2)}" y="${r1(area.height - row)}" width="${r1(slot - 4)}" height="${r1(row)}" fill="${black}" fill-opacity=".16"/>`).join('')}`),
        // Drawn in a square about its pivot, so it swings from there.
        withLoop(withAnim(drawing({ x: area.x + cx - arm, y: area.y + h * 0.74 - arm, width: arm * 2, height: arm * 2 }, `<g transform="rotate(24 ${arm} ${arm})"><rect x="${arm - 7}" y="${r1(arm - h * 0.72)}" width="14" height="${r1(h * 0.72)}" fill="${orange}"/><rect x="${arm - 34}" y="${r1(arm - h * 0.54)}" width="68" height="${r1(h * 0.1)}" fill="${orange}"/></g>`), 'fade'), 'tick'),
        // Half a day fills half a block.
        ...comeOn(area, days.map((s, i) => (s > 0 ? `<rect class="day" x="${r1(i * slot + 2)}" y="${r1(area.height - row)}" width="${r1((slot - 4) * s)}" height="${r1(row)}" fill="${black}"/>` : '')).filter(Boolean)),
      ];
    },
  });
}

/** 15. Bugs against features: two half circles, each as big as its count. */
function callResponse(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'bug-feature');
  const { cream, mustard, orange, black } = input.kit.inks;
  return sleeve(card, input, {
    plan: 'middle', ground: 'black', panel: 'blue', title: ['call & response', 'bugs and features'], big: { value: `${n(d.bugs)} : ${n(d.features)}`, max: 230 }, label: 'bugs fixed : features shipped',
    said: d.bugs === 0 ? 'No bugs. All new tunes.' : d.features === 0 ? 'All bugs. The new tunes can wait.' : `${cap(d.bugShare!)} bugs. The rest was new material.`, note: card.footer, key: 'each is as big as its count',
    art: (area) => {
      const peak = Math.max(d.bugs, d.features);
      const [a, b] = [d.bugs, d.features].map((v) => Math.sqrt(v / peak)) as [number, number];
      const h = area.height - 44;
      const r = Math.min(h / 2, area.width / 2 - 12);
      const cy = h / 2;
      const cx = area.width / 2;
      const half = (k: number, side: 1 | -1, ink: string, name: string) => (k ? `<path class="${name}" data-r="${r1(r * k)}" d="M${r1(cx + side * 10)} ${r1(cy - r * k)}A${r1(r * k)} ${r1(r * k)} 0 0 ${side === 1 ? 1 : 0} ${r1(cx + side * 10)} ${r1(cy + r * k)}Z" fill="${ink}"/>` : '');
      return [
        ...comeOn(area, [half(a, -1, orange, 'bugs'), half(b, 1, mustard, 'features')]), box(538, area.y, 4, h, { backgroundColor: black }),
        ...(a ? set('BUGS', 'mono', 28, 540 - 30, area.y + h + 16, cream, 'right').nodes : []), ...(b ? set('FEATURES', 'mono', 28, 540 + 30, area.y + h + 16, cream).nodes : []),
      ];
    },
  });
}

/** 16. Other people's pull requests you reviewed: a chair at each. */
function sittingIn(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'reviews');
  const { black, cream, blue } = input.kit.inks;
  const each = eachOf(d.given, 100);
  const by = d.topReviewer ? `${d.topReviewer.agent} reviewed ${n(d.topReviewer.prs)} of yours.` : null;
  return sleeve(card, input, {
    plan: 'middle', ground: 'cream', panel: 'orange', title: ['sitting in', 'reviews'], big: { value: n(d.given), count: true, max: 280 }, label: d.given === 1 ? 'pull request reviewed' : 'pull requests reviewed',
    said: d.given === 0 ? by! : [`You sat in on ${d.given === 1 ? "someone else's session" : "other people's sessions"}.`, by].filter(Boolean).join(' '), note: card.footer, key: d.given === 0 ? null : each === 1 ? 'a chair a pull request' : `a chair for every ${each} pull requests`,
    art: (area, panel) => {
      if (!d.given) return [drawing(panel, `<circle cx="1080" cy="${r1(panel.height)}" r="${r1(panel.height * 0.9)}" fill="${blue}"/><circle cx="1080" cy="${r1(panel.height)}" r="${r1(panel.height * 0.5)}" fill="${cream}"/>`)];
      const count = Math.ceil(d.given / each);
      const spot = pack(count, area, 1.25, 260);
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const s = spot.size * 0.8;
        const ink = i % 5 === 0 ? cream : i % 5 === 2 ? blue : black;
        const [l, t] = [x - s / 2, y - s * 0.62];
        return partOf(i === count - 1 ? d.given / each - i : 1, { x: l, y: t, width: s, height: s * 1.24 }, `<path class="chair" d="M${r1(l + s * 0.1)} ${r1(t)}h${r1(s * 0.16)}v${r1(s * 0.6)}h${r1(s * 0.64)}v${r1(s * 0.6)}h${r1(-s * 0.14)}v${r1(-s * 0.44)}h${r1(-s * 0.5)}v${r1(s * 0.44)}h${r1(-s * 0.16)}Z" fill="${ink}"/>`);
      }), { mix: true });
    },
  });
}

export const JAZZ_SIDE_A: JazzScenes = {
  hero: single, credits, 'biggest-day': gig, 'golden-hour': onTheHour, 'night-owl': lateSet, streak: residency, genre: groove, areas: neighborhood, projects: catalog, lines: chart,
  'opening-closing': bookends, remixes: takeTwo, 'b-sides': outtakes, tickets: atTheDoor, cycle: tempo, 'bug-feature': callResponse, reviews: sittingIn,
};
