// lib/icons.js — the small built-in icon set shared by buttons and contact rows.
// Every glyph is a fixed path; no client value can reach path data or colours.

import { buttonIconNames as ICON_NAMES } from './client-schema.js';

export { ICON_NAMES };

const GLYPHS = {
  'arrow-right': '<path d="M3 8h10M9 4l4 4-4 4"/>',
  'arrow-up-right': '<path d="M5 11 11 5M6 5h5v5"/>',
  mail: '<path d="M3 6h18v12H3zM3 6l9 7 9-7"/>',
  calendar: '<path d="M4 6h16v14H4zM8 3v5M16 3v5M4 10h16"/>',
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
  const grid16 = GRID16.has(key);
  const box = grid16 ? '0 0 16 16' : '0 0 24 24';
  const sw = grid16 ? '1.6' : '1.8';
  return '<svg viewBox="' + box + '" fill="none" stroke="currentColor" stroke-width="' + sw + '" aria-hidden="true" focusable="false">' + GLYPHS[key] + '</svg>';
}

/* Footer social glyphs: fixed paths in one 24-unit box, drawn in currentColor. A client never reaches this table; the build
   picks the glyph by platform name, and the platform names are the five the footer offers. */
const SOCIAL = {
  facebook: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" fill="currentColor"/>',
  instagram: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17" cy="7" r="1.1" fill="currentColor"/>',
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
