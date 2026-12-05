import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSqlite } from './connectors/agentsviewDb.js';
import { listCodexRollouts } from './connectors/codex.js';
import { changedSince, listFiles, num, obj, readJsonl, str } from './connectors/jsonl.js';

type Rates = { input: number; cacheWrite5m: number; cacheWrite1h: number; cacheRead: number; output: number };
export type ModelPrice = Rates & { name: string; ids: string[]; longPrompt?: Rates & { overTokens: number } };

/** Token counts for one model; `longPrompt` rows had prompts over the model's long-prompt threshold. */
export type UsageRow = {
  model: string;
  input: number;
  output: number;
  /** All cache writes; `cacheWrite1h` is the part written with a one-hour lifetime. */
  cacheWrite: number;
  cacheWrite1h: number;
  cacheRead: number;
  longPrompt: boolean;
};

/**
 * Read with fs rather than a JSON import: import attributes need Node 20.10+ and warn on some 20.x
 * releases, while the CLI supports Node 20.0+. The build copies the file next to the compiled code.
 */
const pricing = JSON.parse(readFileSync(new URL('./pricing.json', import.meta.url), 'utf8')) as { fetched: string; models: ModelPrice[] };
const MODELS = pricing.models;
export const PRICE_DATE: string = pricing.fetched;

/** Every distinct long-prompt threshold in the price list, smallest first (e.g. 100K and 272K). */
const THRESHOLDS = [...new Set(MODELS.flatMap((m) => (m.longPrompt ? [m.longPrompt.overTokens] : [])))].sort((a, b) => a - b);

/** True when a prompt of this many tokens is over the model's own long-prompt threshold. */
const isLongPrompt = (model: string, promptTokens: number): boolean => {
  const over = priceFor(model)?.longPrompt?.overTokens;
  return over !== undefined && promptTokens > over;
};

/**
 * The bare model id: provider prefixes ("anthropic/", "us.anthropic."), a context suffix ("[1m]"),
 * a version tag ("-v1:0", "@…") and a release date ("-20261015") are dropped. Display names become
 * ids: "Gemini 4 Neon (High)" → "gemini-4-neon" (lowercase, spaces to hyphens, a trailing
 * parenthesised effort dropped).
 */
export function bareModelId(id: string): string {
  return id
    .trim()
    .replace(/\s*\([^)]*\)$/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/^.*\//, '')
    .replace(/^([a-z]{2}\.)?anthropic\./, '')
    .replace(/\[[^\]]*\]$/, '')
    .replace(/@.*$/, '')
    .replace(/-v\d+(:\d+)?$/, '')
    .replace(/-\d{8}$/, '');
}

export function priceFor(id: string): ModelPrice | null {
  const bare = bareModelId(id);
  return (bare && MODELS.find((m) => m.ids.includes(bare))) || null;
}

/**
 * How a cache-write total splits by lifetime. The usage cache reports all cache writes and, separately,
 * the one-hour ones; the one-hour figure is read as part of the total, so five-minute writes are the
 * rest (never below zero).
 */
export function splitCacheWrites(total: number, oneHour: number): { fiveMin: number; oneHour: number } {
  return { fiveMin: Math.max(0, total - oneHour), oneHour };
}

export type Spend = { usd: number; savedUsd: number; unpricedModels: number; pricedTokens: number };

/** Cost at API list prices; savings = cache reads at the input price minus at the cache-read price. */
export function priceUsage(rows: UsageRow[]): Spend {
  let usd = 0;
  let saved = 0;
  let pricedTokens = 0;
  const unpriced = new Set<string>();
  for (const r of rows) {
    const p = priceFor(r.model);
    if (!p) {
      if (r.model && !r.model.startsWith('<')) unpriced.add(bareModelId(r.model));
      continue;
    }
    const rate: Rates = r.longPrompt && p.longPrompt ? p.longPrompt : p;
    const w = splitCacheWrites(r.cacheWrite, r.cacheWrite1h);
    usd += (r.input * rate.input + r.output * rate.output + w.fiveMin * rate.cacheWrite5m + w.oneHour * rate.cacheWrite1h + r.cacheRead * rate.cacheRead) / 1e6;
    saved += (r.cacheRead * (rate.input - rate.cacheRead)) / 1e6;
    pricedTokens += r.input + r.output + w.fiveMin + w.oneHour + r.cacheRead;
  }
  return { usd, savedUsd: saved, unpricedModels: unpriced.size, pricedTokens };
}

/** Columns of agentsview's usage cache this reader depends on; any missing means "use the logs". */
export const USAGE_REQUIRED_COLUMNS = [
  'model', 'input_tokens', 'output_tokens', 'cache_creation_tokens', 'cache_creation_1h_tokens', 'cache_read_tokens', 'timestamp_ms', 'token_eligible',
  'claude_message_id', 'cached_session_id', 'fact_index',
] as const;

/**
 * A resumed or copied Claude session repeats earlier messages in its own transcript, so the cache holds
 * the same API response more than once (17% of rows on a heavy year). Each response is counted once:
 * by its Claude message id, else by its own row.
 */
const USAGE_SQL = `
  WITH facts AS (
    SELECT model,
      MAX(COALESCE(input_tokens, 0)) AS input, MAX(COALESCE(output_tokens, 0)) AS output,
      MAX(COALESCE(cache_creation_tokens, 0)) AS cache_write, MAX(COALESCE(cache_creation_1h_tokens, 0)) AS cache_write_1h,
      MAX(COALESCE(cache_read_tokens, 0)) AS cache_read
    FROM usage_facts
    WHERE token_eligible = 1 AND timestamp_ms >= ? AND timestamp_ms < ?
    GROUP BY model, CASE
      WHEN COALESCE(claude_message_id, '') <> '' THEN 'm:' || claude_message_id
      ELSE 'f:' || cached_session_id || ':' || fact_index
    END
  )
  SELECT model, %BUCKET% AS bucket,
    SUM(input) AS input, SUM(output) AS output, SUM(cache_write) AS cache_write,
    SUM(cache_write_1h) AS cache_write_1h, SUM(cache_read) AS cache_read
  FROM facts
  GROUP BY model, bucket
  ORDER BY model, bucket`;

/**
 * Long-prompt thresholds differ by model, so the query groups prompts into buckets by how many of the
 * price list's thresholds they pass; each model then reads its own threshold off the bucket.
 */
const BUCKET_SQL = THRESHOLDS.length ? THRESHOLDS.map(() => '((input + cache_write + cache_read) > ?)').join(' + ') : '0';

/** The newest `usage-cache-v<N>-<hash>.db`: highest N, then name. */
function newestCache(dir: string): string | null {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  const caches = names
    .map((n) => ({ n, v: /^usage-cache-v(\d+)-.*\.db$/.exec(n)?.[1] }))
    .filter((x): x is { n: string; v: string } => x.v !== undefined)
    .sort((a, b) => Number(b.v) - Number(a.v) || b.n.localeCompare(a.n));
  return caches[0] ? join(dir, caches[0].n) : null;
}

/** Tokens per model for the year from agentsview's usage cache, read-only; null means "use the logs". */
export async function readUsageCache(home: string, year: number): Promise<UsageRow[] | null> {
  const path = newestCache(join(home, '.agentsview'));
  if (!path) return null;
  const sqlite = await loadSqlite();
  if (!sqlite) return null;
  let db;
  try {
    db = new sqlite.DatabaseSync(path, { readOnly: true });
  } catch {
    return null;
  }
  try {
    const cols = new Set((db.prepare('PRAGMA table_info(usage_facts)').all() as { name: string }[]).map((c) => c.name));
    if (!USAGE_REQUIRED_COLUMNS.every((c) => cols.has(c))) return null;
    const rows = db.prepare(USAGE_SQL.replace('%BUCKET%', BUCKET_SQL)).all(Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1), ...THRESHOLDS) as {
      model: string | null; bucket: number; input: number; output: number; cache_write: number; cache_write_1h: number; cache_read: number;
    }[];
    const acc = new Map<string, UsageRow>();
    for (const r of rows) {
      const model = r.model ?? '';
      const over = priceFor(model)?.longPrompt?.overTokens;
      add(acc, {
        model,
        input: r.input,
        output: r.output,
        cacheWrite: r.cache_write,
        cacheWrite1h: r.cache_write_1h,
        cacheRead: r.cache_read,
        longPrompt: over !== undefined && r.bucket > THRESHOLDS.indexOf(over),
      });
    }
    return sortRows(acc);
  } catch {
    return null;
  } finally {
    db.close();
  }
}

const withLongPrompt = (r: UsageRow): UsageRow => ({ ...r, longPrompt: isLongPrompt(r.model, r.input + r.cacheWrite + r.cacheRead) });

const sortRows = (acc: Map<string, UsageRow>): UsageRow[] =>
  [...acc.values()].sort((a, b) => a.model.localeCompare(b.model) || Number(a.longPrompt) - Number(b.longPrompt));

function add(acc: Map<string, UsageRow>, r: UsageRow): void {
  const key = `${r.model}\u0000${r.longPrompt}`;
  const a = acc.get(key);
  if (!a) acc.set(key, { ...r });
  else {
    a.input += r.input;
    a.output += r.output;
    a.cacheWrite += r.cacheWrite;
    a.cacheWrite1h += r.cacheWrite1h;
    a.cacheRead += r.cacheRead;
  }
}

/** Per-field maximum: a message's usage only grows as it streams, so the largest copy is the final one. */
function largest(a: UsageRow, b: UsageRow): UsageRow {
  return {
    ...a,
    input: Math.max(a.input, b.input),
    output: Math.max(a.output, b.output),
    cacheWrite: Math.max(a.cacheWrite, b.cacheWrite),
    cacheWrite1h: Math.max(a.cacheWrite1h, b.cacheWrite1h),
    cacheRead: Math.max(a.cacheRead, b.cacheRead),
  };
}

/**
 * Fallback: tokens from Claude Code's per-message usage and Codex's last cumulative totals per session.
 * A message's usage repeats on every content line, and a resumed or copied session repeats earlier
 * messages in another file, so each message id counts once across all files, at its largest usage.
 * Covers only the period the logs still hold; `from` is the earliest day seen.
 */
export async function readUsageFromLogs(home: string, year: number): Promise<{ rows: UsageRow[]; from: string | null }> {
  const acc = new Map<string, UsageRow>();
  const prefix = String(year);
  let from: string | null = null;
  const seen = (ts: string) => {
    if (from === null || ts < from) from = ts.slice(0, 10);
  };

  const messages = new Map<string, UsageRow>();
  const ccFiles = (await changedSince(await listFiles(join(home, '.claude', 'projects'), (n) => n.endsWith('.jsonl'), 1), year)).files;
  for (const file of ccFiles) {
    await readJsonl(
      file,
      (row) => {
        const ts = str(row.timestamp);
        const msg = obj(row.message);
        const u = obj(msg?.usage);
        const model = str(msg?.model);
        if (!ts || ts.slice(0, 4) !== prefix || !u || !model) return;
        seen(ts);
        const r: UsageRow = {
          model,
          input: num(u.input_tokens) ?? 0,
          output: num(u.output_tokens) ?? 0,
          cacheWrite: num(u.cache_creation_input_tokens) ?? 0,
          cacheWrite1h: num(obj(u.cache_creation)?.ephemeral_1h_input_tokens) ?? 0,
          cacheRead: num(u.cache_read_input_tokens) ?? 0,
          longPrompt: false,
        };
        const id = str(msg?.id) ?? str(row.requestId) ?? str(row.uuid);
        if (!id) {
          add(acc, withLongPrompt(r));
          return;
        }
        const prev = messages.get(id);
        messages.set(id, prev ? largest(prev, r) : r);
      },
      (line) => line.includes('"usage"'),
    ).catch(() => null);
  }
  for (const r of messages.values()) add(acc, withLongPrompt(r));

  // Codex: one rollout per session id, however many files it is spread over (see codexTurns).
  const rollouts = new Map<string, CodexRollout>();
  for (const file of await listCodexRollouts(home, year)) {
    let id: string | null = null;
    let model = '';
    const rollout: CodexRollout = { start: null, counts: [] };
    await readJsonl(file, (row) => {
      const ts = str(row.timestamp);
      if (ts && rollout.start === null) rollout.start = ts;
      const payload = obj(row.payload);
      if (row.type === 'session_meta') id = str(payload?.id) ?? id;
      else if (row.type === 'turn_context') model = str(payload?.model) ?? model;
      else if (payload?.type === 'token_count') {
        const info = obj(payload.info);
        const total = obj(info?.total_token_usage);
        const last = obj(info?.last_token_usage);
        // The model in force for this turn: the latest turn context before it.
        if (total) rollout.counts.push({ ts: ts ?? '', model, total: tokenTotals(total), prompt: last ? num(last.input_tokens) : null });
      }
    }).catch(() => null);
    const key = id ?? `file:${file}`;
    const seenRollout = rollouts.get(key);
    if (!seenRollout) rollouts.set(key, rollout);
    else {
      if (rollout.start !== null && (seenRollout.start === null || rollout.start < seenRollout.start)) seenRollout.start = rollout.start;
      seenRollout.counts.push(...rollout.counts);
    }
  }
  for (const r of rollouts.values()) {
    if (!r.start || r.start.slice(0, 4) !== prefix || r.counts.length === 0) continue;
    seen(r.start);
    for (const t of codexTurns(r.counts)) {
      add(acc, {
        model: t.model, input: Math.max(0, t.input - t.cached), output: t.output, cacheWrite: 0, cacheWrite1h: 0, cacheRead: t.cached,
        longPrompt: isLongPrompt(t.model, t.prompt),
      });
    }
  }

  return { rows: sortRows(acc), from };
}

/** Codex's cumulative token counters at one point of a session. OpenAI reports cached tokens as part of input. */
type TokenTotals = { input: number; cached: number; output: number };
/** One `token_count` reading: the counters, the model in force, and the turn's own prompt size when logged. */
type CodexCount = { ts: string; model: string; total: TokenTotals; prompt: number | null };
type CodexRollout = { start: string | null; counts: CodexCount[] };

/** The counters as Codex reports them: `input` includes the cached part. */
const tokenTotals = (t: Record<string, unknown>): TokenTotals => ({
  input: num(t.input_tokens) ?? 0, cached: num(t.cached_input_tokens) ?? 0, output: num(t.output_tokens) ?? 0,
});

/**
 * A session's tokens turn by turn, from its cumulative counters gathered from every file that holds it.
 * A resumed or copied rollout repeats earlier counters, so each distinct reading counts once; each turn
 * is the step from the reading before it, in time order, with the model in force at that reading. A
 * counter that falls has restarted (a new process continuing the session), so that reading counts from
 * zero. `prompt` is the turn's prompt size (input, cached included) for the long-prompt rate: the
 * logged last request's when Codex records it, else the step's own input.
 */
export function codexTurns(counts: CodexCount[]): (TokenTotals & { model: string; prompt: number })[] {
  const distinct = new Map<string, CodexCount>();
  for (const c of counts) {
    const k = `${c.total.input}/${c.total.cached}/${c.total.output}`;
    const d = distinct.get(k);
    // The earliest copy wins, but one that knows its model beats one read before any turn context.
    if (!d || (!d.model && c.model) || (c.ts < d.ts && !!c.model === !!d.model)) distinct.set(k, c);
  }
  const ordered = [...distinct.values()].sort(
    (a, b) => a.ts.localeCompare(b.ts) || a.total.input + a.total.output - (b.total.input + b.total.output),
  );
  const turns: (TokenTotals & { model: string; prompt: number })[] = [];
  let prev: TokenTotals = { input: 0, cached: 0, output: 0 };
  for (const { model, total, prompt } of ordered) {
    const fell = total.input < prev.input || total.cached < prev.cached || total.output < prev.output;
    const base = fell ? { input: 0, cached: 0, output: 0 } : prev;
    const step = { input: total.input - base.input, cached: total.cached - base.cached, output: total.output - base.output };
    if (step.input || step.cached || step.output) turns.push({ ...step, model, prompt: prompt ?? step.input });
    prev = total;
  }
  return turns;
}
