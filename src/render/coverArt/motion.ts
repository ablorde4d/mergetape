import type { Node } from '../nodes.js';
import { poseAt, transformOf } from './loops.js';

/**
 * Cover Art in motion, for the video: each piece's `anim` (the same tags the page animates with CSS) as it
 * stands at `progress`, 0 to 1 over the first second. Bars, meters, numbers and stickers draw themselves in
 * from the scene, so only the rest is moved here. `clock` adds each piece's loop, running from the first frame so nothing
 * jumps when the entrance ends. At 1 and with no clock the scene is left exactly as drawn.
 */
export type Clock = { cycles: number; beats: number };
const round = (v: number) => Math.round(v * 1000) / 1000;

export function inMotion(nodes: Node[], progress: number, clock?: Clock): Node[] {
  if (progress >= 1 && !clock) return nodes;
  const p = Math.min(1, Math.max(0, progress));
  let fades = 0;
  const count = (list: Node[]): number => list.reduce((n, x) => n + Number(x.props.anim === 'fade') + (Array.isArray(x.props.children) ? count(x.props.children as Node[]) : 0), 0);
  const total = Math.max(1, count(nodes));
  const move = (node: Node): Node => {
    const style = { ...node.props.style };
    const also = (t: string) => { style.transform = [style.transform, t].filter(Boolean).join(' '); };
    const anim = node.props.anim;
    if (p >= 1) {
      // Arrived: only the loop is left.
    } else if (anim === 'rise') {
      also(`translateY(${round(70 * (1 - p))}px)`);
      // A title is a stack of copies, which would show through each other half faded: it is there or it isn't.
      style.opacity = p < 0.05 ? 0 : 1;
    } else if (anim === 'flicker') {
      // A neon sign catching: it stays put, and is never fully off, so the first frame has its title.
      style.opacity = p < 0.08 ? 0.45 : p < 0.16 ? 1 : p < 0.26 ? 0.55 : 1;
    } else if (anim === 'slide') {
      // In from the side, quick then slow: it never crosses the line below.
      also(`translateX(${round(-64 * (1 - p) ** 3)}px)`);
    } else if (anim === 'spin') {
      also(`rotate(${round(-150 * (1 - p))}deg)`);
    } else if (anim === 'fade') {
      // One after another, the last one done as the second ends.
      style.opacity = round(Math.min(1, Math.max(0, p * 2 - fades++ / total)));
    }
    if (clock && node.props.loop) {
      const pose = poseAt(node.props.loop, clock.cycles, node.props.phase ?? 0, clock.beats);
      // The loop moves the piece as a whole, whatever its own tilt: it goes first.
      style.transform = [transformOf(pose, (v) => `${v}px`), style.transform].filter(Boolean).join(' ') || undefined;
      if (pose.light !== undefined) style.opacity = round(((style.opacity as number | undefined) ?? 1) * pose.light);
      if (style.transform === undefined) delete style.transform;
    }
    const kids = node.props.children;
    return { ...node, props: { ...node.props, style, ...(Array.isArray(kids) ? { children: (kids as Node[]).map(move) } : {}) } };
  };
  return nodes.map(move);
}
