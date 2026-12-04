import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import * as zlib from 'node:zlib';

/** A file's text stream; `.zst` files (the Codex app compresses its logs) are decompressed on the fly. */
function openText(path: string): NodeJS.ReadableStream {
  if (!path.endsWith('.zst')) return createReadStream(path, { encoding: 'utf8' });
  const make = (zlib as { createZstdDecompress?: () => NodeJS.ReadWriteStream }).createZstdDecompress;
  if (!make) throw new Error(`${path} is zstd-compressed, which needs Node 22.15 or newer`);
  const raw = createReadStream(path);
  const out = make();
  raw.on('error', (err) => out.emit('error', err));
  return raw.pipe(out);
}

/**
 * Streams a JSON-lines file (plain, or zstd-compressed when the name ends in `.zst`). Lines rejected by `wanted` are not parsed (cheap pre-filter);
 * lines that fail to parse are counted, not thrown, because a running session leaves a half-written line.
 */
export async function readJsonl(
  path: string,
  onRow: (row: Record<string, unknown>) => void,
  wanted: (line: string) => boolean = () => true,
): Promise<{ skipped: number }> {
  let skipped = 0;
  const rl = createInterface({ input: openText(path), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim() || !wanted(line)) continue;
    let row: unknown;
    try {
      row = JSON.parse(line);
    } catch {
      skipped++;
      continue;
    }
    if (row && typeof row === 'object' && !Array.isArray(row)) onRow(row as Record<string, unknown>);
    else skipped++;
  }
  return { skipped };
}

/** Recursively lists files under `dir` matching `match`; a missing folder yields []. */
export async function listFiles(dir: string, match: (name: string) => boolean, depth = Infinity): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory() && depth > 0) out.push(...(await listFiles(p, match, depth - 1)));
    else if (e.isFile() && match(e.name)) out.push(p);
  }
  return out.sort();
}

export const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Drops files last modified before the year (with a day's margin for time zones): they can't hold
 * a session from it. Returns how many were dropped.
 */
export async function changedSince(files: string[], year: number): Promise<{ files: string[]; old: number }> {
  const cutoff = Date.UTC(year - 1, 11, 31);
  const keep: string[] = [];
  let old = 0;
  for (const f of files) {
    const mtime = await stat(f).then((st) => st.mtimeMs, () => Infinity);
    if (mtime < cutoff) old++;
    else keep.push(f);
  }
  return { files: keep, old };
}
