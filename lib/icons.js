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
