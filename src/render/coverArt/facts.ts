import type { Card } from '../../cards.js';
import { n, type DataOf } from './frame.js';
import { cap, hourName, HOURS_A_YEAR, KIND, MONTH, roundShare, WEEKDAY, wholeHours, withSubagents } from './words.js';
import { eachOf } from './marks.js';

/**
 * What each card's numbers say, worked out once for the kits that share it: the headline, its label, the sentence under
 * it and how many each mark stands for. A kit brings its own titles and artwork, and may put a sentence in its own words.
 */
const many = (count: number, one: string, more = `${one}s`) => (count === 1 ? one : more);

export const credits = (card: Card, d: DataOf<'credits'>) => {
  const top = d.shares[0];
  return {
    said: top && d.agents.includes(top.name) ? `${top.name} is on ${top.label.replace('<', 'under ')} of the record.` : `Feat. ${d.agents.join(', ')}.`,
    note: d.shares.some((r) => r.name === 'No agent on record') ? 'no agent on record = no co-author line, agent branch or agent session at commit time' : card.footer,
  };
};

export const bigDay = (d: DataOf<'biggest-day'>) => {
  const date = new Date(`${d.date}T00:00:00Z`);
  const week = d.week.length ? d.week : [{ day: '', commits: d.commits, peak: true }];
  return { week, peak: Math.max(1, ...week.map((x) => x.commits)), label: `${many(d.commits, 'commit')} in one day`, when: `${WEEKDAY[date.getUTCDay()]}, ${MONTH[date.getUTCMonth()]} ${date.getUTCDate()}.` };
};

export const peakHour = (d: DataOf<'golden-hour'>) => ({
  said: `${n(d.commits)} ${many(d.commits, 'commit')} landed between ${hourName(d.hour)} and ${hourName(d.hour + 1)}.`, note: 'by your own clock; commits an agent authored are left out',
});

export const lateNight = (d: DataOf<'night-owl'>) => ({ label: `${many(d.commits, 'commit')} after midnight`, said: `${cap(d.share)} of your year happened while the city slept.`, note: 'midnight to 5 AM by your own clock, agents excluded' });

export const streak = (d: DataOf<'streak'>) => ({
  label: `${many(d.days, 'day')} in a row`, said: `${d.days === 1 ? d.start : `${d.start} to ${d.end}`}. ${n(d.activeDays)} active ${many(d.activeDays, 'day')} in all.`, note: 'days in a row with a commit',
});

export const kinds = (d: DataOf<'genre'>) => ({
  said: `${cap(roundShare(d.pct))} of your changes were ${KIND[d.top] ?? d.top}.${d.language ? ` Top language: ${d.language}.` : ''}`, note: 'by the word each commit starts with; a squash merge counts once',
  labels: d.rows.map((r) => `${r.prefix} ${roundShare(r.pct).replace('under ', '<')}`),
});

export const lines = (d: DataOf<'lines'>) => {
  const ratio = d.deleted ? d.written / d.deleted : 0;
  const said = d.deleted === 0 ? (d.written ? 'And not one of them cut.' : 'Nothing written, nothing cut.') : d.written > d.deleted ? `${ratio < 100 ? ratio.toFixed(1) : n(Math.round(ratio))} written for every one you cut.` : d.written === d.deleted ? 'One cut for every one you wrote.' : 'You cut more than you wrote.';
  return { label: `${many(d.written, 'line')} written`, said };
};

export const closed = (d: DataOf<'b-sides'>) => ({ label: `pull ${many(d.count, 'request')} never merged`, note: 'pull requests you opened this year that were closed without merging' });

export const tickets = (d: DataOf<'tickets'>) => ({
  label: `${many(d.completed, 'ticket')} shipped`,
  said: d.completed === 1 ? (d.agentShare ? 'Shipped with your agents.' : 'No agent on record.') : d.agentShare ? `${cap(d.agentShare)} of them with your agents.` : 'None with an agent on record.',
});

export const reviews = (d: DataOf<'reviews'>, most: number) => ({ each: eachOf(d.given, most), label: `pull ${many(d.given, 'request')} reviewed`, by: d.topReviewer ? `${d.topReviewer.agent} reviewed ${n(d.topReviewer.prs)} of yours.` : null });

/** The two peaks can fall on different days, so the second lot of marks is "up to the peak with subagents", not a count of them. */
export const agentPeak = (d: DataOf<'orchestra'>, most: number) => {
  const extra = d.all !== null && d.all > d.peak ? d.all - d.peak : 0;
  return { extra, each: eachOf(d.peak + extra, most), label: `${many(d.peak, 'agent')} at once`, said: `${d.date}.${extra ? ` The peak with subagents was ${n(d.all!)}.` : ''}` };
};

export const openHours = (d: DataOf<'hours-with'>) => ({
  value: wholeHours(d.hours), count: d.hours >= 1, label: `${d.hours < 1.5 ? 'hour' : 'hours'} with an agent open`, said: `${cap(d.daily)}.`, rows: d.agents.map((a) => ({ name: a.name, about: many(a.sessions, 'session'), share: n(a.sessions) })),
});

export const agentHours = (d: DataOf<'studio-time'>, most: number) => {
  const years = d.hours / HOURS_A_YEAR;
  const days = d.hours / 24;
  const sub = withSubagents(d);
  const each = eachOf(years, most);
  return {
    years, each, unit: each === 1 ? 'a year' : `${each} years`,
    ...(years >= 1
      ? { value: years.toFixed(1), count: false, label: `${years.toFixed(1) === '1.0' ? 'year' : 'years'} of nonstop work`, said: `${n(Math.round(d.hours))} agent hours.${sub}` }
      : { value: wholeHours(d.hours), count: d.hours >= 1, label: d.hours < 1.5 ? 'agent hour' : 'agent hours', said: `${days < 1 ? 'Under a day' : `${days < 10 ? days.toFixed(1) : Math.round(days)} days`} of nonstop work.${sub}` }),
  };
};

export const factory = (d: DataOf<'factory'>) => {
  const parts = ([['you', d.hours.you], ['your agents', d.hours.agent], ['automatic', d.hours.auto], ['unknown', d.hours.unknown]] as const).filter(([, h]) => h > 0);
  const total = parts.reduce((sum, [, h]) => sum + h, 0);
  return {
    value: (d.share ?? '0%').replace('under ', '<'), label: 'of your agent hours', said: d.share ? 'Ran without you typing a word.' : d.alone ? 'You started every one of them.' : 'None on record as started without you.',
    note: `${n(d.typed)} ${many(d.typed, 'prompt')} you typed, ${n(d.sent)} sent by your agents and automations`, parts: parts.map(([name, hours]) => ({ name, share: hours / total, label: `${name} ${wholeHours(hours)} h` })),
  };
};

export const models = (d: DataOf<'discography'>) => ({ label: `new ${many(d.models.length, 'model')}`, said: `Made ${d.models.length === 1 ? 'its' : 'their'} debut on your record this year.`, ordered: d.makers.flatMap((m) => d.models.filter((x) => x.maker === m.name)) });

export const prompts = (d: DataOf<'prompts'>) => ({ label: `${many(d.total, 'prompt')} sent`, said: d.perDay >= 1 ? `That's ${n(d.perDay)} ${many(d.perDay, 'prompt')} a day.` : 'Less than a prompt a day.' });

export const players = (card: Card, d: DataOf<'band-roles'>, group: string) => {
  const lead = d.players[0]!;
  return {
    said: `${lead.agent}${lead.role === 'session player' ? ', session player' : ` on ${lead.role}`}. ${d.total === 1 ? (d.guests ? 'The only regular.' : `A ${group} of one.`) : `${n(d.total)} players in the ${group}.`}`, note: `${card.footer}${d.guests ? `; also: ${d.guests}` : ''}`,
  };
};
/** A player's share of sessions by role, as words: the role they're known for is never "0%". */
export const rolePct = (s: { role: string; pct: number }, main: string) => `${s.pct === 0 && s.role === main ? '<1' : s.pct}%`;

export const bill = (d: DataOf<'spend'>) => ({
  label: 'at API list prices', said: d.saved ? `What your agents' time would have cost. Caching saved ${d.saved}${d.savedShare ? ` (${d.savedShare.replace('under ', '<')})` : ''}.` : "What your agents' time would have cost.",
});

/** The weekly numbers are commits plus agent sessions. */
export const opus = (d: DataOf<'magnum-opus'>) => ({
  label: `${many(d.commits, 'commit')} on one project`, key: d.sessions ? 'commits + agent sessions, week by week' : 'commits, week by week', peak: Math.max(1, ...d.weekly), last: d.open ? `${d.last}, so far` : d.last,
  said: [`${n(d.weeks)} ${many(d.weeks, 'week')}.`, d.sessions ? `${n(d.sessions)} agent ${many(d.sessions, 'session')}.` : null, d.open ? 'Still in progress.' : null].filter(Boolean).join(' '),
});

/** Who is on the cover: the agents credited, "no features" only when no commit had one. */
export const guests = (agents: string[], hero: DataOf<'hero'> | undefined) =>
  agents.length > 3 ? `feat. ${agents.slice(0, 3).join(', ')} & more` : agents.length > 1 ? `feat. ${agents.slice(0, -1).join(', ')} & ${agents.at(-1)}` : agents.length ? `feat. ${agents[0]}` : hero && hero.agentShare === null ? 'No features. All you.' : 'feat. your agents';
/** "TRACKS 01–16", for the slide before a side. */
export const tracksOn = (cards: Card[], side: Card['side']) => {
  const nos = cards.filter((c) => c.side === side).flatMap((c) => (c.place ? [c.place.no] : []));
  const two = (v: number) => String(v).padStart(2, '0');
  return nos.length > 1 ? `TRACKS ${two(Math.min(...nos))}–${two(Math.max(...nos))}` : nos.length ? `TRACK ${two(nos[0]!)}` : '';
};
