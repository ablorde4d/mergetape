import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, copyFile, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import type { Card, Side } from '../cards.js';
import type { Genre } from '../genres.js';
import { countsUp } from './countUp.js';
import { kitFor } from './coverArt/kit.js';
import { renderCoverPng, renderDividerPng, renderPng } from './png.js';

/**
 * The deck as a 1080×1920 MP4 for Stories and Reels: the cover, then each card drawing in for about a
 * second (the page's count-up and charts, as frames) and holding. Frames come from the PNG renderer, so
 * the video shows exactly what the cards show. Only distinct frames are drawn; ffmpeg holds each one
 * for its duration, so the work grows with the number of cards, not the seconds.
 */
export const FPS = 30;
/** Motion frames per card, each held two video frames: one second at 15 drawings a second. */
export const MOTION_FRAMES = 15;
const MOTION_HOLD = 2;
/** Video frames the finished card holds after its motion, and the cover holds. */
export const HOLD_FRAMES = 75;
export const COVER_FRAMES = 75;
/** Video frames a Cover Art side divider holds after its motion. */
export const DIVIDER_HOLD = 24;

export type Shot = { kind: 'cover'; progress?: number } | { kind: 'divider'; side: Side; progress: number } | { kind: 'card'; card: Card; progress: number };
/** One drawing and how many video frames (at FPS) it stays on screen. */
export type Frame = { shot: Shot; frames: number };

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Whether a card has anything to draw in: a headline that counts up, a chart, list rows, grid, or badge. */
export const moves = (card: Card) =>
  countsUp(card) || card.visual !== undefined || (card.lines?.length ?? 0) > 0 || card.badge !== undefined || (card.grid?.length ?? 0) > 0;

/** Where the cover's motion starts: far enough in that the first frame, which apps use as the thumbnail, has its title. */
const COVER_START = 0.4;

/** A second of motion, then a hold. */
const drawIn = (shot: (progress: number) => Shot, hold: number, start = 0): Frame[] =>
  Array.from({ length: MOTION_FRAMES }, (_, k) => {
    const last = k === MOTION_FRAMES - 1;
    return { shot: shot(last ? 1 : start + (1 - start) * easeOut(k / (MOTION_FRAMES - 1))), frames: MOTION_HOLD + (last ? hold : 0) };
  });

/**
 * Every drawing of the video in order, cover first. A card that doesn't move is one held frame. In a Cover
 * Art deck everything moves, the cover too, and each side opens with its divider, as on the page.
 */
export function planVideo(cards: Card[], genre: Genre = 'mixed'): Frame[] {
  const kit = kitFor(genre) !== null;
  const plan: Frame[] = kit ? drawIn((progress) => ({ kind: 'cover', progress }), COVER_FRAMES - MOTION_FRAMES * MOTION_HOLD, COVER_START) : [{ shot: { kind: 'cover' }, frames: COVER_FRAMES }];
  let side: Side | null = null;
  for (const card of cards) {
    if (kit && card.side !== side) {
      const next: Side = card.side;
      side = next;
      plan.push(...drawIn((progress) => ({ kind: 'divider', side: next, progress }), DIVIDER_HOLD));
    }
    if (!kit && !moves(card)) {
      plan.push({ shot: { kind: 'card', card, progress: 1 }, frames: MOTION_FRAMES * MOTION_HOLD + HOLD_FRAMES });
      continue;
    }
    plan.push(...drawIn((progress) => ({ kind: 'card', card, progress }), HOLD_FRAMES));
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
  if (shot.kind === 'cover') return renderCoverPng(cards, meta, shot.progress);
  if (shot.kind === 'divider') return renderDividerPng(shot.side, cards, kitFor(meta.genre ?? 'mixed')!, shot.progress);
  return renderPng(shot.card, 'story', shot.progress, meta.genre);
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
    // Consecutive identical drawings (a chart that has finished, a headline that doesn't count) share one file.
    const entries: { name: string; frames: number }[] = [];
    let previous: Buffer | null = null;
    for (const f of plan) {
      const png = await (deps.draw ?? drawShot)(f.shot, cards, meta);
      if (previous && png.equals(previous)) {
        entries[entries.length - 1]!.frames += f.frames;
        continue;
      }
      const name = `f${String(entries.length).padStart(5, '0')}.png`;
      await writeFile(join(dir, name), png);
      entries.push({ name, frames: f.frames });
      previous = png;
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
    return { seconds: planSeconds(plan), drawn: entries.length };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
