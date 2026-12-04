#!/usr/bin/env node
// tests/visual-regression.test.mjs — Gate VR: the built demo still looks like
// main @ 4d39e72. References are generated from that commit at test time (they
// are too large to commit); only the intentional changes are masked.
// HARNESS: two loopback servers, a real browser, sharp for pixel comparison.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { browserBatch, captureSet, withLoopback } from './browser-probe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REF_COMMIT = '4d39e72';
const REF_ROOT = path.join(ROOT, '_debug', 'visual-ref');
const OUT = path.join(ROOT, '_debug', 'visual-compare');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(54)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 150) : ''}`);
};
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd: cwd || ROOT, encoding: 'utf8' });

/* ---- reference worktree from main, created and removed with git only ---- */
if (!fs.existsSync(path.join(REF_ROOT, '.git'))) {
  const r = run('git', ['worktree', 'add', '--detach', REF_ROOT, REF_COMMIT]);
  if (r.status !== 0) throw new Error('cannot create reference worktree: ' + (r.stderr || '').slice(0, 200));
}
const nm = path.join(REF_ROOT, 'node_modules');
if (!fs.existsSync(nm)) fs.symlinkSync(path.join(ROOT, 'node_modules'), nm, 'junction');
const refBuild = run(process.execPath, ['build-static.js', 'index.html', '--out', 'dist/index.html'], REF_ROOT);
line(refBuild.status === 0, 'VR0', `reference built from main @ ${REF_COMMIT}`, `exit=${refBuild.status}`);

const curBuild = run(process.execPath, ['build-static.js', 'index.html', '--out', path.join(path.relative(ROOT, OUT), 'current/index.html')]);
line(curBuild.status === 0, 'VR1', 'current built page from the branch', `exit=${curBuild.status}`);

const views = ['header', 'hero', 'cta', 'footer', 'button-rest', 'button-hover'];
/* main @ 4d39e72 still rendered the fixed DEBUG panel on a loopback host, while
   this branch strips that panel from the build. captureSet() removes .dbg in
   both renders before each screenshot, so the comparison excludes only that
   region. The pixel tolerance below is unchanged. */
let refMeta = {}, curMeta = {};
await withLoopback(REF_ROOT, 8896, async (url) => {
  refMeta = captureSet('vr-ref', url, path.join(OUT, 'ref'), 'ref');
}, 'dist/index.html');
await withLoopback(ROOT, 8897, async (url) => {
  curMeta = captureSet('vr-cur', url, path.join(OUT, 'cur'), 'cur');
}, path.join(path.relative(ROOT, OUT), 'current/index.html').replace(/\\/g, '/'));

const inMask = (x, y, rect) => !!rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
for (const w of [375, 1280]) {
  for (const v of views) {
    const a = path.join(OUT, 'ref', `ref-${w}-${v}.png`);
    const b = path.join(OUT, 'cur', `cur-${w}-${v}.png`);
    const A = await sharp(a).raw().toBuffer({ resolveWithObject: true });
    const B = await sharp(b).raw().toBuffer({ resolveWithObject: true });
    if (A.info.width !== B.info.width || A.info.height !== B.info.height) {
      line(false, 'VR2', `${v} @ ${w}: same viewport`, `${A.info.width}x${A.info.height} vs ${B.info.width}x${B.info.height}`);
      continue;
    }
    /* Only the areas the owner intentionally changed are masked: the fine print
       that moved from hero to CTA, the CTA image slot (item 2), and animated
       hero media, which cannot be frozen frame-for-frame. */
    const idx = ['header', 'hero', 'button-rest', 'button-hover'].includes(v) ? [0, 3, 4, 6] : [1, 2, 7, 8];
    const masks = [refMeta[w], curMeta[w]].flatMap((m) => idx.map((i) => {
      const r = m && m[v] && m[v]['r' + i];
      const y = m && m[v] ? m[v].y || 0 : 0;
      return r ? { x: r.x, y: r.y - y, w: r.w, h: r.h } : null;
    }).filter(Boolean));
    let changed = 0, checked = 0;
    const ch = A.info.channels;
    for (let i = 0; i < A.data.length; i += ch) {
      const px = (i / ch) % A.info.width, py = Math.floor((i / ch) / A.info.width);
      if (masks.some((r) => inMask(px, py, r))) continue;
      checked++;
      let diff = 0;
      for (let c = 0; c < ch - 1; c++) diff = Math.max(diff, Math.abs(A.data[i + c] - B.data[i + c]));
      if (diff > 40) changed++;
    }
    const ratio = checked ? changed / checked : 1;
    line(ratio <= (v === 'cta' || v === 'footer' ? 0.05 : 0.03), 'VR2', `${v} @ ${w}: pixel similarity with main`,
      `changed=${changed}/${checked} (${(ratio * 100).toFixed(2)}%) masks=${masks.length}`);
  }
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
