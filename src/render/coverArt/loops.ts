import type { Loop, Node } from '../nodes.js';
import { DRAWS_A_SECOND } from '../timing.js';
import { box, withLoop, type Placed } from './parts.js';

/**
 * What keeps moving once a card has drawn itself in. Each loop says where a piece stands at a moment of its cycle. The
 * page's keyframes are read off these functions and the video's frames call them, so the two always agree.
 *
 * A cycle is a few beats at the kit's tempo, and every loop comes back to where it began, so the video draws one cycle
 * of a card and repeats it. Charts are only ever lit, never stretched or moved off their line: a paused frame is true.
 */
export type Tempo = { bpm: number; beats: number };
/** Moves are in artboard px, turns in degrees; `light` is how much of the piece shows. */
export type Pose = { x?: number; y?: number; turn?: number; scale?: number; light?: number };

const wave = (t: number) => Math.sin(t * 2 * Math.PI);
/** 1 at the middle of a short window, 0 outside it. */
const bump = (t: number, wide: number) => (t < wide ? (1 - Math.cos((t / wide) * 2 * Math.PI)) / 2 : 0);
const JITTER = [[0, 0, 0], [2, -1, 0.6], [-1, 2, -0.5], [1, 1, 0.4]] as const;
/** How far round the turning ones go in a cycle: a wheel with six spokes looks the same after a sixth of a turn, a reel with three holes after a third. */
const TURNS: Partial<Record<Loop, number>> = { spin: 360, rewind: -360, roll: 60, reel: 120 };

const POSES: Record<Loop, (t: number, beats: number) => Pose> = {
  spin: (t) => ({ turn: TURNS.spin! * t }),
  rewind: (t) => ({ turn: TURNS.rewind! * t }),
  roll: (t) => ({ turn: TURNS.roll! * t }),
  reel: (t) => ({ turn: TURNS.reel! * t }),
  thump: (t, beats) => ({ scale: 1 + 0.04 * Math.max(0, 1 - ((t * beats) % 1) / 0.4) ** 2 }),
  // One of a row taking its turn.
  step: (t) => ({ scale: 1 + 0.07 * bump(t, 0.3) }),
  shake: (t, beats) => { const b = (t * beats) % 1; return b < 0.07 ? { x: -5 } : b < 0.14 ? { x: 4 } : {}; },
  // Swung: a long way up, a short way down.
  bob: (t, beats) => { const s = ((t * beats) / 2) % 1; return { y: -9 * (s < 0.66 ? Math.sin((s / 0.66) * (Math.PI / 2)) : Math.cos(((s - 0.66) / 0.34) * (Math.PI / 2))) }; },
  float: (t) => ({ y: 9 * wave(t) }),
  drift: (t) => ({ x: 14 * wave(t), y: 10 * wave(t + 0.25) }),
  sway: (t) => ({ turn: 2.4 * wave(t) }),
  tick: (t, beats) => ({ turn: -24 + 24 * Math.cos(((t * beats) / 2) * 2 * Math.PI) }),
  jitter: (t) => { const [x, y, turn] = JITTER[Math.floor(t * 8) % JITTER.length]!; return { x, y, turn }; },
  breathe: (t) => ({ light: 0.86 + 0.14 * Math.cos(t * 2 * Math.PI), scale: 1 + 0.02 * wave(t) }),
  glow: (t) => ({ light: 0.91 + 0.09 * Math.cos(t * 2 * Math.PI) }),
  shimmer: (t) => ({ light: 1 - 0.3 * bump(t, 0.6) }),
  blink: (t) => ({ light: t < 0.5 ? 1 : 0.12 }),
  // Crossfader sweeping smoothly from left to right and back across a mix stripe (zero slope at turnaround).
  xfade: (t) => ({ x: -340 * Math.cos(t * 2 * Math.PI) }),
};
/** Loops that jump rather than glide. */
const JUMPS = new Set<Loop>(['shake', 'jitter', 'blink']);

const part = (t: number) => ((t % 1) + 1) % 1;
export const poseAt = (loop: Loop, cycles: number, phase: number, beats: number): Pose => POSES[loop](part(cycles + phase), beats);

/** How many drawings one cycle is in the video, and how long it is: the page uses the same length. */
export const cycleDraws = ({ bpm, beats }: Tempo) => Math.round((60 / bpm) * beats * DRAWS_A_SECOND);
export const cycleSeconds = (tempo: Tempo) => cycleDraws(tempo) / DRAWS_A_SECOND;

const round = (v: number, to = 100) => Math.round(v * to) / to;
/** A pose as a transform, `unit` putting a length in the output's own units. */
export function transformOf({ x = 0, y = 0, turn = 0, scale = 1 }: Pose, unit: (px: number) => string): string {
  return [x || y ? `translate(${unit(round(x))}, ${unit(round(y))})` : '', turn ? `rotate(${round(turn)}deg)` : '', scale !== 1 ? `scale(${round(scale, 1000)})` : ''].filter(Boolean).join(' ');
}

/** Words that keep moving, held in a box so they turn and grow about their own middle. */
export function moving(p: Placed, loop: Loop, phase = 0): Node {
  const inside = p.nodes.map((x) => ({ ...x, props: { ...x.props, style: { ...x.props.style, left: round((x.props.style!.left as number) - p.x), top: round((x.props.style!.top as number) - p.y) } } }));
  return withLoop(box(p.x, p.y, p.width, p.bottom - p.y, {}, inside), loop, phase);
}

/** The page's keyframes for a kit, sampled from the same poses the video draws. Only the loops its cards use. */
export function loopCss(tempo: Tempo, used: Loop[]): string {
  const seconds = cycleSeconds(tempo);
  const frames = [...new Set(used)].sort().map((loop) => {
    const turning = TURNS[loop];
    const steps = turning ? 1 : JUMPS.has(loop) ? tempo.beats * 14 : cycleDraws(tempo);
    let last = '';
    const stops = Array.from({ length: steps + 1 }, (_, i) => {
      const pose = turning ? { turn: turning * i } : POSES[loop](i === steps ? 0 : i / steps, tempo.beats);
      const css = `transform:${transformOf(pose, (v) => `calc(${v}*var(--u))`) || 'none'}${pose.light === undefined ? '' : `;opacity:${round(pose.light, 1000)}`}`;
      const same = JUMPS.has(loop) && css === last && i < steps;
      last = css;
      return same ? '' : `${round((i / steps) * 100)}%{${css}}`;
    }).join('');
    return `@keyframes lp-${loop}{${stops}} section.on [data-loop=${loop}]{animation:lp-${loop} ${round(seconds, 1000)}s ${JUMPS.has(loop) ? 'step-end' : 'linear'} var(--from,0s) infinite}`;
  });
  return frames.join('\n');
}

/** Every loop in a tree of nodes. */
export const loopsIn = (nodes: Node[]): Loop[] => nodes.flatMap((x) => [...(x.props.loop ? [x.props.loop] : []), ...(Array.isArray(x.props.children) ? loopsIn(x.props.children as Node[]) : [])]);
