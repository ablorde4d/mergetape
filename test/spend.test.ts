import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import * as zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import pricing from '../src/pricing.json' with { type: 'json' };
import {
  priceFor, priceUsage, readUsageCache, readUsageFromLogs, splitCacheWrites, USAGE_REQUIRED_COLUMNS, type UsageRow,
} from '../src/spend.js';

const row = (model: string, over: Partial<UsageRow> = {}): UsageRow => ({
  model, input: 0, output: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, longPrompt: false, ...over,
});

describe('pricing.json', () => {
  it('is dated and names an official source for every provider it prices', () => {
    expect(pricing.fetched).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(pricing.sources.map((s) => [s.provider, s.url, s.fetched])).toEqual([
      ['Anthropic', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-12-04'],
      ['OpenAI', 'https://developers.openai.com/api/docs/pricing', '2026-12-04'],
      ['Google', 'https://aistudio.google.com/docs/pricing', '2026-12-04'],
    ]);
    expect(pricing).not.toHaveProperty('notLoaded');
    for (const m of pricing.models) {
      for (const k of ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'] as const) expect(m[k]).toBeGreaterThan(0);
    }
  });
});

describe('loading pricing.json', () => {
  it('reads it with fs, not a JSON import (Node 20.0+), and the build emits it beside spend.js', () => {
    const src = (f: string) => readFileSync(fileURLToPath(new URL(`../${f}`, import.meta.url)), 'utf8');
    expect(src('src/spend.ts')).not.toMatch(/with\s*\{\s*type:\s*'json'/);
    expect(JSON.parse(src('tsconfig.build.json')).include).toContain('src/pricing.json');
  });
});

describe('priceFor', () => {
  it.each([
    ['claude-opus-5-5', 'Claude Opus 5.5'],
    ['claude-opus-5-5-20261015', 'Claude Opus 5.5'],
    ['anthropic/claude-opus-5-5', 'Claude Opus 5.5'],
    ['us.anthropic.claude-opus-4-1-20250805-v1:0', 'Claude Opus 4.1'],
    ['claude-opus-5-5[1m]', 'Claude Opus 5.5'],
    ['claude-opus-5', 'Claude Opus 5'],
    ['claude-sonnet-4-5-20250929', 'Claude Sonnet 4.5'],
    ['claude-haiku-5-5', 'Claude Haiku 5.5'],
    ['gpt-6.2-sol', 'GPT-6.2-sol'],
    ['openai/gpt-5.4-mini', 'GPT-5.4-mini'],
    ['o3', 'o3'],
    ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'],
    ['Gemini 4 Neon (High)', 'Gemini 4 Neon'],
    ['Gemini 4 Neon', 'Gemini 4 Neon'],
  ])('%s → %s', (id, name) => {
    expect(priceFor(id)?.name).toBe(name);
  });

  it.each([
    'gpt-5-codex', 'gemini-3-pro', 'claude-opus-5-55', 'claude-3-5-sonnet', '<synthetic>', '',
    'gpt-5.3-codex-spark', 'codex-auto-review', 'deepseek-v3.2', 'glm-4.6',
  ])('%s is unpriced', (id) => {
    expect(priceFor(id)).toBeNull();
  });
});

describe('splitCacheWrites', () => {
  it('reads the 1-hour figure as part of the total and floors the 5-minute rest at zero', () => {
    expect(splitCacheWrites(1000, 400)).toEqual({ fiveMin: 600, oneHour: 400 });
    expect(splitCacheWrites(100, 400)).toEqual({ fiveMin: 0, oneHour: 400 });
  });
});

describe('priceUsage', () => {
  it('prices every token kind and works out what caching saved', () => {
    // Opus 5.5: input 4, 5m write 5, 1h write 8, read 0.2, output 20 ($/MTok).
    const r = priceUsage([
      row('claude-opus-5-5', { input: 1_000_000, output: 1_000_000, cacheWrite: 3_000_000, cacheWrite1h: 1_000_000, cacheRead: 10_000_000 }),
      row('claude-opus-5-5-20261015', { input: 1_000_000 }),
      row('gpt-5-codex', { input: 5_000_000 }),
      row('gemini-3-pro', { input: 1 }),
    ]);
    // 4 + 20 + 2×5 + 8 + 10×0.2 = 44, plus the second row's 4.
    expect(r.usd).toBeCloseTo(48, 6);
    // 10M cache reads at input price (40) minus at read price (2).
    expect(r.savedUsd).toBeCloseTo(38, 6);
    expect(r.unpricedModels).toBe(2);
    expect(r.pricedTokens).toBe(16_000_000);
  });

  it('uses the long-prompt rates for rows marked long when the model has them', () => {
    const r = priceUsage([row('claude-haiku-5-5', { input: 1_000_000, longPrompt: true }), row('claude-haiku-5-5', { input: 1_000_000 }), row('claude-opus-5', { input: 1_000_000, longPrompt: true })]);
    expect(r.usd).toBeCloseTo(0.5 + 0.1 + 5, 6);
  });

  it('prices OpenAI cached input as cache reads and cache writes at the input rate, with long-context rates', () => {
    // gpt-6.2-sol: input 2, cached 0.1, output 10; over 272K: input 4, cached 0.2, output 15.
    const r = priceUsage([
      row('gpt-6.2-sol', { input: 1_000_000, cacheWrite: 1_000_000, cacheWrite1h: 500_000, cacheRead: 1_000_000, output: 1_000_000 }),
      row('gpt-6.2-sol', { input: 1_000_000, cacheRead: 1_000_000, output: 1_000_000, longPrompt: true }),
    ]);
    expect(r.usd).toBeCloseTo(2 + 2 + 0.1 + 10 + (4 + 0.2 + 15), 6);
    expect(r.savedUsd).toBeCloseTo(1.9 + 3.8, 6);
    expect(r.unpricedModels).toBe(0);
  });
});

function homeWithCache(rows: Record<string, unknown>[], name = 'usage-cache-v3-abc123.db', columns: readonly string[] = USAGE_REQUIRED_COLUMNS): string {
  const home = mkdtempSync(join(tmpdir(), 'mergetape-usage-'));
  mkdirSync(join(home, '.agentsview'), { recursive: true });
  const db = new DatabaseSync(join(home, '.agentsview', name));
  db.exec(`CREATE TABLE usage_facts (${columns.map((c) => `${c} ${c === 'model' || c === 'claude_message_id' ? 'TEXT' : 'INTEGER'}`).join(', ')})`);
  const insert = db.prepare(`INSERT INTO usage_facts (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
  for (const [i, r] of rows.entries()) {
    const full: Record<string, unknown> = { input_tokens: 0, output_tokens: 0, cache_creation_tokens: 0, cache_creation_1h_tokens: 0, cache_read_tokens: 0, token_eligible: 1, cached_session_id: 1, fact_index: i, ...r };
    insert.run(...columns.map((c) => (full[c] ?? null) as string | number | null));
  }
  db.close();
  return home;
}

const ms = (iso: string) => Date.parse(iso);

describe('readUsageCache', () => {
  it('sums eligible rows in the year per model, split by prompt length', async () => {
    const home = homeWithCache([
      { model: 'claude-opus-5-5', input_tokens: 10, output_tokens: 5, cache_read_tokens: 100, timestamp_ms: ms('2026-03-01T00:00:00Z') },
      { model: 'claude-opus-5-5', input_tokens: 20, output_tokens: 5, timestamp_ms: ms('2026-04-01T00:00:00Z') },
      { model: 'claude-haiku-5-5', input_tokens: 150_000, timestamp_ms: ms('2026-04-01T00:00:00Z') },
      // Thresholds are per model: 150K is long for Haiku 5.5 (100K) but not for GPT-6.2 Sol (272K).
      { model: 'gpt-6.2-sol', input_tokens: 150_000, timestamp_ms: ms('2026-04-01T00:00:00Z') },
      { model: 'gpt-6.2-sol', input_tokens: 200_000, cache_read_tokens: 100_000, timestamp_ms: ms('2026-04-01T00:00:00Z') },
      { model: 'claude-opus-5-5', input_tokens: 999, timestamp_ms: ms('2026-04-01T00:00:00Z'), token_eligible: 0 },
      { model: 'claude-opus-5-5', input_tokens: 999, timestamp_ms: ms('2025-12-31T23:59:59Z') },
      { model: 'claude-opus-5-5', input_tokens: 999, timestamp_ms: ms('2027-01-01T00:00:00Z') },
    ]);
    const rows = (await readUsageCache(home, 2026))!;
    expect(rows).toEqual([
      row('claude-haiku-5-5', { input: 150_000, longPrompt: true }),
      row('claude-opus-5-5', { input: 30, output: 10, cacheRead: 100 }),
      row('gpt-6.2-sol', { input: 150_000 }),
      row('gpt-6.2-sol', { input: 200_000, cacheRead: 100_000, longPrompt: true }),
    ]);
  });

  it('counts a response repeated in a resumed session once, by its message id', async () => {
    const at = ms('2026-03-01T00:00:00Z');
    const home = homeWithCache([
      { model: 'claude-opus-5-5', output_tokens: 7, cache_read_tokens: 100, claude_message_id: 'msg_a', cached_session_id: 1, fact_index: 0, timestamp_ms: at },
      { model: 'claude-opus-5-5', output_tokens: 7, cache_read_tokens: 100, claude_message_id: 'msg_a', cached_session_id: 2, fact_index: 0, timestamp_ms: at },
      { model: 'claude-opus-5-5', output_tokens: 3, claude_message_id: 'msg_b', cached_session_id: 2, fact_index: 1, timestamp_ms: at },
      { model: 'gpt-6-sol', output_tokens: 2, claude_message_id: '', cached_session_id: 3, fact_index: 0, timestamp_ms: at },
      { model: 'gpt-6-sol', output_tokens: 2, claude_message_id: '', cached_session_id: 3, fact_index: 1, timestamp_ms: at },
    ]);
    expect(await readUsageCache(home, 2026)).toEqual([
      row('claude-opus-5-5', { output: 10, cacheRead: 100 }),
      row('gpt-6-sol', { output: 4 }),
    ]);
  });

  it('picks the newest cache version', async () => {
    const home = homeWithCache([{ model: 'old', input_tokens: 1, timestamp_ms: ms('2026-03-01T00:00:00Z') }], 'usage-cache-v2-aaa.db');
    const db = new DatabaseSync(join(home, '.agentsview', 'usage-cache-v10-bbb.db'));
    db.exec(`CREATE TABLE usage_facts (${USAGE_REQUIRED_COLUMNS.map((c) => `${c} ${c === 'model' || c === 'claude_message_id' ? 'TEXT' : 'INTEGER'}`).join(', ')})`);
    db.exec(`INSERT INTO usage_facts (model, input_tokens, output_tokens, cache_creation_tokens, cache_creation_1h_tokens, cache_read_tokens, timestamp_ms, token_eligible, claude_message_id, cached_session_id, fact_index) VALUES ('new', 1, 0, 0, 0, 0, ${ms('2026-03-01T00:00:00Z')}, 1, 'msg_new', 1, 0)`);
    db.close();
    expect((await readUsageCache(home, 2026))!.map((r) => r.model)).toEqual(['new']);
  });

  it('is null with no cache or a cache missing a column', async () => {
    expect(await readUsageCache(mkdtempSync(join(tmpdir(), 'mergetape-usage-')), 2026)).toBeNull();
    const home = homeWithCache([], 'usage-cache-v3-x.db', USAGE_REQUIRED_COLUMNS.filter((c) => c !== 'token_eligible'));
    expect(await readUsageCache(home, 2026)).toBeNull();
  });
});

describe('readUsageFromLogs', () => {
  it('reads Claude Code usage once per message, and the last Codex totals per session', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mergetape-usage-logs-'));
    const cc = join(home, '.claude', 'projects', '-work-example-app');
    mkdirSync(cc, { recursive: true });
    const usage = { input_tokens: 10, output_tokens: 20, cache_creation_input_tokens: 30, cache_read_input_tokens: 40, cache_creation: { ephemeral_1h_input_tokens: 5 } };
    const line = (id: string, ts: string) => JSON.stringify({ type: 'assistant', timestamp: ts, sessionId: 's1', message: { id, model: 'claude-opus-5-5', usage } });
    writeFileSync(join(cc, 's1.jsonl'), [line('m1', '2026-03-01T10:00:00Z'), line('m1', '2026-03-01T10:00:01Z'), line('m2', '2026-03-01T10:01:00Z'), line('m3', '2025-03-01T10:01:00Z')].join('\n'));
    const cx = join(home, '.codex', 'sessions', '2026', '03', '02');
    mkdirSync(cx, { recursive: true });
    writeFileSync(join(cx, 'rollout-x.jsonl'), [
      JSON.stringify({ timestamp: '2026-03-02T08:00:00Z', type: 'turn_context', payload: { model: 'gpt-5-codex' } }),
      JSON.stringify({ timestamp: '2026-03-02T08:10:00Z', type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 500, cached_input_tokens: 100, output_tokens: 40 } } } }),
      JSON.stringify({ timestamp: '2026-03-02T08:20:00Z', type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 900, cached_input_tokens: 300, output_tokens: 75 } } } }),
    ].join('\n'));
    for (const f of [join(cc, 's1.jsonl'), join(cx, 'rollout-x.jsonl')]) utimesSync(f, new Date('2026-06-01'), new Date('2026-06-01'));
    const r = await readUsageFromLogs(home, 2026);
    expect(r.rows).toEqual([
      row('claude-opus-5-5', { input: 20, output: 40, cacheWrite: 60, cacheWrite1h: 10, cacheRead: 80 }),
      // OpenAI counts cached tokens inside input: 900 input of which 300 cached.
      row('gpt-5-codex', { input: 600, output: 75, cacheRead: 300 }),
    ]);
    expect(r.from).toBe('2026-03-01');
  });

  it('marks long prompts by each model\'s own threshold', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mergetape-usage-long-'));
    const cc = join(home, '.claude', 'projects', '-work-example-app');
    mkdirSync(cc, { recursive: true });
    const line = (id: string, model: string, input: number) =>
      JSON.stringify({ type: 'assistant', timestamp: '2026-03-01T10:00:00Z', message: { id, model, usage: { input_tokens: input, output_tokens: 1 } } });
    writeFileSync(join(cc, 'a.jsonl'), [line('m1', 'claude-haiku-5-5', 150_000), line('m2', 'gpt-6.2-sol', 150_000), line('m3', 'gpt-6.2-sol', 300_000)].join('\n'));
    utimesSync(join(cc, 'a.jsonl'), new Date('2026-06-01'), new Date('2026-06-01'));
    const r = await readUsageFromLogs(home, 2026);
    expect(r.rows).toEqual([
      row('claude-haiku-5-5', { input: 150_000, output: 1, longPrompt: true }),
      row('gpt-6.2-sol', { input: 150_000, output: 1 }),
      row('gpt-6.2-sol', { input: 300_000, output: 1, longPrompt: true }),
    ]);
  });

  it('counts a message repeated across files once, keeping its largest usage', async () => {
    const home = mkdtempSync(join(tmpdir(), 'mergetape-usage-dupes-'));
    const cc = join(home, '.claude', 'projects', '-work-example-app');
    mkdirSync(cc, { recursive: true });
    const line = (id: string, output: number) =>
      JSON.stringify({ type: 'assistant', timestamp: '2026-03-01T10:00:00Z', message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: output } } });
    // A resumed session copies earlier messages into its own file; the copy may hold a later, larger usage.
    writeFileSync(join(cc, 'a.jsonl'), [line('m1', 20), line('m2', 5)].join('\n'));
    writeFileSync(join(cc, 'b.jsonl'), [line('m1', 90), line('m3', 1)].join('\n'));
    for (const f of ['a.jsonl', 'b.jsonl']) utimesSync(join(cc, f), new Date('2026-06-01'), new Date('2026-06-01'));
    const r = await readUsageFromLogs(home, 2026);
    expect(r.rows).toEqual([row('claude-opus-5-5', { input: 30, output: 96 })]);
  });
});

describe('Codex spend from rollouts', () => {
  const meta = (id: string, ts: string) => ({ timestamp: ts, type: 'session_meta', payload: { id, timestamp: ts, cwd: '/work/app' } });
  const ctx = (ts: string, model: string) => ({ timestamp: ts, type: 'turn_context', payload: { model } });
  const count = (ts: string, input: number, cached: number, output: number, last?: { input: number; cached: number; output: number }) => ({
    timestamp: ts, type: 'event_msg',
    payload: {
      type: 'token_count',
      info: {
        total_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output },
        ...(last ? { last_token_usage: { input_tokens: last.input, cached_input_tokens: last.cached, output_tokens: last.output } } : {}),
      },
    },
  });
  const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
  function home(files: Record<string, string | Buffer>): string {
    const h = mkdtempSync(join(tmpdir(), 'mergetape-codex-spend-'));
    for (const [name, body] of Object.entries(files)) {
      const dir = join(h, '.codex', 'sessions', '2026', '03', '02');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, name), body);
      utimesSync(join(dir, name), new Date('2026-06-01'), new Date('2026-06-01'));
    }
    return h;
  }
  const codexRows = async (h: string) => (await readUsageFromLogs(h, 2026)).rows;

  it('reads zstd-compressed rollouts, as the session reader does', async () => {
    const zstd = (zlib as { zstdCompressSync?: (b: Buffer) => Buffer }).zstdCompressSync;
    if (!zstd) return; // Node older than 22.15 can't write the fixture (nor read it).
    const body = lines([meta('s-zst', '2026-03-02T08:00:00Z'), ctx('2026-03-02T08:00:01Z', 'gpt-6.1-sol'), count('2026-03-02T08:10:00Z', 900, 300, 75)]);
    expect(await codexRows(home({ 'rollout-2026-03-02T08-00-00-z.jsonl.zst': zstd(Buffer.from(body)) }))).toEqual([
      row('gpt-6.1-sol', { input: 600, output: 75, cacheRead: 300 }),
    ]);
  });

  it('counts a session spread over two files once: repeated counters are not added twice', async () => {
    const first = [meta('s-split', '2026-03-02T08:00:00Z'), ctx('2026-03-02T08:00:01Z', 'gpt-6.1-sol'), count('2026-03-02T08:10:00Z', 500, 100, 40), count('2026-03-02T08:20:00Z', 900, 300, 75)];
    // The resumed file repeats the earlier history, then carries on.
    const resumed = [...first, ctx('2026-03-02T09:00:01Z', 'gpt-6.1-sol'), count('2026-03-02T09:10:00Z', 1500, 600, 120)];
    expect(await codexRows(home({ 'rollout-2026-03-02T08-00-00-a.jsonl': lines(first), 'rollout-2026-03-02T09-00-00-b.jsonl': lines(resumed) }))).toEqual([
      row('gpt-6.1-sol', { input: 900, output: 120, cacheRead: 600 }),
    ]);
  });

  it('adds a continuation whose counters restart from zero to the earlier part', async () => {
    const first = [meta('s-restart', '2026-03-02T08:00:00Z'), ctx('2026-03-02T08:00:01Z', 'gpt-6.1-sol'), count('2026-03-02T08:20:00Z', 900, 300, 75)];
    const later = [meta('s-restart', '2026-03-02T08:00:00Z'), ctx('2026-03-02T09:00:01Z', 'gpt-6.1-sol'), count('2026-03-02T09:10:00Z', 200, 50, 10)];
    expect(await codexRows(home({ 'rollout-2026-03-02T08-00-00-a.jsonl': lines(first), 'rollout-2026-03-02T09-00-00-b.jsonl': lines(later) }))).toEqual([
      row('gpt-6.1-sol', { input: 750, output: 85, cacheRead: 350 }),
    ]);
  });

  it('prices each turn at the model and rate in force for that turn', async () => {
    const body = lines([
      meta('s-turns', '2026-03-02T08:00:00Z'),
      ctx('2026-03-02T08:00:01Z', 'gpt-6.1-terra'),
      count('2026-03-02T08:05:00Z', 1_000, 0, 100, { input: 1_000, cached: 0, output: 100 }),
      ctx('2026-03-02T08:10:00Z', 'gpt-6.1-sol'),
      // A 300K-token prompt: over GPT-6.1 Sol's 272K threshold, so this turn alone is at the long rate.
      count('2026-03-02T08:15:00Z', 301_000, 0, 300, { input: 300_000, cached: 0, output: 200 }),
      count('2026-03-02T08:20:00Z', 302_000, 0, 350, { input: 1_000, cached: 0, output: 50 }),
    ]);
    const rows = await codexRows(home({ 'rollout-2026-03-02T08-00-00-t.jsonl': body }));
    expect(rows).toEqual([
      row('gpt-6.1-sol', { input: 1_000, output: 50 }),
      row('gpt-6.1-sol', { input: 300_000, output: 200, longPrompt: true }),
      row('gpt-6.1-terra', { input: 1_000, output: 100 }),
    ]);
    // Terra at $1/$5, Sol at $2/$10, Sol over 272K at $4/$15 (per million).
    expect(priceUsage(rows).usd).toBeCloseTo((1_000 * 1 + 100 * 5 + 1_000 * 2 + 50 * 10 + 300_000 * 4 + 200 * 15) / 1e6, 9);
  });
});
