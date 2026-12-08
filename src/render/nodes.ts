/**
 * A tiny element tree in the shape satori takes (type, props.style, props.children). The PNG
 * renderer hands it to satori; the HTML page serialises the same tree with `toHtml`, so a visual is
 * drawn once for both.
 */
export type Child = Node | string;
export type Node = {
  type: string;
  /** `anim` names how the page animates this element (a `data-anim` attribute); satori ignores it.
   * `hidden` marks a decorative copy and `count` a number that counts up; `shadow` is that number's second ink as CSS: the page
   * draws it instead of the copy, so the two can't fall out of step. `label` is what a screen
   * reader says for a piece made of many bits of text. All for the Cover Art page.
   * `loop` is what the piece keeps doing, and `phase` how far round it starts, on the page and in the video. */
  props: { style?: Record<string, unknown>; src?: string; width?: number; height?: number; anim?: Anim; hidden?: boolean; count?: boolean; shadow?: string; label?: string; loop?: Loop; phase?: number; children?: Child[] | Child };
};

/** The page's motions: bars grow up, fills grow right, bars sweep in, dots pop, rows fade in, stamps slam in. */
export type Anim = 'grow' | 'fill' | 'sweep' | 'pop' | 'fade' | 'stamp' | 'rise' | 'slap' | 'spin' | 'flicker' | 'slide';
/** What a Cover Art piece keeps doing once it's there; coverArt/loops.ts says how each one moves. */
export type Loop = 'spin' | 'roll' | 'reel' | 'rewind' | 'thump' | 'step' | 'shake' | 'bob' | 'float' | 'drift' | 'sway' | 'tick' | 'jitter' | 'breathe' | 'glow' | 'shimmer' | 'blink' | 'xfade';
export const animated = (anim: Anim, node: Node): Node => ({ ...node, props: { ...node.props, anim } });

export const el = (type: string, style: Record<string, unknown>, children?: Child[] | Child): Node => ({ type, props: { style, children } });
export const row = (style: Record<string, unknown>, children: Child[]) => el('div', { display: 'flex', flexDirection: 'row', ...style }, children);
export const col = (style: Record<string, unknown>, children: Child[]) => el('div', { display: 'flex', flexDirection: 'column', ...style }, children);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** CSS properties that take a bare number; every other number is in px. */
const UNITLESS = new Set(['flexGrow', 'flexShrink', 'opacity', 'lineHeight', 'fontWeight', 'zIndex']);

/**
 * The tree as HTML with inline styles. `colors` maps literal colours to CSS expressions, so the page
 * can swap THEME values for its variables (and follow dark mode).
 */
export function toHtml(node: Child, colors: Record<string, string> = {}): string {
  if (typeof node === 'string') return esc(node);
  const css = Object.entries(node.props.style ?? {})
    .map(([k, v]) => {
      let value = typeof v === 'number' && !UNITLESS.has(k) ? `${v}px` : String(v);
      for (const [from, to] of Object.entries(colors)) value = value.split(from).join(to);
      return `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${value}`;
    })
    .join(';');
  const kids = node.props.children;
  const inner = (Array.isArray(kids) ? kids : kids === undefined ? [] : [kids]).map((k) => toHtml(k, colors)).join('');
  const anim = node.props.anim ? ` data-anim="${esc(node.props.anim)}"` : '';
  return `<${node.type}${anim}${css ? ` style="${esc(css)}"` : ''}>${inner}</${node.type}>`;
}
