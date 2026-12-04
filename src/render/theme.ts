/** The A×C look: liner notes written in git. Shared by the PNG cards and the HTML page. */
export const THEME = {
  paper: '#f3ead8',
  ink: '#241c14',
  brown: '#7a6650',
  rule: '#c9b796',
  /** Vinyl-label red: only for `feat`, hashes and track numbers. */
  accent: '#c0502e',
  /** Scopes inside feat(…). */
  scope: '#4f7a3a',
  /** A blue for the one series the other colours can't tell apart (Google's models on the discography). */
  blue: '#33658a',
  /** Contribution-grid shades, 0 (none) to 4 (busiest): ink tints on paper. */
  shades: ['#e7dcc5', '#cdb894', '#a88d66', '#6e5a43', '#241c14'],
} as const;

export const SIDE_TITLES = { A: 'Side A — you', B: 'Side B — the band', bonus: 'Bonus' } as const;

/**
 * A vinyl record as SVG: dark grooves, the red label and a spindle hole. Drawn as an image (not CSS
 * gradients) so satori and browsers render it the same.
 */
export function vinylSvg(size: number, { print = false } = {}): string {
  const r = size / 2;
  // Print on the label: lines of "text" that show the record turning when the page spins it.
  const ink = (y: number, w: number) =>
    `<rect x="${(r - (r * w) / 2).toFixed(1)}" y="${(r + r * y).toFixed(1)}" width="${(r * w).toFixed(1)}" height="${(r * 0.025).toFixed(1)}" rx="${(r * 0.012).toFixed(1)}" fill="${THEME.paper}" fill-opacity="0.75"/>`;
  const label = print ? [ink(-0.22, 0.3), ink(-0.15, 0.4), ink(0.13, 0.22)].join('') : '';
  const grooves: string[] = [];
  for (let g = r * 0.42; g < r * 0.97; g += r * 0.035) {
    grooves.push(`<circle cx="${r}" cy="${r}" r="${g.toFixed(1)}" fill="none" stroke="#3a3029" stroke-width="${(r * 0.006).toFixed(2)}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
    + `<circle cx="${r}" cy="${r}" r="${r}" fill="#16110d"/>${grooves.join('')}`
    + `<circle cx="${r}" cy="${r}" r="${(r * 0.36).toFixed(1)}" fill="${THEME.accent}"/>`
    + `<circle cx="${r}" cy="${r}" r="${(r * 0.3).toFixed(1)}" fill="none" stroke="#f3ead8" stroke-opacity="0.35" stroke-width="${(r * 0.008).toFixed(2)}"/>`
    + label + `<circle cx="${r}" cy="${r}" r="${(r * 0.035).toFixed(1)}" fill="${THEME.paper}"/></svg>`;
}

export const vinylDataUri = (size: number) => `data:image/svg+xml;base64,${Buffer.from(vinylSvg(size)).toString('base64')}`;
