// lib/icons.js — the small built-in icon set shared by buttons and contact rows.
// Every glyph is a fixed path; no client value can reach path data or colours.

import { buttonIconNames as ICON_NAMES } from './client-schema.js';

export { ICON_NAMES };

/* pin is a fill glyph on a 256-unit grid, so it is scaled into the 24-unit box (24/256); clock is a
   normal 24-unit stroke glyph and uses the 1.8 stroke below. */
const GLYPHS = {
  'arrow-right': '<path d="M3 8h10M9 4l4 4-4 4"/>',
  'arrow-up-right': '<path d="M5 11 11 5M6 5h5v5"/>',
  mail: '<g fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5"><path d="m2 6l6.913 3.917c2.549 1.444 3.625 1.444 6.174 0L22 6"/><path d="M2.016 13.476c.065 3.065.098 4.598 1.229 5.733c1.131 1.136 2.705 1.175 5.854 1.254c1.94.05 3.862.05 5.802 0c3.149-.079 4.723-.118 5.854-1.254c1.131-1.135 1.164-2.668 1.23-5.733c.02-.986.02-1.966 0-2.952c-.066-3.065-.099-4.598-1.23-5.733c-1.131-1.136-2.705-1.175-5.854-1.254a115 115 0 0 0-5.802 0c-3.149.079-4.723.118-5.854 1.254c-1.131 1.135-1.164 2.668-1.23 5.733a69 69 0 0 0 0 2.952Z"/></g>',
  calendar: '<path d="M4 6h16v14H4zM8 3v5M16 3v5M4 10h16"/>',
  clock: '<path d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0a9 9 0 0 1 18 0"/>',
  pin: '<g transform="scale(0.09375)"><path fill="currentColor" stroke="none" d="M128 64a40 40 0 1 0 40 40a40 40 0 0 0-40-40m0 64a24 24 0 1 1 24-24a24 24 0 0 1-24 24m0-112a88.1 88.1 0 0 0-88 88c0 31.4 14.51 64.68 42 96.25a254.2 254.2 0 0 0 41.45 38.3a8 8 0 0 0 9.18 0a254.2 254.2 0 0 0 41.37-38.3c27.45-31.57 42-64.85 42-96.25a88.1 88.1 0 0 0-88-88m0 206c-16.53-13-72-60.75-72-118a72 72 0 0 1 144 0c0 57.23-55.47 105-72 118"/></g>',
};

/* The arrow glyphs are drawn on a 16-unit grid (the same grid as the template's own arrow markup), so they
   need the 0 0 16 16 viewBox and the 1.6 stroke. Drawing them in a 24-unit box made them small and off-centre
   in the built page only (the dev page keeps the template markup). Every other glyph uses 0 0 24 24 and 1.8. */
const GRID16 = new Set(['arrow-right', 'arrow-up-right']);

/** Inline SVG for a known icon, or '' for none/missing/unknown. */
export function iconSvg(name) {
  const key = String(name || 'none').trim();
  if (!ICON_NAMES.includes(key) || key === 'none') return '';
  if (key === 'phone') return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-phone"/></svg>';
  if (!GLYPHS[key]) return '';
  const grid16 = GRID16.has(key);
  const box = grid16 ? '0 0 16 16' : '0 0 24 24';
  const sw = grid16 ? '1.6' : '1.8';
  return '<svg viewBox="' + box + '" fill="none" stroke="currentColor" stroke-width="' + sw + '" aria-hidden="true" focusable="false">' + GLYPHS[key] + '</svg>';
}

/* Footer social glyphs: fixed paths in one 24-unit box, drawn in currentColor. A client never reaches this table; the build
   picks the glyph by platform name, and the platform names are the five the footer offers. */
const SOCIAL = {
  facebook: '<path fill="currentColor" d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4z"/>',
  instagram: '<path fill="currentColor" d="M16 7a1 1 0 1 1 2 0a1 1 0 0 1-2 0"/><path fill="currentColor" fill-rule="evenodd" d="M12 7.25a4.75 4.75 0 1 0 0 9.5a4.75 4.75 0 0 0 0-9.5M8.75 12a3.25 3.25 0 1 1 6.5 0a3.25 3.25 0 0 1-6.5 0" clip-rule="evenodd"/><path fill="currentColor" fill-rule="evenodd" d="M17.258 2.833a47.7 47.7 0 0 0-10.516 0c-2.012.225-3.637 1.81-3.873 3.832a46 46 0 0 0 0 10.67c.236 2.022 1.86 3.607 3.873 3.832a47.8 47.8 0 0 0 10.516 0c2.012-.225 3.637-1.81 3.873-3.832a46 46 0 0 0 0-10.67c-.236-2.022-1.86-3.607-3.873-3.832m-10.35 1.49a46.2 46.2 0 0 1 10.184 0c1.33.15 2.395 1.199 2.55 2.517a44.4 44.4 0 0 1 0 10.32a2.89 2.89 0 0 1-2.55 2.516a46.2 46.2 0 0 1-10.184 0a2.89 2.89 0 0 1-2.55-2.516a44.4 44.4 0 0 1 0-10.32a2.89 2.89 0 0 1 2.55-2.516" clip-rule="evenodd"/>',
  youtube: '<rect x="3" y="6" width="18" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.5 9.5v5l4-2.5z" fill="currentColor"/>',
  x: '<path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  google: '<path d="m12 4 2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z" fill="currentColor"/>',
};
export const SOCIAL_NAMES = Object.keys(SOCIAL);

/** Inline SVG for a footer social platform, or '' when the name is unknown. */
export function socialSvg(name) {
  const g = SOCIAL[String(name || '')];
  return g ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + g + '</svg>' : '';
}
