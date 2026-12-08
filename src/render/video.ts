import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, copyFile, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import type { Card, Side } from '../cards.js';
import type { Genre } from '../genres.js';
import { countsUp } from './countUp.js';
import { kitFor } from './coverArt/kit.js';
import { cycleDraws } from './coverArt/loops.js';
import { renderCoverPng, renderDividerPng, renderPng } from './png.js';
import { FPS, MOTION_HOLD } from './timing.js';

export { FPS };

/**
 * The deck as a 1080×1920 MP4 for Stories and Reels: the cover, then each card drawing in for about a
 * second (the page's count-up and charts, as frames) and holding. Frames come from the PNG renderer, so
 * the video shows exactly what the cards show. Only distinct frames are drawn; ffmpeg holds each one
 * for its duration, so the work grows with the number of cards, not the seconds. A Cover Art card keeps moving while it
 * holds: one turn of its loops is drawn, then played again.
 */
/** Motion frames per card, each held two video frames: one second at 15 drawings a second. */
export const MOTION_FRAMES = 15;
/** Video frames the finished card holds after its motion, and the cover holds. */
export const HOLD_FRAMES = 75;
export const COVER_FRAMES = 75;
/** Video frames a Cover Art side divider holds after its motion. */
export const DIVIDER_HOLD = 24;

/** `cycles` is how many times round its loops a Cover Art drawing is. */
export type Shot = { cycles?: number } & ({ kind: 'cover'; progress?: number } | { kind: 'divider'; side: Side; progress: number } | { kind: 'card'; card: Card; progress: number });
/** One drawing and how many video frames (at FPS) it stays on screen. */
export type Frame = { shot: Shot; frames: number };

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Whether a card has anything to draw in: a headline that counts up, a chart, list rows, grid, or badge. */
export const moves = (card: Card) =>
  countsUp(card) || card.visual !== undefined || (card.lines?.length ?? 0) > 0 || card.badge !== undefined || (card.grid?.length ?? 0) > 0;

/** Where the cover's motion starts: far enough in that the first frame, which apps use as the thumbnail, has its title. */
const COVER_START = 0.4;

/** A second of motion, then a hold: one drawing, or, with loops of `turn` drawings, as many as fill it, coming round again. */
function drawIn(shot: (progress: number) => Shot, hold: number, turn: number | null, start = 0): Frame[] {
  const last = MOTION_FRAMES - 1;
  const progress = (k: number) => (k >= last ? 1 : start + (1 - start) * easeOut(k / last));
  if (turn === null) return Array.from({ length: MOTION_FRAMES }, (_, k) => ({ shot: shot(progress(k)), frames: MOTION_HOLD + (k === last ? hold : 0) }));
  const shots: Shot[] = [];
  return Array.from({ length: MOTION_FRAMES + Math.ceil(hold / MOTION_HOLD) }, (_, k) => {
    shots.push(k - turn >= last ? shots[k - turn]! : { ...shot(progress(k)), cycles: k / turn });
    return { shot: shots[k]!, frames: Math.min(MOTION_HOLD, (MOTION_FRAMES * MOTION_HOLD + hold) - k * MOTION_HOLD) };
  });
}

/**
 * Every drawing of the video in order, cover first. A card that doesn't move is one held frame. In a Cover
 * Art deck everything moves, the cover too, and each side opens with its divider, as on the page.
 */
export function planVideo(cards: Card[], genre: Genre = 'mixed'): Frame[] {
  const kit = kitFor(genre);
  const turn = kit && cycleDraws(kit.tempo);
  const plan: Frame[] = kit ? drawIn((progress) => ({ kind: 'cover', progress }), COVER_FRAMES - MOTION_FRAMES * MOTION_HOLD, turn, COVER_START) : [{ shot: { kind: 'cover' }, frames: COVER_FRAMES }];
  let side: Side | null = null;
  for (const card of cards) {
    if (kit && card.side !== side) {
      const next: Side = card.side;
      side = next;
      plan.push(...drawIn((progress) => ({ kind: 'divider', side: next, progress }), DIVIDER_HOLD, turn));
    }
    if (!kit && !moves(card)) {
      plan.push({ shot: { kind: 'card', card, progress: 1 }, frames: MOTION_FRAMES * MOTION_HOLD + HOLD_FRAMES });
      continue;
    }
    plan.push(...drawIn((progress) => ({ kind: 'card', card, progress }), HOLD_FRAMES, turn));
  }
  return plan;
}

export const planSeconds = (plan: Frame[]) => plan.reduce((s, f) => s + f.frames, 0) / FPS;

/** ffmpeg from MERGETAPE_FFMPEG when set, else the first `ffmpeg` on PATH; null when there is none. */
export async function findFfmpeg(env: Record<string, string | undefined>): Promise<string | null> {
  const forced = env.MERGETAPE_FFMPEG?.trim();
  const name = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const candidates = forced ? [forced] : (env.PATH ?? '').split(delimiter).filter(Boolean).map((dir) => join(dir, name));
  for (const file of candidates) {
    try {
      await access(file, constants.X_OK);
      if ((await stat(file)).isFile()) return file;
    } catch {
      // Not here; try the next one.
    }
  }
  return null;
}

/** Drawings made side by side: painting runs off the main thread, so this keeps a few cores busy. */
const AT_ONCE = 8;

/** Runs ffmpeg with an argument list (never a shell) in `cwd`; resolves with its exit code and the end of stderr. */
export type FfmpegRunner = (bin: string, args: string[], cwd: string) => Promise<{ code: number; stderr: string }>;

export const runFfmpeg: FfmpegRunner = (bin, args, cwd) =>
  new Promise((done) => {
    let stderr = '';
    const child = spawn(bin, args, { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', (d: Buffer) => {
      stderr = (stderr + d.toString()).slice(-4000);
    });
    child.on('error', (err) => done({ code: -1, stderr: err.message }));
    child.on('close', (code) => done({ code: code ?? -1, stderr }));
  });

export class VideoError extends Error {}

export type VideoMeta = { displayName: string; year: number; genre?: Genre };

export type VideoDeps = {
  run?: FfmpegRunner;
  /** Draws one frame; injectable so tests can see exactly what each frame is drawn from. */
  draw?: (shot: Shot, cards: Card[], meta: VideoMeta) => Promise<Buffer>;
};

const drawShot: NonNullable<VideoDeps['draw']> = (shot, cards, meta) => {
  if (shot.kind === 'cover') return renderCoverPng(cards, meta, shot.progress, shot.cycles);
  if (shot.kind === 'divider') return renderDividerPng(shot.side, cards, kitFor(meta.genre ?? 'mixed')!, shot.progress, shot.cycles);
  return renderPng(shot.card, 'story', shot.progress, meta.genre, shot.cycles);
};

/** The ffmpeg arguments: the frame list in, H.264 yuv420p at a constant 30 fps out, ready to stream. */
export function ffmpegArgs(list: string, out: string): string[] {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'concat', '-i', list,
    '-vf', `fps=${FPS},format=yuv420p`, '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', '-an', out,
  ];
}

/**
 * Draws the frames into a temporary folder, encodes them with ffmpeg, and moves the video to `file`.
 * The folder is removed whatever happens; a failed encode leaves no partial file behind.
 * Takes only the built cards: what the page and PNGs show, after the sharing filter.
 */
export async function renderVideo(
  cards: Card[],
  meta: VideoMeta,
  file: string,
  ffmpeg: string,
  deps: VideoDeps = {},
): Promise<{ seconds: number; drawn: number }> {
  const plan = planVideo(cards, meta.genre);
  const dir = await mkdtemp(join(tmpdir(), 'mergetape-frames-'));
  try {
    // A drawing that comes round again is the same shot, drawn once. Neighbours that came out identical (a chart that has
    // finished, a headline that doesn't count) share a file too.
    const shots = [...new Set(plan.map((f) => f.shot))];
    const names = new Map<Shot, string>();
    let previous: { png: Buffer; name: string } | null = null;
    let drawn = 0;
    for (let at = 0; at < shots.length; at += AT_ONCE) {
      const batch = shots.slice(at, at + AT_ONCE);
      const pngs = await Promise.all(batch.map((shot) => (deps.draw ?? drawShot)(shot, cards, meta)));
      for (const [i, png] of pngs.entries()) {
        if (!previous?.png.equals(png)) {
          previous = { png, name: `f${String(drawn++).padStart(5, '0')}.png` };
          await writeFile(join(dir, previous.name), png);
        }
        names.set(batch[i]!, previous.name);
      }
    }
    const entries: { name: string; frames: number }[] = [];
    for (const f of plan) {
      const name = names.get(f.shot)!;
      if (entries.at(-1)?.name === name) entries.at(-1)!.frames += f.frames;
      else entries.push({ name, frames: f.frames });
    }
    // The concat demuxer ignores the last entry's duration unless the file is listed once more.
    const lines = ['ffconcat version 1.0', ...entries.flatMap((e) => [`file '${e.name}'`, `duration ${(e.frames / FPS).toFixed(6)}`]), `file '${entries.at(-1)!.name}'`];
    await writeFile(join(dir, 'frames.txt'), `${lines.join('\n')}\n`);
    const { code } = await (deps.run ?? runFfmpeg)(ffmpeg, ffmpegArgs('frames.txt', 'video.mp4'), dir);
    if (code !== 0) throw new VideoError(`ffmpeg exited with code ${code}`);
    // Copied in beside the target, then renamed: the target is either the old video or the whole new one.
    const partial = `${file}.partial`;
    try {
      await copyFile(join(dir, 'video.mp4'), partial);
      await rename(partial, file);
    } catch (err) {
      await rm(partial, { force: true });
      throw err;
    }
    return { seconds: planSeconds(plan), drawn };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
