import type { Shareable } from './share.js';

export const CARD_IDS = [
  'hero', 'feat', 'models', 'agent-hours', 'streak', 'busiest-month', 'late-night', 'languages', 'areas',
] as const;
export type CardId = (typeof CARD_IDS)[number];

export type Card = { id: CardId; eyebrow: string; big: string; caption: string };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const plural = (n: number, w: string) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const shortDate = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]!.slice(0, 3)} ${Number(d.slice(8, 10))}`;

function clock(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${hhmm.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** The story, in order. Every card is omitted when its data is missing, empty or filtered out. */
export function buildCards(s: Shareable, opts: { displayName: string; drop: string[] }): Card[] {
  const cards: Card[] = [];
  const c = s.commits;

  if (c.total > 0) {
    const pct = Math.round(((c.withAgents + c.agentAuthored) / c.total) * 100);
    cards.push({
      id: 'hero',
      eyebrow: `MERGETAPE '${String(s.year).slice(-2)}`,
      big: fmt(c.total),
      caption: pct > 0 ? `commits · ${pct}% feat. your agents` : 'commits',
    });
  }

  if (s.agentsCredited.length > 0) {
    cards.push({ id: 'feat', eyebrow: "THIS YEAR'S CREDITS", big: opts.displayName, caption: `(feat. ${s.agentsCredited.join(', ')})` });
  }

  const [topModel, ...otherModels] = s.topModels;
  if (topModel) {
    cards.push({ id: 'models', eyebrow: 'YOUR TOP MODELS', big: topModel.model, caption: otherModels.map((m) => m.model).join(' · ') });
  }

  const a = s.agentSessions;
  if (a && a.count > 0) {
    const agents = Object.entries(a.byAgent)
      .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
      .map(([name, n]) => `${name} ${fmt(n)}`);
    cards.push({
      id: 'agent-hours',
      eyebrow: 'HOURS WITH YOUR AGENTS',
      big: fmt(a.hours),
      caption: [`hours across ${plural(a.count, 'session')}`, ...agents].join(' · '),
    });
  }

  if (s.longestStreak) {
    const st = s.longestStreak;
    cards.push({
      id: 'streak',
      eyebrow: 'LONGEST STREAK',
      big: plural(st.days, 'day'),
      caption: `${shortDate(st.start)} → ${shortDate(st.end)} · ${fmt(s.activeDays)} active days in all`,
    });
  }

  if (s.busiestMonth) {
    cards.push({
      id: 'busiest-month',
      eyebrow: 'BUSIEST MONTH',
      big: MONTHS[s.busiestMonth.month - 1]!,
      caption: plural(s.busiestMonth.commits, 'commit'),
    });
  }

  if (s.latestNight) {
    const n = s.latestNight;
    cards.push({
      id: 'late-night',
      eyebrow: 'LATEST NIGHT',
      big: clock(n.localTime),
      caption: [shortDate(n.date), n.repo].filter(Boolean).join(' · '),
    });
  }

  const [topLang, ...otherLangs] = s.topLanguages;
  if (topLang) {
    cards.push({ id: 'languages', eyebrow: 'YOUR TOP LANGUAGES', big: topLang.language, caption: otherLangs.map((l) => l.language).join(' · ') });
  }

  const [topArea, ...otherAreas] = s.topAreas ?? [];
  if (topArea) {
    cards.push({ id: 'areas', eyebrow: 'WHERE YOU LIVED', big: `${topArea.path}/`, caption: otherAreas.map((x) => `${x.path}/`).join(' · ') });
  }

  const drop = new Set(opts.drop);
  return cards.filter((card) => !drop.has(card.id));
}
