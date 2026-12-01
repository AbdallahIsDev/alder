// lib/icons.js — the small built-in icon set shared by buttons and contact rows.
// Every glyph is a fixed path; no client value can reach path data or colours.

export const ICON_NAMES = ['phone', 'arrow-right', 'arrow-up-right', 'mail', 'calendar', 'none'];

const GLYPHS = {
  'arrow-right': '<path d="M3 8h10M9 4l4 4-4 4"/>',
  'arrow-up-right': '<path d="M5 11 11 5M6 5h5v5"/>',
  mail: '<path d="M3 6h18v12H3zM3 6l9 7 9-7"/>',
  calendar: '<path d="M4 6h16v14H4zM8 3v5M16 3v5M4 10h16"/>',
};

/** Inline SVG for a known icon, or '' for none/missing/unknown. */
export function iconSvg(name) {
  const key = String(name || 'none').trim();
  if (!ICON_NAMES.includes(key) || key === 'none') return '';
  if (key === 'phone') return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-phone"/></svg>';
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false">' + GLYPHS[key] + '</svg>';
}
