import type { Card } from '../../../cards.js';
import { dataOf, n } from '../frame.js';
import { moving } from '../loops.js';
import { comeOn, eachOf, pack, partOf, r1 } from '../marks.js';
import { drawing, MIN_TEXT, paragraph, ringArc, withAnim, withLoop } from '../parts.js';
import { cutType, fitType, inkHeight, textWidth } from '../type.js';
import { cap, HOURS_A_YEAR, wholeHours, withSubagents } from '../words.js';
import { block, legend, LINE, on, PAD, personnel, set, sleeve, WIDTH, type Area, type JazzInput, type JazzScenes, type Scene } from './frame.js';

/** Side B, the band, and the bonus cards that aren't in cover.ts. */
const part = (p: number) => Math.min(1, p);

/** 17. The most agents at once: the big band, a circle each. */
function bigBand(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'orchestra');
  const { cream, mustard } = input.kit.inks;
  const extra = d.all !== null && d.all > d.peak ? d.all - d.peak : 0;
  const each = eachOf(d.peak + extra, 80);
  // The two peaks can fall on different days, so the open circles are "up to the peak with subagents", not a count of them.
  const key = [each > 1 ? `a circle for every ${each}` : extra ? null : 'a circle an agent', extra ? 'filled: agents, all: the peak with subagents' : null].filter(Boolean).join(' · ');
  return sleeve(card, input, {
    plan: 'side', ground: 'cream', panel: 'teal', beside: 'mustard', title: ['the big band', 'session'], big: { value: n(d.peak), count: true }, label: d.peak === 1 ? 'agent at once' : 'agents at once', said: `${d.date}.${extra ? ` The peak with subagents was ${n(d.all!)}.` : ''}`, note: card.footer, key,
    art: (area) => {
      const total = Math.ceil((d.peak + extra) / each);
      const spot = pack(total, area, 1, 220);
      const r = spot.size * 0.41;
      return comeOn(area, Array.from({ length: total }, (_, i) => {
        const { x, y } = spot.at(i);
        const face = { x: x - r, y: y - r, width: r * 2, height: r * 2 };
        const line = Math.max(2, r * 0.12);
        const [lit, full] = [d.peak, d.peak + extra].map((v) => Math.max(0, Math.min(1, v / each - i))) as [number, number];
        const open = `<circle class="open" cx="${r1(x)}" cy="${r1(y)}" r="${r1(r - line / 2)}" fill="none" stroke="${cream}" stroke-width="${r1(line)}"/>`;
        return `${lit < full ? partOf(full, face, open) : ''}${lit > 0 ? partOf(lit, face, `<circle class="filled" cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${(i * 5 + (i >> 2)) % 4 === 0 ? mustard : cream}"/>`) : ''}`;
      }), { layers: 4 });
    },
  });
}

/** 18. Hours with an agent open: the average day, a ring an hour. */
function longSet(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'hours-with');
  const { black, cream, mustard, orange } = input.kit.inks;
  const story = input.format === 'story';
  const list = story ? d.agents.slice(0, 4) : [];
  return sleeve(card, input, {
    plan: 'top', ground: 'cream', panel: 'black', title: ['the long set', 'you and the band'], big: { value: wholeHours(d.hours), count: d.hours >= 1, max: 220 }, label: d.hours < 1.5 ? 'hour with an agent open' : 'hours with an agent open', said: `${cap(d.daily)}.`, note: card.footer, key: 'a ring an hour: the lit ones are your average day, out of 24',
    ...(list.length ? { list: { height: list.length * LINE, draw: (area: Area) => personnel(list.map((a) => ({ name: a.name, about: a.sessions === 1 ? 'session' : 'sessions', share: n(a.sessions) })), area, black, input.kit.inks.rust) } } : {}),
    art: (area) => {
      const r = Math.min(area.height / 2, area.width / 2);
      const step = r / 25;
      const [cx, cy] = [r1(area.width / 2), r1(area.height / 2)];
      const ring = (i: number) => r1(r - step * (i + 0.5));
      const at = (body: string) => `<g transform="translate(${cx} ${cy})">${body}</g>`;
      const lit = Array.from({ length: 24 }, (_, i) => Math.max(0, Math.min(1, d.perDay * part(input.progress) - i)));
      return [
        drawing(area, at(`${lit.map((_, i) => `<circle r="${ring(i)}" fill="none" stroke="${cream}" stroke-opacity=".2" stroke-width="${r1(step * 0.6)}"/>`).join('')}`)),
        ...comeOn(area, lit.flatMap((s, i) => (s > 0 ? [`<g class="ring" data-share="${s.toFixed(2)}" transform="translate(${cx} ${cy})">${ringArc(0, ring(i), r1(step * 0.62), s, i % 2 ? mustard : orange)}</g>`] : []))),
      ];
    },
  });
}

/** 19. All agent hours added up: a stripe a year, the last as long as it got. */
function longPlayer(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'studio-time');
  const { cream, orange, mustard, black } = input.kit.inks;
  const years = d.hours / HOURS_A_YEAR;
  const many = years >= 1;
  const days = d.hours / 24;
  const sub = withSubagents(d);
  const each = eachOf(years, 12);
  return sleeve(card, input, {
    plan: 'middle', ground: 'orange', panel: 'blue', title: ['long player', 'all the hours'], big: many ? { value: years.toFixed(1), max: 290 } : { value: wholeHours(d.hours), count: d.hours >= 1, max: 290 }, label: many ? (years.toFixed(1) === '1.0' ? 'year of nonstop work' : 'years of nonstop work') : d.hours < 1.5 ? 'agent hour' : 'agent hours',
    said: many ? `${n(Math.round(d.hours))} agent hours.${sub}` : `${days < 1 ? 'Under a day' : `${days < 10 ? days.toFixed(1) : Math.round(days)} days`} of nonstop work.${sub}`, key: `a stripe right across = ${each === 1 ? 'a year' : `${each} years`} of hours`, note: card.footer,
    art: (area, panel) => {
      const count = Math.max(1, Math.ceil(years / each - 1e-9));
      const whole = { ...area, x: 0, width: panel.width };
      const slot = area.height / count;
      const tall = Math.min(slot * 0.72, 280);
      const inks = [mustard, cream, orange];
      return [
        drawing(whole, Array.from({ length: count }, (_, i) => `<rect x="0" y="${r1(slot * (i + 0.5) - tall / 2)}" width="${panel.width}" height="${r1(tall)}" fill="${black}" fill-opacity=".35"/>`).join('')),
        ...comeOn(whole, Array.from({ length: count }, (_, i) => { const s = Math.max(0, Math.min(1, (years / each) * part(input.progress) - i)); return s > 0 ? `<rect class="year" x="0" y="${r1(slot * (i + 0.5) - tall / 2)}" width="${r1(Math.max(2, panel.width * s))}" height="${r1(tall)}" fill="${inks[i % 3]}"/>` : ''; })),
      ];
    },
  });
}

/** 20. Who started the work: one wall of colour, divided by hours. */
function rhythmSection(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'factory');
  const { cream, rust, orange, blue } = input.kit.inks;
  const story = input.format === 'story';
  const tracks = ([['you', d.hours.you, cream], ['your agents', d.hours.agent, orange], ['automatic', d.hours.auto, blue], ['unknown', d.hours.unknown, rust]] as const).filter(([, h]) => h > 0);
  const total = tracks.reduce((sum, [, h]) => sum + h, 0);
  return sleeve(card, input, {
    plan: 'top', ground: 'mustard', panel: 'black', title: ['the rhythm section', 'who started it'], big: { value: (d.share ?? '0%').replace('under ', '<'), max: 230 }, label: 'of your agent hours',
    said: d.share ? 'Ran without you typing a word.' : d.alone ? 'You started every one of them.' : 'None on record as started without you.', key: 'the wider the block, the more hours', note: `${n(d.typed)} ${d.typed === 1 ? 'prompt' : 'prompts'} you typed, ${n(d.sent)} sent by your agents and automations`,
    art: (area, panel) => {
      const cols = 2;
      const row = story ? 60 : 46;
      const below = Math.ceil(tracks.length / cols) * row + 20;
      const wall = { x: 0, y: panel.y, width: panel.width, height: area.y + area.height - panel.y - below };
      let x = 0;
      const blocks = tracks.map(([, h, ink], i) => { const w = (panel.width * h) / total; const out = `<rect class="who-${i}" x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${r1(wall.height)}" fill="${ink}"/>`; x += w; return out; });
      return [
        ...comeOn(wall, blocks, { layers: 4 }),
        ...tracks.flatMap(([name, hours, ink], i) => {
          const lx = area.x + (i % cols) * (area.width / cols);
          const y = area.y + area.height - below + 26 + Math.floor(i / cols) * row;
          const label = `${name} ${wholeHours(hours)} h`;
          return [block(lx - 3, y - 3, 36, 36, cream), block(lx, y, 30, 30, ink), ...legend(label, area.width / cols - 56, story ? 34 : 26, lx + 44, y + 15, cream)];
        }),
      ];
    },
  });
}

/** 21. Models new to your record: a cut shape each, in its maker's colour. */
function newcomers(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'discography');
  const { black, cream, mustard, orange, teal, blue, rust } = input.kit.inks;
  const story = input.format === 'story';
  const inks = [orange, teal, blue, mustard, black, rust];
  const inkOf = (maker: string) => inks[Math.max(0, d.makers.findIndex((m) => m.name === maker)) % inks.length]!;
  const recent = story ? d.models.slice(-4).reverse() : [];
  return sleeve(card, input, {
    plan: 'top', ground: 'teal', panel: 'cream', title: ['the newcomers', 'fresh on the record'], big: { value: n(d.models.length), count: true, max: 200 }, label: d.models.length === 1 ? 'new model' : 'new models', said: `Made ${d.models.length === 1 ? 'its' : 'their'} debut on your record this year.`, note: card.footer,
    ...(recent.length ? { list: { height: recent.length * LINE, draw: (area: Area) => personnel(recent.map((m) => ({ name: m.name, share: m.date })), area, cream, on(input.kit.inks, 'teal').loud) } } : {}),
    art: (area) => {
      // The key wraps onto as many lines as it needs; the shapes take the rest.
      let [x, line] = [0, 0];
      const spots = d.makers.map((m) => {
        const label = `${m.name} ${m.count}`;
        const w = 38 + textWidth(label, 'mono', MIN_TEXT) + 30;
        if (x + w - 30 > area.width && x > 0) [x, line] = [0, line + 1];
        const at = { x, line, label, maker: m.name };
        x += w;
        return at;
      });
      const keyH = (line + 1) * 42;
      const room = { ...area, height: area.height - keyH - 14 };
      const ordered = d.makers.flatMap((m) => d.models.filter((q) => q.maker === m.name));
      const spot = pack(ordered.length, room, 1, 300);
      const s = spot.size * 0.94;
      return [
        // A quarter circle, turned a different way each time.
        ...comeOn(room, ordered.map((m, i) => `<path class="model" d="M${r1(-s / 2)} ${r1(-s / 2)}H${r1(s / 2)}A${r1(s)} ${r1(s)} 0 0 1 ${r1(-s / 2)} ${r1(s / 2)}Z" fill="${inkOf(m.maker)}" transform="translate(${r1(spot.at(i).x)} ${r1(spot.at(i).y)}) rotate(${((i * 3 + (i >> 2)) % 4) * 90})"/>`), { mix: true }),
        ...spots.flatMap((q) => { const y = area.y + area.height - keyH + q.line * 42 + 18; return [block(area.x + q.x, y - 3, 24, 24, inkOf(q.maker)), ...set(q.label, 'mono', MIN_TEXT, area.x + q.x + 38, y, black).nodes]; }),
      ];
    },
  });
}

/** 22. Prompts you sent: the quote marks are the picture. */
function theCalls(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'prompts');
  const { black, mustard } = input.kit.inks;
  return sleeve(card, input, {
    plan: 'middle', ground: 'black', panel: 'orange', title: ['the calls', 'what you asked for'], big: { value: n(d.total), count: true, max: 280 }, label: d.total === 1 ? 'prompt sent' : 'prompts sent', said: d.perDay >= 1 ? `That's ${n(d.perDay)} ${d.perDay === 1 ? 'prompt' : 'prompts'} a day.` : 'Less than a prompt a day.', note: card.footer,
    art: (area, panel) => {
      const r = Math.min(panel.height * 0.3, 190);
      const mark = (x: number, ink: string) => `<circle cx="${r1(x)}" cy="${r1(panel.height * 0.38)}" r="${r1(r)}" fill="${ink}"/><path d="M${r1(x + r)} ${r1(panel.height * 0.38)}C${r1(x + r)} ${r1(panel.height * 0.38 + r * 1.2)} ${r1(x + r * 0.2)} ${r1(panel.height * 0.38 + r * 1.75)} ${r1(x - r * 0.7)} ${r1(panel.height * 0.38 + r * 1.9)}C${r1(x - r * 0.05)} ${r1(panel.height * 0.38 + r * 1.4)} ${r1(x + r * 0.1)} ${r1(panel.height * 0.38 + r * 1.05)} ${r1(x)} ${r1(panel.height * 0.38)}Z" fill="${ink}"/>`;
      return comeOn(panel, [mark(540 - r * 1.25, black), mark(540 + r * 1.25, mustard)], { loop: 'bob' });
    },
  });
}

/** 23. What you use each agent for: five bars a player. */
function thePlayers(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'band-roles');
  const { black, rust, teal, mustard } = input.kit.inks;
  const story = input.format === 'story';
  const lead = d.players[0]!;
  const shown = d.players.slice(0, story ? 4 : 2);
  return sleeve(card, input, {
    plan: 'top', ground: 'teal', panel: 'cream', title: ['the players', 'who does what'], big: null, said: `${lead.agent}${lead.role === 'session player' ? ', session player' : ` on ${lead.role}`}. ${d.total === 1 ? (d.guests ? 'The only regular.' : 'A band of one.') : `${n(d.total)} players in the band.`}`,
    key: '% of sessions, by their first prompt', note: `${card.footer}${d.guests ? `; also: ${d.guests}` : ''}`,
    art: (area) => {
      const slot = Math.min(720, area.height / shown.length);
      const top = area.y + (area.height - slot * shown.length) / 2;
      return shown.flatMap((p, i) => {
        const y = top + i * slot;
        const size = Math.max(34, Math.min(fitType(p.agent.toLowerCase(), 'lower', area.width, 66), slot * 0.2));
        const name = set(cutType(p.agent.toLowerCase(), 'lower', size, area.width), 'lower', size, area.x, y + 22, black);
        const about = set(cutType(p.about, 'mono', MIN_TEXT, area.width), 'mono', MIN_TEXT, area.x, name.bottom + 16, black);
        const cell = area.width / p.shares.length;
        const labels = y + slot - 32;
        const base = labels - 14;
        const room = base - about.bottom - 46;
        return [
          block(area.x, y, area.width, 4, black), ...name.nodes, ...about.nodes,
          ...p.shares.flatMap((s, k) => {
            const main = s.role === p.role;
            const x = area.x + cell * k;
            const h = s.pct > 0 ? Math.max(2, (room * s.pct * part(input.progress)) / 100) : 0;
            const value = `${s.pct === 0 && main ? '<1' : s.pct}%`;
            return [
              ...(h ? [withLoop(withAnim(block(x, base - h, cell - 16, h, main ? rust : k % 2 ? teal : mustard), 'grow'), 'shimmer', -k / p.shares.length)] : []), ...set(value, 'mono', MIN_TEXT, x, base - (s.pct > 0 ? Math.max(2, (room * s.pct) / 100) : 0) - 28, black).nodes, ...set(s.role.toUpperCase(), 'mono', MIN_TEXT, x, labels, main ? rust : black).nodes,
            ];
          }),
        ];
      });
    },
  });
}

/** 24. The bill, at the bar. */
function theTab(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'spend');
  const { black, cream, mustard, orange, rust } = input.kit.inks;
  const story = input.format === 'story';
  const share = d.savedShare ? ` (${d.savedShare.replace('under ', '<')})` : '';
  return sleeve(card, input, {
    plan: 'top', ground: 'cream', panel: 'blue', title: ['the tab', 'studio bill'], big: { value: d.total, count: true, max: 230 }, label: 'at API list prices', said: d.saved ? `What your agents' time would have cost. Caching saved ${d.saved}${share}.` : "What your agents' time would have cost.", note: card.footer,
    art: (area) => {
      const glass = Math.min(230, area.height * 0.72);
      const lines = story || !d.rows.length ? [...d.rows, { label: 'total', value: d.total }] : d.rows;
      const row = Math.min(110, (area.height - 40) / lines.length);
      const x = glass + 44;
      const w = area.width - x;
      const h = row * lines.length + 40;
      const y = area.y + (area.height - h) / 2;
      const g = `<g transform="translate(0 ${r1((area.height - glass * 1.25) / 2)}) scale(${(glass / 300).toFixed(3)})"><path d="M0 0H300L166 170V340H230V370H70V340H134V170Z" fill="${cream}"/><path d="M40 34H260L150 150Z" fill="${orange}"/><path d="M60 -30L190 100" stroke="${mustard}" stroke-width="9"/><circle cx="168" cy="78" r="24" fill="${mustard}"/></g>`;
      const size = Math.min(34, row * 0.42);
      return [
        withAnim(drawing({ ...area, y: area.y, width: glass + 10 }, g), 'fade'), block(area.x + x, y, w, h, cream),
        ...lines.flatMap((l, i) => {
          const ly = y + 20 + i * row;
          const last = l.label === 'total';
          const value = set(l.value, 'slab', size, area.x + x + w - 30, ly + (row - inkHeight(l.value, 'slab', size)) / 2, last ? rust : black, 'right');
          const label = cutType(l.label.toLowerCase(), 'lower', Math.max(MIN_TEXT, size * 0.8), w - 60 - value.width - 20);
          return [...(i ? [block(area.x + x + 30, ly, w - 60, 3, black)] : []), ...set(label, 'lower', Math.max(MIN_TEXT, size * 0.8), area.x + x + 30, ly + (row - inkHeight(label, 'lower', size * 0.8)) / 2, black).nodes, ...value.nodes];
        }),
      ];
    },
  });
}

/** 25. The project that took the most out of you: its weeks, edge to edge. */
function theSuite(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'magnum-opus');
  const { cream, mustard, orange, black } = input.kit.inks;
  const story = input.format === 'story';
  const said = [`${n(d.weeks)} ${d.weeks === 1 ? 'week' : 'weeks'}.`, d.sessions ? `${n(d.sessions)} agent ${d.sessions === 1 ? 'session' : 'sessions'}.` : null, d.open ? 'Still in progress.' : null].filter(Boolean).join(' ');
  return sleeve(card, input, {
    plan: 'middle', ground: 'cream', panel: 'teal', title: ['the suite', 'your magnum opus'], big: { value: n(d.commits), count: true, max: 280 }, label: d.commits === 1 ? 'commit on one project' : 'commits on one project', said, note: d.note,
    // The weekly numbers are commits plus agent sessions.
    key: d.sessions ? 'commits + agent sessions, week by week' : 'commits, week by week',
    art: (area, panel) => {
      const size = story ? 44 : 30;
      const named = d.title ? paragraph(d.title.toLowerCase(), 'lower', size, area.x, area.y, WIDTH, story ? 2 : 1, { color: cream, leading: 1.2 }) : null;
      const y = named ? named.bottom + (story ? 34 : 16) : area.y;
      const plot = { x: 0, y, width: panel.width, height: area.y + area.height - 38 - y };
      const peak = Math.max(1, ...d.weekly);
      const slot = Math.min(160, panel.width / d.weekly.length);
      const left = (panel.width - slot * d.weekly.length) / 2;
      return [
        ...comeOn(plot, d.weekly.map((v, i) => { const h = v > 0 ? Math.max(2, (plot.height * v * part(input.progress)) / peak) : 0; return h ? `<rect class="week" x="${r1(left + i * slot)}" y="${r1(plot.height - h)}" width="${r1(slot + 0.5)}" height="${r1(h)}" fill="${v === peak ? mustard : i % 2 ? orange : cream}"/>` : ''; }), { layers: 4 }),
        block(0, plot.y + plot.height, panel.width, 4, black), ...(named?.nodes ?? []),
        ...set(d.first.toUpperCase(), 'mono', MIN_TEXT, PAD, plot.y + plot.height + 18, cream).nodes, ...set(d.open ? `${d.last.toUpperCase()}, SO FAR` : d.last.toUpperCase(), 'mono', MIN_TEXT, 1080 - PAD, plot.y + plot.height + 18, cream, 'right').nodes,
      ];
    },
  });
}

/** 28. The set list. */
function setList(card: Card, input: JazzInput): Scene {
  const d = dataOf(card, 'back-cover');
  const { cream, mustard } = input.kit.inks;
  return sleeve(card, input, {
    plan: 'middle', ground: 'orange', panel: 'black', title: ['the set list', 'as played'], big: null, said: `That's the record, ${card.place!.year}. Now make your own.`, note: 'all commits reserved',
    art: (area) => {
      const slot = Math.min(130, area.height / Math.max(1, d.tracks.length));
      const top = area.y + (area.height - slot * d.tracks.length) / 2;
      const size = Math.min(62, Math.floor(slot * 0.62));
      return d.tracks.flatMap((t, i) => {
        const y = top + i * slot;
        const no = String(i + 1);
        const line = cutType(t, 'voice', size, area.width - 110);
        return [...(i ? [block(area.x, y, area.width, 2, cream)] : []), moving(set(no, 'slab', size * 0.9, area.x, y + (slot - inkHeight(no, 'slab', size * 0.9)) / 2, mustard), 'step', -i / d.tracks.length), ...set(line, 'voice', size, area.x + 100, y + (slot - inkHeight(line, 'voice', size)) / 2, cream).nodes];
      }).map((x) => withAnim(x, 'fade'));
    },
  });
}

export const JAZZ_SIDE_B: JazzScenes = {
  orchestra: bigBand, 'hours-with': longSet, 'studio-time': longPlayer, factory: rhythmSection, discography: newcomers, prompts: theCalls, 'band-roles': thePlayers, spend: theTab, 'magnum-opus': theSuite, 'back-cover': setList,
};
