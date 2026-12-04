/**
 * Headline count-up: "23,524" runs 0 → 23,524 keeping its commas, "$", "%", decimals, unit words and
 * "354 : 556" sides. Shared by the page (its script embeds these two functions' source, so they must
 * stay self-contained: no imports, no outside names) and the MP4 frames. Anything that isn't a
 * quantity (a date, a clock time, a name) is left alone.
 */
export type CountPart = string | { n: number; dec: number; comma: boolean };

/** The text split into literal pieces and numbers, or null when it isn't a quantity to count up. */
export function countParts(text: string): CountPart[] | null {
  const num = '\\$?\\d[\\d,]*(?:\\.\\d+)?%?(?: [a-z]+)*';
  if (!new RegExp(`^${num}(?: : ${num})?$`, 'i').test(text) || /\b[ap]m$/i.test(text)) return null;
  const out: CountPart[] = [];
  let at = 0;
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const raw = m[0];
    if (m.index! > at) out.push(text.slice(at, m.index));
    out.push({ n: Number(raw.replace(/,/g, '')), dec: raw.includes('.') ? raw.length - raw.indexOf('.') - 1 : 0, comma: raw.includes(',') });
    at = m.index! + raw.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** The text with every number at `t` (0–1) of its value, rounded down so it never passes the final; `t` ≥ 1 is the text itself. */
export function countAt(text: string, t: number): string {
  const parts = countParts(text);
  if (!parts || t >= 1) return text;
  const p = Math.max(0, t);
  return parts
    .map((x) => {
      if (typeof x === 'string') return x;
      const f = 10 ** x.dec;
      const s = (Math.floor(x.n * p * f) / f).toFixed(x.dec);
      if (!x.comma) return s;
      const [whole, frac] = s.split('.');
      return whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? `.${frac}` : '');
    })
    .join('');
}

/** Cards whose headline is a name or title someone chose: never counted, even if it starts with a digit. */
const NAMED = new Set(['credits', 'magnum-opus', 'musician', 'band-roles', 'genre', 'areas', 'back-cover']);

/** Whether a card's headline counts up. */
export const countsUp = (card: { id: string; big: string }) => !NAMED.has(card.id) && countParts(card.big) !== null;
