import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { dataOf, n } from '../frame.js';
import { box, drawing, MIN_TEXT, paragraph, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, textWidth } from '../type.js';
import { cap, KIND, MONTH, roundShare, WEEKDAY } from '../words.js';
import { across, comeOn, dusk, eachOf, heart, lin, moon, pack, partOf, petal, r1, rad, satin, stars } from './brush.js';
import { entries, LINE, set, still, type Area, type RnbInput, type RnbScenes, type Scene } from './frame.js';

/** Side A, you. The first rose, the two city cards and the letter live in their own files. */

/** 2. The credits: a dedication page, with a ribbon a name as long as its share of the commits. */
function credits(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'credits');
  const { wine, teal, cream, amber, gold, rose, violet, lilac, plum, paper } = input.kit.inks;
  const story = input.format === 'story';
  const inks = [rose, violet, gold, amber, lilac, wine, plum];
  const top = d.shares[0];
  const named = top && d.agents.includes(top.name);
  return still(card, input, {
    ground: teal, color: cream, titleColor: amber, accent: gold, title: 'The Credits', big: null,
    said: named ? `${top.name} is on ${top.label.replace('<', 'under ')} of the record.` : `Feat. ${d.agents.join(', ')}.`,
    key: 'a ribbon right across the page would be every commit', note: d.shares.some((r) => r.name === 'No agent on record') ? 'no agent on record = no co-author line, agent branch or agent session at commit time' : card.footer,
    paint: (_, { height }) => satin(height, '#041418', '#0e4248', '#082a30', '#a9ddd2', 0.16),
    art: (page) => {
      const edge = story ? 64 : 44;
      const list = d.shares.slice(0, 7);
      const hello = set('With love to', 'script', story ? 120 : 72, page.x + page.width / 2, page.y + edge, rose, 'center');
      const first = hello.bottom + (story ? 60 : 22);
      const slot = Math.min(230, (page.y + page.height - edge * 0.6 - first) / Math.max(1, list.length));
      const size = Math.min(story ? 64 : 40, Math.floor(slot * 0.5));
      const band = Math.min(26, slot * 0.17);
      const inner = page.width - edge * 2;
      return [
        box(page.x + 12, page.y + 14, page.width, page.height, { backgroundColor: plum, opacity: 0.4 }), box(page.x, page.y, page.width, page.height, { backgroundColor: paper }),
        box(page.x + 18, page.y + 18, page.width - 36, page.height - 36, { border: `2px solid ${gold}` }), ...hello.nodes,
        ...list.flatMap((r, i) => {
          const y = first + i * slot;
          const share = set(r.label, 'didoneText', size, page.x + page.width - edge, y, rose, 'right');
          const name = cutType(r.name, 'didoneText', size, inner - share.width - 30);
          const line = y + slot * 0.5 + size * 0.22;
          return [
            ...set(name, 'didoneText', size, page.x + edge, y, plum).nodes, ...share.nodes, box(page.x + edge, line + band / 2 - 1, inner, 2, { backgroundColor: amber }),
            withLoop(withAnim(box(page.x + edge, line, Math.max(2, inner * r.share * Math.min(1, input.progress)), band, { backgroundColor: inks[i]! }), 'fill'), 'shimmer', -i / d.shares.length),
          ];
        }),
      ];
    },
  });
}

/** 3. The biggest day: seven glasses, each filled for its day. */
function bigDay(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'biggest-day');
  const { plum, cream, amber, gold, violet } = input.kit.inks;
  const date = new Date(`${d.date}T00:00:00Z`);
  const week = d.week.length ? d.week : [{ day: '', commits: d.commits, peak: true }];
  const peak = Math.max(1, ...week.map((x) => x.commits));
  return still(card, input, {
    ground: plum, color: cream, titleColor: amber, accent: gold, title: 'The Big Day', at: 'below', big: { value: n(d.commits), under: violet, count: true },
    label: d.commits === 1 ? 'commit in one day' : 'commits in one day', said: `${WEEKDAY[date.getUTCDay()]}, ${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}. Raise a glass: no day had more.`,
    key: `a full glass = ${n(peak)} ${peak === 1 ? 'commit' : 'commits'} in a day`, note: card.footer,
    paint: (area, { height }) => `${dusk(height, '#1a0b2e', '#4a1d63', '#1a0b2e')}<defs>${rad('g', '#ffd696', 0.4)}</defs><ellipse cx="540" cy="${r1(area.y + area.height * 0.5)}" rx="640" ry="${r1(area.height * 0.55)}" fill="url(#g)"/>${Array.from({ length: 16 }, (_, i) => `<circle cx="${(i * 283) % 1080}" cy="${r1(area.y + ((i * 173) % Math.round(area.height)))}" r="${18 + (i % 4) * 14}" fill="#ffd696" fill-opacity="0.07"/>`).join('')}`,
    art: (area) => {
      const days = d.week.length ? 40 : 0;
      const tall = area.height - days;
      const slot = area.width / week.length;
      const w = Math.min(96, slot * 0.66, tall * 0.2);
      const bowl = tall * 0.66;
      const glasses = week.map((x, i) => {
        const cx = slot * (i + 0.5);
        const left = cx - w / 2;
        const level = (bowl - 8) * (x.commits / peak) * Math.min(1, input.progress);
        const wine = level > 0 ? `<rect class="pour" x="${r1(left + 5)}" y="${r1(bowl - level)}" width="${r1(w - 10)}" height="${r1(level)}" fill="${x.peak ? 'url(#peak)' : 'url(#pour)'}"/>` : '';
        const fizz = Array.from({ length: Math.floor(level / 26) }, (_, k) => `<circle cx="${r1(left + w * (0.25 + ((k * 0.37) % 0.5)))}" cy="${r1(bowl - 12 - k * 26)}" r="${2.5 + (k % 3)}" fill="#fff" fill-opacity=".7"/>`).join('');
        return `${wine}${fizz}<path d="M${r1(left)} 0V${r1(bowl)}H${r1(left + w)}V0" fill="#fff" fill-opacity=".08" stroke="${cream}" stroke-width="4"/><path d="M${r1(left)} ${r1(bowl)}Q${r1(cx)} ${r1(bowl + w * 0.5)} ${r1(left + w)} ${r1(bowl)}Z" fill="${cream}" fill-opacity=".55"/><rect x="${r1(cx - 3)}" y="${r1(bowl + w * 0.2)}" width="6" height="${r1(tall - bowl - w * 0.2 - 8)}" fill="${cream}"/><rect x="${r1(cx - w * 0.5)}" y="${r1(tall - 8)}" width="${r1(w)}" height="6" rx="3" fill="${cream}"/>`;
      });
      return [
        ...comeOn(area, glasses, { defs: lin('pour', [[0, '#f0c690'], [1, '#b98446']]) + lin('peak', [[0, '#fff3c4'], [1, '#f2bd4a']]) }),
        ...(days ? week.flatMap((x, i) => set(x.day.toUpperCase(), 'mono', MIN_TEXT, area.x + slot * (i + 0.5), area.y + area.height - 22, x.peak ? gold : cream, 'center').nodes) : []),
      ];
    },
  });
}

/** Where the links of a run go: along hanging strands, the outside one first, as large as lets them all fit. Each is x, y and its turn in degrees. */
export function strands(count: number, width: number, height: number): { size: number; links: [number, number, number][]; cords: string[] } {
  for (let size = 120; ; size--) {
    const loops: [number, number, number][][] = [];
    let room = 0;
    for (let k = 0; room < count; k++) {
      const rx = width / 2 - size / 2 - k * size * 1.3;
      const ry = height - size * 1.2 - k * size * 1.3;
      if (rx < size || ry < size) break;
      // Walk the half-ellipse in small steps, then set as many links as fit, evenly from end to end.
      const path = Array.from({ length: 2001 }, (_, i): [number, number, number] => {
        const a = (i * Math.PI) / 2000;
        return [width / 2 - rx * Math.cos(a), ry * Math.sin(a) + size * 0.7, (Math.atan2(ry * Math.cos(a), rx * Math.sin(a)) * 180) / Math.PI];
      });
      const far = path.reduce<number[]>((out, q, i) => { out.push(i ? out[i - 1]! + Math.hypot(q[0] - path[i - 1]![0], q[1] - path[i - 1]![1]) : 0); return out; }, []);
      const fits = Math.floor(far.at(-1)! / (size * 1.03)) + 1;
      // A strand that isn't full hangs its links in the middle, so an odd number has one at the very bottom.
      const here = Math.min(count - room, fits);
      const pitch = far.at(-1)! / (fits - 1);
      const from = far.at(-1)! / 2 - (pitch * (here - 1)) / 2;
      let on = 0;
      loops.push(Array.from({ length: here }, (_, i) => {
        while (on < 2000 && far[on]! < from + pitch * i) on++;
        return path[on]!;
      }));
      room += here;
    }
    if (room < count && size > 8) continue;
    const cords = loops.map((_, k) => {
      const rx = width / 2 - size / 2 - k * size * 1.3;
      return `<path d="M${r1(width / 2 - rx)} ${r1(size * 0.7)}A${r1(rx)} ${r1(height - size * 1.2 - k * size * 1.3)} 0 0 0 ${r1(width / 2 + rx)} ${r1(size * 0.7)}" fill="none" stroke="#e0b058" stroke-opacity=".4" stroke-width="3"/>`;
    });
    return { size, links: loops.flat(), cords };
  }
}

/** 6. The longest run of days: a gold chain. */
function longestStreak(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'streak');
  const { navy, cream, amber, gold, violet } = input.kit.inks;
  return still(card, input, {
    ground: navy, color: cream, titleColor: amber, accent: gold, title: 'Longest Streak', big: { value: n(d.days), under: violet, count: true }, label: d.days === 1 ? 'day in a row' : 'days in a row',
    said: d.days === 1 ? `${d.start}. ${n(d.activeDays)} active ${d.activeDays === 1 ? 'day' : 'days'} in all.` : `${d.start} to ${d.end}. ${n(d.activeDays)} active days in all.`, key: 'one link a day', note: 'days in a row with a commit',
    paint: (_, { height }) => satin(height, '#060a1e', '#16295c', '#0c173a', '#a9bfea', 0.16),
    art: (area) => {
      const { size, links, cords } = strands(d.days, area.width, area.height);
      // Links alternate between face on and edge on, like a real chain; each one is a day.
      const faces = `<g id="edge"><rect x="-66" y="-13" width="132" height="26" rx="13" fill="#8a6420"/><rect x="-62" y="-11" width="124" height="11" rx="5" fill="#ffe2a0"/></g><g id="face"><rect x="-55" y="-31" width="110" height="62" rx="31" fill="none" stroke="#8a6420" stroke-width="24"/><rect x="-55" y="-31" width="110" height="62" rx="31" fill="none" stroke="#e0b058" stroke-width="16"/><path d="M-30 -35H30" stroke="#fff1c9" stroke-width="6" stroke-linecap="round"/></g>`;
      const marks = links.map(([x, y, turn], i) => `<use class="link" href="#${i % 2 ? 'edge' : 'face'}" transform="translate(${r1(x)} ${r1(y)}) rotate(${Math.round(turn)}) scale(${(size / 100).toFixed(3)})"/>`);
      return [drawing(area, cords.join('')), ...comeOn(area, marks, { layers: 4, defs: faces })];
    },
  });
}

/** 7. The kinds of commit you make: a decanter, poured in layers. */
function houseBlend(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'genre');
  const { umber, cream, amber, gold, wine } = input.kit.inks;
  const inks = ['#c4581a', '#f2c063', '#7c2417', '#f7ede4'];
  return still(card, input, {
    ground: umber, color: cream, titleColor: amber, accent: gold, title: 'The House Blend', at: 'above', big: { value: d.top, under: wine, max: 300 },
    label: 'your kind of commit', said: `${cap(roundShare(d.pct))} of your changes were ${KIND[d.top] ?? d.top}.${d.language ? ` Top language: ${d.language}.` : ''}`, key: 'a full decanter is all your changes', note: 'by the word each commit starts with; a squash merge counts once',
    paint: (area, { height }) => `${dusk(height, '#1a0d06', '#4d2a16', '#1a0d06')}<defs>${rad('g', '#ffc27a', 0.35)}</defs><ellipse cx="380" cy="${r1(area.y + area.height * 0.55)}" rx="460" ry="${r1(area.height * 0.6)}" fill="url(#g)"/>`,
    art: (area) => {
      const neck = area.height * 0.24;
      const w = Math.min(480, area.height * 0.84);
      const x = Math.max(0, (area.width - w - 90 - 320) / 2);
      const glass = 14;
      const inner = { x: x + glass, y: neck + glass, w: w - glass * 2, h: area.height - neck - glass * 2 };
      let fill = inner.y + inner.h;
      const layers = d.rows.map((r, i) => {
        const h = Math.min(fill - inner.y, (inner.h * r.pct) / 100);
        fill -= h;
        return { mid: fill + h / 2, mark: h > 0 ? `<rect class="layer" x="${r1(inner.x)}" y="${r1(fill)}" width="${r1(inner.w)}" height="${r1(Math.max(1, h))}" fill="${inks[i % 4]}"/>` : '' };
      });
      const size = input.format === 'story' ? 50 : 34;
      const step = Math.min(110, (area.height - neck) / Math.max(1, d.rows.length));
      const left = x + w + 90;
      // Labels are stacked in the layers' order, bottom layer last, each tied to its layer by a line.
      const spots = d.rows.map((_, i) => area.height - step * (i + 0.5));
      const ties = layers.map((l, i) => `<path d="M${r1(x + w - glass)} ${r1(l.mid)}L${r1(left - 50)} ${r1(spots[i]!)}H${r1(left - 14)}" fill="none" stroke="${cream}" stroke-width="2.5"/>`).join('');
      const bottle = `<circle cx="${r1(x + w / 2)}" cy="${r1(neck * 0.32)}" r="${r1(neck * 0.3)}" fill="url(#stopper)"/><path d="M${r1(x + w * 0.4)} ${r1(neck * 0.62)}H${r1(x + w * 0.6)}L${r1(x + w * 0.64)} ${r1(neck)}H${r1(x + w * 0.36)}Z" fill="#fff" fill-opacity=".3" stroke="${cream}" stroke-width="4"/><rect x="${x}" y="${r1(neck)}" width="${r1(w)}" height="${r1(area.height - neck)}" rx="18" fill="#fff" fill-opacity=".14" stroke="${cream}" stroke-width="5"/>`;
      // Cut glass: a lattice over the lower half, for looks.
      const cut = Array.from({ length: 13 }, (_, i) => `<path d="M${r1(inner.x + (inner.w * i) / 12)} ${r1(inner.y + inner.h)}L${r1(inner.x + (inner.w * Math.min(12, i + 4)) / 12)} ${r1(inner.y + inner.h - (inner.h * 0.5 * Math.min(4, 12 - i)) / 4)}M${r1(inner.x + (inner.w * i) / 12)} ${r1(inner.y + inner.h)}L${r1(inner.x + (inner.w * Math.max(0, i - 4)) / 12)} ${r1(inner.y + inner.h - (inner.h * 0.5 * Math.min(4, i)) / 4)}" stroke="#fff" stroke-opacity=".22" stroke-width="2.5"/>`).join('');
      const shine = `${cut}<rect x="${r1(x + w * 0.1)}" y="${r1(neck + 34)}" width="${r1(w * 0.07)}" height="${r1(Math.max(10, area.height - neck - 68))}" rx="10" fill="#fff" fill-opacity=".28"/>`;
      return [
        drawing(area, `<defs><radialGradient id="stopper" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#e6c79c"/><stop offset="1" stop-color="#8a5f34"/></radialGradient></defs>${bottle}`), ...comeOn(area, layers.map((l) => l.mark).filter(Boolean), { layers: 4 }), drawing(area, shine + ties),
        ...d.rows.flatMap((r, i) => {
          const label = `${r.prefix} ${roundShare(r.pct).replace('under ', '<')}`;
          const fit = fitType(label, 'didoneText', area.width - left, size);
          return set(label, 'didoneText', fit, area.x + left, area.y + spots[i]! - inkHeight(label, 'didoneText', fit) / 2, cream).nodes;
        }),
      ];
    },
  });
}

/** 8. Your projects: records on a shelf, the biggest five in colour. */
function collection(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'projects');
  const { umber, cream, amber, gold, wine } = input.kit.inks;
  const story = input.format === 'story';
  const shown = d.rows.slice(0, story ? 5 : 4);
  const list = (area: Area) => entries(shown, area, cream, gold, '#8a6448');
  const each = eachOf(d.total, 80);
  return still(card, input, {
    ground: umber, color: cream, titleColor: amber, accent: gold, title: 'The Collection', big: { value: n(d.total), under: wine, count: true, max: 260 }, label: d.total === 1 ? 'album' : 'albums', said: 'Where your year went.', note: card.footer,
    key: story ? (each === 1 ? 'one record a project; the biggest are in color' : `one record for every ${each} projects`) : null, ...(story ? { list: { height: shown.length * LINE, draw: list } } : {}),
    paint: (_, { height }) => dusk(height, '#1a0d06', '#45261a', '#1a0d06'),
    art: (area) => {
      if (!story) return list({ ...area, y: area.y + Math.max(0, (area.height - shown.length * LINE) / 2) });
      const count = Math.ceil(d.total / each);
      const last = d.total / each - (count - 1);
      const shelves = count > 40 ? 2 : 1;
      const per = Math.ceil(count / shelves);
      const plank = 22;
      const tall = Math.min(420, area.height / shelves - plank - 10);
      const w = Math.min(84, (area.width - 60) / per);
      const top = (area.height - shelves * (tall + plank + 10)) / 2;
      const inks = ['#c5413a', '#e0b058', '#3f9c94', '#8d5bc4', '#f7ede4'];
      const spines = Array.from({ length: count }, (_, i) => {
        const x = (area.width - per * w) / 2 + (i % per) * w;
        const y = top + Math.floor(i / per) * (tall + plank + 10);
        const bright = each === 1 && i < shown.length;
        const fill = bright ? inks[i]! : ['#6b4630', '#583824', '#7b5238'][i % 3]!;
        return partOf(i === count - 1 ? last : 1, { x, y, width: w - 3, height: tall }, `<rect class="spine" x="${r1(x)}" y="${r1(y)}" width="${r1(w - 3)}" height="${r1(tall)}" fill="${fill}"/><rect x="${r1(x + w * 0.3)}" y="${r1(y + 30)}" width="${r1(w * 0.26)}" height="${r1(tall * 0.4)}" fill="#20080a" fill-opacity=".45"/>`);
      });
      const planks = Array.from({ length: shelves }, (_, k) => `<rect x="0" y="${r1(top + k * (tall + plank + 10) + tall)}" width="${area.width}" height="${plank}" rx="4" fill="#a8733a"/><rect x="0" y="${r1(top + k * (tall + plank + 10) + tall)}" width="${area.width}" height="5" fill="#d9a45c"/>`).join('');
      return [drawing(area, planks), ...comeOn(area, spines)];
    },
  });
}

/** Your top-level folders (from the standard level): the buzzers by the front door. */
function comeHome(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'areas');
  const { night, cream, amber, gold, violet, plum, paper } = input.kit.inks;
  const top = d.rows[0]!;
  const tiny = fitType(top.name, 'didone', 900, 300) < 80;
  return still(card, input, {
    ground: night, color: cream, titleColor: amber, accent: gold, title: 'Come Home', big: { value: tiny ? cutType(top.name, 'didone', 80, 900) : top.name, under: violet, max: 260 }, label: 'where you lived', said: 'The folder you touched most.', note: card.footer,
    paint: (area, { height }) => `${dusk(height, '#0e0619', '#2b1249', '#0e0619')}<defs>${rad('g', '#ffd696', 0.3)}</defs><ellipse cx="540" cy="${r1(area.y + 80)}" rx="560" ry="420" fill="url(#g)"/>`,
    art: (area) => {
      const list = d.rows.slice(0, Math.max(1, Math.min(8, Math.floor((area.height - 60) / 96))));
      const step = Math.min(140, (area.height - 60) / list.length);
      const h = list.length * step + 60;
      const y = (area.height - h) / 2;
      const w = 760;
      const x = (area.width - w) / 2;
      const plate = `<defs>${lin('b', [[0, '#7c5a22'], [0.3, '#d9ae5c'], [0.55, '#f5d895'], [1, '#8c6728']], 'x1="0" y1="0" x2="1" y2="1"')}</defs><rect x="${x}" y="${r1(y)}" width="${w}" height="${h}" rx="22" fill="url(#b)"/>${[[x + 22, y + 22], [x + w - 22, y + 22], [x + 22, y + h - 22], [x + w - 22, y + h - 22]].map(([a, b]) => `<circle cx="${r1(a!)}" cy="${r1(b!)}" r="7" fill="#5c4216"/>`).join('')}`;
      const buttons = list.map((_, i) => {
        const cy = r1(y + 30 + step * (i + 0.5));
        return `<circle cx="${x + w - 90}" cy="${cy}" r="32" fill="#5c4216"/><circle class="buzzer" cx="${x + w - 90}" cy="${cy}" r="25" fill="${i ? '#f7ede4' : '#f56967'}"/>`;
      });
      return [
        drawing(area, plate),
        ...list.flatMap((r, i) => {
          const ty = area.y + y + 30 + step * i + 12;
          const name = cutType(r.name, 'didoneText', 42, w - 290);
          return [box(area.x + x + 60, ty, w - 230, step - 24, { backgroundColor: paper }), ...set(name, 'didoneText', 42, area.x + x + 86, ty + (step - 24 - inkHeight(name, 'didoneText', 42)) / 2, plum).nodes];
        }),
        ...comeOn(area, buttons),
      ];
    },
  });
}

/** 9. Lines written against lines deleted: two amber signs on one scale. */
function sweetNothings(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'lines');
  const { night, cream, amber, gold, violet } = input.kit.inks;
  const ratio = d.deleted ? d.written / d.deleted : 0;
  const said = d.deleted === 0 ? (d.written ? 'And you took none of them back.' : 'Nothing written, nothing taken back.') : d.written > d.deleted ? `${ratio < 100 ? ratio.toFixed(1) : n(Math.round(ratio))} lines written for every one you took back.` : d.written === d.deleted ? 'One taken back for every one you wrote.' : 'You took back more than you wrote.';
  return still(card, input, {
    ground: night, color: cream, titleColor: amber, accent: gold, title: 'Sweet Nothings', big: { value: n(d.written), under: violet, count: true, max: 280 }, label: d.written === 1 ? 'line written' : 'lines written', said, key: 'both signs are on one scale', note: card.footer,
    paint: (area, { height }) => {
      const [w, h] = [120, 44];
      const bricks = Array.from({ length: Math.ceil(height / h) }, (_, r) => `<path d="M0 ${r * h}H1080${Array.from({ length: 10 }, (_, c) => `M${c * w + (r % 2 ? w / 2 : 0)} ${r * h}v${h}`).join('')}" stroke="#0e0619" stroke-width="5" fill="none"/>`).join('');
      return `${dusk(height, '#140a1c', '#2c1a30', '#140a1c')}<g opacity=".7">${bricks}</g><defs>${rad('warm', '#ffa573', 0.4)}${rad('cool', '#5fd6c8', 0.36)}</defs><ellipse cx="325" cy="${r1(area.y + area.height * 0.5)}" rx="330" ry="${r1(area.height * 0.6)}" fill="url(#warm)"/><ellipse cx="755" cy="${r1(area.y + area.height * 0.5)}" rx="330" ry="${r1(area.height * 0.6)}" fill="url(#cool)"/>`;
    },
    art: (area) => {
      const peak = Math.max(1, d.written, d.deleted);
      const w = input.format === 'story' ? 230 : 180;
      const plot = area.height - 84;
      const pair = [['written', d.written, '#ffa573', '#fff0e2'], ['deleted', d.deleted, '#5fd6c8', '#e6fffb']] as const;
      const signs = pair.map(([, value, light, core], i) => {
        const x = area.width * (i ? 0.73 : 0.27) - w / 2;
        const h = value > 0 ? Math.max(2, (plot * value * Math.min(1, input.progress)) / peak) : 0;
        if (!h) return '';
        // A bent tube: its outside edge is the number. Too short to bend, it is a plain bar.
        const line = Math.min(18, h);
        const tube = (wide: number, ink: string, a: number) => (h > 60 ? `<rect x="${r1(x + line / 2)}" y="${r1(plot - h + line / 2)}" width="${w - line}" height="${r1(h - line)}" rx="${r1(Math.min(40, (h - line) / 2))}" fill="none" stroke="${ink}" stroke-opacity="${a}" stroke-width="${r1(wide)}"/>` : `<rect x="${r1(x)}" y="${r1(plot - h)}" width="${w}" height="${r1(h)}" rx="${r1(Math.min(9, h / 2))}" fill="${ink}" fill-opacity="${a}"/>`);
        const inside = Array.from({ length: Math.max(0, Math.floor((h - 110) / 70)) }, (_, k) => `<rect x="${r1(x + 56)}" y="${r1(plot - 66 - k * 70)}" width="${w - 112}" height="10" rx="5" fill="${light}" fill-opacity=".85"/>`).join('');
        return `<g class="sign" data-h="${r1(h)}">${h > 60 ? tube(44, light, 0.1) + tube(32, light, 0.16) : ''}${tube(line, light, 1)}${h > 60 ? tube(5, core, 1) : ''}${inside}</g>`;
      }).filter(Boolean);
      return [
        ...comeOn(area, signs), box(area.x + 40, area.y + plot + 4, area.width - 80, 5, { backgroundColor: gold }),
        ...pair.flatMap(([label, value], i) => { const line = `${n(value)} ${label}`; const size = fitType(line, 'didoneText', area.width / 2 - 24, input.format === 'story' ? 46 : 34); return set(line, 'didoneText', size, area.x + area.width * (i ? 0.73 : 0.27), area.y + area.height - 38, cream, 'center').nodes; }),
      ];
    },
  });
}

/** 10. The first and last commits of the year, under a mirror ball. */
function dances(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'opening-closing');
  const { plum, cream, amber, gold, night } = input.kit.inks;
  const story = input.format === 'story';
  const size = Math.min(...[d.opening.date, d.closing.date].map((v) => fitType(v, 'didone', 390, story ? 170 : 120)));
  const subjects = !!(d.opening.subject || d.closing.subject);
  const dateH = inkHeight(`${d.opening.date}${d.closing.date}`, 'didone', size);
  const height = 24 + 30 + dateH + (subjects ? (story ? 130 : 100) : 0);
  return still(card, input, {
    ground: plum, color: cream, titleColor: amber, accent: gold, title: 'First & Last Dance', big: null, said: 'Your first and last commits of the year.', note: card.footer,
    list: {
      height,
      draw: (area) => ([['FIRST', d.opening], ['LAST', d.closing]] as const).flatMap(([label, m], i) => {
        const cx = area.x + area.width * (i ? 0.75 : 0.25);
        const tag = set(`${label} · ${m.time}`, 'mono', MIN_TEXT, cx, area.y, gold, 'center');
        const date = set(m.date, 'didone', size, cx, tag.bottom + 30, cream, 'center');
        return [...tag.nodes, ...date.nodes, ...(m.subject ? paragraph(m.subject, 'mono', MIN_TEXT, cx, tag.bottom + 30 + dateH + 26, 430, 2, { color: cream, align: 'center', leading: 1.3 }).nodes : [])];
      }),
    },
    paint: (area, { height: h }) => `${dusk(h, '#0e0619', '#3b1763', '#1a0b2e')}<defs>${rad('g', '#e3c8ff', 0.4)}</defs><circle cx="540" cy="${r1(area.y + area.height / 2)}" r="${r1(Math.min(area.height * 0.4, 300) * 1.7)}" fill="url(#g)"/>`,
    art: (area) => {
      const r = Math.min(area.height * 0.4, 300);
      const [cx, cy] = [area.width / 2, area.height * 0.5];
      const rows = 12;
      const tiles: string[] = [];
      for (let a = 0; a < rows; a++) {
        const [lat0, lat1] = [a, a + 0.9].map((v) => -Math.PI / 2 + (v * Math.PI) / rows) as [number, number];
        for (let b = 0; b < 14; b++) {
          const [lon0, lon1] = [b, b + 0.9].map((v) => -Math.PI / 2 + (v * Math.PI) / 14) as [number, number];
          const p = (lat: number, lon: number) => `${r1(cx + r * Math.cos(lat) * Math.sin(lon))} ${r1(cy + r * Math.sin(lat))}`;
          const light = Math.max(0, Math.cos(lat0 + 0.7) * Math.cos(lon0 + 0.6));
          const tint = ['#f7ede4', '#f1d5b9', '#c9a4ee', '#ffd696', '#8d5bc4'][(a * 5 + b * 3 + a * b) % 5]!;
          tiles.push(`<path d="M${p(lat0, lon0)}L${p(lat0, lon1)}L${p(lat1, lon1)}L${p(lat1, lon0)}Z" fill="${tint}" fill-opacity="${r1(0.25 + light * 0.75)}"/>`);
        }
      }
      const spots = Array.from({ length: 34 }, (_, i) => {
        const a = i * 2.4;
        const far = r * 1.2 + ((i * 47) % 100) * (r / 110);
        return `<ellipse cx="${r1(cx + Math.cos(a) * far * 1.35)}" cy="${r1(cy + Math.sin(a) * far * 0.8)}" rx="${9 + (i % 4) * 4}" ry="${6 + (i % 4) * 2.5}" fill="${['#f1d5b9', '#ffd696', '#c9a4ee'][i % 3]}" fill-opacity="${r1(0.3 + (i % 3) * 0.2)}"/>`;
      });
      return [
        drawing(area, `<rect x="${cx - 3}" y="0" width="6" height="${r1(cy - r)}" fill="#c9b2e0"/><circle cx="${cx}" cy="${cy}" r="${r1(r + 2)}" fill="${night}"/>${tiles.join('')}`),
        ...comeOn(area, spots, { mix: true }),
      ];
    },
  });
}

/** 11. Reverts: a broken heart, mended with gold. */
function takeMeBack(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'remixes');
  const { deep, cream, amber, gold, wine } = input.kit.inks;
  return still(card, input, {
    ground: deep, color: cream, titleColor: amber, accent: gold, title: 'Take Me Back', at: 'beside', big: { value: n(d.count), under: wine, count: true, max: 360 }, label: d.count === 1 ? 'change undone' : 'changes undone', said: "It's okay to change your mind.", note: `reverts: ${card.footer}`,
    paint: (area, { height }) => `${dusk(height, '#20080a', '#3a0d10', '#20080a')}<defs>${rad('g', '#f56967', 0.4)}</defs><ellipse cx="540" cy="${r1(area.y + area.height / 2)}" rx="560" ry="${r1(area.height * 0.6)}" fill="url(#g)"/>`,
    art: (area) => {
      const s = Math.min(area.width / 108, area.height / 96);
      const [cx, cy] = [area.width / 2, area.height / 2];
      const seams = ['M-6 -32L6 -14L-8 2L8 18L-2 44', 'M6 -14L26 -20L44 -12', 'M-8 2L-28 -6L-47 -16', 'M8 18L24 12L34 14'];
      return [
        drawing(area, `<defs>${lin('satin', [[0, '#f67a78'], [0.45, '#cc3a39'], [1, '#761819']], 'x1="0" y1="0" x2="1" y2="1"')}</defs>${heart(cx, cy, s, 'url(#satin)')}<g transform="translate(${r1(cx)} ${r1(cy)}) scale(${s.toFixed(3)})"><path d="M-38 -20C-38 -30 -30 -37 -20 -37" fill="none" stroke="#fde8d2" stroke-width="4" stroke-linecap="round" stroke-opacity=".7"/></g>`),
        ...comeOn(area, seams.map((m) => `<path transform="translate(${r1(cx)} ${r1(cy)}) scale(${s.toFixed(3)})" d="${m}" fill="none" stroke="#ffd27a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`), { layers: 4 }),
      ];
    },
  });
}

/** 12. Pull requests closed without merging: a petal each. */
function gotAway(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'b-sides');
  const { navy, cream, amber, gold, violet } = input.kit.inks;
  const each = eachOf(d.count, 120);
  return still(card, input, {
    ground: navy, color: cream, titleColor: amber, accent: gold, title: 'The Ones That Got Away', at: 'below', big: { value: n(d.count), under: violet, count: true }, label: `pull ${d.count === 1 ? 'request' : 'requests'} never merged`, said: 'Some things were never meant to be.',
    key: each === 1 ? 'one petal a pull request' : `one petal for every ${each} pull requests`, note: 'pull requests you opened this year that were closed without merging',
    paint: (_, { height }) => satin(height, '#060a1e', '#16295c', '#0c173a', '#a9bfea', 0.16),
    art: (area) => {
      const count = Math.ceil(d.count / each);
      const spot = pack(count, area, 1, 260);
      const nudge = (i: number, k: number) => (((i * k) % 17) / 17 - 0.5) * spot.size * 0.3;
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const tint = i % 3 === 0 ? ['#d7544c', '#942b27'] : i % 3 === 1 ? ['#fff3e0', '#d9bf9f'] : ['#c04039', '#76221e'];
        const [px, py, r] = [x + nudge(i, 7), y + nudge(i, 11), spot.size * 0.42];
        return partOf(i === count - 1 ? d.count / each - i : 1, { x: px - r, y: py - r, width: r * 2, height: r * 2 }, petal(px, py, (spot.size / 62) * 0.72, i * 73, tint[0]!, tint[1]!));
      }), { mix: true, layers: 4 });
    },
  });
}

/** 13. Tickets finished: two for the late show. */
function tickets(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'tickets');
  const { wine, cream, amber, gold, rose, plum, paper } = input.kit.inks;
  const story = input.format === 'story';
  const list = story ? d.projects.slice(0, 4) : [];
  return still(card, input, {
    ground: wine, color: cream, titleColor: amber, accent: gold, title: 'Tickets Shipped', big: { value: n(d.completed), under: wine, count: true, max: 280 }, label: d.completed === 1 ? 'ticket shipped' : 'tickets shipped',
    said: d.completed === 1 ? (d.agentShare ? 'Shipped with your agents.' : 'No agent on record.') : d.agentShare ? `${cap(d.agentShare)} of them with your agents.` : 'None with an agent on record.', note: card.footer,
    ...(list.length ? { list: { height: list.length * LINE, draw: (area: Area) => entries(list.map((p) => ({ name: p.name, share: n(p.tickets) })), area, cream, gold, '#9c595b') } } : {}),
    paint: (_, { height }) => satin(height, '#28080a', '#6b1c1e', '#461012', '#f4ddc6', 0.2),
    art: (area) => {
      const h = Math.min(290, area.height * 0.66);
      const w = Math.min(760, h * 2.7);
      const x = area.x + (area.width - w) / 2;
      const y = area.y + (area.height - h) / 2;
      const stub = w * 0.74;
      const shape = (fill: string, rim: string) => `<path d="M0 0H${r1(stub - 18)}A18 18 0 0 0 ${r1(stub + 18)} 0H${r1(w)}V${r1(h)}H${r1(stub + 18)}A18 18 0 0 0 ${r1(stub - 18)} ${r1(h)}H0Z" fill="${fill}"/><path d="M14 14H${r1(stub - 28)}M14 ${r1(h - 14)}H${r1(stub - 28)}M14 14V${r1(h - 14)}" fill="none" stroke="${rim}" stroke-width="3"/>${Array.from({ length: Math.floor((h - 50) / 20) }, (_, i) => `<rect x="${r1(stub - 1.5)}" y="${30 + i * 20}" width="3" height="10" fill="${rim}"/>`).join('')}`;
      const no = n(d.completed);
      const show = fitType('The Late Show', 'script', stub - 90, Math.round(h * 0.36));
      return [
        withAnim(box(x + 20, y - 4, w, h, { transform: 'rotate(7deg)' }, [drawing({ x: 0, y: 0, width: w, height: h }, shape(gold, rose))]), 'fade'),
        withAnim(box(x - 10, y + 10, w, h, { transform: 'rotate(-4deg)' }, [
          drawing({ x: 0, y: 0, width: w, height: h }, shape(paper, gold)), box(30, 28, stub - 70, h - 56, { backgroundColor: paper }), box(stub + 24, 24, w - stub - 40, h - 48, { backgroundColor: paper }),
          ...set('ADMIT TWO', 'mono', MIN_TEXT, 44, 40, plum).nodes, ...set('The Late Show', 'script', show, 40, h * 0.4, rose).nodes,
          ...set('NO.', 'mono', MIN_TEXT, stub + 30, 40, plum).nodes, ...set(no, 'didoneText', fitType(no, 'didoneText', w - stub - 60, Math.round(h * 0.3)), stub + 28, h * 0.44, rose).nodes,
        ]), 'fade'),
      ];
    },
  });
}

const CALENDAR = 28;
/** 14. How long a ticket takes: days crossed off a calendar. */
function saveTheDate(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'cycle');
  const { teal, cream, amber, gold, night, paper, rose } = input.kit.inks;
  return still(card, input, {
    ground: teal, color: cream, titleColor: amber, accent: gold, title: 'Save the Date', big: { value: card.big.toLowerCase(), under: night, max: 280 }, label: 'from ticket to done', said: `${cap(card.caption)}.`,
    key: d.days <= CALENDAR ? 'one square a day, filled for the days it takes' : `the first ${CALENDAR} days`, note: card.footer,
    paint: (_, { height }) => satin(height, '#041418', '#0e4248', '#082a30', '#a9ddd2', 0.16),
    art: (area) => {
      const edge = input.format === 'story' ? 40 : 22;
      const bar = input.format === 'story' ? 66 : 34;
      const gap = input.format === 'story' ? 12 : 8;
      const cell = Math.min((area.width - edge * 2 - gap * 6) / 7, (area.height - edge * 2 - bar - gap * 3) / 4);
      const [w, h] = [cell * 7 + gap * 6 + edge * 2, cell * 4 + gap * 3 + edge * 2 + bar];
      const [x, y] = [(area.width - w) / 2, (area.height - h) / 2];
      const at = (i: number) => [x + edge + (i % 7) * (cell + gap), y + edge + bar + Math.floor(i / 7) * (cell + gap)] as const;
      const days = Array.from({ length: CALENDAR }, (_, i) => `<rect x="${r1(at(i)[0])}" y="${r1(at(i)[1])}" width="${r1(cell)}" height="${r1(cell)}" fill="#ead6c2"/>`).join('');
      const marks = Array.from({ length: CALENDAR }, (_, i) => {
        // Half a day fills half a square.
        const share = Math.max(0, Math.min(1, d.days - i));
        return share > 0 ? `<rect class="day" x="${r1(at(i)[0])}" y="${r1(at(i)[1])}" width="${r1(cell * share)}" height="${r1(cell)}" fill="${rose}"/>${share === 1 ? `<path d="M${r1(at(i)[0] + cell * 0.28)} ${r1(at(i)[1] + cell * 0.28)}l${r1(cell * 0.44)} ${r1(cell * 0.44)}m0 ${r1(-cell * 0.44)}l${r1(-cell * 0.44)} ${r1(cell * 0.44)}" stroke="#ffe2a0" stroke-width="${r1(cell * 0.09)}" stroke-linecap="round"/>` : ''}` : '';
      }).filter(Boolean);
      return [
        drawing(area, `<rect x="${r1(x + 12)}" y="${r1(y + 14)}" width="${r1(w)}" height="${r1(h)}" fill="#0e0619" fill-opacity=".4"/><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${paper}"/><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(bar + edge * 0.5)}" fill="#872628"/>${Array.from({ length: 7 }, (_, i) => `<circle cx="${r1(x + edge + cell / 2 + i * (cell + gap))}" cy="${r1(y + (bar + edge * 0.5) / 2)}" r="${bar * 0.17}" fill="#e0b058"/>`).join('')}${days}`),
        ...comeOn(area, marks, { layers: 4 }),
      ];
    },
  });
}

/** A rose from above, filling a circle of radius r. */
const fullRose = (cx: number, cy: number, r: number) =>
  `<g transform="translate(${r1(cx)} ${r1(cy)}) scale(${(r / 100).toFixed(4)})"><circle class="rose" r="100" fill="#982424"/>${([[68, 7, 42, '#b92f2f', 0], [48, 6, 38, '#cf4141', 24], [30, 5, 32, '#e15f5d', 10], [14, 3, 24, '#f0c08f', 40]] as const).map(([far, k, size, ink, from]) => Array.from({ length: k }, (_, i) => `<ellipse cx="${far}" cy="0" rx="${100 - far < size ? 100 - far : size * 0.8}" ry="${size}" fill="${ink}" stroke="#761819" stroke-opacity=".45" stroke-width="2" transform="rotate(${from + (i * 360) / k})"/>`).join('')).join('')}<circle r="13" fill="#fde8d2"/></g>`;
/** A ball of brambles, filling a circle of radius r as a rose does, so the two can be compared. */
const brambles = (cx: number, cy: number, r: number) =>
  `<g transform="translate(${r1(cx)} ${r1(cy)}) scale(${(r / 100).toFixed(4)})"><circle class="thorn" r="100" fill="#2c5237"/>${Array.from({ length: 22 }, (_, i) => `<path d="M-8 -74L0 -100L8 -74Z" fill="#7fae86" transform="rotate(${(i * 360) / 22})"/>`).join('')}<circle r="78" fill="#1f3a27"/><g fill="none" stroke="#6b9a72" stroke-width="7">${[0, 45, 90, 135].map((a) => `<ellipse rx="74" ry="34" transform="rotate(${a})"/>`).join('')}</g>${Array.from({ length: 8 }, (_, i) => `<path d="M-5 -38L0 -56L5 -38Z" fill="#9cc8a2" transform="rotate(${i * 45 + 20})"/>`).join('')}</g>`;

/** 15. Bugs against features: thorns and roses, each as big as its count. */
function thorns(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'bug-feature');
  const { deep, cream, amber, gold, wine } = input.kit.inks;
  return still(card, input, {
    ground: deep, color: cream, titleColor: amber, accent: gold, title: 'Thorns & Roses', at: 'below', big: { value: `${n(d.bugs)} : ${n(d.features)}`, under: wine, max: 280 }, label: 'bugs fixed : features shipped',
    said: d.bugs === 0 ? 'No thorns. All roses.' : d.features === 0 ? 'All thorns. The roses can wait.' : `${cap(d.bugShare!)} thorns. The rest came up roses.`, key: 'each is as big as its count', note: card.footer,
    paint: (area, { height }) => `${dusk(height, '#20080a', '#4a1a1d', '#20080a')}<defs>${rad('g', '#f1d5b9', 0.25)}</defs><ellipse cx="540" cy="${r1(area.y + area.height / 2)}" rx="600" ry="${r1(area.height * 0.6)}" fill="url(#g)"/>`,
    art: (area) => {
      const peak = Math.max(d.bugs, d.features);
      const [a, b] = [d.bugs, d.features].map((v) => Math.sqrt(v / peak)) as [number, number];
      const scale = Math.min(area.height - 44, (area.width - 40) / (a + b));
      const base = (area.height - 44 + Math.max(a, b) * scale) / 2;
      let x = (area.width - (a + b) * scale - (a && b ? 40 : 0)) / 2;
      const marks: string[] = [];
      const names: Node[] = [];
      for (const [label, size, draw] of [['BUGS', a * scale, brambles], ['FEATURES', b * scale, fullRose]] as const) {
        if (!size) continue;
        const cx = x + size / 2;
        x += size + 40;
        marks.push(draw(cx, base - size / 2, size / 2));
        const half = textWidth(label, 'mono', 26) / 2;
        names.push(...set(label, 'mono', 26, area.x + Math.min(area.width - half, Math.max(half, cx)), area.y + base + 22, cream, 'center').nodes);
      }
      return [...comeOn(area, marks), ...names];
    },
  });
}

/** 16. Other people's pull requests you reviewed: a sealed note each. */
function loveNotes(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'reviews');
  const { plum, cream, amber, gold, violet } = input.kit.inks;
  const each = eachOf(d.given, 120);
  const by = d.topReviewer ? `${d.topReviewer.agent} reviewed ${n(d.topReviewer.prs)} of yours.` : null;
  return still(card, input, {
    ground: plum, color: cream, titleColor: amber, accent: gold, title: 'Love Notes', big: { value: n(d.given), under: violet, count: true }, label: d.given === 1 ? 'pull request reviewed' : 'pull requests reviewed',
    said: d.given === 0 ? by! : [`You gave ${d.given === 1 ? "someone else's work" : "other people's work"} your time.`, by].filter(Boolean).join(' '), key: d.given === 0 ? null : each === 1 ? 'one envelope a pull request' : `one envelope for every ${each} pull requests`, note: card.footer,
    paint: (_, { height }) => `${dusk(height, '#1a0b2e', '#4a1d63', '#2a0f46')}${stars(40, 1080, height * 0.5)}`,
    art: (area) => {
      // Nothing reviewed is no envelope: just the moon, which counts nothing.
      if (!d.given) return [drawing(area, moon(area.width / 2, r1(area.height / 2), r1(Math.min(150, area.height * 0.36)), 0.3, '#fff3e0', '#2a1250', '#8d5bc4'))];
      const count = Math.ceil(d.given / each);
      const spot = pack(count, area, 0.74, 460);
      return comeOn(area, Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const [back, flap] = i % 3 === 0 ? ['#e2b676', '#c08f4c'] : ['#f6ead9', '#e2cdb6'];
        const half = spot.size * 0.45;
        return partOf(i === count - 1 ? d.given / each - i : 1, { x: x - half, y: y - half, width: half * 2, height: half * 2 }, `<g class="note" transform="translate(${r1(x)} ${r1(y)}) scale(${((spot.size * 0.9) / 100).toFixed(4)})"><rect x="-50" y="-34" width="100" height="68" rx="3" fill="${back}"/><path d="M-50 34L-8 -2M50 34L8 -2" stroke="${flap}" stroke-width="2.5"/><path d="M-50 -34H50L0 12Z" fill="${flap}"/>${'<circle cy="10" r="9" fill="#ad3d38"/><circle cy="10" r="5" fill="none" stroke="#76221e" stroke-width="1.5"/>'}</g>`);
      }), { mix: true });
    },
  });
}

export const RNB_SIDE_A: RnbScenes = {
  credits, 'biggest-day': bigDay, streak: longestStreak, genre: houseBlend, areas: comeHome, projects: collection, lines: sweetNothings,
  'opening-closing': dances, remixes: takeMeBack, 'b-sides': gotAway, tickets, cycle: saveTheDate, 'bug-feature': thorns, reviews: loveNotes,
};
