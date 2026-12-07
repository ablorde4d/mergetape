import type { Card } from '../../../cards.js';
import type { Node } from '../../nodes.js';
import { dataOf, n } from '../frame.js';
import { drawing, MIN_TEXT } from '../parts.js';
import { cap, hourName } from '../words.js';
import { comeOn, lin, moon, r1, rad, stars } from './brush.js';
import { set, still, type Area, type RnbInput, type Scene } from './frame.js';

/**
 * The city: a building for every hour, as tall as its commits, across the whole width of the card. Windows are lit
 * only in the hours the card is about; every other building is dark.
 */
function city(hourly: number[], area: Area, lit: (hour: number) => boolean, o: { wall: string; loud: string; dark: string; light: string }): Node[] {
  const peak = Math.max(0, ...hourly);
  if (!peak) return [];
  const w = 1080 / 24;
  const at = { x: 0, y: area.y, width: 1080, height: area.height };
  const tall = hourly.map((v) => (v > 0 ? Math.max(2, (area.height * v) / peak) : 0));
  const walls = tall.map((h, i) => (h ? `<rect x="${r1(i * w + 2)}" y="${r1(area.height - h)}" width="${r1(w - 4)}" height="${r1(h)}" fill="${lit(i) ? o.loud : o.wall}"/>` : '')).join('');
  const windows = (on: boolean) => tall.flatMap((h, i) => {
    if (lit(i) !== on) return [];
    const out: string[] = [];
    for (let y = area.height - h + 16; y < area.height - 10; y += 24) out.push(`<path fill="${on ? o.light : o.dark}" d="${[8, 19, 30].map((x) => `M${i * w + x} ${r1(y)}h7v10h-7z`).join('')}"/>`);
    return out;
  });
  return [drawing(at, walls + windows(false).join('')), ...comeOn(at, windows(true), { mix: true })];
}

const hourMarks = (y: number, color: string): Node[] => ([[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']] as const).flatMap(([h, t]) => set(t, 'mono', MIN_TEXT, h * 45 + (h ? 4 : 20), y, color).nodes);
const STREET = 62;

/** 4. The hour you commit most. */
export function quietStorm(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'golden-hour');
  const { night, cream, amber, gold, violet, rose } = input.kit.inks;
  const story = input.format === 'story';
  const any = d.hourly.some((v) => v > 0);
  return still(card, input, {
    ground: night, color: cream, titleColor: amber, accent: gold, title: 'Quiet Storm', at: 'left',
    big: { value: card.big.toLowerCase(), under: violet, width: story ? 640 : 560, max: 300 }, label: 'when you peak',
    said: `${cap(n(d.commits))} ${d.commits === 1 ? 'commit' : 'commits'} landed between ${hourName(d.hour)} and ${hourName(d.hour + 1)}.`,
    key: any ? 'a building an hour, as tall as its commits' : null, note: 'by your own clock; commits an agent authored are left out',
    paint: (area, { height, titleBottom }) => {
      const y = titleBottom + (story ? 190 : 110);
      const street = area.y + area.height - STREET;
      const r = story ? 96 : 62;
      return `<defs>${lin('sky', [[0, '#0e0619'], [0.5, '#24103f'], [0.85, '#4a2683'], [1, '#6d3f9e']])}${rad('halo', '#faf2e9', 0.45)}</defs><rect width="1080" height="${r1(street)}" fill="url(#sky)"/><circle cx="880" cy="${r1(y)}" r="${r * 2.3}" fill="url(#halo)"/><circle cx="880" cy="${r1(y)}" r="${r}" fill="#faf2e9"/><rect y="${r1(street)}" width="1080" height="${r1(height - street)}" fill="${night}"/>`;
    },
    art: (area) => [
      ...city(d.hourly, { ...area, height: area.height - STREET }, (h) => h === d.hour, { wall: '#12061f', loud: rose, dark: '#2c1749', light: '#fff0c8' }),
      ...(any ? hourMarks(area.y + area.height - STREET + 24, cream) : []),
    ],
  });
}

/** 5. Commits between midnight and 5 AM: the same city asleep, seen over the water. */
export function afterHours(card: Card, input: RnbInput): Scene {
  const d = dataOf(card, 'night-owl');
  const { night, cream, amber, gold, violet } = input.kit.inks;
  const story = input.format === 'story';
  const any = d.hourly.some((v) => v > 0);
  return still(card, input, {
    ground: '#070b22', color: cream, titleColor: amber, accent: gold, title: 'After Hours', at: 'below',
    big: { value: n(d.commits), under: violet, count: true, max: 300 }, label: d.commits === 1 ? 'commit after midnight' : 'commits after midnight',
    said: `${cap(d.share)} of your year happened while the city slept.`, key: any ? 'a building an hour, lit from midnight to 5 AM' : null, note: 'midnight to 5 AM by your own clock, agents excluded',
    paint: (area, { height }) => {
      const shore = area.y + area.height - STREET;
      const r = story ? 80 : 44;
      return `<defs>${lin('sky', [[0, '#05081c'], [0.55, '#0d1640'], [1, '#2b2a74']])}${lin('sea', [[0, '#101a48'], [1, '#070b22']])}</defs><rect width="1080" height="${r1(shore)}" fill="url(#sky)"/>${stars(60, 1080, shore)}${moon(900, r1(area.y + r + 8), r, 0.2, '#faf2e9', '#0d1640', '#4a5aa8')}<rect y="${r1(shore)}" width="1080" height="${r1(height - shore)}" fill="url(#sea)"/><rect y="${r1(shore)}" width="1080" height="${STREET}" fill="${night}"/>`;
    },
    art: (area) => {
      const sky = story ? 190 : 60;
      return [
        ...city(d.hourly, { ...area, y: area.y + sky, height: area.height - STREET - sky }, (h) => h < 5, { wall: '#050716', loud: '#1b1440', dark: '#161c44', light: '#ffdf9e' }),
        ...(any ? hourMarks(area.y + area.height - STREET + 20, cream) : []),
      ];
    },
  });
}
