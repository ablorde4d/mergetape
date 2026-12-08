import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCards, type Card } from '../src/cards.js';
import { main } from '../src/cli.js';
import type { Child, Node } from '../src/render/nodes.js';
import {
  COVER_FRAMES, DIVIDER_HOLD, ffmpegArgs, findFfmpeg, FPS, HOLD_FRAMES, MOTION_FRAMES, moves, planSeconds, planVideo, renderVideo, type FfmpegRunner, type Shot,
} from '../src/render/video.js';
import { visualNode } from '../src/render/visuals.js';
import { filterStats } from '../src/share.js';
import type { YearStats } from '../src/stats.js';
import { sensitiveStats } from './fixtures/stats.js';
import { makeRepo } from './helpers/fixtureRepo.js';

const meta = { displayName: 'Ada Example', year: 2026 };
const deck = buildCards(filterStats(sensitiveStats(), 'minimal', { showSpend: true }), { displayName: 'Ada Example', drop: [], cards: 'all' });
const base = { side: 'A' as const, tag: 'SIDE A · 2026', command: '$ x', caption: 'c', footer: 'f', hash: 'abc1234' };
const still: Card = { ...base, id: 'biggest-day', label: 'HIT SINGLE', big: 'Mar 14' };
const moving: Card = { ...base, id: 'hero', label: 'THE SINGLE', big: '1,234', visual: { kind: 'bars', bars: [{ value: 3 }, { value: 9, accent: true }] } };

describe('planVideo', () => {
  it('opens on a moving cover, inserts a divider before each side, and draws motion plus loops per card', () => {
    const plan = planVideo([moving, still]);
    expect(plan[0]!.shot).toMatchObject({ kind: 'cover', progress: 0.4, cycles: 0 });
    const cardFrames = plan.filter((f) => f.shot.kind === 'card' && f.shot.card === moving);
    expect(cardFrames[0]!.shot).toMatchObject({ kind: 'card', progress: 0, cycles: 0 });
    expect(cardFrames[MOTION_FRAMES - 1]!.shot).toMatchObject({ kind: 'card', progress: 1 });
    for (let k = 1; k < MOTION_FRAMES; k++) expect(cardFrames[k]!.shot.progress!).toBeGreaterThan(cardFrames[k - 1]!.shot.progress!);
    expect(plan.some((f) => f.shot.kind === 'divider' && f.shot.side === 'A')).toBe(true);
    expect(FPS).toBe(30);
    // Cover + 1 side divider + 2 cards.
    expect(planSeconds(plan)).toBeCloseTo((COVER_FRAMES + (MOTION_FRAMES * 2 + DIVIDER_HOLD) + 2 * (MOTION_FRAMES * 2 + HOLD_FRAMES)) / FPS, 5);
  });

  it('a ten-card deck has the planned length and repeats loop drawings instead of growing without bound', () => {
    const ten = deck.slice(0, 10);
    const sides = new Set(ten.map((c) => c.side)).size;
    expect(planSeconds(planVideo(ten))).toBeCloseTo((COVER_FRAMES + sides * (MOTION_FRAMES * 2 + DIVIDER_HOLD) + 10 * (MOTION_FRAMES * 2 + HOLD_FRAMES)) / FPS, 5);
    const unique = new Set(planVideo(ten).map((f) => f.shot)).size;
    expect(unique).toBeLessThan(planVideo(ten).length);
  });

  it('knows which cards move: counted headlines, charts, list rows', () => {
    expect(moves(moving)).toBe(true);
    expect(moves(still)).toBe(false);
    expect(moves({ ...still, lines: [{ text: 'x' }] })).toBe(true);
    expect(moves({ ...still, id: 'credits', big: '42 Wallaby' })).toBe(false);
  });
});

type Tree = Node;
const kids = (n: Tree): Tree[] => {
  const c = n.props.children;
  return (Array.isArray(c) ? c : c === undefined ? [] : [c]).filter((k: Child): k is Tree => typeof k === 'object');
};
const walk = (n: Tree): Tree[] => [n, ...kids(n).flatMap(walk)];
const pct = (w: unknown) => Number(String(w).replace('%', ''));

/** What a partly drawn chart shows, per animated piece, in units that only grow: heights, fill widths, dots, coloured bar parts. */
function measure(n: Tree) {
  const nodes = walk(n);
  return {
    grow: nodes.filter((x) => x.props.anim === 'grow').map((x) => Number(x.props.style!.height)),
    fill: nodes.filter((x) => x.props.anim === 'fill').map((x) => pct(x.props.style!.width)),
    pop: nodes.filter((x) => x.props.anim === 'pop').length,
    sweep: nodes.filter((x) => x.props.anim === 'sweep').map((x) => kids(x).filter((k) => k.props.style?.backgroundColor && k.props.style.flexGrow !== undefined).map((k) => Number(k.props.style!.flexGrow))),
    fade: nodes.filter((x) => x.props.anim === 'fade').map((x) => (x.props.style!.opacity === undefined ? 1 : Number(x.props.style!.opacity))),
  };
}

describe('charts drawn partway, for motion frames', () => {
  const box = { width: 904, height: 700, text: 30 };
  const visuals = deck.filter((c) => c.visual).map((c) => [c.id, c.visual!] as const);

  it('covers every kind of chart in the deck', () => {
    expect(new Set(visuals.map(([, v]) => v.kind))).toEqual(
      new Set(['bars', 'clock', 'dots', 'invoice', 'meters', 'notes', 'poster', 'split', 'stacked', 'timeline']),
    );
  });

  it('never passes the finished chart, only grows, and is the finished chart at 1', () => {
    for (const [id, v] of visuals) {
      const final = measure(visualNode(v, box));
      expect(visualNode(v, box, 1), id).toEqual(visualNode(v, box));
      let prev = measure(visualNode(v, box, 0));
      for (let k = 1; k <= 20; k++) {
        const now = measure(visualNode(v, box, k / 20));
        now.grow.forEach((h, i) => { expect(h, id).toBeLessThanOrEqual(final.grow[i]!); expect(h, id).toBeGreaterThanOrEqual(prev.grow[i]!); });
        now.fill.forEach((w, i) => { expect(w, id).toBeLessThanOrEqual(final.fill[i]!); expect(w, id).toBeGreaterThanOrEqual(prev.fill[i]!); });
        expect(now.pop, id).toBeLessThanOrEqual(final.pop);
        expect(now.pop, id).toBeGreaterThanOrEqual(prev.pop);
        now.sweep.forEach((parts, r) => parts.forEach((g, i) => expect(g, id).toBeLessThanOrEqual(final.sweep[r]![i]! + 1e-9)));
        now.fade.forEach((o, i) => expect(o, id).toBeGreaterThanOrEqual(prev.fade[i]!));
        prev = now;
      }
      expect(prev, id).toEqual(final);
      // Finished sweep bars hold only their coloured parts: the see-through rest is gone at 1.
      for (const r of walk(visualNode(v, box)).filter((x) => x.props.anim === 'sweep')) {
        expect(kids(r).every((k) => k.props.style?.backgroundColor), id).toBe(true);
      }
    }
  });

  it('starts from nothing drawn, and keeps the finished layout (dot size) while drawing', () => {
    const bars = measure(visualNode(moving.visual!, box, 0));
    expect(bars.grow.every((h) => h === 3)).toBe(true);
    const dots = deck.find((c) => c.visual?.kind === 'dots')!.visual!;
    const size = (n: Tree) => walk(n).find((x) => x.props.anim === 'pop')!.props.style!.width;
    expect(size(visualNode(dots, box, 0.3))).toBe(size(visualNode(dots, box)));
    expect(measure(visualNode(dots, box, 0)).pop).toBe(0);
  });
});

describe('findFfmpeg', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mergetape-ffmpeg-'));
  const exe = join(dir, 'bin', 'ffmpeg');
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'plain'));
  writeFileSync(exe, '#!/bin/sh\n');
  chmodSync(exe, 0o755);
  writeFileSync(join(dir, 'plain', 'ffmpeg'), 'not executable');

  it('takes MERGETAPE_FFMPEG first, then the first executable ffmpeg on PATH; none is null', async () => {
    expect(await findFfmpeg({ PATH: `${join(dir, 'plain')}:${join(dir, 'bin')}` })).toBe(exe);
    expect(await findFfmpeg({ PATH: join(dir, 'plain') })).toBeNull();
    expect(await findFfmpeg({})).toBeNull();
    expect(await findFfmpeg({ MERGETAPE_FFMPEG: exe, PATH: '' })).toBe(exe);
    expect(await findFfmpeg({ MERGETAPE_FFMPEG: join(dir, 'nope'), PATH: join(dir, 'bin') })).toBeNull();
    expect(await findFfmpeg({ MERGETAPE_FFMPEG: join(dir, 'bin'), PATH: '' })).toBeNull();
  });
});

/** A stand-in ffmpeg that writes a small file as the video, and remembers how it was called. */
function fakeFfmpeg(code = 0) {
  const calls: { bin: string; args: string[]; cwd: string; list: string }[] = [];
  const run: FfmpegRunner = async (bin, args, cwd) => {
    calls.push({ bin, args, cwd, list: readFileSync(join(cwd, args[args.indexOf('-i') + 1]!), 'utf8') });
    if (code === 0) writeFileSync(join(cwd, args.at(-1)!), 'fake mp4');
    return { code, stderr: code ? 'boom at /some/path' : '' };
  };
  return { run, calls };
}
/** Draws a distinct tiny buffer per shot, so tests don't spend time in satori. */
const fakeDraw = () => {
  const shots: Shot[] = [];
  return { shots, draw: async (s: Shot) => (shots.push(s), Buffer.from(`${shots.length}`)) };
};

describe('renderVideo', () => {
  it('hands ffmpeg an argument list (no shell) and a frame list whose durations add up, the last file listed twice', async () => {
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-video-')), 'v.mp4');
    const ff = fakeFfmpeg();
    const r = await renderVideo([moving, still], meta, out, '/opt/ffmpeg', { run: ff.run, draw: fakeDraw().draw });
    expect(readFileSync(out, 'utf8')).toBe('fake mp4');
    expect(r.seconds).toBeCloseTo(planSeconds(planVideo([moving, still])), 5);
    const [call] = ff.calls;
    expect(call!.bin).toBe('/opt/ffmpeg');
    expect(call!.args).toEqual(ffmpegArgs('frames.txt', 'video.mp4'));
    expect(call!.args.join(' ')).toMatch(/-f concat -i frames\.txt -vf fps=30,format=yuv420p -r 30 -c:v libx264 .* -pix_fmt yuv420p -movflags \+faststart -an video\.mp4/);
    const lines = call!.list.trim().split('\n');
    expect(lines[0]).toBe('ffconcat version 1.0');
    const total = lines.filter((l) => l.startsWith('duration ')).reduce((s, l) => s + Number(l.slice(9)), 0);
    expect(total).toBeCloseTo(r.seconds, 3);
    expect(lines.at(-1)).toBe(lines.at(-3));
    expect(existsSync(call!.cwd)).toBe(false);
  });

  it('draws identical frames once and holds them longer', async () => {
    const ff = fakeFfmpeg();
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-video-')), 'v.mp4');
    const r = await renderVideo([moving], meta, out, 'ffmpeg', { run: ff.run, draw: async () => Buffer.from('same') });
    expect(r.drawn).toBe(1);
    expect(ff.calls[0]!.list).toContain(`duration ${(planSeconds(planVideo([moving]))).toFixed(6)}`);
  });

  it('a failed encode throws, leaves no video or partial file, and removes the frames folder', async () => {
    const ff = fakeFfmpeg(1);
    const dir = mkdtempSync(join(tmpdir(), 'mergetape-video-'));
    await expect(renderVideo([moving], meta, join(dir, 'v.mp4'), 'ffmpeg', { run: ff.run, draw: fakeDraw().draw })).rejects.toThrow(/code 1/);
    expect(existsSync(join(dir, 'v.mp4'))).toBe(false);
    expect(existsSync(join(dir, 'v.mp4.partial'))).toBe(false);
    expect(existsSync(ff.calls[0]!.cwd)).toBe(false);
  });

  it('takes only built cards: never the raw stats', async () => {
    const raw = sensitiveStats() as YearStats;
    // @ts-expect-error The video is drawn from Card[] (built from Shareable stats), never from YearStats.
    await expect(renderVideo(raw, meta, '/dev/null', 'ffmpeg', { run: fakeFfmpeg(1).run, draw: fakeDraw().draw })).rejects.toThrow();
  });
});

const ffmpegHere = await findFfmpeg(process.env);
const ffprobe = ffmpegHere ? join(ffmpegHere, '..', 'ffprobe') : null;

describe.skipIf(!ffmpegHere || !ffprobe || !existsSync(ffprobe))('a real encode', () => {
  it('makes a 1080×1920 H.264 yuv420p video of the planned length from two cards', async () => {
    const two = deck.filter((c) => c.id === 'hero' || c.id === 'credits');
    expect(two).toHaveLength(2);
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-video-real-')), 'mergetape-2026.mp4');
    const r = await renderVideo(two, meta, out, ffmpegHere!);
    const probe = JSON.parse(execFileSync(ffprobe!, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,pix_fmt,r_frame_rate:format=duration', '-of', 'json', out], { encoding: 'utf8' })) as {
      streams: { codec_name: string; width: number; height: number; pix_fmt: string; r_frame_rate: string }[]; format: { duration: string };
    };
    expect(probe.streams[0]).toEqual({ codec_name: 'h264', width: 1080, height: 1920, pix_fmt: 'yuv420p', r_frame_rate: '30/1' });
    expect(r.seconds).toBeCloseTo(planSeconds(planVideo(two)), 5);
    expect(Math.abs(Number(probe.format.duration) - r.seconds)).toBeLessThan(0.1);
  });
});

describe('the run and the MP4', () => {
  const ada = { author: 'Ada Example', email: 'ada@example.com' };
  const repo = makeRepo([
    { ...ada, date: '2026-03-01T10:00:00+00:00', message: 'feat: one', files: { 'a.ts': '1' } },
    { ...ada, date: '2026-03-02T10:00:00+00:00', message: 'feat: two', files: { 'b.ts': '1' } },
  ]);
  const capture = () => {
    let out = '';
    let err = '';
    return { io: { stdout: { write: (s: string) => ((out += s), true) }, stderr: { write: (s: string) => ((err += s), true) } }, get out() { return out; }, get err() { return err; } };
  };
  const run = async (extra: string[], env: Record<string, string>, video: NonNullable<Parameters<typeof main>[3]>['video']) => {
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-video-run-')), 'o');
    mkdirSync(out);
    writeFileSync(join(out, 'mergetape-2026.mp4'), 'an older video');
    const c = capture();
    const code = await main(['--repo', await repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', out, ...extra], env, c.io, { video });
    return { code, c, out, mp4: join(out, 'mergetape-2026.mp4') };
  };

  it('no ffmpeg: one line saying how to install it, the run still succeeds, and an older video is removed', async () => {
    let asked = 0;
    const r = await run([], {}, { find: async () => (asked++, null) });
    expect(r.code).toBe(0);
    expect(asked).toBe(1);
    expect(r.c.out).toContain('MP4 skipped: install ffmpeg (brew install ffmpeg / apt install ffmpeg)');
    expect(r.c.err).toBe('');
    expect(existsSync(join(r.out, 'index.html'))).toBe(true);
    expect(existsSync(r.mp4)).toBe(false);
  });

  it('no ffmpeg with MERGETAPE_FFMPEG set says that file is the problem', async () => {
    const r = await run([], { MERGETAPE_FFMPEG: '/nowhere/ffmpeg' }, undefined);
    expect(r.code).toBe(0);
    expect(r.c.out).toContain('MP4 skipped: MERGETAPE_FFMPEG is not an executable file');
  });

  it('--no-video never looks for ffmpeg, says so, and removes an older video', async () => {
    let asked = 0;
    const r = await run(['--no-video'], {}, { find: async () => (asked++, '/bin/ffmpeg') });
    expect(r.code).toBe(0);
    expect(asked).toBe(0);
    expect(r.c.out).toContain('MP4: off (--no-video)');
    expect(existsSync(r.mp4)).toBe(false);
  });

  it('a failing ffmpeg is a generic line (none of its output), the run succeeds, and nothing is left behind', async () => {
    const ff = fakeFfmpeg(1);
    const r = await run([], {}, { find: async () => '/bin/ffmpeg', run: ff.run, draw: fakeDraw().draw });
    expect(r.code).toBe(0);
    expect(r.c.out).toMatch(/^MP4 skipped: ffmpeg could not encode it \(run again with --no-video to skip it\)$/m);
    expect(r.c.out + r.c.err).not.toContain('boom');
    expect(existsSync(r.mp4)).toBe(false);
    expect(existsSync(ff.calls[0]!.cwd)).toBe(false);
  });

  it('with ffmpeg: writes <out>/mergetape-<year>.mp4 from the cover and the same cards as the page, and says where', async () => {
    const ff = fakeFfmpeg();
    const d = fakeDraw();
    let cards: Card[] = [];
    const out = join(mkdtempSync(join(tmpdir(), 'mergetape-video-run-')), 'o');
    const c = capture();
    const code = await main(['--repo', await repo, '--year', '2026', '--email', 'ada@example.com', '--no-github', '--no-agents', '--out', out], {}, c.io, {
      video: { find: async () => '/bin/ffmpeg', run: ff.run, draw: d.draw }, onCards: (k) => (cards = k),
    });
    expect(code).toBe(0);
    expect(readFileSync(join(out, 'mergetape-2026.mp4'), 'utf8')).toBe('fake mp4');
    expect(c.out).toMatch(/Wrote .*mergetape-2026\.mp4 \(\d+ s, 1080×1920\) for Stories and Reels/);
    expect(c.err).toContain('Making the MP4');
    expect(d.shots[0]).toEqual({ kind: 'cover', progress: 0.4, cycles: 0 });
    const drawn = [...new Set(d.shots.flatMap((s) => (s.kind === 'card' ? [s.card] : [])))];
    expect(drawn).toEqual(cards);
  });
});
