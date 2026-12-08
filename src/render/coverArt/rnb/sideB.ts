import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { dataOf, n } from '../frame.js';
import { box, drawing, MIN_TEXT, paragraph, ringArc, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, textWidth, wrapType } from '../type.js';
import { cap, HOURS_A_YEAR, wholeHours, withSubagents } from '../words.js';
import { moving } from '../loops.js';
import { across, bud, comeOn, dusk, eachOf, leaves, lin, pack, r1, rad, ROSE, satin, stars } from './brush.js';
import { entries, LINE, set, still, type Area, type RnbInput, type RnbScenes, type Scene } from './frame.js';

/** Side B, you and your agents, and the bonus cards that aren't in singles.ts. */

/** 18. Hours with an agent open: the average day on a 24-hour watch. */
function qualityTime(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'hours-with');
  const { night, cream, amber, gold, violet } = input.kit.inks;
  const story = input.format === 'story';
  const list = story ? d.agents.slice(0, 4) : [];
  return still(card, input, {
    ground: night, color: cream, titleColor: amber, accent: gold, title: 'Quality Time', big: { value: wholeHours(d.hours), under: violet, count: d.hours >= 1, max: 280 }, label: d.hours < 1.5 ? 'hour with an agent open' : 'hours with an agent open',
    said: `${cap(d.daily)}.`, key: 'gold: the hours of an average day, on a 24-hour dial', note: card.footer,
    ...(list.length ? { list: { height: list.length * LINE, draw: (area: Area) => entries(list.map((a) => ({ name: a.name, about: a.sessions === 1 ? 'session' : 'sessions', share: n(a.sessions) })), area, cream, gold, '#5a3d86') } } : {}),
    paint: (area, { height }) => `${dusk(height, '#0e0619', '#341558', '#0e0619')}<defs>${rad('g', '#ffd696', 0.3)}</defs><ellipse cx="540" cy="${r1(area.y + area.height / 2)}" rx="560" ry="${r1(area.height * 0.7)}" fill="url(#g)"/>`,
    art: (area) => {
      const r = Math.min(area.height / 2, 270);
      const [cx, cy] = [area.width / 2, area.height / 2];
      const s = r / 100;
      const share = Math.min(1, Math.max(0, d.perDay / 24)) * Math.min(1, input.progress);
      const turn = share * 360;
      const strap = `<path d="M${cx - r * 0.62} ${cy - r * 0.3}L0 ${cy - r * 0.2}V${cy + r * 0.2}L${cx - r * 0.62} ${cy + r * 0.3}Z" fill="#4a2614"/><path d="M${cx + r * 0.62} ${cy - r * 0.3}L${area.width} ${cy - r * 0.2}V${cy + r * 0.2}L${cx + r * 0.62} ${cy + r * 0.3}Z" fill="#4a2614"/><path d="M0 ${cy - r * 0.15}L${cx - r} ${cy - r * 0.22}M0 ${cy + r * 0.15}L${cx - r} ${cy + r * 0.22}M${area.width} ${cy - r * 0.15}L${cx + r} ${cy - r * 0.22}M${area.width} ${cy + r * 0.15}L${cx + r} ${cy + r * 0.22}" stroke="#d9a878" stroke-width="3" stroke-dasharray="14 9"/>`;
      const ticks = Array.from({ length: 24 }, (_, i) => `<rect x="${i % 6 ? -0.8 : -1.6}" y="-61" width="${i % 6 ? 1.6 : 3.2}" height="${i % 6 ? 5 : 9}" fill="#1a0b2e" transform="rotate(${i * 15})"/>`).join('');
      const hand = (deg: number, long: number, wide: number, ink: string) => `<path d="M${-wide} 8L0 ${-long}L${wide} 8Z" fill="${ink}" transform="rotate(${deg.toFixed(1)})"/>`;
      const face = `<circle r="100" fill="url(#case)"/><circle r="90" fill="#2a1048"/>${ringArc(0, 78, 18, 1, '#3d1d66')}${ringArc(0, 78, 18, share, gold)}<circle r="66" fill="#f6ead9"/>${ticks}${hand(0, 34, 4, '#8d5bc4')}${hand(turn, 56, 3, '#b92f2f')}<circle r="5" fill="#1a0b2e"/><rect x="99" y="-8" width="9" height="16" rx="3" fill="#c99a44"/>`;
      return [drawing(area, `<defs>${lin('case', [[0, '#8a6420'], [0.35, '#ffe9b8'], [0.7, '#c99a44'], [1, '#7a5518']], 'x1="0" y1="0" x2="1" y2="1"')}</defs>${strap}<g transform="translate(${r1(cx)} ${r1(cy)}) scale(${s.toFixed(4)})">${face}</g>`)];
    },
  });
}

/** 19. All agent hours added up: a gold band for every year of them, the last one part made. */
function forever(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'studio-time');
  const { teal, cream, amber, gold, night } = input.kit.inks;
  const years = d.hours / HOURS_A_YEAR;
  const many = years >= 1;
  const days = d.hours / 24;
  const sub = withSubagents(d);
  const each = eachOf(years, 12);
  return still(card, input, {
    ground: teal, color: cream, titleColor: amber, accent: gold, title: 'Forever & a Day', at: 'below',
    big: many ? { value: years.toFixed(1), under: night, max: 300 } : { value: wholeHours(d.hours), under: night, count: d.hours >= 1, max: 300 }, label: many ? (years.toFixed(1) === '1.0' ? 'year of nonstop work' : 'years of nonstop work') : d.hours < 1.5 ? 'agent hour' : 'agent hours',
    said: many ? `${n(Math.round(d.hours))} agent hours.${sub}` : `${days < 1 ? 'Under a day' : `${days < 10 ? days.toFixed(1) : Math.round(days)} days`} of nonstop work.${sub}`, key: `one whole gold band = ${each === 1 ? 'a year' : `${each} years`} of hours`, note: card.footer,
    paint: (_, { height }) => satin(height, '#041418', '#0e4248', '#082a30', '#a9ddd2', 0.16),
    art: (area) => {
      const count = Math.max(1, Math.ceil(years / each - 1e-9));
      const spot = pack(count, area, 1, 560);
      const rings = Array.from({ length: count }, (_, i) => {
        const { x, y } = spot.at(i);
        const share = Math.max(0, Math.min(1, (years / each) * Math.min(1, input.progress) - i));
        const band = (w: number, ink: string, s: number) => ringArc(0, 74, w, s, ink);
        return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${(spot.size / 200).toFixed(4)})">${band(34, '#f7ede4" stroke-opacity=".12', 1)}<g class="band">${band(34, '#a87222', share)}${band(26, '#e0b058', share)}${band(6, '#fff1c9', share)}</g></g>`;
      });
      return comeOn(area, rings);
    },
  });
}

const KEYS = 20;
/** 20. Who started the work: piano keys shared out by hours. */
function withoutYou(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'factory');
  const { night, cream, amber, gold, violet } = input.kit.inks;
  const tracks = ([['you', d.hours.you, '#f7ede4'], ['your agents', d.hours.agent, '#f56967'], ['automatic', d.hours.auto, '#e0b058'], ['unknown', d.hours.unknown, '#8d7aa8']] as const).filter(([, h]) => h > 0);
  const total = tracks.reduce((sum, [, h]) => sum + h, 0);
  // Where each owner's run of keys ends. A key two owners meet on is split between them, so 1% is never rounded away.
  const ends = tracks.map((_, i) => (tracks.slice(0, i + 1).reduce((sum, [, h]) => sum + h, 0) / total) * KEYS);
  const story = input.format === 'story';
  return still(card, input, {
    ground: night, color: cream, titleColor: amber, accent: gold, title: 'Without You', big: { value: (d.share ?? '0%').replace('under ', '<'), under: violet, max: 330 }, label: 'of your agent hours',
    said: d.share ? 'Ran without you typing a word.' : d.alone ? 'You started every one of them.' : 'None on record as started without you.', key: `who started it: each white key is 1/${KEYS} of the hours`, note: `${n(d.typed)} ${d.typed === 1 ? 'prompt' : 'prompts'} you typed, ${n(d.sent)} sent by your agents and automations`,
    paint: (area, { height }) => `${dusk(height, '#0e0619', '#341558', '#0e0619')}<defs>${rad('g', '#ffc27a', 0.28)}</defs><ellipse cx="540" cy="${r1(area.y + area.height * 0.4)}" rx="640" ry="${r1(area.height * 0.6)}" fill="url(#g)"/>`,
    art: (area) => {
      const cols = 2;
      const legend = Math.ceil(tracks.length / cols) * (story ? 60 : 44) + (story ? 10 : 4);
      const board = { x: 0, y: area.y, width: 1080, height: area.height - legend };
      const w = 1080 / KEYS;
      const rail = story ? 34 : 16;
      const white = Array.from({ length: KEYS }, (_, i) => {
        const key = `<clipPath id="k${i}"><rect x="${r1(i * w + 2)}" y="${rail}" width="${r1(w - 4)}" height="${r1(board.height - rail - 8)}" rx="7"/></clipPath>`;
        const runs = tracks.map(([, , ink], o) => {
          const [from, to] = [Math.max(i, o ? ends[o - 1]! : 0), Math.min(i + 1, ends[o]!)];
          return to - from > 1e-9 ? `<rect class="key-${o}" x="${(i * w + 2 + (from - i) * (w - 4)).toFixed(2)}" y="${rail}" width="${((to - from) * (w - 4)).toFixed(2)}" height="${r1(board.height - rail - 8)}" fill="${ink}"/>` : '';
        }).join('');
        return `${key}<g clip-path="url(#k${i})">${runs}<rect x="${r1(i * w + 2)}" y="${r1(board.height - 22)}" width="${r1(w - 4)}" height="14" fill="#1a0b2e" fill-opacity=".22"/></g>`;
      });
      const black = Array.from({ length: KEYS - 1 }, (_, i) => ([2, 6].includes(i % 7) ? '' : `<rect x="${r1((i + 1) * w - w * 0.3)}" y="${rail}" width="${r1(w * 0.6)}" height="${r1((board.height - rail) * 0.58)}" rx="5" fill="#0e0619"/><rect x="${r1((i + 1) * w - w * 0.2)}" y="${rail}" width="${r1(w * 0.1)}" height="${r1((board.height - rail) * 0.53)}" fill="#fff" fill-opacity=".18"/>`)).join('');
      return [
        drawing(board, `<rect width="1080" height="${r1(board.height)}" fill="#0e0619"/>`), ...comeOn(board, white, { layers: 4 }), drawing(board, `${black}<rect width="1080" height="${rail}" fill="#761819"/><rect y="${rail - 4}" width="1080" height="4" fill="#e0b058"/>`),
        ...tracks.flatMap(([name, hours, ink], i) => {
          const x = area.x + (i % cols) * (area.width / cols);
          const y = area.y + area.height - legend + (story ? 30 : 18) + Math.floor(i / cols) * (story ? 60 : 44);
          const label = `${name} ${wholeHours(hours)} h`;
          const size = fitType(label, 'didoneText', area.width / cols - 44, story ? 42 : 30);
          return [box(x, y, 26, 26, { backgroundColor: ink, borderRadius: 4 }), ...set(label, 'didoneText', Math.max(MIN_TEXT, size), x + 38, y + 13 - inkHeight(label, 'didoneText', Math.max(MIN_TEXT, size)) / 2, cream).nodes];
        }),
      ];
    },
  });
}

/** 21. Models new to your record: a cut stone each, in its maker's colour. */
function introducing(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'discography');
  const { plum, cream, amber, gold, violet } = input.kit.inks;
  const story = input.format === 'story';
  // Light facet, body, dark facet.
  const inks = [['#fde8d2', '#f56967', '#982424'], ['#e3c8ff', '#9d6bdb', '#4f2688'], ['#fff1c9', '#e0b058', '#8a6420'], ['#ffffff', '#f7ede4', '#b9a59c'], ['#c9f0e4', '#5cb79a', '#256650'], ['#cfe2ff', '#6f9be0', '#2d5196']] as const;
  const inkOf = (maker: string) => Math.max(0, d.makers.findIndex((m) => m.name === maker)) % inks.length;
  const stone = (id: number) => {
    const [light, body, dark] = inks[id]!;
    return `<g id="stone${id}">${Array.from({ length: 8 }, (_, k) => `<path d="M0 0L-17.6 -42.4L0 -46L17.6 -42.4Z" fill="${[light, body, body, dark, dark, body, dark, light][k]}" transform="rotate(${k * 45})"/>`).join('')}<path d="${Array.from({ length: 8 }, (_, k) => `${k ? 'L' : 'M'}${r1(25 * Math.sin((k * Math.PI) / 4 + 0.39))} ${r1(-25 * Math.cos((k * Math.PI) / 4 + 0.39))}`).join('')}Z" fill="${body}"/><path d="M-19 -15L0 -24L6 -6L-14 4Z" fill="${light}" fill-opacity=".85"/></g>`;
  };
  const gem = (x: number, y: number, size: number, maker: string) => `<use class="gem" href="#stone${inkOf(maker)}" transform="translate(${r1(x)} ${r1(y)}) scale(${(size / 100).toFixed(3)})"/>`;
  const recent = story ? d.models.slice(-4).reverse() : [];
  return still(card, input, {
    ground: plum, color: cream, titleColor: amber, accent: gold, title: 'Introducing', big: { value: n(d.models.length), under: violet, count: true, max: 260 }, label: d.models.length === 1 ? 'new model' : 'new models', said: `Made ${d.models.length === 1 ? 'its' : 'their'} debut on your record this year.`, note: card.footer,
    ...(recent.length ? { list: { height: recent.length * LINE, draw: (area: Area) => entries(recent.map((m) => ({ name: m.name, share: m.date })), area, cream, gold, '#6a4396') } } : {}),
    paint: (_, { height }) => satin(height, '#1a0b2e', '#4a2280', '#2b1150', '#e3c8ff', 0.2),
    art: (area) => {
      // The key wraps onto as many lines as it needs; the stones take the rest.
      let [x, line] = [0, 0];
      const spots = d.makers.map((m) => {
        const label = `${m.name} ${m.count}`;
        const w = 40 + textWidth(label, 'mono', MIN_TEXT) + 30;
        if (x + w - 30 > area.width && x > 0) [x, line] = [0, line + 1];
        const at = { x, line, label, maker: m.name, right: x + w - 30 };
        x += w;
        return at;
      });
      const keyH = (line + 1) * 42;
      const shift = (l: number) => (area.width - Math.max(...spots.filter((s) => s.line === l).map((s) => s.right))) / 2;
      const key = spots.flatMap((s) => {
        const [kx, ky] = [area.x + shift(s.line) + s.x, area.y + area.height - keyH + s.line * 42 + 16];
        return [drawing({ x: kx, y: ky - 6, width: 30, height: 30 }, `<defs>${stone(inkOf(s.maker))}</defs>${gem(15, 15, 30, s.maker).replace('class="gem" ', '')}`), ...set(s.label, 'mono', MIN_TEXT, kx + 40, ky, cream).nodes];
      });
      const room = { ...area, height: area.height - keyH - 14 };
      const ordered = d.makers.flatMap((m) => d.models.filter((q) => q.maker === m.name));
      const spot = pack(ordered.length, room, 1, 300);
      return [...comeOn(room, ordered.map((m, i) => gem(spot.at(i).x, spot.at(i).y, spot.size * 0.95, m.maker)), { mix: true, defs: inks.map((_, k) => stone(k)).join('') }), ...key];
    },
  });
}

/** 22. Prompts you sent, as messages. The messages are the card's own, not yours. */
function textMe(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'prompts');
  const { navy, cream, amber, gold, wine, rose } = input.kit.inks;
  const story = input.format === 'story';
  return still(card, input, {
    ground: navy, color: cream, titleColor: amber, accent: gold, title: 'Text Me', at: 'below', big: { value: n(d.total), under: wine, count: true }, label: d.total === 1 ? 'prompt sent' : 'prompts sent', said: d.perDay >= 1 ? `That's ${n(d.perDay)} ${d.perDay === 1 ? 'prompt' : 'prompts'} a day.` : 'Less than a prompt a day.', note: card.footer,
    paint: (area, { height }) => `${dusk(height, '#0a1230', '#1e2f66', '#0a1230')}<defs>${rad('g', '#a9bfea', 0.22)}</defs><ellipse cx="540" cy="${r1(area.y + area.height / 2)}" rx="600" ry="${r1(area.height * 0.6)}" fill="url(#g)"/>`,
    art: (area) => {
      const lines = story ? ['You there?', 'I need a favor.', 'One more thing…', 'Perfect. Ship it.'] : ['You there?', 'One more thing…', 'Perfect. Ship it.'];
      const size = story ? 66 : 44;
      const pad = story ? 44 : 30;
      const gap = story ? 26 : 14;
      const h = Math.min(size + pad * 1.4, (area.height - gap * lines.length) / (lines.length + 1));
      const top = area.y + (area.height - (h + gap) * (lines.length + 1) + gap) / 2;
      const dots = h * 1.6;
      return [
        ...lines.map((l, i) => {
          const w = textWidth(l, 'didoneText', size) + pad * 2;
          const x = area.x + area.width - w;
          return withAnim(box(x, top + i * (h + gap), w, h, { backgroundColor: rose, borderRadius: h / 2 }, set(l, 'didoneText', size, pad, (h - inkHeight(l, 'didoneText', size)) / 2, cream).nodes), 'fade');
        }),
        withAnim(box(area.x, top + lines.length * (h + gap), dots, h, { backgroundColor: wine, borderRadius: h / 2 }, [0.28, 0.5, 0.72].map((f, i) => withLoop(drawing({ x: 0, y: 0, width: dots, height: h }, `<circle cx="${r1(dots * f)}" cy="${r1(h / 2)}" r="${r1(h * 0.09)}" fill="${amber}" fill-opacity="${1 - i * 0.25}"/>`), 'blink', -i / 4))), 'fade'),
      ];
    },
  });
}

/** 23. What you use each agent for. */
function theGroup(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'band-roles');
  const { plum, cream, amber, gold } = input.kit.inks;
  const story = input.format === 'story';
  const lead = d.players[0]!;
  const shown = d.players.slice(0, story ? 4 : 2);
  return still(card, input, {
    ground: plum, color: cream, titleColor: amber, accent: gold, title: 'The Group', big: null,
    said: `${lead.agent}${lead.role === 'session player' ? ', session player' : ` on ${lead.role}`}. ${d.total === 1 ? (d.guests ? 'The only regular.' : 'A group of one.') : `${n(d.total)} voices in the group.`}`, key: '% of sessions, by their first prompt', note: `${card.footer}${d.guests ? `; also: ${d.guests}` : ''}`,
    paint: (area, { height }) => `${dusk(height, '#1a0b2e', '#4a1d63', '#1a0b2e')}<defs>${lin('b', [[0, '#ffe9c9', 0.22], [1, '#ffe9c9', 0]])}</defs>${[240, 540, 840].map((x) => `<path d="M${x - 30} 0H${x + 30}L${x + 230} ${r1(area.y + area.height)}H${x - 230}Z" fill="url(#b)"/>`).join('')}`,
    art: (area) => {
      const slot = Math.min(540, area.height / shown.length);
      const top = area.y + (area.height - slot * shown.length) / 2;
      const foot = 24 + 12 + 40;
      return shown.flatMap((p, i) => {
        const y = top + i * slot;
        const about = set(cutType(p.about, 'mono', MIN_TEXT, area.width), 'mono', MIN_TEXT, 540, y + slot - 44, cream, 'center');
        const sharesTop = about.y - foot - (story ? 22 : 14);
        const room = sharesTop - y - (story ? 46 : 26);
        const unit = inkHeight(p.agent, 'didone', 1000) / 1000;
        const size = Math.max(56, Math.min(fitType(p.agent, 'didone', area.width - 20, 190), Math.floor(room / unit)));
        const name = cutType(p.agent, 'didone', size, area.width - 20);
        const cell = area.width / p.shares.length;
        return [
          ...(i ? [box(area.x + 200, y, area.width - 400, 2, { backgroundColor: gold })] : []), ...set(name, 'didone', size, 540, y + (story ? 26 : 14) + Math.max(0, (room - unit * size) / 2), amber, 'center').nodes,
          ...p.shares.flatMap((s, k) => {
            const on = s.role === p.role;
            const cx = area.x + cell * (k + 0.5);
            const pct = `${s.pct === 0 && on ? '<1' : s.pct}%`;
            const num = set(pct, 'didoneText', 44, cx, sharesTop, on ? gold : cream, 'center');
            return [on ? moving(num, 'step', -i / 4) : num.nodes[0]!, ...set(s.role.toUpperCase(), 'mono', MIN_TEXT, cx, sharesTop + 52, on ? gold : cream, 'center').nodes];
          }),
          ...about.nodes,
        ];
      });
    },
  });
}

/** 24. The bill, at a table with a rose on it. */
function studioBill(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'spend');
  const { wine, cream, amber, gold, rose, plum, paper } = input.kit.inks;
  const story = input.format === 'story';
  const share = d.savedShare ? ` (${d.savedShare.replace('under ', '<')})` : '';
  return still(card, input, {
    ground: wine, color: cream, titleColor: amber, accent: gold, title: 'Studio Bill', big: { value: d.total, under: wine, count: true, max: 280 }, label: 'at API list prices',
    said: d.saved ? `What your agents' time would have cost. Caching saved ${d.saved}${share}.` : "What your agents' time would have cost.", note: card.footer,
    paint: (area, { height }) => `${satin(height, '#28080a', '#6b1c1e', '#461012', '#f4ddc6', 0.2)}<ellipse cx="${540 + (story ? 100 : 90)}" cy="${r1(area.y + area.height - 8)}" rx="390" ry="26" fill="#1b0508" fill-opacity=".5"/>`,
    art: (area) => {
      const w = 640;
      const x = area.width - w - 20;
      // The square has no room for the total too: it is the headline just above.
      const lines = story || !d.rows.length ? [...d.rows, { label: 'total', value: d.total }] : d.rows;
      const head = story ? 190 : 100;
      const row = Math.min(84, (area.height - head - 30) / lines.length);
      const h = Math.min(area.height, head + lines.length * row + 40);
      const y = (area.height - h) / 2;
      const name = set('Mergetape Studios', 'script', story ? 78 : 50, area.x + x + w / 2, area.y + y + (story ? 40 : 22), rose, 'center');
      const when = story ? set(`SESSIONS OF ${card.place!.year}`, 'mono', MIN_TEXT, area.x + x + w / 2, name.bottom + 24, plum, 'center') : null;
      const size = Math.min(42, Math.floor(row * 0.6));
      const stemX = 110;
      const bloom = Math.min(3, area.height / 190);
      return [
        box(area.x + x + 10, area.y + y + 12, w, h, { backgroundColor: plum, opacity: 0.4 }), box(area.x + x, area.y + y, w, h, { backgroundColor: paper }), ...name.nodes, ...(when?.nodes ?? []),
        ...lines.flatMap((l, i) => {
          const ly = area.y + y + head + i * row;
          const last = l.label === 'total';
          const value = set(l.value, 'didoneText', size, area.x + x + w - 44, ly + (row - inkHeight(l.value, 'didoneText', size)) / 2, last ? rose : plum, 'right');
          const label = cutType(l.label.toLowerCase(), 'didoneText', size, w - 88 - value.width - 24);
          return [box(area.x + x + 44, ly, w - 88, last ? 4 : 2, { backgroundColor: last ? rose : '#d9c3ad' }), ...set(label, 'didoneText', size, area.x + x + 44, ly + (row - inkHeight(label, 'didoneText', size)) / 2, plum).nodes, ...value.nodes];
        }),
        withLoop(withAnim(drawing({ x: area.x, y: area.y, width: 220, height: area.height }, `<path d="M${stemX} ${r1(bloom * 60)}C${stemX - 24} ${r1(area.height * 0.5)} ${stemX + 20} ${r1(area.height * 0.7)} ${stemX - 6} ${r1(area.height)}" fill="none" stroke="#4b7d57" stroke-width="9"/>${area.height > 320 ? `<g transform="translate(${stemX} ${r1(area.height * 0.55)}) scale(2)">${leaves(0, 0)}</g>` : ''}${bud(stemX, bloom * 46, bloom, ROSE.red)}`), 'fade'), 'sway'),
      ];
    },
  });
}

/** 25. The project that took the most out of you: its weeks as a heartbeat. */
function magnumOpus(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'magnum-opus');
  const { night, cream, amber, gold, violet } = input.kit.inks;
  const story = input.format === 'story';
  const said = [`${n(d.weeks)} ${d.weeks === 1 ? 'week' : 'weeks'}.`, d.sessions ? `${n(d.sessions)} agent ${d.sessions === 1 ? 'session' : 'sessions'}.` : null, d.open ? 'Still in progress.' : null].filter(Boolean).join(' ');
  // The weekly numbers are commits plus agent sessions.
  const what = d.sessions ? 'commits + agent sessions, week by week' : 'commits, week by week';
  return still(card, input, {
    ground: night, color: cream, titleColor: amber, accent: gold, title: 'Magnum Opus', at: 'below', big: { value: n(d.commits), under: violet, count: true, max: 300 }, label: d.commits === 1 ? 'commit on one project' : 'commits on one project', said, key: what, note: d.note,
    paint: (area, { height }) => `${dusk(height, '#0e0619', '#2a1150', '#0e0619')}<defs>${rad('g', '#ff8a50', 0.3)}</defs><ellipse cx="540" cy="${r1(area.y + area.height * 0.55)}" rx="620" ry="${r1(area.height * 0.42)}" fill="url(#g)"/>`,
    art: (area) => {
      const size = story ? 60 : 38;
      const title = d.title ? wrapType(d.title, 'didoneText', size, area.width, story ? 2 : 1) : [];
      const named = title.length ? paragraph(d.title!, 'didoneText', size, 540, area.y, area.width, title.length, { color: amber, align: 'center', leading: 1.2 }) : null;
      const y = (named ? named.bottom : area.y) + (story ? 40 : 16);
      const plot = { x: area.x, y, width: area.width, height: area.y + area.height - 44 - y };
      const peak = Math.max(1, ...d.weekly);
      const slot = Math.min(90, plot.width / d.weekly.length);
      const left = (plot.width - slot * d.weekly.length) / 2;
      const mid = plot.height / 2;
      // Each beat is mirrored about the line, so its whole height is the week.
      const beats = d.weekly.map((v, i) => {
        const h = v > 0 ? Math.max(2, (plot.height * v * Math.min(1, input.progress)) / peak) : 0;
        const w = Math.max(3, slot * 0.62);
        return h ? `<rect class="beat" x="${r1(left + slot * (i + 0.5) - w / 2)}" y="${r1(mid - h / 2)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(Math.min(w / 2, h / 2))}" fill="${v === peak ? '#ffd27a' : 'url(#beat)'}"/>` : '';
      });
      const dates = [set(d.first, 'mono', MIN_TEXT, area.x, area.y + area.height - 22, cream), set(d.open ? `${d.last}, so far` : d.last, 'mono', MIN_TEXT, area.x + area.width, area.y + area.height - 22, cream, 'right')];
      return [drawing(plot, `<rect y="${r1(mid - 1.5)}" width="${plot.width}" height="3" fill="${amber}" fill-opacity=".5"/>`), ...comeOn(plot, beats, { layers: 4, defs: lin('beat', [[0, '#ffa573'], [0.5, '#d9443a'], [1, '#ffa573']]) }), ...(named?.nodes ?? []), ...dates.flatMap((t) => t.nodes)];
    },
  });
}

/** 28. The tracks, as the credits roll. */
function tracklist(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'back-cover');
  const { night, cream, amber, gold } = input.kit.inks;
  return still(card, input, {
    ground: night, color: cream, titleColor: amber, accent: gold, title: 'The Tracklist', big: null, said: `That's the record, ${card.place!.year}. Now make your own.`, note: 'all commits reserved',
    paint: (area, { height }) => `${dusk(height, '#0a0418', '#2a1150', '#3b1f6b')}${stars(40, 1080, area.y)}<defs>${lin('shade', [[0, '#0a0418', 0], [1, '#0a0418', 1]])}</defs><rect y="${r1(area.y + area.height * 0.6)}" width="1080" height="${r1(height - area.y - area.height * 0.6)}" fill="url(#shade)"/>`,
    art: (area) => {
      const slot = Math.min(128, area.height / Math.max(1, d.tracks.length));
      const top = area.y + (area.height - slot * d.tracks.length) / 2;
      const size = Math.min(58, Math.floor(slot * 0.56));
      return d.tracks.map((t, i) => {
        const line = cutType(t, 'didoneText', size, area.width - 110);
        const w = textWidth(line, 'didoneText', size);
        const no = String(i + 1).padStart(2, '0');
        const x = 540 - w / 2;
        return withLoop(withAnim(box(0, top + i * slot, 1080, slot, {}, [...set(no, 'mono', MIN_TEXT, x - 46, (slot - inkHeight(no, 'mono', MIN_TEXT)) / 2, gold).nodes, ...set(line, 'didoneText', size, x + 6, (slot - inkHeight(line, 'didoneText', size)) / 2, cream).nodes]), 'fade'), 'glow', -i / d.tracks.length);
      });
    },
  });
}

export const RNB_SIDE_B: RnbScenes = {
  'hours-with': qualityTime, 'studio-time': forever, factory: withoutYou, discography: introducing, prompts: textMe, 'band-roles': theGroup, spend: studioBill,
  'magnum-opus': magnumOpus, 'back-cover': tracklist,
};
