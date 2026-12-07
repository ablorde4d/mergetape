import type { Card, CardData, Side } from '../../../cards.js';
import { COMMAND, n, type DataOf } from '../frame.js';
import type { RnbKit } from '../kit.js';
import { box, MIN_TEXT, offsetText, withAnim } from '../parts.js';
import { cutType, fitType, inkHeight } from '../type.js';
import { bud, comeOn, dusk, leaves, moon, petal, r1, rad, ROSE, satin, stars } from './brush.js';
import { backdrop, MONTH_NAMES, neon, PAD, set, WIDTH, type RnbInput, type Scene } from './frame.js';

/** The cover: a moon a month, as full as the month was busy. */
export function rnbCover(cards: Card[], meta: { displayName: string; year: number }, { kit, progress }: Omit<RnbInput, 'format'>): Scene {
  const { night, cream, amber, gold, violet, lilac } = kit.inks;
  const find = <K extends CardData['id']>(id: K) => cards.map((c) => c.data).find((d): d is DataOf<K> => d?.id === id);
  const hero = find('hero');
  const agents = find('credits')?.agents ?? [];
  const months = hero?.monthly.length === 12 && hero.monthly.some((v) => v > 0) ? hero.monthly : null;
  const peak = months ? Math.max(...months) : 0;
  const top = set(`THE SLOW JAM EDITION · ${meta.year}`, 'mono', 30, 540, 92, gold, 'center');
  const logo = neon('Mergetape', fitType('Mergetape', 'script', WIDTH - 30, 310), 540, top.bottom + 54, amber, 'center');
  const sky = { y: logo.bottom + 50, row: 264 };
  const at = Array.from({ length: 12 }, (_, i) => ({ x: Math.round(PAD + (WIDTH / 4) * ((i % 4) + 0.5)), y: Math.round(sky.y + sky.row * Math.floor(i / 4) + 90) }));
  const floor = sky.y + sky.row * 3 + 4;
  const moons = months
    ? comeOn({ x: 0, y: 0, width: 1080, height: 1920 }, months.map((v, i) => `${v === peak ? `<circle cx="${at[i]!.x}" cy="${at[i]!.y}" r="150" fill="url(#g)"/>` : ''}${moon(at[i]!.x, at[i]!.y, 80, v / peak, v === peak ? '#fff4ea' : '#f1e3d5', '#2a1250', lilac)}`), { defs: rad('g', '#faf2e9', 0.42) })
    : [];
  const nameSize = Math.min(fitType(meta.displayName, 'didone', WIDTH - 10, 190), Math.floor((150 / inkHeight(meta.displayName, 'didone', 1000)) * 1000));
  const artist = offsetText(nameSize < 52 ? cutType(meta.displayName, 'didone', 52, WIDTH - 10) : meta.displayName, Math.max(52, nameSize), 540, floor + 54, { color: cream, under: violet, progress, role: 'didone', align: 'center' });
  const feat = agents.length > 3 ? `${agents.slice(0, 3).join(', ')} & more` : agents.length > 1 ? `${agents.slice(0, -1).join(', ')} & ${agents.at(-1)}` : agents[0];
  const guest = feat ? `feat. ${feat}` : hero && hero.agentShare === null ? 'No features. All you.' : 'feat. your agents';
  const guestSize = Math.max(38, fitType(guest, 'didoneText', WIDTH, 54));
  const guests = set(cutType(guest, 'didoneText', guestSize, WIDTH), 'didoneText', guestSize, 540, artist.bottom + 38, amber, 'center');
  const line = hero ? set(`${n(hero.commits)} ${hero.commits === 1 ? 'commit' : 'commits'}`, 'didoneText', 54, 540, guests.bottom + 34, gold, 'center') : null;
  return {
    ground: night,
    nodes: [
      backdrop('story', `${satin(1920, '#12061f', '#2d1052', '#1f0a3a', '#b48be0', 0.17)}${stars(90, 1080, 1330)}${months ? '' : `<defs>${rad('g', '#faf2e9', 0.5)}</defs><circle cx="540" cy="${r1(sky.y + 380)}" r="520" fill="url(#g)"/><circle cx="540" cy="${r1(sky.y + 380)}" r="300" fill="#fff4ea"/>`}`),
      ...moons, box(PAD, floor, WIDTH, 3, { backgroundColor: gold }), ...top.nodes, ...logo.nodes,
      ...(months ?? []).flatMap((v, i) => set(MONTH_NAMES[i]!, 'mono', MIN_TEXT, at[i]!.x, at[i]!.y + 100, v === peak ? gold : cream, 'center').nodes),
      ...artist.nodes, ...guests.nodes, ...(line?.nodes ?? []),
      ...(months ? set('the fuller the moon, the busier the month', 'mono', MIN_TEXT, 540, 1752, cream, 'center').nodes : []), ...set(COMMAND, 'mono', 28, 540, 1814, cream, 'center').nodes,
    ],
  };
}

/** The slide before each side: the moon over water, a single rose, and petals on satin. */
export function rnbDivider(side: Side, cards: Card[], kit: RnbKit): Scene {
  const { night, deep, plum, cream, amber, gold } = kit.inks;
  const of = { A: { title: 'Side A', who: 'all about you', ground: night }, B: { title: 'Side B', who: 'you and your agents', ground: deep }, bonus: { title: 'Bonus', who: 'one more for the road', ground: plum } }[side];
  const nos = cards.filter((c) => c.side === side).flatMap((c) => (c.place ? [c.place.no] : []));
  const two = (v: number) => String(v).padStart(2, '0');
  const tracks = nos.length > 1 ? `TRACKS ${two(Math.min(...nos))}–${two(Math.max(...nos))}` : nos.length ? `TRACK ${two(nos[0]!)}` : '';
  const all = { x: 0, y: 0, width: 1080, height: 1920 };
  const ripples = Array.from({ length: 16 }, (_, i) => `<rect x="${r1(540 - 190 + i * 8 + ((i * 37) % 50))}" y="${1140 + i * 22}" width="${r1(330 - i * 15)}" height="6" rx="3" fill="#faf2e9" fill-opacity="${r1(0.75 - i * 0.04)}"/>`);
  const paint = {
    A: `${dusk(1920, '#0a0418', '#2a1150', '#6a3a9a')}${stars(90, 1080, 900)}<defs>${rad('m', '#faf2e9', 0.5)}</defs><circle cx="540" cy="760" r="620" fill="url(#m)"/><circle cx="540" cy="760" r="270" fill="#fff1ea"/><rect y="1110" width="1080" height="810" fill="#0e0619"/>`,
    B: `${satin(1920, '#1b0507', '#742022', '#461012', '#f4ddc6')}<path d="M540 900C520 1060 566 1180 540 1370" fill="none" stroke="#3c6847" stroke-width="14"/><g transform="translate(540 1080) scale(2.4) translate(-540 -1080)">${leaves(540, 1080)}</g>`,
    bonus: satin(1920, '#150726', '#4a2280', '#2b1150', '#e3c8ff', 0.22),
  }[side];
  const marks = {
    A: ripples,
    B: [bud(540, 760, 5.2, ROSE.red)],
    bonus: Array.from({ length: 26 }, (_, i) => petal(90 + ((i * 383) % 900), 560 + ((i * 241) % 800), 1.3 + (i % 4) * 0.35, i * 67, ['#d93a42', '#b5303c', '#f0824e', '#8f1c28'][i % 4]!, ['#8f1c28', '#6b1420', '#b5482c', '#5c0f18'][i % 4]!)),
  }[side];
  const title = neon(of.title, fitType(of.title, 'script', 860, 330), 540, 190, amber, 'center');
  const who = set(of.who, 'didone', fitType(of.who, 'didone', WIDTH - 20, 110), 540, 1520, cream, 'center');
  return {
    ground: of.ground,
    nodes: [
      backdrop('story', paint), ...comeOn(all, marks, side === 'bonus' ? { loop: 'drift' } : {}), ...title.nodes, ...who.nodes.map((x) => withAnim(x, 'rise')),
      ...(tracks ? set(tracks, 'mono', 34, 540, who.bottom + 44, gold, 'center').nodes : []), ...set(COMMAND, 'mono', 28, 540, 1814, cream, 'center').nodes,
    ],
  };
}
