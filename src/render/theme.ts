import type { Genre } from '../genres.js';

export type Theme = {
  genre: Genre;
  /** Two-letter catalog pressing code (e.g. "HH" for hip-hop, "MX" for mixed). */
  catalogCode: string;
  paper: string;
  ink: string;
  brown: string;
  rule: string;
  /** Primary highlight: `feat`, hashes, track numbers, accent bars. */
  accent: string;
  /** Scopes inside feat(…). */
  scope: string;
  /** Extra series colour (e.g. Google models on the discography). */
  blue: string;
  /** Contribution-grid shades, 0 (none) to 4 (busiest). */
  shades: readonly [string, string, string, string, string];
  /** Colour word for the year-tick legend on the studio-time bar. */
  tickWord: string;
  /** High-contrast ink & rule tones used when a climax card inverts to full-bleed accent paper. */
  flipInk: string;
  flipMuted: string;
  flipRule: string;
  flipTrack: string;
  /**
   * Night-mode CSS variable overrides for light sleeves. Dark sleeves (`hiphop`, `rock`, `jazz`,
   * `rnb`, `electronic`) are already dark by design and set this to null.
   */
  darkOverride: string | null;
};

/** Data that personalises a genre's corner emblem and animates it across MP4 frames. */
export type EmblemData = {
  /** Top agent commit shares (0–1, summing to <= 1); sizes cassette stripes & label accents. */
  agentShares?: number[];
  /** 12-month commit values (normalised 0–1); draws a mini equalizer on the cassette / synth. */
  monthly?: number[];
  /** Animation progress 0–1 for MP4 motion frames (rotates reels, vinyl, strobe dial). */
  progress?: number;
};

/** Night colours for the default `mixed` liner-notes look. */
const MIXED_DARK =
  '--paper: #1c1712; --ink: #f3ead8; --brown: #b8a588; --rule: #4a3f33; --s0: #2a231b; --s1: #4a3f33; --s2: #7a6650; --s3: #b8a588; --s4: var(--ink); --blue: #7fa7c9;';

const CLASSICAL_DARK =
  '--paper: #19181f; --ink: #f3ece0; --brown: #ada6b5; --rule: #3f3b4a; --accent: #d4586a; --scope: #6aa881; --s0: #25232e; --s1: #3e3a4a; --s2: #6a6278; --s3: #a69bb2; --s4: var(--ink); --blue: #7ca4cc;';

/** One palette per `--genre`: coupled to the musician genre so sleeve art and artist match. */
export const THEMES: Record<Genre, Theme> = {
  mixed: {
    genre: 'mixed',
    catalogCode: 'MX',
    paper: '#f3ead8',
    ink: '#241c14',
    brown: '#7a6650',
    rule: '#c9b796',
    accent: '#c0502e',
    scope: '#4f7a3a',
    blue: '#33658a',
    shades: ['#e7dcc5', '#cdb894', '#a88d66', '#6e5a43', '#241c14'],
    tickWord: 'red',
    flipInk: '#1c1510',
    flipMuted: '#3b2418',
    flipRule: 'rgba(28,21,16,0.32)',
    flipTrack: 'rgba(28,21,16,0.2)',
    darkOverride: MIXED_DARK,
  },
  hiphop: {
    genre: 'hiphop',
    catalogCode: 'HH',
    paper: '#171310',
    ink: '#f5ebd6',
    brown: '#b39f82',
    rule: '#3c3228',
    accent: '#e8532e',
    scope: '#2ec4b6',
    blue: '#60a5fa',
    shades: ['#26201b', '#523d20', '#8f6626', '#c98e2c', '#f2bd49'],
    tickWord: 'red',
    flipInk: '#171310',
    flipMuted: '#2b2119',
    flipRule: 'rgba(23,19,16,0.3)',
    flipTrack: 'rgba(23,19,16,0.2)',
    darkOverride: null,
  },
  rock: {
    genre: 'rock',
    catalogCode: 'RK',
    paper: '#161414',
    ink: '#f4efe6',
    brown: '#a69d92',
    rule: '#3b3532',
    accent: '#ef3340',
    scope: '#f2c94c',
    blue: '#5da9e9',
    shades: ['#252121', '#48282b', '#872931', '#c72c38', '#ef3340'],
    tickWord: 'red',
    flipInk: '#161414',
    flipMuted: '#301417',
    flipRule: 'rgba(22,20,20,0.3)',
    flipTrack: 'rgba(22,20,20,0.2)',
    darkOverride: null,
  },
  jazz: {
    genre: 'jazz',
    catalogCode: 'JZ',
    paper: '#112333',
    ink: '#f2eadb',
    brown: '#96aebd',
    rule: '#2b475e',
    accent: '#e06d3b',
    scope: '#56b3a6',
    blue: '#7fb5e2',
    shades: ['#1b3347', '#264a63', '#3b6d85', '#7b99a8', '#f2eadb'],
    tickWord: 'orange',
    flipInk: '#112333',
    flipMuted: '#233647',
    flipRule: 'rgba(17,35,51,0.3)',
    flipTrack: 'rgba(17,35,51,0.2)',
    darkOverride: null,
  },
  rnb: {
    genre: 'rnb',
    catalogCode: 'RB',
    paper: '#1e111a',
    ink: '#f6e8d5',
    brown: '#b896aa',
    rule: '#452b3d',
    accent: '#e2a857',
    scope: '#d97c8c',
    blue: '#8aaad9',
    shades: ['#2f1b29', '#4d2b40', '#7a455d', '#b57463', '#e2a857'],
    tickWord: 'gold',
    flipInk: '#1e111a',
    flipMuted: '#38222e',
    flipRule: 'rgba(30,17,26,0.3)',
    flipTrack: 'rgba(30,17,26,0.2)',
    darkOverride: null,
  },
  classical: {
    genre: 'classical',
    catalogCode: 'CL',
    paper: '#f7f1e3',
    ink: '#1c1d26',
    brown: '#64626c',
    rule: '#cec4b0',
    accent: '#8b2635',
    scope: '#366146',
    blue: '#2e5178',
    shades: ['#ebe3d0', '#cfc3aa', '#9f8f77', '#634f4c', '#1c1d26'],
    tickWord: 'red',
    flipInk: '#f7f1e3',
    flipMuted: '#e2d4be',
    flipRule: 'rgba(247,241,227,0.32)',
    flipTrack: 'rgba(247,241,227,0.22)',
    darkOverride: CLASSICAL_DARK,
  },
  electronic: {
    genre: 'electronic',
    catalogCode: 'EL',
    paper: '#0d1117',
    ink: '#e8f1f5',
    brown: '#7b93a8',
    rule: '#243140',
    accent: '#22d3ee',
    scope: '#a3e635',
    blue: '#60a5fa',
    shades: ['#16202c', '#1b384a', '#1b5d73', '#1c96ad', '#22d3ee'],
    tickWord: 'cyan',
    flipInk: '#0d1117',
    flipMuted: '#162833',
    flipRule: 'rgba(13,17,23,0.28)',
    flipTrack: 'rgba(13,17,23,0.18)',
    darkOverride: null,
  },
};

/** The default A×C look: liner notes written in git. Shared by the PNG cards and the HTML page. */
export const THEME = THEMES.mixed;

export const themeFor = (genre: Genre = 'mixed'): Theme => THEMES[genre];

/** Returns the inverted high-contrast palette for climax cards (full-bleed accent paper). */
export function flipTheme(t: Theme): Theme {
  return {
    ...t,
    paper: t.accent,
    ink: t.flipInk,
    brown: t.flipMuted,
    rule: t.flipRule,
    accent: t.flipInk,
    shades: [t.flipTrack, t.flipRule, t.flipMuted, t.flipInk, t.flipInk],
  };
}

/** High-contrast hype-sticker colours tuned per genre (shared by PNG and HTML). */
export function badgeColors(t: Theme): { bg: string; fg: string; border: string; shadow: string } {
  if (t.genre === 'mixed') return { bg: t.accent, fg: '#f3ead8', border: t.ink, shadow: t.ink };
  if (t.genre === 'classical') return { bg: t.accent, fg: t.flipInk, border: t.ink, shadow: t.ink };
  if (t.genre === 'hiphop') return { bg: t.shades[4], fg: t.flipInk, border: t.paper, shadow: t.accent };
  if (t.genre === 'rock') return { bg: t.scope, fg: t.paper, border: t.paper, shadow: t.accent };
  return { bg: t.accent, fg: t.flipInk, border: t.paper, shadow: t.scope };
}

export const SIDE_TITLES = { A: 'Side A — you', B: 'Side B — the band', bonus: 'Bonus' } as const;

const toDataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

/**
 * A vinyl record as SVG: dark grooves, the red label and a spindle hole. Drawn as an image (not CSS
 * gradients) so satori and browsers render it the same. Optional `data` rotates the label across MP4
 * frames and draws a subtle agent-split ring around the label.
 */
export function vinylSvg(size: number, { print = false, data }: { print?: boolean; data?: EmblemData } = {}): string {
  const r = size / 2;
  const rot = data?.progress !== undefined && data.progress < 1 ? Math.round(data.progress * 120) : 0;
  // Print on the label: lines of "text" that show the record turning when the page spins it.
  const ink = (y: number, w: number) =>
    `<rect x="${(r - (r * w) / 2).toFixed(1)}" y="${(r + r * y).toFixed(1)}" width="${(r * w).toFixed(1)}" height="${(r * 0.025).toFixed(1)}" rx="${(r * 0.012).toFixed(1)}" fill="${THEME.paper}" fill-opacity="0.75"/>`;
  const label = print || rot ? [ink(-0.22, 0.3), ink(-0.15, 0.4), ink(0.13, 0.22)].join('') : '';
  const grooves: string[] = [];
  for (let g = r * 0.42; g < r * 0.97; g += r * 0.035) {
    grooves.push(`<circle cx="${r}" cy="${r}" r="${g.toFixed(1)}" fill="none" stroke="#3a3029" stroke-width="${(r * 0.006).toFixed(2)}"/>`);
  }
  // Optional agent-split arc ring around the vinyl label.
  const shares = data?.agentShares?.filter((s) => s > 0).slice(0, 3) ?? [];
  const ringR = r * 0.3;
  const circ = 2 * Math.PI * ringR;
  const ringColors = [THEME.paper, '#e6ac3c', THEME.scope];
  let offset = 0;
  const shareRing = shares.length >= 2
    ? shares.map((s, i) => {
        const dash = Math.max(4, s * circ);
        const seg = `<circle cx="${r}" cy="${r}" r="${ringR.toFixed(1)}" fill="none" stroke="${ringColors[i % ringColors.length]}" stroke-opacity="0.65" stroke-width="${(r * 0.018).toFixed(2)}" stroke-dasharray="${dash.toFixed(1)} ${(circ - dash).toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}"/>`;
        offset += dash;
        return seg;
      }).join('')
    : `<circle cx="${r}" cy="${r}" r="${ringR.toFixed(1)}" fill="none" stroke="#f3ead8" stroke-opacity="0.35" stroke-width="${(r * 0.008).toFixed(2)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
    + `<circle cx="${r}" cy="${r}" r="${r}" fill="#16110d"/>${grooves.join('')}`
    + `<g${rot ? ` transform="rotate(${rot} ${r} ${r})"` : ''}>`
    + `<circle cx="${r}" cy="${r}" r="${(r * 0.36).toFixed(1)}" fill="${THEME.accent}"/>`
    + shareRing + label
    + `</g><circle cx="${r}" cy="${r}" r="${(r * 0.035).toFixed(1)}" fill="${THEME.paper}"/></svg>`;
}

export const vinylDataUri = (size: number) => toDataUri(vinylSvg(size));

/** Late-90s smoked mixtape cassette: pure geometric SVG (no `<text>` so satori/resvg never need fonts). */
function cassetteSvg(width: number, height: number, data?: EmblemData): string {
  const t = THEMES.hiphop;
  const labelPaper = '#f3e5c4';
  const gold = '#e6ac3c';
  const rot = data?.progress !== undefined && data.progress < 1 ? Math.round(data.progress * 180) : 0;
  const reel = (cx: number, cy: number, cls: string) => {
    const teeth: string[] = [];
    for (let a = 0; a < 360; a += 60) {
      const rad = (a * Math.PI) / 180;
      teeth.push(
        `<line x1="${(cx + Math.cos(rad) * 14).toFixed(1)}" y1="${(cy + Math.sin(rad) * 14).toFixed(1)}" `
        + `x2="${(cx + Math.cos(rad) * 20).toFixed(1)}" y2="${(cy + Math.sin(rad) * 20).toFixed(1)}" stroke="${labelPaper}" stroke-width="4" stroke-linecap="round"/>`,
      );
    }
    return `<g class="${cls}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}><circle cx="${cx}" cy="${cy}" r="22" fill="${labelPaper}"/><circle cx="${cx}" cy="${cy}" r="14" fill="#14100e"/>${teeth.join('')}</g>`;
  };
  // Generative J-card stripe: when agent shares are present, segment widths reflect the user's actual band split.
  const shares = data?.agentShares?.filter((s) => s > 0).slice(0, 3) ?? [];
  const stripeColors = [t.accent, gold, t.scope];
  let stripes: string;
  if (shares.length >= 2) {
    const total = shares.reduce((a, b) => a + b, 0) || 1;
    let x = 44;
    const segs = shares.map((s, i) => {
      const w = i === shares.length - 1 ? Math.max(8, 376 - x) : Math.max(12, Math.round((s / total) * 332));
      const rect = `<rect x="${x}" y="42" width="${w}" height="26" rx="${i === 0 || i === shares.length - 1 ? 4 : 0}" fill="${stripeColors[i % stripeColors.length]}"/>`;
      x += w;
      return rect;
    });
    stripes = segs.join('') + `<rect x="44" y="68" width="332" height="5" fill="#1a1510"/>`;
  } else {
    stripes = `<rect x="44" y="42" width="332" height="24" rx="8" fill="${t.accent}"/>`
      + `<rect x="44" y="58" width="332" height="10" fill="${t.accent}"/>`
      + `<rect x="44" y="68" width="332" height="7" fill="${gold}"/>`
      + `<rect x="44" y="75" width="332" height="5" fill="${t.scope}"/>`;
  }
  // Generative 12-month mini equalizer right on the cassette label when monthly data is supplied.
  const monthly = data?.monthly?.length === 12 && data.monthly.some((v) => v > 0) ? data.monthly : null;
  const maxM = monthly ? Math.max(...monthly, 0.01) : 1;
  const peakM = monthly ? monthly.indexOf(Math.max(...monthly)) : -1;
  const labelDetail = monthly
    ? monthly.map((v, i) => {
        const h = Math.max(3, Math.round((v / maxM) * 18));
        return `<rect x="${62 + i * 24}" y="${97 - h}" width="16" height="${h}" rx="1.5" fill="${i === peakM ? t.accent : '#1a1510'}" fill-opacity="${i === peakM ? '1' : '0.78'}"/>`;
      }).join('')
    : `<rect x="62" y="88" width="118" height="6" rx="3" fill="#1a1510" fill-opacity="0.82"/>`
      + `<rect x="190" y="88" width="46" height="6" rx="3" fill="#1a1510" fill-opacity="0.45"/>`
      + `<rect x="308" y="88" width="50" height="6" rx="3" fill="${t.accent}"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 420 290">`
    + `<g transform="rotate(-11 210 145)">`
    + `<rect x="20" y="24" width="380" height="240" rx="18" fill="#28221d" stroke="#635342" stroke-width="3.5"/>`
    + `<circle cx="38" cy="42" r="5" fill="#635342"/><circle cx="382" cy="42" r="5" fill="#635342"/>`
    + `<circle cx="38" cy="246" r="5" fill="#635342"/><circle cx="382" cy="246" r="5" fill="#635342"/>`
    + `<rect x="44" y="42" width="332" height="148" rx="8" fill="${labelPaper}"/>`
    + stripes
    + labelDetail
    + `<line x1="62" y1="99" x2="358" y2="99" stroke="#c9b48a" stroke-width="1.8"/>`
    + `<rect x="78" y="108" width="264" height="66" rx="33" fill="#14100e" stroke="#44382d" stroke-width="2"/>`
    + `<circle cx="144" cy="141" r="46" fill="#2e231c" stroke="#47372c" stroke-width="1.5"/>`
    + `<circle cx="276" cy="141" r="34" fill="#2e231c" stroke="#47372c" stroke-width="1.5"/>`
    + `<rect x="176" y="122" width="68" height="38" rx="4" fill="#0d0a09" stroke="#4d3f34" stroke-width="1.5"/>`
    + `<line x1="188" y1="156" x2="188" y2="148" stroke="${gold}" stroke-width="1.5"/>`
    + `<line x1="200" y1="156" x2="200" y2="144" stroke="${gold}" stroke-width="1.5"/>`
    + `<line x1="210" y1="156" x2="210" y2="140" stroke="${t.accent}" stroke-width="2"/>`
    + `<line x1="220" y1="156" x2="220" y2="144" stroke="${gold}" stroke-width="1.5"/>`
    + `<line x1="232" y1="156" x2="232" y2="148" stroke="${gold}" stroke-width="1.5"/>`
    + reel(144, 141, 'reel-l') + reel(276, 141, 'reel-r')
    + `<polygon points="82,264 102,210 318,210 338,264" fill="#322a24" stroke="#635342" stroke-width="2"/>`
    + `<circle cx="132" cy="242" r="8" fill="#120f0d"/><circle cx="288" cy="242" r="8" fill="#120f0d"/>`
    + `<rect x="166" y="234" width="12" height="12" rx="2" fill="#120f0d"/>`
    + `<rect x="242" y="234" width="12" height="12" rx="2" fill="#120f0d"/>`
    + `</g></svg>`;
}

/** Double-cutaway electric guitar for rock & punk. */
function guitarSvg(size: number): string {
  const t = THEMES.rock;
  const frets = [54, 72, 90, 108, 126, 144]
    .map((y) => `<line x1="168" y1="${y}" x2="192" y2="${y}" stroke="${t.brown}" stroke-width="1.5"/>`).join('');
  const poles = [162, 170, 178, 186, 194]
    .map((x) => `<circle cx="${x}" cy="204" r="2" fill="${t.scope}"/><circle cx="${x}" cy="240" r="2" fill="${t.scope}"/>`).join('');
  const strings = [171, 175, 179, 183, 187, 191]
    .map((x) => `<line x1="${x}" y1="40" x2="${x}" y2="275" stroke="${t.ink}" stroke-opacity="0.45" stroke-width="1"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 360 360">`
    + `<g transform="rotate(-38 205 215)">`
    + `<rect x="167" y="38" width="26" height="127" rx="3" fill="#2a2626" stroke="${t.rule}" stroke-width="2"/>`
    + frets
    + `<path d="M166,158 C134,132 104,158 118,196 C126,216 112,232 96,252 C74,280 86,336 138,348 C176,356 206,356 242,344 C284,328 286,274 260,248 C242,230 236,214 244,196 C256,166 228,144 194,162 Z" fill="${t.accent}" stroke="${t.ink}" stroke-width="3"/>`
    + `<path d="M164,174 C146,164 134,180 140,204 C146,226 132,248 128,274 C126,294 152,312 186,308 L206,274 L202,182 Z" fill="${t.ink}" fill-opacity="0.92"/>`
    + `<rect x="154" y="196" width="52" height="16" rx="4" fill="#181616" stroke="${t.paper}" stroke-width="1.5"/>`
    + `<rect x="154" y="232" width="52" height="16" rx="4" fill="#181616" stroke="${t.paper}" stroke-width="1.5"/>`
    + `<rect x="154" y="268" width="52" height="14" rx="3" fill="#2a2626" stroke="${t.scope}" stroke-width="2"/>`
    + poles
    + `<circle cx="228" cy="272" r="9" fill="#181616" stroke="${t.ink}" stroke-width="2"/>`
    + `<circle cx="242" cy="296" r="9" fill="#181616" stroke="${t.ink}" stroke-width="2"/>`
    + strings
    + `</g></svg>`;
}

/** Mid-century Blue Note inspired brass saxophone for jazz. */
function jazzSvg(size: number): string {
  const t = THEMES.jazz;
  const keys = [128, 152, 176, 200, 224]
    .map((y, i) => `<circle cx="${174 + i * 7}" cy="${y}" r="6.5" fill="${t.ink}" stroke="${t.paper}" stroke-width="2"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 360 360">`
    + `<circle cx="235" cy="235" r="145" fill="${t.scope}" fill-opacity="0.16"/>`
    + `<circle cx="235" cy="235" r="102" fill="none" stroke="${t.accent}" stroke-opacity="0.35" stroke-width="2"/>`
    + `<path d="M126,64 C146,56 174,64 186,88 L224,228 C230,248 248,252 256,236 L278,186 L252,174 L322,138 L314,204 L294,194 L274,256 C262,294 212,298 196,256 L156,104 C150,86 138,80 120,82 Z" fill="${t.accent}"/>`
    + `<ellipse cx="288" cy="171" rx="34" ry="12" transform="rotate(-26 288 171)" fill="${t.ink}" fill-opacity="0.88"/>`
    + `<ellipse cx="288" cy="171" rx="22" ry="7" transform="rotate(-26 288 171)" fill="${t.paper}"/>`
    + keys + `</svg>`;
}

/** Vintage ribbon studio microphone for R&B. */
function rnbSvg(width: number, height: number): string {
  const t = THEMES.rnb;
  const grille = [76, 90, 104, 118, 132, 146, 160]
    .map((y) => `<line x1="124" y1="${y}" x2="206" y2="${y}" stroke="${t.accent}" stroke-opacity="0.7" stroke-width="3.5" stroke-linecap="round"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 320 360">`
    + `<g transform="rotate(-14 165 180)">`
    + `<circle cx="165" cy="130" r="105" fill="${t.accent}" fill-opacity="0.1"/>`
    + `<circle cx="165" cy="130" r="82" fill="none" stroke="${t.accent}" stroke-opacity="0.3" stroke-width="1.5"/>`
    + `<rect x="115" y="46" width="100" height="148" rx="50" fill="#2d1b28" stroke="${t.accent}" stroke-width="4"/>`
    + grille
    + `<rect x="160" y="48" width="10" height="144" fill="${t.accent}" fill-opacity="0.85"/>`
    + `<path d="M98,136 L98,154 C98,196 128,224 165,224 C202,224 232,196 232,154 L232,136" fill="none" stroke="${t.ink}" stroke-width="7" stroke-linecap="round"/>`
    + `<circle cx="98" cy="136" r="8" fill="${t.accent}"/><circle cx="232" cy="136" r="8" fill="${t.accent}"/>`
    + `<rect x="157" y="224" width="16" height="130" fill="${t.ink}" fill-opacity="0.85"/>`
    + `<rect x="142" y="238" width="46" height="12" rx="4" fill="${t.accent}"/>`
    + `</g></svg>`;
}

/** Engraved violin & musical staff for classical. */
function classicalSvg(size: number): string {
  const t = THEMES.classical;
  const staff = [185, 201, 217, 233, 249]
    .map((y) => `<line x1="0" y1="${y}" x2="340" y2="${y}" stroke="${t.rule}" stroke-width="1.5"/>`).join('');
  const strings = [193, 201, 209, 217]
    .map((x) => `<line x1="${x}" y1="15" x2="${x}" y2="290" stroke="${t.ink}" stroke-opacity="0.4" stroke-width="1.2"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 340 340">`
    + staff
    + `<g transform="rotate(-18 205 185)">`
    + `<path d="M205,40 C248,40 270,74 260,114 C254,136 242,146 246,164 C252,184 282,194 284,238 C286,288 250,318 205,318 C160,318 124,288 126,238 C128,194 158,184 164,164 C168,146 156,136 150,114 C140,74 162,40 205,40 Z" fill="${t.accent}" fill-opacity="0.14" stroke="${t.accent}" stroke-width="3.5"/>`
    + `<path d="M205,52 C240,52 258,80 250,114 C244,136 232,148 236,166 C242,186 270,196 272,238 C274,280 242,306 205,306 C168,306 136,280 138,238 C140,196 168,186 174,166 C178,148 166,136 160,114 C152,80 170,52 205,52 Z" fill="none" stroke="${t.accent}" stroke-opacity="0.45" stroke-width="1.5"/>`
    + `<path d="M174,174 C166,188 164,216 156,232" fill="none" stroke="${t.ink}" stroke-width="4" stroke-linecap="round"/>`
    + `<circle cx="176" cy="172" r="5" fill="${t.ink}"/><circle cx="154" cy="234" r="5" fill="${t.ink}"/>`
    + `<path d="M236,174 C244,188 246,216 254,232" fill="none" stroke="${t.ink}" stroke-width="4" stroke-linecap="round"/>`
    + `<circle cx="234" cy="172" r="5" fill="${t.ink}"/><circle cx="256" cy="234" r="5" fill="${t.ink}"/>`
    + `<rect x="184" y="198" width="42" height="7" rx="2" fill="${t.ink}"/>`
    + strings
    + `<polygon points="190,262 220,262 212,312 198,312" fill="${t.ink}"/>`
    + `</g></svg>`;
}

/** Strobe dial, oscilloscope waveform & 808 step LEDs for electronic. */
function electronicSvg(size: number, data?: EmblemData): string {
  const t = THEMES.electronic;
  const rot = data?.progress !== undefined && data.progress < 1 ? Math.round(data.progress * 90) : 0;
  const dots: string[] = [];
  for (let a = 0; a < 360; a += 15) {
    const rad = (a * Math.PI) / 180;
    const major = a % 45 === 0;
    dots.push(
      `<circle cx="${(200 + Math.cos(rad) * 148).toFixed(1)}" cy="${(200 + Math.sin(rad) * 148).toFixed(1)}" `
      + `r="${major ? 4 : 2}" fill="${major ? t.accent : t.brown}" fill-opacity="${major ? 0.9 : 0.45}"/>`,
    );
  }
  const monthly = data?.monthly?.length === 12 && data.monthly.some((v) => v > 0) ? data.monthly : null;
  const stepColors = [t.accent, t.blue, t.scope, t.rule];
  const steps = [0, 1, 2, 3].map((i) => {
    const avg = monthly ? (monthly[i * 3]! + monthly[i * 3 + 1]! + monthly[i * 3 + 2]!) / 3 : 0.5;
    const h = Math.max(6, Math.round(8 + avg * 10));
    return `<rect x="${134 + i * 35}" y="${306 - h}" width="26" height="${h}" rx="3" fill="${stepColors[i]}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 400 400">`
    + `<circle cx="200" cy="200" r="176" fill="#131b26" stroke="${t.rule}" stroke-width="2"/>`
    + `<g class="strobe"${rot ? ` transform="rotate(${rot} 200 200)"` : ''}><circle cx="200" cy="200" r="126" fill="none" stroke="${t.accent}" stroke-opacity="0.28" stroke-width="1.5" stroke-dasharray="6 6"/>${dots.join('')}</g>`
    + `<circle cx="200" cy="200" r="88" fill="#0b1017" stroke="${t.accent}" stroke-width="2.5"/>`
    + `<path d="M122,200 C138,144 156,144 172,200 C188,256 206,256 222,200 C238,144 256,144 278,200" fill="none" stroke="${t.accent}" stroke-width="4" stroke-linecap="round"/>`
    + `<path d="M122,200 C142,172 162,228 182,200 C202,172 222,228 242,200 C258,178 268,200 278,200" fill="none" stroke="${t.scope}" stroke-opacity="0.7" stroke-width="2.2" stroke-linecap="round"/>`
    + steps + `</svg>`;
}

export type EmblemPlacement = { width: number; height: number; right: number; bottom: number };

/** Corner emblem geometry for PNG cards (square 1080×1080 and story 1080×1920), keeping clear of the footer. */
export function emblemPlacement(genre: Genre, story: boolean): EmblemPlacement {
  const s = story ? 900 / 760 : 1;
  const px = (n: number) => Math.round(n * s);
  switch (genre) {
    case 'mixed': {
      const disc = story ? 900 : 760;
      return { width: disc, height: disc, right: -disc * 0.42, bottom: -disc * 0.42 };
    }
    case 'hiphop': return { width: px(530), height: px(366), right: px(-100), bottom: px(-96) };
    case 'rock': return { width: px(560), height: px(560), right: px(-130), bottom: px(-175) };
    case 'jazz': return { width: px(510), height: px(510), right: px(-70), bottom: px(-125) };
    case 'rnb': return { width: px(490), height: px(550), right: px(-95), bottom: px(-195) };
    case 'classical': return { width: px(550), height: px(550), right: px(-135), bottom: px(-175) };
    case 'electronic': return { width: px(640), height: px(640), right: px(-210), bottom: px(-225) };
  }
}

/** Corner emblem SVG for a genre, drawn identically in PNGs and the HTML page. */
export function emblemSvg(genre: Genre, width: number, height: number, { print = false, data }: { print?: boolean; data?: EmblemData } = {}): string {
  switch (genre) {
    case 'mixed': return vinylSvg(width, { print, data });
    case 'hiphop': return cassetteSvg(width, height, data);
    case 'rock': return guitarSvg(width);
    case 'jazz': return jazzSvg(width);
    case 'rnb': return rnbSvg(width, height);
    case 'classical': return classicalSvg(width);
    case 'electronic': return electronicSvg(width, data);
  }
}

export const emblemDataUri = (genre: Genre, width: number, height: number, data?: EmblemData) =>
  toDataUri(emblemSvg(genre, width, height, { data }));

/** CSS positioning for the emblem container in the HTML story page. */
export function emblemHtmlCss(genre: Genre): string {
  switch (genre) {
    case 'mixed': return 'right: -22vmin; bottom: -22vmin; width: 60vmin; height: 60vmin;';
    case 'hiphop': return 'right: -10vmin; bottom: -7vmin; width: 54vmin; height: 37vmin;';
    case 'rock': return 'right: -10vmin; bottom: -12vmin; width: 54vmin; height: 54vmin;';
    case 'jazz': return 'right: -5vmin; bottom: -8vmin; width: 50vmin; height: 50vmin;';
    case 'rnb': return 'right: -9vmin; bottom: -15vmin; width: 50vmin; height: 56vmin;';
    case 'classical': return 'right: -12vmin; bottom: -13vmin; width: 56vmin; height: 56vmin;';
    case 'electronic': return 'right: -18vmin; bottom: -18vmin; width: 60vmin; height: 60vmin;';
  }
}

/** Subtle full-bleed sleeve backdrop SVG per genre; null for `mixed` so the default look stays untouched. */
export function backdropSvg(genre: Genre, width: number, height: number): string | null {
  const t = THEMES[genre];
  if (genre === 'mixed') return null;
  if (genre === 'hiphop') {
    const pad = Math.round(Math.min(width, height) * 0.026);
    const bar = Math.round(Math.min(width, height) * 0.014);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`
      + `<rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${height - pad * 2}" fill="none" stroke="${t.rule}" stroke-opacity="0.7" stroke-width="2" stroke-dasharray="16 10"/>`
      + `<rect x="0" y="0" width="${width}" height="${bar}" fill="${t.accent}"/>`
      + `<rect x="0" y="${bar}" width="${width}" height="${Math.max(4, Math.round(bar * 0.5))}" fill="#e6ac3c"/>`
      + `</svg>`;
  }
  if (genre === 'rock') {
    const slash = Math.round(width * 0.24);
    const dots = Array.from({ length: 14 }, (_, i) => `<circle cx="${Math.round(width * 0.06 + i * width * 0.07)}" cy="${Math.round(height * 0.03)}" r="2.5" fill="${t.rule}" fill-opacity="0.55"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`
      + `<polygon points="0,0 ${slash},0 0,${Math.round(height * 0.045)}" fill="${t.accent}" fill-opacity="0.88"/>`
      + `<line x1="0" y1="${height - 18}" x2="${width}" y2="${height - 18}" stroke="${t.accent}" stroke-width="18" stroke-opacity="0.18"/>`
      + dots + `</svg>`;
  }
  if (genre === 'jazz') {
    const band = Math.round(width * 0.022);
    const thin = Math.max(6, Math.round(band * 0.42));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`
      + `<rect x="0" y="0" width="${band}" height="${height}" fill="${t.accent}"/>`
      + `<rect x="${band}" y="0" width="${thin}" height="${height}" fill="${t.scope}" fill-opacity="0.7"/>`
      + `<circle cx="${Math.round(width * 0.91)}" cy="${Math.round(height * 0.12)}" r="${Math.round(width * 0.16)}" fill="${t.scope}" fill-opacity="0.06"/>`
      + `</svg>`;
  }
  if (genre === 'rnb') {
    const pad = Math.round(Math.min(width, height) * 0.026);
    const lines = [-0.1, 0.08, 0.26, 0.44, 0.62, 0.8]
      .map((f) => `<line x1="${Math.round(width * f)}" y1="0" x2="${Math.round(width * (f + 0.34))}" y2="${height}" stroke="${t.accent}" stroke-opacity="0.06" stroke-width="${Math.round(width * 0.045)}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`
      + lines
      + `<rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${height - pad * 2}" fill="none" stroke="${t.accent}" stroke-opacity="0.22" stroke-width="1.5"/>`
      + `</svg>`;
  }
  if (genre === 'classical') {
    const p1 = Math.round(Math.min(width, height) * 0.022);
    const p2 = p1 + 8;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`
      + `<rect x="${p1}" y="${p1}" width="${width - p1 * 2}" height="${height - p1 * 2}" fill="none" stroke="${t.rule}" stroke-width="2"/>`
      + `<rect x="${p2}" y="${p2}" width="${width - p2 * 2}" height="${height - p2 * 2}" fill="none" stroke="${t.rule}" stroke-opacity="0.55" stroke-width="1.2"/>`
      + `</svg>`;
  }
  if (genre === 'electronic') {
    const step = 72;
    const grid: string[] = [];
    for (let x = 48; x < width; x += step) {
      for (let y = 48; y < height; y += step) {
        grid.push(`<circle cx="${x}" cy="${y}" r="1.6" fill="${t.rule}" fill-opacity="0.4"/>`);
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`
      + grid.join('')
      + `<rect x="0" y="0" width="${width}" height="7" fill="${t.accent}"/>`
      + `<rect x="0" y="7" width="${Math.round(width * 0.3)}" height="3" fill="${t.scope}"/>`
      + `</svg>`;
  }
  return null;
}

export const backdropDataUri = (genre: Genre, width: number, height: number): string | null => {
  const svg = backdropSvg(genre, width, height);
  return svg ? toDataUri(svg) : null;
};
