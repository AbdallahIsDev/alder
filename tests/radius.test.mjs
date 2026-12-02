#!/usr/bin/env node
// tests/radius.test.mjs — Gate R: one 4px base radius, CTA section 48px,
// CTA image and FAQ items 12px.
// HARNESS: token + CSS text checks, then a real browser on the built page at
// 375 and 1280 (no network, no database, loopback server only).
//
// R1  every non-exception radius token is exactly one base; the CTA image and
//     FAQ items keep 3x, the CTA section 12x. No raw px radius in page CSS/HTML.
// R2  computed styles at 375 and 1280 agree: 16px base under squircle
//     support, 12px CTA image and FAQ items, 48px CTA section, 4px arrow
//     square, circles/pills unchanged.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBuiltPage } from './browser-probe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const T = JSON.parse(read('design-tokens.json'));
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what).padEnd(54)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 500) : ''}`);
};

const BASE = T.radius.base;
const nonException = ['box', 'image', 'arrowSquare', 'noJs', 'apiCard', 'reviewCard', 'reviewControl'];
const wrong = nonException.filter((k) => T.radius[k] !== 1);
const exceptions = T.radius.faqCard === 3 && T.radius.ctaImage === 3 && T.radius.section === 12;
const cssText = ['assets/css/styles.css', 'assets/css/tokens.generated.css', 'index.html']
  .map(read).join('\n');
const raw = [...cssText.matchAll(/border-radius:\s*\d+(?:\.\d+)?(?:px|rem|em)\b/gi)].map((m) => m[0]);
const support16 = cssText.slice(cssText.indexOf('@supports (corner-shape: superellipse(2))')).includes('--radius: 16px');
line(BASE === '4px' && support16 && wrong.length === 0 && exceptions && raw.length === 0, 'R1',
  '4px fallback / 16px squircle base; 12px FAQ/CTA image, 48px CTA section',
  `base=${BASE} support16=${support16} wrong=${wrong.join(',') || 'none'} exceptions=${exceptions} raw=${raw.join(',') || 'none'}`);

const sel = ['.btn', '.btn i', '.bar', '.card', '.photo', '.ph', '.cta-img', '.cta-img img',
  '.ft-social a', '.opt', '.f input', '.est-dialog', '.fi', '.cta-sec', '.q', '.rv', '.tag'];
const selectExpr = 'JSON.stringify((function(){var s=' + JSON.stringify(sel) + ';var o={};s.forEach(function(x){var e=document.querySelector(x);o[x]=e?getComputedStyle(e).borderRadius:"missing"});return o})())';
const parse = (text) => {
  const hits = text.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('"{') && l.endsWith('}"'));
  return hits.length ? JSON.parse(JSON.parse(hits[hits.length - 1])) : null;
};

const results = await withBuiltPage({
  outDir: path.join(ROOT, '_debug', 'radius-build'),
  port: 8891,
  viewports: [375, 1280],
  commands: [['eval', selectExpr]],
});

for (const w of [375, 1280]) {
  const got = parse(results[w] || '');
  const bad = got ? Object.entries(got).filter(([k, v]) => {
    if (v === 'missing') return false;                     // no such element on this page
    if (k === '.f input') return v !== '50%';              // pill by design, unchanged
    if (k === '.btn i') return v !== '4px';              // arrow square stays crisp
    const want = k === '.cta-sec' ? '48px' : (k === '.cta-img' || k === '.cta-img img' || k === '.fi' ? '12px' : '16px');
    return v !== want;
  }) : [['<no result>', String((results[w] || '').slice(0, 120))]];
  line(bad.length === 0, 'R2', `computed radii at ${w}px`,
    bad.length ? bad.map(([k, v]) => `${k}=${v}`).join(' ') : `${sel.length} selectors checked`);
}

const ring = /<svg class="ring"[^>]*><path d="([^"]+)"/.exec(read('index.html'));
const ringOk = !!ring && /^M5 1H43A4 4 0 0 1 47 5V43A4 4 0 0 1 43 47H5A4 4 0 0 1 1 43V5A4 4 0 0 1 5 1Z$/.test(ring[1]);
line(ringOk, 'R3', 'back-to-top ring uses the 4px box radius', ring ? ring[1].slice(0, 60) : 'no ring path');

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
