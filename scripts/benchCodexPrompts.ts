/**
 * Times the Codex prompt recount on a large made-up agentsview archive: ~58k sessions, ~37k Codex user
 * messages in the year, and ~2M messages from every agent, with agentsview's own messages indexes. Run:
 * npx vitest run --config scripts/vitest.bench.config.ts   (BENCH_DIR=<folder> keeps the database between runs)
 */
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { codexUserMessagesSql, readAgentsviewDb, REQUIRED_COLUMNS, sessionsSql } from '../src/connectors/agentsviewDb.js';

const SESSIONS = 58_000;
const CODEX_IN_YEAR = 9_000;
const CODEX_USER_MESSAGES = 37_000;
const OTHER_MESSAGES = 2_000_000;

let seed = 7;
const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648);
const words = (n: number) => Array.from({ length: n }, () => ['fix', 'the', 'login', 'add', 'a', 'test', 'for', 'export', 'parser', 'page'][Math.floor(rand() * 10)]).join(' ');
const AGENTS_MD = `# AGENTS.md instructions for /w\n\n${words(800)}`;

/** One in four Codex user messages is app-written, the rest typed. */
function codexUser(i: number): string {
  switch (i % 8) {
    case 0: return AGENTS_MD;
    case 1: return `<environment_context>\n  <cwd>/w</cwd>\n  ${words(60)}\n</environment_context>`;
    default: return i % 16 === 2 ? '<heartbeat>tick</heartbeat>' : words(10 + Math.floor(rand() * 300));
  }
}

function build(path: string): void {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
    CREATE TABLE sessions (${REQUIRED_COLUMNS.map((c) => `${c} ${c.endsWith('_count') || c.startsWith('total') || c === 'is_automated' ? 'INTEGER' : 'TEXT'}`).join(', ')});
    CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, ordinal INTEGER NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL,
      thinking_text TEXT NOT NULL DEFAULT '', source_subtype TEXT NOT NULL DEFAULT '', timestamp TEXT, model TEXT NOT NULL DEFAULT '');`);
  const session = db.prepare(`INSERT INTO sessions (${REQUIRED_COLUMNS.join(', ')}) VALUES (${REQUIRED_COLUMNS.map(() => '?').join(', ')})`);
  const message = db.prepare('INSERT INTO messages (session_id, ordinal, role, content, timestamp, model) VALUES (?, ?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  const ordinals = new Map<string, number>();
  const add = (id: string, role: string, content: string) => {
    const o = ordinals.get(id) ?? 0;
    ordinals.set(id, o + 1);
    message.run(id, o, role, content, '2026-06-01T10:00:00Z', role === 'assistant' ? 'model-a' : '');
  };
  const ids: string[] = [];
  for (let i = 0; i < SESSIONS; i++) {
    const codex = i < CODEX_IN_YEAR || i % 9 === 0;
    const year = i < CODEX_IN_YEAR || i % 10 ? 2026 : 2025;
    const id = `${codex ? 'codex:' : ''}s-${i}`;
    ids.push(id);
    const values: Record<string, unknown> = {
      id, agent: codex ? 'codex' : 'claude', started_at: `${year}-${String(1 + (i % 12)).padStart(2, '0')}-10T10:00:00Z`, ended_at: null,
      total_output_tokens: 100, project: '/w', parent_session_id: null, is_automated: 0, user_message_count: 4, deleted_at: null,
      first_message: 'x', git_branch: 'main',
    };
    session.run(...REQUIRED_COLUMNS.map((c) => (values[c] ?? null) as string | number | null));
  }
  for (let i = 0; i < CODEX_USER_MESSAGES; i++) {
    const id = ids[i % CODEX_IN_YEAR]!;
    add(id, 'user', codexUser(i));
    add(id, 'assistant', words(40));
  }
  for (let i = 0; i < OTHER_MESSAGES; i++) add(ids[CODEX_IN_YEAR + (i % (SESSIONS - CODEX_IN_YEAR))]!, i % 2 ? 'assistant' : 'user', words(20 + Math.floor(rand() * 80)));
  db.exec(`COMMIT;
    CREATE INDEX idx_messages_session_ordinal ON messages(session_id, ordinal);
    CREATE INDEX idx_messages_session_role ON messages(session_id, role);`);
  db.close();
}

const seconds = async (f: () => unknown) => {
  const t = performance.now();
  await f();
  return (performance.now() - t) / 1000;
};

it('recounts Codex prompts on a large archive within the budget', async () => {
  const dir = process.env.BENCH_DIR ?? mkdtempSync(join(tmpdir(), 'mergetape-bench-'));
  const home = join(dir, 'home');
  const path = join(home, '.agentsview', 'sessions.db');
  if (!existsSync(path)) {
    mkdirSync(join(home, '.agentsview'), { recursive: true });
    console.log(`built in ${(await seconds(() => build(path))).toFixed(1)} s`);
  }
  const db = new DatabaseSync(path, { readOnly: true });
  const range = ['2026-01-01', '2027-01-01'];
  const plan = db.prepare(`EXPLAIN QUERY PLAN ${codexUserMessagesSql(true)}`).all(...range) as { detail: string }[];
  const counts = db.prepare('SELECT (SELECT COUNT(*) FROM sessions) AS sessions, (SELECT COUNT(*) FROM messages) AS messages').all()[0];
  const baseline = await seconds(() => db.prepare(sessionsSql(false)).all(...range));
  const query = await seconds(() => db.prepare(codexUserMessagesSql(true)).all(...range));
  db.close();
  let rows = 0;
  const total = await seconds(async () => (rows = (await readAgentsviewDb(home, 2026))!.length));
  console.log(JSON.stringify({ counts, plan: plan.map((p) => p.detail), sessionsQuery: baseline, recountQuery: query, readAgentsviewDb: total, rows }, null, 2));
  expect(total - baseline).toBeLessThan(30);
}, 900_000);
