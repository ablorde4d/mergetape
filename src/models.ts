import { localDate } from './localTime.js';

/** Who made a model, for the discography's colours and per-maker counts. */
export const MAKERS = ['Claude', 'OpenAI', 'Google', 'open models', 'other'] as const;
export type Maker = (typeof MAKERS)[number];

/** Release dates ("-0731", "-2024-08-06") and aliases that name no new model. */
const DATE_SUFFIX = /(-\d{4}-\d{2}-\d{2}|-\d{4}|-latest)$/;
/** Reasoning effort spelt into an id ("gemini-4-neon-high"); "(High)" is dropped with the parentheses. */
const EFFORT = new Set(['minimal', 'low', 'medium', 'high', 'xhigh']);
const CLAUDE_TIERS = new Set(['opus', 'sonnet', 'haiku', 'fable', 'mythos']);
const VERSION = /^\d+(\.\d+)*$/;
/** At most this many words after the version: more reads as free text, not a model name. */
const MAX_WORDS = 3;

type Family = { re: RegExp; name: string; maker: Maker; hyphen?: boolean };
/** Open-weight and Gemini families: the family name, then a version token somewhere after it. */
const FAMILIES: Family[] = [
  { re: /^gemini$/, name: 'Gemini', maker: 'Google' },
  { re: /^gemma$/, name: 'Gemma', maker: 'open models' },
  { re: /^glm$/, name: 'GLM', maker: 'open models', hyphen: true },
  { re: /^deepseek$/, name: 'DeepSeek', maker: 'open models' },
  { re: /^qwen$/, name: 'Qwen', maker: 'open models' },
  { re: /^llama$/, name: 'Llama', maker: 'open models' },
  { re: /^(mistral|mixtral|codestral|devstral|magistral|ministral)$/, name: '', maker: 'open models' },
  { re: /^kimi$/, name: 'Kimi', maker: 'open models' },
];

const cap = (w: string) => w[0]!.toUpperCase() + w.slice(1);

/** "v4" → "V4", "70b" → "70B", "4.1" stays, "flash" → "Flash". */
function word(t: string): string {
  if (VERSION.test(t)) return t;
  if (/^[a-z]\d+(\.\d+)*$/.test(t) || /^\d+(\.\d+)?[bmk]$/.test(t)) return t.toUpperCase();
  return cap(t);
}

/** Runs of whole numbers become one dotted version: ["opus", "4", "6"] → ["opus", "4.6"]. */
function joinNumbers(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    const prev = out[out.length - 1];
    if (/^\d+$/.test(t) && prev !== undefined && /^\d+$/.test(prev.split('.').pop()!) && VERSION.test(prev) && out.length > 1) {
      out[out.length - 1] = `${prev}.${t}`;
    } else out.push(t);
  }
  return out;
}

/** Splits a family glued to its version: "qwen3" → ["qwen", "3"], "llama3.3" → ["llama", "3.3"]. */
function unglue(tokens: string[]): string[] {
  const m = /^([a-z]+?)(\d+(\.\d+)*)$/.exec(tokens[0] ?? '');
  if (m && FAMILIES.some((f) => f.re.test(m[1]!))) return [m[1]!, m[2]!, ...tokens.slice(1)];
  return tokens;
}

type Parsed = { label: string; maker: Maker };

function parseKnown(tokens: string[]): Parsed | null {
  const [head, ...rest] = tokens;
  if (!head || rest.length > MAX_WORDS + 2) return null;
  if (head === 'claude') {
    const tiers = rest.filter((t) => CLAUDE_TIERS.has(t));
    const versions = rest.filter((t) => VERSION.test(t));
    if (tiers.length !== 1 || versions.length !== 1 || rest.length !== 2) return null;
    return { label: `Claude ${cap(tiers[0]!)} ${versions[0]}`, maker: 'Claude' };
  }
  if (head === 'gpt') {
    const [v, ...words] = rest;
    if (!v || !/^\d+(\.\d+)*[a-z]?$/.test(v) || words.length > MAX_WORDS) return null;
    return { label: [`GPT-${v}`, ...words.map(word)].join(' '), maker: 'OpenAI' };
  }
  if (/^o[134]$/.test(head)) {
    if (rest.length > MAX_WORDS) return null;
    return { label: [head, ...rest.map(word)].join(' '), maker: 'OpenAI' };
  }
  if (head === 'codex') {
    const v = rest.findIndex((t) => /\d/.test(t));
    if (v < 0 || rest.length > MAX_WORDS + 1) return null;
    return { label: ['Codex', ...rest.map(word)].join(' '), maker: 'OpenAI' };
  }
  const family = FAMILIES.find((f) => f.re.test(head));
  if (!family || !rest.some((t) => /\d/.test(t)) || rest.length > MAX_WORDS + 1) return null;
  const name = family.name || cap(head);
  const [first, ...more] = rest.map(word);
  const label = family.hyphen && VERSION.test(rest[0]!) ? [`${name}-${first}`, ...more].join(' ') : [name, first, ...more].join(' ');
  return { label, maker: family.maker };
}

/** Lowercase tokens with provider prefixes, dates, aliases and effort suffixes dropped; null for unusable text. */
function tokensOf(raw: string): string[] | null {
  let id = raw
    .trim()
    .replace(/\s*\([^)]*\)\s*$/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/^.*\//, '')
    .replace(/^([a-z]{2}\.)?anthropic\./, '')
    .replace(/\[[^\]]*\]$/, '')
    .replace(/@.*$/, '')
    .replace(/-v\d+:\d+$/, '')
    .replace(/-\d{8}$/, '');
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(id)) return null;
  while (DATE_SUFFIX.test(id)) id = id.replace(DATE_SUFFIX, '');
  const tokens = id.split(/[-_]+/).filter(Boolean);
  while (tokens.length > 1 && EFFORT.has(tokens[tokens.length - 1]!)) tokens.pop();
  return joinNumbers(unglue(tokens));
}

/**
 * One name per model, whichever way it was spelt: a session's id ("claude-opus-4-6-20260101",
 * "z-ai/glm-5.2", "Gemini 4 Neon (High)") or a commit trailer ("Claude Opus 5.5 (1M context)").
 * Known families become their public name ("Claude Opus 4.6", "GLM-5.2", "Gemini 4 Neon"). Anything
 * else is kept as written, trimmed, when it carries a version number. Null for what names no model:
 * placeholders ("<synthetic>") and ids without a version ("codex-auto-review").
 */
export function canonicalModel(raw: string): string | null {
  const text = raw.trim();
  if (!text || text.startsWith('<')) return null;
  const tokens = tokensOf(text);
  const known = tokens ? parseKnown(tokens) : null;
  if (known) return known.label;
  const plain = text.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return /\d/.test(plain) ? plain : null;
}

/**
 * The maker of a model label, from its own family rules only: anything that isn't a recognised
 * Claude, OpenAI, Gemini or open-model name (a proxy, a fine-tune, "another model") is "other".
 */
export function makerOf(label: string): Maker {
  const tokens = tokensOf(label);
  return (tokens && parseKnown(tokens)?.maker) || 'other';
}

/**
 * True when a label names a public model from a recognised maker: Claude, OpenAI (GPT, o-series,
 * Codex), Gemini, and open models (GLM, DeepSeek, Qwen, Llama, Mistral, Kimi, Gemma), every maker
 * alike. Anything else is free text (a proxy or fine-tune name) and shows as "another model" below
 * `standard`.
 */
export const isKnownModelLabel = (label: string): boolean => makerOf(label) !== 'other';

/** Fewer uses than this and a model seen only in sessions is noise (a one-off id, a test call). */
export const MIN_MODEL_USES = 20;
/** A named public model (Claude, GPT, Gemini, open models) counts sooner: a short real trial is still a debut. */
export const MIN_KNOWN_MODEL_USES = 5;

/** Where a model was seen: its first timestamp (or date), how often, and whether a commit trailer named it. */
export type ModelSighting = { model: string; first: string; uses: number; signed?: boolean };

/**
 * The first day each model appeared on your record, oldest first: commit trailers and agent
 * sessions together, spellings merged by `canonicalModel`, the earliest date winning. A model only
 * sessions saw needs MIN_KNOWN_MODEL_USES uses when it is a named public model, else MIN_MODEL_USES, across
 * every source; one that signed a commit always counts.
 */
export function mergeDebuts(sightings: Iterable<ModelSighting>): { model: string; date: string }[] {
  const by = new Map<string, { date: string; uses: number; signed: boolean }>();
  for (const s of sightings) {
    // A trailer is a model name someone wrote on purpose, so it counts even without a version.
    const model = canonicalModel(s.model) ?? (s.signed ? s.model.trim() || null : null);
    const date = localDate(s.first);
    if (!model || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const seen = by.get(model);
    if (!seen) by.set(model, { date, uses: s.uses, signed: !!s.signed });
    else {
      if (date < seen.date) seen.date = date;
      seen.uses += s.uses;
      seen.signed ||= !!s.signed;
    }
  }
  return [...by]
    .filter(([model, v]) => v.signed || v.uses >= (isKnownModelLabel(model) ? MIN_KNOWN_MODEL_USES : MIN_MODEL_USES))
    .sort((a, b) => a[1].date.localeCompare(b[1].date) || a[0].localeCompare(b[0]))
    .map(([model, v]) => ({ model, date: v.date }));
}
