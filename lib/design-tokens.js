// lib/design-tokens.js — one version-safe way to read the generated token JSON.
//
// Import attributes (`with { type: 'json' }`) are not available on every Node
// version Vercel may select. `createRequire` reads JSON on every supported
// Node release, including the ones that only know the old assert syntax.
//
// Radii are stored as MULTIPLES of one base, so there is a single number to
// change. CSS uses calc(var(--radius) * n) directly; email and server-rendered
// HTML have no CSS variables, so the multiples are resolved to px here. The
// generated JSON itself stays a plain copy of design-tokens.json.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tokens = require('./design-tokens.generated.json');

const base = parseFloat(tokens.radius.base) || 4;
const px = (n) => `${Number((base * parseFloat(n)).toFixed(3))}px`;
const resolveRadius = (v) => {
  if (typeof v === 'number') return px(v);
  return String(v).split(' ').map((part) => (part === '0' ? '0' : (/^\d+(\.\d+)?$/.test(part) ? px(part) : part))).join(' ');
};
const radius = { ...tokens.radius };
Object.keys(radius).forEach((k) => {
  if (k !== 'base' && typeof radius[k] !== 'object') radius[k] = resolveRadius(radius[k]);
});
radius.email = Object.fromEntries(Object.entries(tokens.radius.email).map(([k, v]) => [k, resolveRadius(v)]));

export default { ...tokens, radius };
