import type { Visual } from '../cards.js';
import { animated, col, el, row, type Child, type Node } from './nodes.js';
import { THEME, type Theme } from './theme.js';

const MONO = 'JetBrains Mono';
const SERIF = 'Source Serif 4';
const tintsFor = (t: Theme) => [t.ink, t.blue, t.accent, t.shades[2], t.scope] as const;
const tonesFor = (t: Theme) => [t.accent, t.ink, t.blue, t.scope, t.brown] as const;

/** One clearly different colour per class from the default palette; the first (plan) in ink. */
export const TINTS = tintsFor(THEME);

/**
 * Sizes for one visual: `width` and `height` in px, `text` the mono label size. Horizontal sizes are
 * flex shares or percentages, so the same tree also fits a narrower HTML page.
 */
export type VisualBox = { width: number; height: number; text: number };

/**
 * How far piece `i` of `n` has drawn in when the whole chart is at `p` (0–1): pieces start one after
 * another over the first half and each takes the rest. Every piece is done at p = 1.
 */
export function stagger(p: number, i: number, n: number, spread = 0.5): number {
  if (p >= 1) return 1;
  const start = n > 1 ? (spread * i) / (n - 1) : 0;
  return Math.max(0, Math.min(1, (Math.max(0, p) - start) / (1 - spread)));
}

/** Opacity for a piece fading in; nothing at all once it is fully in, so p = 1 draws the plain chart. */
const fade = (t: number) => (t >= 1 ? {} : { opacity: Math.round(t * 100) / 100 });

const label = (text: string, size: number, color: string, style: Record<string, unknown> = {}) =>
  el('div', { display: 'flex', fontFamily: MONO, fontSize: size, lineHeight: 1.2, color, ...style }, text);

/** Columns on a baseline, labels underneath. Zero bars keep a thin stub so the rhythm stays visible. */
function bars(v: Extract<Visual, { kind: 'bars' }>, box: VisualBox, p: number, t: Theme): Node {
  const max = Math.max(1, ...v.bars.map((b) => b.value));
  const labelled = v.bars.some((b) => b.label);
  const plotH = box.height - (labelled ? box.text * 1.2 + 10 : 0);
  const gap = v.bars.length > 30 ? 3 : v.bars.length > 14 ? 6 : 14;
  return col({ width: '100%', height: box.height }, [
    row({ width: '100%', height: plotH, alignItems: 'flex-end', gap, borderBottom: `2px solid ${t.rule}` },
      v.bars.map((b, i) => animated('grow', el('div', {
        display: 'flex', flexGrow: 1, flexBasis: 0,
        // Heights come from the final values, so a bar never passes its own end height.
        height: Math.max(3, Math.round((b.value / max) * (plotH - 4) * stagger(p, i, v.bars.length))),
        backgroundColor: b.accent ? t.accent : b.value === 0 ? t.shades[1] : t.shades[3],
      }))),
    ),
    ...(labelled
      ? [row({ width: '100%', gap, marginTop: 8 }, v.bars.map((b) =>
          el('div', { display: 'flex', flexGrow: 1, flexBasis: 0, justifyContent: 'center', overflow: 'visible' },
            b.label ? [label(b.label, box.text, b.accent ? t.accent : t.brown)] : []),
        ))]
      : []),
  ]);
}

/** The most dots drawn; past it the legend still gives the real counts. */
const MAX_DOTS = 160;

function dots(v: Extract<Visual, { kind: 'dots' }>, box: VisualBox, p: number, t: Theme): Node {
  const solid = Math.min(v.solid, MAX_DOTS);
  const faded = Math.min(v.faded, MAX_DOTS - solid);
  const n = Math.max(1, solid + faded);
  const legendH = box.text * 1.2 + 14;
  const areaH = box.height - legendH;
  // The largest dot (with a gap of a third of it) at which n dots fit the area in rows.
  let d = 8;
  for (let size = 96; size >= 8; size--) {
    const step = size * 1.35;
    const perRow = Math.floor((box.width + size * 0.35) / step);
    if (perRow > 0 && Math.ceil(n / perRow) * step <= areaH + size * 0.35) {
      d = size;
      break;
    }
  }
  const dot = (color: string, ring = false): Node => animated('pop', el('div', {
    display: 'flex', width: d, height: d, borderRadius: d / 2,
    ...(ring ? { border: `${Math.max(2, Math.round(d / 10))}px solid ${t.rule}` } : { backgroundColor: color }),
  }));
  // The dot size is fixed by the final count; partway through, only the first dots are drawn.
  const shown = p >= 1 ? solid + faded : Math.floor((solid + faded) * Math.max(0, p));
  const legend: Child[] = [label(`● ${v.solid.toLocaleString('en-US')} top-level`, box.text, t.ink)];
  if (v.faded > 0) legend.push(label(`○ ${(v.solid + v.faded).toLocaleString('en-US')} with subagents`, box.text, t.brown, { marginLeft: box.text * 2 }));
  return col({ width: '100%', height: box.height, justifyContent: 'space-between' }, [
    row({ width: '100%', flexWrap: 'wrap', gap: Math.round(d * 0.35), alignContent: 'flex-start' }, [
      ...[
        ...Array.from({ length: solid }, (_, i) => dot(i === solid - 1 ? t.accent : t.ink)),
        ...Array.from({ length: faded }, () => dot(t.rule, true)),
      ].slice(0, shown),
    ]),
    row({ width: '100%', borderTop: `1px solid ${t.rule}`, paddingTop: 10 }, legend),
  ]);
}

const years = (hours: number) => {
  const y = hours / 8766;
  return `${y >= 1 ? y.toFixed(1) : y.toFixed(2)} yr`;
};

/** One bar in parts, each sized by its value; year ticks beneath. */
/** Partway through, a see-through part at the end holds back the rest of the bar, so it sweeps in from the left. */
const rest = (whole: number, p: number, height: number): Node[] =>
  p >= 1 ? [] : [el('div', { display: 'flex', flexGrow: whole * (1 - Math.max(0, p)), flexBasis: 0, height })];

function split(v: Extract<Visual, { kind: 'split' }>, box: VisualBox, p: number, t: Theme): Node {
  const tints = tintsFor(t);
  const total = v.parts.reduce((s, p) => s + p.value, 0) || 1;
  const barH = Math.round(Math.min(box.height * 0.45, box.text * 5));
  const wholeYears = v.unit === 'hours' ? Math.floor(total / 8766) : 0;
  const tint = (x: (typeof v.parts)[number]) => (x.faded || x.tone === undefined ? null : tints[x.tone % tints.length]!);
  const ticks = wholeYears >= 1 && wholeYears <= 12 ? Array.from({ length: wholeYears }, (_, i) => (i + 1) * 8766) : [];
  const amount = (n: number) => (v.unit === 'hours' ? `${years(n)}` : `${Math.round(n).toLocaleString('en-US')}${v.unit === 'plain-hours' ? ' h' : ''}`);
  return col({ width: '100%', height: box.height, justifyContent: 'center' }, [
    animated('sweep', row({ width: '100%', height: barH, position: 'relative' }, [
      ...v.parts.map((x, i) => el('div', {
        display: 'flex', flexGrow: p >= 1 ? x.value : x.value * Math.max(0, p), flexBasis: 0, height: barH,
        backgroundColor: x.faded ? t.shades[1] : tint(x) ?? (i === 0 ? t.ink : t.shades[3]),
      })),
      ...rest(total, p, barH),
      ...(p >= 1 ? ticks : []).map((tk) => el('div', {
        display: 'flex', position: 'absolute', left: `${(tk / total) * 100}%`, top: -8, width: 3, height: barH + 16, backgroundColor: t.accent,
      })),
    ])),
    row({ width: '100%', marginTop: 14, gap: box.text * 2, flexWrap: 'wrap' }, v.parts.map((x, i) =>
      label(`${x.faded ? '○' : '●'} ${amount(x.value)} ${x.label}`, box.text, tint(x) ?? (i === 0 ? t.ink : t.brown)),
    )),
    ...(ticks.length ? [label(`${t.tickWord} ticks: each full year of round-the-clock work`, Math.round(box.text * 0.85), t.brown, { marginTop: 6 })] : []),
    ...(v.footnote ? [label(v.footnote, Math.round(box.text * 0.85), t.ink, { marginTop: 14, flexWrap: 'wrap' })] : []),
  ]);
}

/** A bar per row split into classes; a swatch legend on top. */
function stacked(v: Extract<Visual, { kind: 'stacked' }>, box: VisualBox, p: number, t: Theme): Node {
  const tints = tintsFor(t);
  const legendH = box.text * 1.2 + 16;
  const footH = v.footnote ? box.text * 1.2 + 12 : 0;
  // Rows share the height as if there were at least three, so one agent doesn't become a slab.
  const rowH = Math.min(box.text * 6.5, (box.height - legendH - footH) / Math.max(3, v.rows.length));
  const barH = Math.max(10, Math.round(rowH * 0.42));
  // Each row's label and note share a line when a slightly smaller size lets every row fit; otherwise
  // every note goes under its label, so the rows stay alike.
  const longest = Math.max(...v.rows.map((r) => (r.accent ? r.accent.length + 1 : 0) + r.label.length + 2 + (r.note?.length ?? 0)));
  const base = Math.min(box.text * 1.15, rowH / 3);
  const fit = box.width / (longest * 0.6);
  const text = Math.floor(fit >= base * 0.85 ? Math.min(base, fit) : base);
  const oneLine = longest * 0.6 * text <= box.width;
  return col({ width: '100%' }, [
    row({ width: '100%', gap: text * 1.5, marginBottom: 16, flexWrap: 'wrap' }, v.legend.map((l, i) =>
      row({ alignItems: 'center', gap: 6 }, [el('div', { display: 'flex', width: text, height: text, backgroundColor: tints[i % tints.length] }), label(l, text, t.brown)]),
    )),
    ...v.rows.map((r) => {
      const sum = r.parts.reduce((s, x) => s + x, 0);
      // With the note under the label the row grows to fit it.
      return col({ width: '100%', minHeight: rowH, justifyContent: 'center', paddingTop: Math.round(text * 0.5) }, [
        (oneLine ? row : col)({ width: '100%', justifyContent: 'space-between', marginBottom: 6 }, [
          row({ gap: text * 0.6 }, [...(r.accent ? [label(r.accent, text, t.accent)] : []), label(r.label, text, t.ink)]),
          ...(r.note ? [label(r.note, text, t.brown)] : []),
        ]),
        animated('sweep', row({ width: '100%', height: barH, backgroundColor: t.shades[0] },
          sum > 0
            ? [
                ...r.parts.map((x, i) => el('div', { display: 'flex', flexGrow: p >= 1 ? x : x * Math.max(0, p), flexBasis: 0, height: barH, backgroundColor: tints[i % tints.length] })),
                ...rest(sum, p, barH),
              ]
            : [])),
      ]);
    }),
    ...(v.footnote ? [label(v.footnote, Math.round(box.text * 0.9), t.brown, { marginTop: 12, flexWrap: 'wrap' })] : []),
  ]);
}

/** One line of text, cut with an ellipsis where it runs out of room (satori and browsers alike). */
const oneLine = (text: string, size: number, color: string) =>
  el('div', { display: 'block', flexGrow: 1, flexShrink: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontFamily: MONO, fontSize: size, lineHeight: 1.2, color }, text);

/**
 * Rows with `meta` (the albums card): the label on one line with the note at the right, then the
 * bar, then the meta in smaller text under it. Nothing sits beside or over the bar.
 */
/** A meter's fill width at `p`, as a percentage of the track. */
const fillWidth = (value: number, p: number) => `${Math.round(Math.max(0, Math.min(1, value)) * Math.min(1, Math.max(0, p)) * 1000) / 10}%`;

function metaMeters(v: Extract<Visual, { kind: 'meters' }>, box: VisualBox, p: number, t: Theme): Node {
  const titleSize = Math.round(box.text * 0.8);
  const titleH = v.title ? Math.round(titleSize * 1.2 + 12) : 0;
  const rowH = Math.min(box.text * 7.5, (box.height - titleH) / Math.max(2, v.rows.length));
  const text = Math.round(Math.min(box.text * 1.2, rowH / 4));
  const small = Math.round(text * 0.8);
  const barH = Math.max(6, Math.round(text * 0.55));
  return col({ width: '100%' }, [
    ...(v.title ? [label(v.title, titleSize, t.brown, { letterSpacing: 2, marginBottom: 10 })] : []),
    ...v.rows.map((r) =>
      col({ width: '100%', height: rowH, justifyContent: 'center' }, [
        row({ width: '100%', alignItems: 'baseline', marginBottom: 6 }, [
          oneLine(r.label, text, t.ink),
          ...(r.note ? [label(r.note, text, t.ink, { flexShrink: 0, marginLeft: text })] : []),
        ]),
        row({ width: '100%', height: barH, backgroundColor: t.shades[0] }, [
          animated('fill', el('div', { display: 'flex', width: fillWidth(r.value, p), height: barH, backgroundColor: t.shades[3] })),
        ]),
        ...(r.meta ? [row({ width: '100%', marginTop: 6 }, [oneLine(r.meta, small, t.brown)])] : []),
      ]),
    ),
  ]);
}

/** Label, a track with its fill, and a note per row. */
function meters(v: Extract<Visual, { kind: 'meters' }>, box: VisualBox, p: number, t: Theme): Node {
  if (v.rows.some((r) => r.meta)) return metaMeters(v, box, p, t);
  const titleSize = Math.round(box.text * 0.8);
  const titleH = v.title ? Math.round(titleSize * 1.2 + 12) : 0;
  const rowH = Math.min(box.text * 6, (box.height - titleH) / Math.max(2, v.rows.length));
  const barH = Math.max(10, Math.round(rowH * 0.36));
  const text = Math.round(Math.min(box.text * 1.2, rowH / 3));
  return col({ width: '100%' }, [
    ...(v.title ? [label(v.title, titleSize, t.brown, { letterSpacing: 2, marginBottom: 10 })] : []),
    ...v.rows.map((r) =>
      col({ width: '100%', height: rowH, justifyContent: 'center' }, [
        row({ width: '100%', justifyContent: 'space-between', marginBottom: 10 }, [
          label(r.label, text, t.ink),
          ...(r.note ? [label(r.note, text, t.brown)] : []),
        ]),
        row({ width: '100%', height: barH, backgroundColor: t.shades[0] }, [
          animated('fill', el('div', { display: 'flex', width: fillWidth(r.value, p), height: barH, backgroundColor: t.shades[3] })),
        ]),
      ]),
    ),
  ]);
}

/** A ruled box of label · value pairs, like the credits on a sleeve. */
function notes(v: Extract<Visual, { kind: 'notes' }>, box: VisualBox, p: number, t: Theme): Node {
  const rowH = Math.min(box.text * 3, (box.height - box.text * 4) / Math.max(1, v.rows.length));
  const text = Math.round(Math.min(box.text * 1.45, rowH / 1.6));
  // The footnote wraps under the rows and adds its own height, so it never shrinks them; never larger than they are.
  const footSize = Math.min(Math.round(box.text * 0.85), text);
  const footLines = v.footnote ? Math.ceil((v.footnote.length * 0.6 * footSize) / Math.max(1, box.width - box.text * 2 - 4)) : 0;
  const footH = footLines ? footLines * footSize * 1.2 + box.text * 0.6 : 0;
  return col({ width: '100%', maxHeight: box.height + footH, border: `2px solid ${t.rule}`, padding: box.text, paddingTop: box.text * 0.8 }, [
    label(v.title, Math.round(box.text * 0.85), t.brown, { letterSpacing: 3, marginBottom: box.text * 0.6 }),
    ...v.rows.map((r, i) =>
      animated('fade', row({ width: '100%', height: rowH, alignItems: 'center', ...fade(stagger(p, i, v.rows.length)) }, [
        label(r.label, text, t.ink),
        el('div', { display: 'flex', flexGrow: 1, height: 2, marginLeft: 10, marginRight: 10, borderBottom: `2px dashed ${t.rule}` }),
        label(r.value, text, t.accent),
      ])),
    ),
    ...(v.footnote ? [label(v.footnote, footSize, t.brown, { marginTop: box.text * 0.6, flexWrap: 'wrap' })] : []),
  ]);
}

/**
 * The year as a rule with month ticks and a dot per point, coloured by group. Points too close to
 * share the rule stack upwards in columns, so a busy week stays countable; the groups and their
 * counts sit above.
 */
function groupedTimeline(v: Extract<Visual, { kind: 'timeline' }>, groups: { label: string; count: number; tone: number }[], box: VisualBox, progress: number, t: Theme): Node {
  const tones = tonesFor(t);
  const key = Math.round(box.text * 0.9);
  const legendH = key * 1.2 + 14;
  const monthsH = box.text * 1.2 + 8;
  const plotH = box.height - legendH - monthsH - 10;
  // The largest dot (up to the label size) at which the tallest column of stacked dots still fits.
  const stacks = (d: number) => {
    const step = (d * 1.15) / box.width;
    const cols = new Map<number, number>();
    return v.points.map((p) => {
      const c = Math.round(Math.min(1, Math.max(0, p.at)) / step);
      const k = cols.get(c) ?? 0;
      cols.set(c, k + 1);
      return { c, k, step, tone: p.tone ?? 1 };
    });
  };
  let d = Math.round(box.text * 1.1);
  let placed = stacks(d);
  while (d > 6 && Math.max(...placed.map((p) => p.k + 1)) * d * 1.15 > plotH) placed = stacks(--d);
  return col({ width: '100%', height: box.height }, [
    row({ width: '100%', flexWrap: 'wrap', columnGap: key, rowGap: 6, marginBottom: 10 }, groups.map((g) =>
      row({ alignItems: 'center', gap: Math.round(key * 0.4) }, [
        el('div', { display: 'flex', width: key * 0.8, height: key * 0.8, borderRadius: key * 0.4, backgroundColor: tones[g.tone] ?? t.brown }),
        label(`${g.label} ${g.count.toLocaleString('en-US')}`, key, t.ink),
      ]),
    )),
    row({ width: '100%', height: plotH, position: 'relative' }, [
      el('div', { display: 'flex', position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: t.rule }),
      ...Array.from({ length: 13 }, (_, m) => el('div', {
        display: 'flex', position: 'absolute', left: `${(m / 12) * 100}%`, bottom: 0, width: 2, height: 10, backgroundColor: t.rule,
      })),
      ...placed.map((p, i) => animated('pop', el('div', {
        display: 'flex', position: 'absolute', left: `${Math.min(1, p.c * p.step) * 100}%`, bottom: 6 + p.k * Math.round(d * 1.15),
        width: d, height: d, borderRadius: d / 2, marginLeft: -d / 2, backgroundColor: tones[p.tone] ?? t.brown,
        ...fade(stagger(progress, i, placed.length)),
      }))),
    ]),
    row({ width: '100%', marginTop: 8 }, 'JFMAMJJASOND'.split('').map((m) =>
      el('div', { display: 'flex', flexGrow: 1, flexBasis: 0 }, [label(m, Math.round(box.text * 0.85), t.brown)]),
    )),
  ]);
}

/** The year as a rule with month ticks; a dot per debut, numbered in order. */
function timeline(v: Extract<Visual, { kind: 'timeline' }>, box: VisualBox, p: number, t: Theme): Node {
  if (v.groups) return groupedTimeline(v, v.groups, box, p, t);
  const d = Math.round(box.text * 1.8);
  const lineY = Math.round(d * 0.5) + 4;
  return col({ width: '100%', height: box.height, justifyContent: 'center' }, [
    row({ width: '100%', height: d + 8, position: 'relative' }, [
      el('div', { display: 'flex', position: 'absolute', left: 0, right: 0, top: lineY, height: 2, backgroundColor: t.rule }),
      ...Array.from({ length: 13 }, (_, m) => el('div', {
        display: 'flex', position: 'absolute', left: `${(m / 12) * 100}%`, top: lineY - 6, width: 2, height: 14, backgroundColor: t.rule,
      })),
      ...v.points.map((pt, i) => animated('pop', el('div', {
        display: 'flex', position: 'absolute', left: `${Math.min(97, pt.at * 100)}%`, top: 4, width: d, height: d, borderRadius: d / 2,
        marginLeft: -d / 2, backgroundColor: i === v.points.length - 1 ? t.accent : t.ink, ...fade(stagger(p, i, v.points.length)),
      }))),
    ]),
    row({ width: '100%', marginTop: 8 }, 'JFMAMJJASOND'.split('').map((m) =>
      el('div', { display: 'flex', flexGrow: 1, flexBasis: 0 }, [label(m, Math.round(box.text * 0.85), t.brown)]),
    )),
  ]);
}

/** Mirrored mastering waveform: written lines grow upward, deleted lines drop downward. */
function waveform(v: Extract<Visual, { kind: 'waveform' }>, box: VisualBox, p: number, t: Theme): Node {
  const legendSize = Math.round(box.text * 0.88);
  const legendH = Math.round(legendSize * 1.4 + 18);
  const plotH = Math.max(80, box.height - legendH);
  const upH = Math.round(plotH * 0.56);
  const dnH = Math.max(24, plotH - upH - 4);
  const gap = v.bars.length > 20 ? Math.max(3, Math.round(box.width / 160)) : 6;
  return col({ width: '100%', height: box.height, justifyContent: 'space-between' }, [
    col({ width: '100%' }, [
      row({ width: '100%', height: upH, alignItems: 'flex-end', gap }, v.bars.map((b, i) =>
        animated('grow', el('div', {
          display: 'flex', flexGrow: 1, flexBasis: 0, borderRadius: 2,
          height: Math.max(3, Math.round((b.add / 100) * (upH - 4) * stagger(p, i, v.bars.length))),
          backgroundColor: b.add >= 85 ? t.shades[4] : t.shades[3],
        })),
      )),
      el('div', { display: 'flex', width: '100%', height: 2, backgroundColor: t.rule }),
      row({ width: '100%', height: dnH, alignItems: 'flex-start', gap, marginTop: 2 }, v.bars.map((b, i) =>
        animated('grow-down', el('div', {
          display: 'flex', flexGrow: 1, flexBasis: 0, borderRadius: 2,
          height: Math.max(3, Math.round((b.del / 100) * (dnH - 4) * stagger(p, i, v.bars.length))),
          backgroundColor: t.accent,
        })),
      )),
    ]),
    row({ width: '100%', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 12 }, [
      label(v.addLabel, legendSize, t.shades[4], { fontWeight: 700 }),
      label(v.ratioLabel, legendSize, t.brown),
      label(v.delLabel, legendSize, t.accent, { fontWeight: 700 }),
    ]),
  ]);
}

/** Radial 24-hour vinyl clock: 24 rays around a spindle with cardinal labels in bundled mono. */
function clock(v: Extract<Visual, { kind: 'clock' }>, box: VisualBox, p: number, t: Theme): Node {
  const accentSet = new Set(v.accentHours);
  const maxVal = Math.max(1, ...v.hours);
  const d = Math.max(140, Math.min(box.height, Math.round(box.width * 0.56)));
  const cx = Math.round(d / 2);
  const cy = Math.round(d / 2);
  const cardSize = Math.max(10, Math.round(box.text * 0.72));
  const pad = Math.round(cardSize * 2.1);
  const maxR = Math.max(28, Math.floor(d / 2 - pad));
  const inner = Math.max(12, Math.round(maxR * 0.3));
  const midR = Math.round((inner + maxR) * 0.56);
  const spindleOuter = Math.max(6, Math.round(inner * 0.36));
  const spindleInner = Math.max(2, Math.round(inner * 0.13));

  const rays: Node[] = [];
  for (let h = 0; h < 24; h++) {
    const tp = stagger(p, h, 24, 0.65);
    if (tp <= 0) continue;
    const val = v.hours[h] ?? 0;
    const fullLen = Math.max(4, Math.round((val / maxVal) * (maxR - inner - 4)));
    const len = Math.max(3, Math.round(fullLen * tp));
    const isAccent = accentSet.has(h);
    const isPeak = h === v.peakHour && !isAccent;
    const strokeW = isPeak || (isAccent && h === v.peakHour)
      ? Math.max(4, Math.round(d * 0.028))
      : isAccent ? Math.max(3, Math.round(d * 0.022)) : Math.max(2, Math.round(d * 0.017));
    const deg = (h / 24) * 360 - 90;
    const rad = (deg * Math.PI) / 180;
    const rm = inner + len / 2;
    const mx = cx + Math.cos(rad) * rm;
    const my = cy + Math.sin(rad) * rm;
    const color = isAccent ? t.accent : isPeak ? t.shades[4] : t.brown;
    rays.push(animated('pop', el('div', {
      display: 'flex',
      position: 'absolute',
      left: Math.round(mx - len / 2),
      top: Math.round(my - strokeW / 2),
      width: len,
      height: strokeW,
      borderRadius: Math.max(1, Math.round(strokeW / 2)),
      backgroundColor: color,
      transform: `rotate(${deg}deg)`,
    })));
  }

  // Sweeping turntable arm during MP4 frames (disappears at p = 1 so static PNG stays crisp).
  const sweepArm: Node[] = [];
  if (p > 0 && p < 1) {
    const sDeg = p * 360 - 90;
    const sRad = (sDeg * Math.PI) / 180;
    const sLen = maxR - 4;
    const smx = cx + Math.cos(sRad) * (sLen / 2);
    const smy = cy + Math.sin(sRad) * (sLen / 2);
    sweepArm.push(el('div', {
      display: 'flex', position: 'absolute', left: Math.round(smx - sLen / 2), top: Math.round(smy - 1),
      width: sLen, height: 2, backgroundColor: t.ink, opacity: 0.3, transform: `rotate(${sDeg}deg)`,
    }));
  }

  const dial = el('div', { display: 'flex', position: 'relative', width: d, height: d, flexShrink: 0 }, [
    el('div', { display: 'flex', position: 'absolute', left: cx - maxR, top: cy - maxR, width: maxR * 2, height: maxR * 2, borderRadius: maxR, border: `1px dashed ${t.rule}` }),
    el('div', { display: 'flex', position: 'absolute', left: cx - midR, top: cy - midR, width: midR * 2, height: midR * 2, borderRadius: midR, border: `1px solid ${t.rule}` }),
    el('div', { display: 'flex', position: 'absolute', left: cx - inner, top: cy - inner, width: inner * 2, height: inner * 2, borderRadius: inner, backgroundColor: t.shades[0], border: `1px solid ${t.rule}` }),
    ...rays,
    ...sweepArm,
    el('div', { display: 'flex', position: 'absolute', left: cx - spindleOuter, top: cy - spindleOuter, width: spindleOuter * 2, height: spindleOuter * 2, borderRadius: spindleOuter, backgroundColor: t.accent }),
    el('div', { display: 'flex', position: 'absolute', left: cx - spindleInner, top: cy - spindleInner, width: spindleInner * 2, height: spindleInner * 2, borderRadius: spindleInner, backgroundColor: t.paper }),
    label('12A', cardSize, accentSet.has(0) ? t.accent : t.brown, { position: 'absolute', left: cx - Math.round(cardSize * 0.9), top: 2, fontWeight: 700 }),
    label('6A', cardSize, t.brown, { position: 'absolute', right: 2, top: cy - Math.round(cardSize * 0.6) }),
    label('12P', cardSize, t.brown, { position: 'absolute', left: cx - Math.round(cardSize * 0.9), bottom: 2 }),
    label('6P', cardSize, v.peakHour >= 17 && v.peakHour <= 20 ? t.shades[4] : t.brown, { position: 'absolute', left: 2, top: cy - Math.round(cardSize * 0.6), fontWeight: 700 }),
  ]);

  const toneColor = (tone: 'accent' | 'peak' | 'muted') => (tone === 'accent' ? t.accent : tone === 'peak' ? t.shades[4] : t.brown);
  const legendCol = col({ flexGrow: 1, flexShrink: 1, minWidth: 0, justifyContent: 'center', gap: Math.round(box.text * 0.7), marginLeft: Math.round(box.text * 0.9) },
    v.legend.map((item) =>
      row({ alignItems: 'center', gap: Math.round(box.text * 0.45) }, [
        el('div', { display: 'flex', width: Math.round(box.text * 0.55), height: Math.round(box.text * 0.55), borderRadius: Math.round(box.text * 0.3), backgroundColor: toneColor(item.tone), flexShrink: 0 }),
        label(item.label, Math.round(box.text * 0.9), toneColor(item.tone), { flexWrap: 'wrap' }),
      ]),
    ),
  );

  return row({ width: '100%', height: box.height, alignItems: 'center' }, [dial, legendCol]);
}

/** Studio session invoice receipt table + tilted rubber-stamp punchline. */
function invoice(v: Extract<Visual, { kind: 'invoice' }>, box: VisualBox, p: number, t: Theme): Node {
  const rowSize = Math.round(box.text * 1.05);
  const totalSize = Math.round(box.text * 1.25);
  const pad = Math.round(box.text * 1.1);
  const stampP = p >= 1 ? 1 : Math.max(0, Math.min(1, (p - 0.55) / 0.45));
  const stampScale = stampP >= 1 ? 1 : +(1.55 - 0.55 * stampP).toFixed(3);
  const stampNode = v.stamp && stampP > 0
    ? [
        row({ width: '100%', justifyContent: 'flex-end', marginTop: Math.round(box.text * 0.9) }, [
          animated('stamp', el('div', {
            display: 'flex',
            border: `3px solid ${t.scope}`,
            color: t.scope,
            backgroundColor: t.paper,
            borderRadius: 6,
            paddingTop: Math.round(box.text * 0.38),
            paddingBottom: Math.round(box.text * 0.38),
            paddingLeft: Math.round(box.text * 0.8),
            paddingRight: Math.round(box.text * 0.8),
            fontFamily: MONO,
            fontSize: Math.round(box.text * 0.92),
            fontWeight: 700,
            letterSpacing: 2,
            transform: stampP >= 1 ? 'rotate(-6deg)' : `rotate(-6deg) scale(${stampScale})`,
            ...(stampP < 1 ? { opacity: Math.round(stampP * 100) / 100 } : {}),
          }, v.stamp)),
        ]),
      ]
    : [];

  return col({ width: '100%', height: box.height, justifyContent: 'center' }, [
    col({ width: '100%', border: `2px solid ${t.rule}`, backgroundColor: t.shades[0], borderRadius: 8, padding: pad, gap: Math.round(box.text * 0.65) },
      v.rows.map((r, i) => {
        const isTotal = r.tone === 'total';
        const valColor = r.tone === 'scope' ? t.scope : isTotal ? t.shades[4] : t.ink;
        const size = isTotal ? totalSize : rowSize;
        return animated('fade', row({
          width: '100%', justifyContent: 'space-between', alignItems: 'baseline',
          ...(isTotal ? { borderTop: `2px dashed ${t.rule}`, paddingTop: Math.round(box.text * 0.65) } : {}),
          ...fade(stagger(p, i, v.rows.length)),
        }, [
          label(r.label, size, isTotal ? t.ink : t.brown),
          label(r.value, size, valColor, { fontWeight: 700, flexShrink: 0, marginLeft: 12 }),
        ]));
      }),
    ),
    ...stampNode,
  ]);
}

/** Deterministic catalog barcode bars in pure flex nodes (no inline SVG hex needed). */
function barcodeNodes(catalog: string, height: number, maxBars: number, t: Theme): Node {
  const widths = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 2, 1, 3, 1, 2, 1, 2, 3, 1].slice(0, maxBars);
  const seed = [...catalog].reduce((s, ch) => s + ch.charCodeAt(0), 0);
  return row({ alignItems: 'stretch', gap: 2, height }, widths.map((w, i) =>
    el('div', { display: 'flex', width: ((w + ((seed + i) % 2)) % 3) + 1, height, backgroundColor: t.brown }),
  ));
}

/** Fits serif tile headline neatly inside one bento quadrant. */
function tileBigSize(text: string, width: number, max: number): number {
  return Math.max(20, Math.min(max, Math.floor(width / (Math.max(text.length, 1) * 0.58))));
}

/** All-in-one 2×2 "Liner Sheet" bento poster visual. */
function poster(v: Extract<Visual, { kind: 'poster' }>, box: VisualBox, p: number, t: Theme): Node {
  const tints = tintsFor(t);
  const gap = Math.max(10, Math.round(box.text * 0.7));
  const pad = Math.max(12, Math.round(box.text * 0.85));
  const kSize = Math.max(10, Math.round(box.text * 0.72));
  const subSize = Math.max(10, Math.round(box.text * 0.78));
  const tileW = Math.floor((box.width - gap) / 2) - pad * 2;
  const maxBig = Math.round(box.text * 3.8);
  const rowH = Math.floor((box.height - gap) / 2);

  const tileBox = (bg: string, border: string, flex: number, children: Child[], animIdx: number) =>
    animated('fade', col({
      flexGrow: flex, flexBasis: 0, height: rowH, backgroundColor: bg, border: `2px solid ${border}`,
      borderRadius: 10, padding: pad, justifyContent: 'space-between', overflow: 'hidden',
      ...fade(stagger(p, animIdx, 4, 0.45)),
    }, children));

  const subLines = (lines: string[], color: string) =>
    col({ gap: 3 }, lines.map((s) => label(s, subSize, color, { flexWrap: 'wrap' })));

  // Top-left: Commits headline tile
  const commitsTile = tileBox(t.shades[0], t.rule, 1.15, [
    label(v.commits.label, kSize, t.brown, { letterSpacing: 2 }),
    el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: tileBigSize(v.commits.big, tileW * 1.15, maxBig), lineHeight: 0.96, color: t.ink, letterSpacing: -1 }, v.commits.big),
    subLines(v.commits.sub, t.brown),
  ], 0);

  // Top-right: Color-flipped accent highlight tile (Musician / Hit Single)
  const highlightTile = tileBox(t.accent, t.accent, 0.85, [
    label(v.highlight.label, kSize, t.flipMuted, { letterSpacing: 2, fontWeight: 700 }),
    el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: tileBigSize(v.highlight.big, tileW * 0.85, Math.round(maxBig * 0.82)), lineHeight: 1.0, color: t.flipInk, flexWrap: 'wrap' }, v.highlight.big),
    subLines(v.highlight.sub, t.flipInk),
  ], 1);

  // Bottom-left: Mini streak heatmap + catalog barcode
  const cols = v.streak.grid.length || 20;
  const cellGap = Math.max(2, Math.round(box.text * 0.16));
  const cell = Math.max(4, Math.floor((tileW * 1.15 - cellGap * (cols - 1)) / cols));
  const hmRows = v.streak.grid.length
    ? col({ gap: cellGap }, Array.from({ length: 5 }, (_, r) =>
        row({ gap: cellGap }, v.streak.grid.map((c, ci) =>
          el('div', {
            display: 'flex', width: cell, height: cell, borderRadius: 2,
            backgroundColor: t.shades[c[r] ?? 0],
            ...fade(stagger(p, ci, cols, 0.6)),
          }),
        )),
      ))
    : label('active throughout the year', subSize, t.brown);

  const streakTile = tileBox(t.shades[0], t.rule, 1.15, [
    label(v.streak.label, kSize, t.brown, { letterSpacing: 1.5 }),
    hmRows,
    row({ alignItems: 'center', gap: Math.round(box.text * 0.6) }, [
      barcodeNodes(v.streak.catalog, Math.max(16, Math.round(box.text * 1.3)), box.width < 500 ? 14 : 24, t),
      col({ gap: 2 }, [
        label(v.streak.catalog, Math.max(9, Math.round(kSize * 0.9)), t.brown),
        label(v.streak.edition, Math.max(9, Math.round(kSize * 0.9)), t.brown),
      ]),
    ]),
  ], 2);

  // Bottom-right: Band hours + split bar
  const parts = v.band.parts ?? [];
  const totalParts = parts.reduce((a, b) => a + b, 0);
  const barH = Math.max(8, Math.round(box.text * 0.72));
  const splitBar = totalParts > 0
    ? [
        animated('sweep', row({ width: '100%', height: barH, gap: 3 }, [
          ...parts.map((val, i) => el('div', {
            display: 'flex', flexGrow: p >= 1 ? val : val * Math.max(0, p), flexBasis: 0, height: barH, borderRadius: 2,
            backgroundColor: tints[i % tints.length],
          })),
          ...rest(totalParts, p, barH),
        ])),
      ]
    : [];

  const bandTile = tileBox(t.shades[0], t.rule, 0.85, [
    label(v.band.label, kSize, t.brown, { letterSpacing: 1.5 }),
    el('div', { display: 'flex', fontFamily: SERIF, fontWeight: 600, fontSize: tileBigSize(v.band.big, tileW * 0.85, Math.round(maxBig * 0.9)), lineHeight: 0.96, color: t.ink }, v.band.big),
    ...splitBar,
    subLines(v.band.sub, t.brown),
  ], 3);

  return col({ width: '100%', height: box.height, gap }, [
    row({ width: '100%', gap }, [commitsTile, highlightTile]),
    row({ width: '100%', gap }, [streakTile, bandTile]),
  ]);
}

/**
 * The chart for a visual. `progress` (0–1, default 1) draws it partway in for the MP4's motion frames:
 * layout always comes from the final values, so nothing moves or grows past where it ends.
 */
export function visualNode(v: Visual, box: VisualBox, progress = 1, theme: Theme = THEME): Node {
  switch (v.kind) {
    case 'bars': return bars(v, box, progress, theme);
    case 'dots': return dots(v, box, progress, theme);
    case 'split': return split(v, box, progress, theme);
    case 'stacked': return stacked(v, box, progress, theme);
    case 'meters': return meters(v, box, progress, theme);
    case 'notes': return notes(v, box, progress, theme);
    case 'timeline': return timeline(v, box, progress, theme);
    case 'waveform': return waveform(v, box, progress, theme);
    case 'clock': return clock(v, box, progress, theme);
    case 'invoice': return invoice(v, box, progress, theme);
    case 'poster': return poster(v, box, progress, theme);
  }
}
