import { describe, expect, it } from 'vitest';
import { useTimeZone } from './helpers/timeZone.js';
import { canonicalModel, isKnownModelLabel, makerOf, mergeDebuts, MIN_KNOWN_MODEL_USES, MIN_MODEL_USES } from '../src/models.js';

describe('canonicalModel', () => {
  it.each([
    ['claude-opus-4-6', 'Claude Opus 4.6'],
    ['claude-opus-4-6-20260101', 'Claude Opus 4.6'],
    ['claude-opus-4-6[1m]', 'Claude Opus 4.6'],
    ['claude-haiku-4-5-20251001', 'Claude Haiku 4.5'],
    ['claude-opus-5', 'Claude Opus 5'],
    ['claude-fable-5-1', 'Claude Fable 5.1'],
    ['claude-fable-5-2', 'Claude Fable 5.2'],
    ['claude-3-5-sonnet-20241022', 'Claude Sonnet 3.5'],
    ['Claude Opus 5.5 (1M context)', 'Claude Opus 5.5'],
    ['Claude Sonnet 5.5', 'Claude Sonnet 5.5'],
    ['gpt-5.6-sol', 'GPT-5.6 Sol'],
    ['gpt-5.3-codex-spark', 'GPT-5.3 Codex Spark'],
    ['gpt-5.4-mini', 'GPT-5.4 Mini'],
    ['gpt-6-astra', 'GPT-6 Astra'],
    ['gpt-6.1-sol', 'GPT-6.1 Sol'],
    ['GPT-6.1 Sol', 'GPT-6.1 Sol'],
    ['gpt-5.6', 'GPT-5.6'],
    ['gpt-4o-2024-08-06', 'GPT-4o'],
    ['o4-mini', 'o4 Mini'],
    ['Gemini 4 Neon (High)', 'Gemini 4 Neon'],
    ['gemini-4-neon-high', 'Gemini 4 Neon'],
    ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'],
    ['z-ai/glm-5.2', 'GLM-5.2'],
    ['glm-5.3', 'GLM-5.3'],
    ['deepseek/deepseek-v4-flash-0731', 'DeepSeek V4 Flash'],
    ['deepseek-4.1-flash', 'DeepSeek 4.1 Flash'],
    ['llama3.3', 'Llama 3.3'],
    ['meta-llama/llama-4-maverick', 'Llama 4 Maverick'],
    ['qwen3-coder', 'Qwen 3 Coder'],
    ['moonshotai/kimi-k2-0905', 'Kimi K2'],
    ['gemma-3-27b', 'Gemma 3 27B'],
    ['devstral-2', 'Devstral 2'],
  ])('%s → %s', (raw, label) => {
    expect(canonicalModel(raw)).toBe(label);
  });

  it.each(['<synthetic>', 'codex-auto-review', 'codex-mini', 'Claude', 'Claude Opus', 'gpt acme secret', 'Gemini acme', '', '   '])(
    'drops %j: no model, or no version',
    (raw) => {
      expect(canonicalModel(raw)).toBeNull();
    },
  );

  it('keeps an unrecognised name with a version as written, never dressed up as a known model', () => {
    expect(canonicalModel('acme-proxy-7')).toBe('acme-proxy-7');
    expect(canonicalModel('claude-opus-4-6-acme-tune')).toBe('claude-opus-4-6-acme-tune');
    expect(canonicalModel('gpt-5 <b>x</b>')).toBe('gpt-5 <b>x</b>');
    expect(makerOf('gpt-5 <b>x</b>')).toBe('other');
  });

  it('merges trailer and session spellings of one model', () => {
    expect(canonicalModel('claude-sonnet-5-5')).toBe(canonicalModel('Claude Sonnet 5.5'));
    expect(canonicalModel('gpt-6.1-sol')).toBe(canonicalModel('GPT-6.1 Sol'));
    expect(canonicalModel('claude-opus-5-5')).toBe(canonicalModel('Claude Opus 5.5 (1M context)'));
  });
});

describe('makerOf', () => {
  it.each([
    ['Claude Opus 4.6', 'Claude'], ['GPT-5.6 Sol', 'OpenAI'], ['o3', 'OpenAI'], ['gpt-5-codex', 'OpenAI'], ['Gemini 4 Neon', 'Google'],
    ['GLM-5.2', 'open models'], ['DeepSeek V4 Flash', 'open models'], ['Qwen 3 Coder', 'open models'], ['Llama 3.3', 'open models'],
    ['Mistral Large 2', 'open models'], ['Kimi K2', 'open models'], ['Gemma 3 27B', 'open models'],
    ['acme-proxy-7', 'other'], ['another model', 'other'],
  ])('%s → %s', (label, maker) => {
    expect(makerOf(label)).toBe(maker);
  });

  it('every maker gets credit at minimal: named public models are known, anything else is not', () => {
    for (const l of ['Claude Fable 5.2', 'GPT-6.2 Sol', 'Gemini 4 Neon', 'GLM-5.3', 'DeepSeek 4.1 Flash', 'Kimi K2']) expect(isKnownModelLabel(l)).toBe(true);
    for (const l of ['acme-proxy-7', 'canary-model-9', 'another model']) expect(isKnownModelLabel(l)).toBe(false);
  });
});

describe('mergeDebuts', () => {
  it('the earliest of trailer and session dates wins, across spellings', () => {
    expect(mergeDebuts([
      { model: 'Claude Opus 5.5 (1M context)', first: '2026-10-02T09:00:00-05:00', uses: 1, signed: true },
      { model: 'claude-opus-5-5', first: '2026-09-22T18:52:06Z', uses: 395_164 },
      { model: 'GPT-6.1 Sol', first: '2026-09-29', uses: 1, signed: true },
      { model: 'gpt-6.1-sol', first: '2026-09-30T00:39:38Z', uses: 60_886 },
    ])).toEqual([
      { model: 'Claude Opus 5.5', date: '2026-09-22' },
      { model: 'GPT-6.1 Sol', date: '2026-09-29' },
    ]);
  });

  it(`a public model only sessions saw needs ${MIN_KNOWN_MODEL_USES} uses, any other ${MIN_MODEL_USES}, summed across sources; a signed commit always counts`, () => {
    const debuts = mergeDebuts([
      { model: 'gpt-5.6', first: '2026-07-11T04:07:26Z', uses: 1 },
      { model: 'Gemini 4 Neon (High)', first: '2026-12-03T05:12:55Z', uses: 8 },
      { model: 'glm-5.2', first: '2026-08-02T00:08:31Z', uses: MIN_KNOWN_MODEL_USES - 1 },
      { model: 'z-ai/glm-5.2', first: '2026-08-05T00:00:00Z', uses: 1 },
      { model: 'glm-5.1', first: '2026-08-06T00:00:00Z', uses: MIN_KNOWN_MODEL_USES - 1 },
      { model: 'acme-proxy-7', first: '2026-03-01T00:00:00Z', uses: MIN_MODEL_USES - 1 },
      { model: 'Claude Haiku 5.5', first: '2026-10-20', uses: 1, signed: true },
      { model: 'claude-haiku-5-5', first: '2026-10-14T05:21:18Z', uses: 3 },
      { model: '<synthetic>', first: '2026-02-22T01:38:42Z', uses: 2337 },
      { model: 'codex-auto-review', first: '2026-06-05T18:37:38Z', uses: 29_527 },
    ]);
    expect(debuts).toEqual([
      { model: 'GLM-5.2', date: '2026-08-02' },
      { model: 'Claude Haiku 5.5', date: '2026-10-14' },
      { model: 'Gemini 4 Neon', date: '2026-12-03' },
    ]);
  });

  it('a model name a commit trailer carried counts even without a version; the same name from a session does not', () => {
    expect(mergeDebuts([
      { model: 'acme-proxy', first: '2026-04-01', uses: 1, signed: true },
      { model: 'house-model', first: '2026-04-02T00:00:00Z', uses: 500 },
    ])).toEqual([{ model: 'acme-proxy', date: '2026-04-01' }]);
  });

  it('skips rows without a usable date', () => {
    expect(mergeDebuts([{ model: 'gpt-5.5', first: 'yesterday', uses: 100 }])).toEqual([]);
  });
});

describe('mergeDebuts in the local time zone', () => {
  useTimeZone('America/Chicago');

  it('dates a debut by the local day: a session opened in the early UTC hours debuts the evening before', () => {
    // 03:30 UTC on 3 March is 21:30 on 2 March in Chicago.
    expect(mergeDebuts([{ model: 'claude-opus-5-5', first: '2026-03-03T03:30:00Z', uses: 9 }])).toEqual([{ model: 'Claude Opus 5.5', date: '2026-03-02' }]);
    // A commit trailer's day is already local and is kept as written.
    expect(mergeDebuts([{ model: 'Claude Opus 5', first: '2026-03-03', uses: 1, signed: true }])).toEqual([{ model: 'Claude Opus 5', date: '2026-03-03' }]);
  });
});
