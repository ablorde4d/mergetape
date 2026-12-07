import type { Card, CardId } from '../../cards.js';
import type { Node } from '../nodes.js';
import { dataOf, n, poster, TRACK, type Area, type Scene, type SceneInput } from './frame.js';
import { barcode, box, drawing, MIN_TEXT, offsetText, paragraph, ringArc, text, vinyl, withAnim } from './parts.js';
import { columns, ROW, rows } from './sideA.js';
import { cutType, fitType, inkHeight, textWidth, wrapType } from './type.js';

/** Side B, the band, and the bonus cards that aren't in scenes.ts. Drawn like side A: the shared poster, real numbers only. */
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const HOURS_A_YEAR = 8766;
/** Whole hours, but a few minutes are never "0". */
const wholeHours = (h: number) => (h < 1 ? '<1' : n(Math.round(h)));

/** 17. The most agents at once: a desk with one lit channel each, and outlined ones up to the peak counting subagents. */
function mostAgents(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'orchestra');
  const { black, paper, red, yellow, casing, pad, rim } = input.kit.inks;
  const extra = d.all !== null && d.all > d.peak ? d.all - d.peak : 0;
  const each = Math.max(1, Math.ceil((d.peak + extra) / 80));
  // The two peaks can fall on different days, so the outlined channels are "up to the peak with subagents", not a count of them.
  const scale = each > 1 ? `1 CHANNEL = ${each}` : null;
  const key = [extra ? 'LIT = AGENTS · ALL = PEAK WITH SUBAGENTS' : scale ? null : 'ONE CHANNEL PER AGENT', scale].filter(Boolean).join(' · ');
  return poster(card, input, {
    ground: black, color: paper, title: 'Most Agents at Once', titleInks: { fill: yellow, block: red }, big: { value: n(d.peak), under: red, count: true },
    label: d.peak === 1 ? 'AGENT AT ONCE' : 'AGENTS AT ONCE', said: `${d.date}.${extra ? ` The peak with subagents was ${n(d.all!)}.` : ''}`, note: card.footer,
    art: (area) => {
      const edge = 32;
      const [lit, out] = [Math.ceil(d.peak / each), Math.ceil(extra / each)];
      const count = lit + out;
      const inner = { x: area.x + edge, y: area.y + edge + 50, width: area.width - edge * 2, height: area.height - edge * 2 - 50 };
      const lines = count > 40 ? 2 : 1;
      const per = Math.max(Math.ceil(count / lines), 8);
      const gap = per > 24 ? 6 : 10;
      const w = Math.min(60, (inner.width - gap * (per - 1)) / per);
      const h = (inner.height - 24 * (lines - 1)) / lines;
      const left = (inner.width - Math.min(count, per) * (w + gap) + gap) / 2;
      const strips = Array.from({ length: count }, (_, i) => {
        const x = left + (i % per) * (w + gap);
        const y = Math.floor(i / per) * (h + 24);
        const on = i < lit;
        const bars = Math.max(3, Math.floor((h * 0.56) / 22));
        // Every lit channel is the same: the desk counts agents, it doesn't rank them.
        const meter = Array.from({ length: bars }, (_, k) => `<rect x="${x}" y="${y + k * 22}" width="${w}" height="15" fill="${on ? (k < 1 ? red : k < 3 ? yellow : paper) : 'none'}" ${on ? '' : `stroke="${rim}" stroke-width="2"`}/>`).join('');
        const top = y + bars * 22 + 10;
        return `${meter}<rect x="${x + w / 2 - 2}" y="${top}" width="4" height="${y + h - top}" fill="${pad}"/><rect x="${x}" y="${top + (y + h - top) * 0.35}" width="${w}" height="14" rx="3" fill="${on ? paper : pad}"/>`;
      }).join('');
      return [
        box(area.x, area.y, area.width, area.height, { backgroundColor: casing, borderRadius: 20 }),
        ...text(cutType(key, 'mono', MIN_TEXT, area.width - edge * 2), 'mono', MIN_TEXT, area.x + edge, area.y + edge, { color: yellow }).nodes, withAnim(drawing(inner, strips), 'fade'),
      ];
    },
  });
}

/** 18. Hours with an agent open: the average day as 24 boxes, under an ON AIR sign. */
function hoursWith(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'hours-with');
  const { black, red, blue, yellow } = input.kit.inks;
  const story = input.format === 'story';
  const list = story ? d.agents.slice(0, 4) : [];
  return poster(card, input, {
    ground: red, color: black, title: 'Hours with Your Agents', titleInks: { fill: yellow, block: black }, big: { value: wholeHours(d.hours), under: blue, count: d.hours >= 1 },
    label: d.hours < 1.5 ? 'HOUR WITH AN AGENT OPEN' : 'HOURS WITH AN AGENT OPEN', said: `${cap(d.daily)}.`, note: card.footer,
    ...(list.length ? { list: { height: list.length * ROW, draw: (area: Area) => rows(list.map((a) => ({ name: a.name, about: 'sessions', share: n(a.sessions) })), area, black, black, black) } } : {}),
    art: (area) => {
      const gap = 8;
      const cell = (area.width - gap * 23) / 24;
      const strip = cell * 1.5;
      const signH = Math.min(230, area.height - strip - 100);
      const top = area.y + (area.height - signH - strip - 90) / 2;
      const y = top + signH + 44;
      const size = fitType('ON AIR', 'wide', 470, Math.round(signH * 0.5));
      const signW = textWidth('ON AIR', 'wide', size) + signH * 0.95;
      const filled = Array.from({ length: 24 }, (_, i) => {
        const share = Math.max(0, Math.min(1, d.perDay * Math.min(1, input.progress) - i));
        const x = i * (cell + gap);
        return `<rect x="${x + 1.5}" y="1.5" width="${cell - 3}" height="${strip - 3}" fill="none" stroke="${black}" stroke-width="3"/>${share > 0 ? `<rect x="${x}" y="0" width="${cell * share}" height="${strip}" fill="${black}"/>` : ''}`;
      }).join('');
      return [
        box(area.x, top, signW, signH, { backgroundColor: black, borderRadius: 20 }),
        drawing({ x: area.x + signH * 0.24, y: top + signH * 0.36, width: signH * 0.28, height: signH * 0.28 }, `<circle cx="${signH * 0.14}" cy="${signH * 0.14}" r="${signH * 0.13}" fill="${red}"/>`),
        ...text('ON AIR', 'wide', size, area.x + signH * 0.66, top + (signH - inkHeight('ON AIR', 'wide', size)) / 2, { color: red }).nodes,
        drawing({ x: area.x, y, width: area.width, height: strip }, filled),
        ...text('HOURS IN AN AVERAGE DAY · ONE BOX = 1 HOUR', 'mono', MIN_TEXT, area.x, y + strip + 20, { color: black }).nodes,
      ];
    },
  });
}

/** 19. All agent hours added up: a platinum record for every year of round-the-clock work, the last one part pressed. */
function agentHours(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'studio-time');
  const { black, paper, red, yellow, tile0, tile1, rim } = input.kit.inks;
  const years = d.hours / HOURS_A_YEAR;
  const many = years >= 1;
  const days = d.hours / 24;
  const sub = d.all === null || wholeHours(d.all) === wholeHours(d.hours) ? '' : ` ${wholeHours(d.all)} hours counting subagents.`;
  const each = Math.max(1, Math.ceil(years / 12));
  return poster(card, input, {
    ground: paper, color: black, title: 'Total Agent Hours', titleInks: { fill: red, block: black },
    big: many ? { value: years.toFixed(1), under: red } : { value: wholeHours(d.hours), under: red, count: d.hours >= 1 },
    label: many ? (years.toFixed(1) === '1.0' ? 'YEAR OF NONSTOP WORK' : 'YEARS OF NONSTOP WORK') : d.hours < 1.5 ? 'AGENT HOUR' : 'AGENT HOURS',
    said: many ? `${n(Math.round(d.hours))} agent hours.${sub}` : `${days < 1 ? 'Under a day' : `${days < 10 ? days.toFixed(1) : Math.round(days)} days`} of nonstop work.${sub}`,
    note: card.footer,
    art: (whole) => {
      const key = text(`ONE FULL RECORD = ${each === 1 ? 'A YEAR' : `${each} YEARS`} OF HOURS`, 'mono', MIN_TEXT, whole.x, whole.y + whole.height - 20, { color: black });
      const area = { ...whole, height: whole.height - 52 };
      const count = Math.max(1, Math.ceil(years / each - 1e-9));
      let cols = 1;
      const size = (c: number) => Math.min((area.width - 28 * (c - 1)) / c, (area.height - 28 * (Math.ceil(count / c) - 1)) / Math.ceil(count / c));
      for (let c = 2; c <= count; c++) if (size(c) > size(cols)) cols = c;
      const cell = Math.min(size(cols), 620);
      const lines = Math.ceil(count / cols);
      const x0 = area.x + (area.width - cols * cell - (cols - 1) * 28) / 2;
      const y0 = area.y + (area.height - lines * cell - (lines - 1) * 28) / 2;
      // A short last row sits in the middle.
      const shift = (i: number) => (Math.floor(i / cols) === lines - 1 ? ((cols * lines - count) * (cell + 28)) / 2 : 0);
      const records = Array.from({ length: count }, (_, i) => {
        const share = Math.max(0, Math.min(1, (years / each) * Math.min(1, input.progress) - i));
        const grooves = Array.from({ length: 9 }, (_, k) => `<circle cx="500" cy="500" r="${200 + k * 26}" fill="none" stroke="${tile1}" stroke-width="3"/>`).join('');
        const body = `<rect width="1000" height="1000" fill="${black}"/><rect x="26" y="26" width="948" height="948" fill="none" stroke="${yellow}" stroke-width="10"/><circle cx="500" cy="500" r="420" fill="${rim}" fill-opacity=".35"/>${ringArc(500, 300, 240, share, tile0)}<g opacity=".7">${grooves}</g><circle cx="500" cy="500" r="165" fill="${red}"/><circle cx="500" cy="500" r="14" fill="${paper}"/>`;
        return drawing({ x: x0 + shift(i) + (i % cols) * (cell + 28), y: y0 + Math.floor(i / cols) * (cell + 28), width: cell, height: cell }, `<g transform="scale(${cell / 1000})">${body}</g>`);
      });
      return [...records, ...key.nodes];
    },
  });
}

/** Splits 16 steps between shares so they always add up to 16 (largest remainders first). */
export function steps16(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 16);
  const out = exact.map(Math.floor);
  const order = exact.map((v, i) => [v - out[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < 16 - exact.reduce((a, v) => a + Math.floor(v), 0); k++) out[order[k]![1]]!++;
  return out;
}

/** 20. Who started the work: a 16-step pattern shared out by hours. */
function factory(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'factory');
  const { black, paper, red, yellow, casing, pad, rim } = input.kit.inks;
  const tracks = ([['YOU', d.hours.you, paper], ['YOUR AGENTS', d.hours.agent, red], ['AUTOMATIC', d.hours.auto, yellow], ['UNKNOWN', d.hours.unknown, rim]] as const).filter(([, h]) => h > 0);
  const steps = steps16(tracks.map(([, h]) => h));
  // Each step goes to the row furthest behind its share, so the rows interleave like a beat.
  const owner: number[] = [];
  const used = steps.map(() => 0);
  for (let k = 0; k < 16; k++) {
    const due = steps.map((s, i) => (used[i]! < s ? (s * (k + 1)) / 16 - used[i]! : -Infinity));
    const i = due.indexOf(Math.max(...due));
    owner.push(i);
    used[i]!++;
  }
  return poster(card, input, {
    ground: black, color: paper, title: 'The Factory', titleInks: { fill: yellow, block: red }, big: { value: (d.share ?? '0%').replace('under ', '<'), under: red }, label: 'OF YOUR AGENT HOURS',
    said: d.share ? 'Ran without you typing a word.' : d.alone ? 'You started every one of them.' : 'None on record as started without you.',
    note: `${n(d.typed)} ${d.typed === 1 ? 'prompt' : 'prompts'} you typed, ${n(d.sent)} sent by your agents and automations`,
    art: (area) => {
      const edge = 32;
      const inner = area.width - edge * 2;
      const slot = Math.min(170, (area.height - edge * 2 - 46) / tracks.length);
      const h = slot * tracks.length + edge * 2 + 46;
      const y = area.y + (area.height - h) / 2;
      const gap = 8;
      const cell = (inner - gap * 15) / 16;
      const tall = Math.min(cell * 1.5, slot - 52);
      return [
        box(area.x, y, area.width, h, { backgroundColor: casing, borderRadius: 20 }),
        ...text('WHO STARTED IT · EACH STEP IS 1/16 OF THE HOURS', 'mono', MIN_TEXT, area.x + edge, y + edge, { color: yellow }).nodes,
        ...tracks.flatMap(([name, hours, ink], i) => {
          const top = y + edge + 46 + i * slot;
          return [
            ...text(name, 'mono', MIN_TEXT, area.x + edge, top + 12, { color: paper }).nodes,
            ...text(`${wholeHours(hours)} H`, 'mono', MIN_TEXT, area.x + area.width - edge, top + 12, { color: paper, align: 'right' }).nodes,
            ...owner.map((o, k) => withAnim(box(area.x + edge + k * (cell + gap), top + 42, cell, tall, { borderRadius: 6, backgroundColor: o === i ? ink : pad }), 'fade')),
          ];
        }),
      ];
    },
  });
}

/** 21. Models new to your record: one record each, its label in its maker's colour. */
function features(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'discography');
  const { black, paper, red, blue, yellow, tile1, rim } = input.kit.inks;
  const story = input.format === 'story';
  const inks = [red, blue, paper, tile1, rim, yellow];
  const inkOf = (maker: string) => inks[Math.max(0, d.makers.findIndex((m) => m.name === maker)) % inks.length]!;
  const recent = d.models.slice(story ? -4 : 0, story ? undefined : 0).reverse();
  return poster(card, input, {
    ground: yellow, color: black, title: 'The Features', titleInks: { fill: red, block: black }, big: { value: n(d.models.length), under: red, count: true, max: 340 },
    label: d.models.length === 1 ? 'MODEL' : 'MODELS', said: `Made ${d.models.length === 1 ? 'its' : 'their'} debut on your record this year.`, note: card.footer,
    ...(recent.length ? { list: { height: recent.length * ROW, draw: (area: Area) => rows(recent.map((m) => ({ name: m.name, share: m.date.toUpperCase() })), area, black, black, black, false) } } : {}),
    art: (area) => {
      // The key wraps onto as many lines as it needs; the records take the rest.
      const key: Node[] = [];
      let [x, line] = [0, 0];
      const spots = d.makers.map((m) => {
        const label = `${m.name} ${m.count}`;
        const w = 36 + textWidth(label, 'mono', MIN_TEXT) + 30;
        if (x + w - 30 > area.width && x > 0) [x, line] = [0, line + 1];
        const at = { x, line, label, maker: m.name };
        x += w;
        return at;
      });
      const keyH = (line + 1) * 42;
      for (const s of spots) {
        const y = area.y + area.height - keyH + s.line * 42 + 14;
        key.push(drawing({ x: area.x + s.x, y: y - 4, width: 26, height: 26 }, `<circle cx="13" cy="13" r="13" fill="${black}"/><circle cx="13" cy="13" r="9" fill="${inkOf(s.maker)}"/>`), ...text(s.label, 'mono', MIN_TEXT, area.x + s.x + 36, y, { color: black }).nodes);
      }
      const room = { ...area, height: area.height - keyH - 14 };
      const ordered = d.makers.flatMap((m) => d.models.filter((x) => x.maker === m.name));
      let cols = 1;
      const size = (c: number) => Math.min(room.width / c, room.height / Math.ceil(ordered.length / c));
      for (let c = 2; c <= ordered.length; c++) if (size(c) > size(cols)) cols = c;
      const step = Math.min(size(cols), 300);
      const top = (room.height - Math.ceil(ordered.length / cols) * step) / 2;
      const left = (room.width - cols * step) / 2;
      const discs = ordered.map((m, i) => {
        const [cx, cy] = [left + (i % cols) * step + step / 2, top + Math.floor(i / cols) * step + step / 2].map((v) => v.toFixed(1));
        return `<circle cx="${cx}" cy="${cy}" r="${(step * 0.45).toFixed(1)}" fill="${black}"/><circle cx="${cx}" cy="${cy}" r="${(step * 0.21).toFixed(1)}" fill="${inkOf(m.maker)}"/><circle cx="${cx}" cy="${cy}" r="${(step * 0.03).toFixed(1)}" fill="${black}"/>`;
      }).join('');
      return [withAnim(drawing(room, discs), 'fade'), ...key];
    },
  });
}

/** 22. Prompts you sent, in a rhyme book. */
function prompts(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'prompts');
  const { black, paper, red, blue, yellow } = input.kit.inks;
  return poster(card, input, {
    ground: blue, color: paper, title: 'Prompts Sent', titleInks: { fill: yellow, block: red }, big: { value: n(d.total), under: red, count: true },
    label: d.total === 1 ? 'BAR WRITTEN' : 'BARS WRITTEN', said: d.perDay >= 1 ? `That's ${n(d.perDay)} ${d.perDay === 1 ? 'prompt' : 'prompts'} a day.` : 'Less than a prompt a day.', note: card.footer,
    art: (area) => {
      const [w, h] = [area.width - 60, area.height - 70];
      const step = h / 5.6;
      const rule = Array.from({ length: 5 }, (_, i) => `<rect x="0" y="${(i + 1) * step}" width="${w}" height="3" fill="${blue}" fill-opacity=".35"/>`).join('');
      const lines = ['ASK FOR IT ONCE,', 'ASK FOR IT RIGHT,', 'ASK IT AGAIN', 'TILL THE RECORD IS TIGHT.'];
      const size = Math.min(Math.round(step * 0.82), ...lines.map((l) => fitType(l, 'title', w - 210, 120)));
      return [
        box(area.x + 30, area.y + 35, w, h, { transform: 'rotate(-2.5deg)' }, [
          box(0, 0, w, h, { backgroundColor: paper }),
          drawing({ x: 0, y: 0, width: w, height: h }, `${rule}<rect x="110" y="0" width="4" height="${h}" fill="${red}"/>`),
          ...lines.flatMap((l, i) => text(l, 'title', size, 145, (i + 2) * step - inkHeight(l, 'title', size) - 6, { color: black }).nodes),
        ]),
      ];
    },
  });
}

/** 23. What you use each agent for. */
function crew(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'band-roles');
  const { black, paper, red, blue, yellow, pad } = input.kit.inks;
  const lead = d.players[0]!;
  const shown = d.players.slice(0, input.format === 'story' ? 4 : 2);
  const looks = [[yellow, red], [paper, blue], [paper, red], [yellow, blue]] as const;
  return poster(card, input, {
    ground: black, color: paper, title: 'The Crew', titleInks: { fill: yellow, block: red }, big: null,
    said: `${lead.agent}${lead.role === 'session player' ? ', session player' : ` on ${lead.role}`}. ${d.total === 1 ? (d.guests ? 'The only regular.' : 'A crew of one.') : `${n(d.total)} players in the crew.`}`, note: `${card.footer}${d.guests ? `; also: ${d.guests}` : ''}`,
    art: (whole) => {
      const key = text('% OF SESSIONS, BY THEIR FIRST PROMPT', 'mono', MIN_TEXT, whole.x, whole.y + whole.height - 20, { color: yellow });
      const area = { ...whole, height: whole.height - 48 };
      const slot = Math.min(420, area.height / shown.length);
      const top = area.y + (area.height - slot * shown.length) / 2;
      const players = shown.flatMap((p, i) => {
        const y = top + i * slot;
        const name = p.agent.toUpperCase();
        const size = Math.max(70, fitType(name, 'mega', area.width - 14, Math.min(290, Math.floor((slot - 150) / 0.95))));
        const big = offsetText(cutType(name, 'mega', size, area.width - 14), size, area.x - 6, y + 6, { color: looks[i]![0], under: looks[i]![1] });
        const chipY = big.bottom + 24;
        const chips = p.shares.map((s) => ({ ...s, label: `${s.role.toUpperCase()} ${s.pct === 0 && s.role === p.role ? '<1' : s.pct}%` }));
        let x = area.x;
        const cells = chips.flatMap((c) => {
          const w = textWidth(c.label, 'mono', MIN_TEXT) + 22;
          const on = c.role === p.role;
          const at = x;
          x += w + 8;
          return [box(at, chipY, w, 46, { backgroundColor: on ? paper : pad }), ...text(c.label, 'mono', MIN_TEXT, at + 11, chipY + 14, { color: on ? black : paper }).nodes];
        });
        return [...big.nodes, ...cells, ...text(cutType(p.about, 'mono', MIN_TEXT, area.width), 'mono', MIN_TEXT, area.x, chipY + 64, { color: paper }).nodes];
      });
      return [...players, ...key.nodes];
    },
  });
}

/** 24. The bill, as a receipt. */
function studioBill(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'spend');
  const { black, paper, red, blue, yellow } = input.kit.inks;
  return poster(card, input, {
    ground: blue, color: paper, title: 'Studio Bill', titleInks: { fill: yellow, block: red }, big: { value: d.total, under: red, count: true }, label: 'AT API LIST PRICES',
    said: d.saved ? `What your agents' time would have cost. Caching saved ${d.saved}.` : "What your agents' time would have cost.", note: card.footer,
    ...(d.savedShare ? { badge: [{ text: d.savedShare.replace('under ', '<'), role: 'mega' as const, max: 84 }, { text: 'SAVED BY', role: 'mono' as const, max: 24 }, { text: 'CACHING', role: 'mono' as const, max: 24 }] } : {}),
    art: (area) => {
      const w = 760;
      // The square has no room for the total too: it is the headline just below.
      const story = input.format === 'story';
      const lines = story || !d.rows.length ? [...d.rows, { label: 'STUDIO BILL', value: d.total }] : d.rows;
      const row = story ? 66 : 58;
      const h = Math.min(area.height, 190 + lines.length * row + 110);
      const x = area.x + (area.width - w) / 2;
      const y = area.y + (area.height - h) / 2;
      const teeth = Array.from({ length: 38 }, (_, i) => `L${w - i * 20 - 10} ${h}L${w - (i + 1) * 20} ${h - 14}`).join('');
      const head = text('MERGETAPE STUDIOS', 'wide', 34, x + w / 2, y + (story ? 44 : 28), { color: black, align: 'center' });
      const under = text(`SESSIONS OF ${card.place!.year}`, 'mono', MIN_TEXT, x + w / 2, head.bottom + 22, { color: black, align: 'center', tracking: TRACK });
      const code = h >= 190 + lines.length * row + 80;
      return [
        drawing({ x, y, width: w, height: h }, `<path d="M0 0H${w}V${h - 14}${teeth}Z" fill="${paper}"/>`), box(x, y, w, h - 16, { backgroundColor: paper }),
        ...head.nodes, ...under.nodes,
        ...lines.flatMap((l, i) => {
          const ly = under.bottom + 46 + i * row;
          const last = story && i === lines.length - 1;
          const size = last ? 34 : 28;
          return [
            box(x + 48, ly - 24, w - 96, last ? 4 : 2, { backgroundColor: black }),
            ...text(l.label.toUpperCase(), 'mono', size, x + 48, ly, { color: black }).nodes, ...text(l.value, 'mono', size, x + w - 48, ly, { color: black, align: 'right' }).nodes,
          ];
        }),
        ...(code ? [barcode(card.hash, x + 48, under.bottom + 46 + lines.length * row, w - 96, 58, black)] : []),
      ];
    },
  });
}

/** 25. The project that took the most out of you: its weeks, on the sleeve of a double album. */
function magnumOpus(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'magnum-opus');
  const { black, paper, red, yellow } = input.kit.inks;
  const said = [`${n(d.weeks)} ${d.weeks === 1 ? 'week' : 'weeks'}.`, d.sessions ? `${n(d.sessions)} agent ${d.sessions === 1 ? 'session' : 'sessions'}.` : null, d.open ? 'Still in progress.' : null].filter(Boolean).join(' ');
  return poster(card, input, {
    ground: black, color: paper, title: 'Magnum Opus', titleInks: { fill: yellow, block: red }, big: { value: n(d.commits), under: red, count: true },
    label: d.commits === 1 ? 'COMMIT ON ONE PROJECT' : 'COMMITS ON ONE PROJECT', said, note: d.note,
    art: (area) => {
      const peek = Math.min(150, area.height * 0.2);
      const disc = area.width / 2 - 30;
      const sleeve = { x: area.x, y: area.y + peek, width: area.width, height: area.height - peek };
      const edge = 36;
      const size = input.format === 'story' ? 46 : 36;
      // The weekly numbers are commits plus agent sessions.
      const what = d.sessions ? 'COMMITS + AGENT SESSIONS, WEEK BY WEEK' : 'COMMITS, WEEK BY WEEK';
      const title = d.title ? wrapType(d.title, 'wide', size, sleeve.width - edge * 2, input.format === 'story' ? 2 : 1) : [];
      const named = title.length ? paragraph(d.title!, 'wide', size, sleeve.x + edge, sleeve.y + edge, sleeve.width - edge * 2, title.length, { color: black }) : null;
      const head = text(what, 'mono', MIN_TEXT, sleeve.x + edge, named ? named.bottom + 22 : sleeve.y + edge, { color: black });
      const wide = Math.min(sleeve.width - edge * 2, Math.max(4, d.weekly.length) * 180);
      const plot = { x: sleeve.x + edge, y: head.bottom + 30, width: wide, height: sleeve.y + sleeve.height - edge - 44 - head.bottom - 30 };
      const peak = Math.max(...d.weekly);
      return [
        // The records sit behind the sleeve; only their top edge shows.
        ...[red, yellow].flatMap((label, i) => [box(area.x + 15 + i * (disc + 30), area.y, disc, peek, { overflow: 'hidden' }, vinyl(disc, 0, 0, input.kit, { label }))]),
        box(sleeve.x, sleeve.y, sleeve.width, sleeve.height, { backgroundColor: paper }), ...(named?.nodes ?? []), ...head.nodes,
        ...columns(d.weekly, plot, d.weekly.length > 30 ? 4 : 8, (i) => (d.weekly[i] === peak ? red : black), input.progress),
        ...text(d.first.toUpperCase(), 'mono', MIN_TEXT, plot.x, plot.y + plot.height + 20, { color: black }).nodes,
        ...text(d.open ? `${d.last.toUpperCase()}, SO FAR` : d.last.toUpperCase(), 'mono', MIN_TEXT, plot.x + plot.width, plot.y + plot.height + 20, { color: black, align: 'right' }).nodes,
      ];
    },
  });
}

/** 28. The back cover: the tracks. */
function tracklist(card: Card, input: SceneInput): Scene {
  const d = dataOf(card, 'back-cover');
  const { black, paper, red, yellow, pad } = input.kit.inks;
  return poster(card, input, {
    ground: black, color: paper, title: 'The Tracklist', titleInks: { fill: yellow, block: red }, big: null, said: `That's the record, ${card.place!.year}. Now make your own.`, note: 'all commits reserved',
    art: (area) => {
      const slot = Math.min(130, area.height / d.tracks.length);
      const top = area.y + (area.height - slot * d.tracks.length) / 2;
      const size = Math.min(58, Math.floor(slot * 0.62));
      return d.tracks.flatMap((t, i) => {
        const y = top + i * slot;
        const no = String(i + 1).padStart(2, '0');
        return [
          box(area.x, y, area.width, 2, { backgroundColor: pad }),
          ...text(no, 'mega', size, area.x, y + (slot - inkHeight(no, 'mega', size)) / 2, { color: i % 2 ? red : yellow }).nodes,
          ...text(cutType(t, 'voice', size, area.width - 100), 'voice', size, area.x + 92, y + (slot - inkHeight(t, 'voice', size)) / 2, { color: paper }).nodes,
        ];
      });
    },
  });
}

export const SIDE_B: Partial<Record<CardId, (card: Card, input: SceneInput) => Scene>> = {
  orchestra: mostAgents, 'hours-with': hoursWith, 'studio-time': agentHours, factory, discography: features, prompts, 'band-roles': crew, spend: studioBill,
  'magnum-opus': magnumOpus, 'back-cover': tracklist,
};
