import type { Node } from '../nodes.js';

/**
 * Cover Art in motion, for the video: each piece's `anim` (the same tags the page animates with CSS) as it
 * stands at `progress`, 0 to 1 over the first second. Bars, meters, numbers and stickers draw themselves in
 * from the scene, so only the rest is moved here. At 1 the scene is left exactly as drawn.
 */
/** 90 beats a minute: one and a half in the opening second. */
const BEATS = 1.5;
const round = (v: number) => Math.round(v * 1000) / 1000;

export function inMotion(nodes: Node[], progress: number): Node[] {
  if (progress >= 1) return nodes;
  const p = Math.max(0, progress);
  let fades = 0;
  const count = (list: Node[]): number => list.reduce((n, x) => n + Number(x.props.anim === 'fade') + (Array.isArray(x.props.children) ? count(x.props.children as Node[]) : 0), 0);
  const total = Math.max(1, count(nodes));
  const move = (node: Node): Node => {
    const style = { ...node.props.style };
    const also = (t: string) => { style.transform = [style.transform, t].filter(Boolean).join(' '); };
    const anim = node.props.anim;
    if (anim === 'rise') {
      also(`translateY(${round(70 * (1 - p))}px)`);
      // A title is a stack of copies, which would show through each other half faded: it is there or it isn't.
      style.opacity = p < 0.05 ? 0 : 1;
    } else if (anim === 'flicker') {
      // A neon sign catching: it stays put, and is never fully off, so the first frame has its title.
      style.opacity = p < 0.08 ? 0.45 : p < 0.16 ? 1 : p < 0.26 ? 0.55 : 1;
    } else if (anim === 'slide') {
      // In from the side, quick then slow: it never crosses the line below.
      also(`translateX(${round(-64 * (1 - p) ** 3)}px)`);
    } else if (anim === 'thump') {
      also(`scale(${round(1 + 0.1 * (1 - ((p * BEATS) % 1)) ** 2 * (1 - p))})`);
    } else if (anim === 'spin') {
      also(`rotate(${round(-150 * (1 - p))}deg)`);
    } else if (anim === 'fade') {
      // One after another, the last one done as the second ends.
      style.opacity = round(Math.min(1, Math.max(0, p * 2 - fades++ / total)));
    }
    const kids = node.props.children;
    return { ...node, props: { ...node.props, style, ...(Array.isArray(kids) ? { children: (kids as Node[]).map(move) } : {}) } };
  };
  return nodes.map(move);
}
