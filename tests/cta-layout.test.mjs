#!/usr/bin/env node
// tests/cta-layout.test.mjs — Gate CL2: the CTA keeps its original two-column
// shape on desktop and its stacked shape on phones, with the image present.
// HARNESS: real browser on the built demo, 375 and 1280, loopback only.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBuiltPage } from './browser-probe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(54)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 600) : ''}`);
};

const expr = 'JSON.stringify((function(){var wrap=document.querySelector(".cta-in"),img=document.querySelector(".cta-img"),body=document.querySelector(".cta-body"),note=document.querySelector(".cta-sec .micro");var r=function(e){if(!e)return null;var b=e.getBoundingClientRect();return {l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,h:b.height}};return {wrap:r(wrap),img:r(img),body:r(body),insideImg:wrap&&img?wrap.contains(img):false,insideBody:wrap&&body?wrap.contains(body):false,imgTag:!!document.querySelector(".cta-img img"),note:note?note.textContent.trim():"",ftBorder:getComputedStyle(document.querySelector("footer")).borderTopWidth}})())';
const parse = (text) => {
  const hits = text.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('"{') && l.endsWith('}"'));
  return hits.length ? JSON.parse(JSON.parse(hits[hits.length - 1])) : null;
};

const results = await withBuiltPage({
  outDir: path.join(ROOT, '_debug', 'cta-layout-build'),
  port: 8892,
  viewports: [375, 1280],
  commands: [['eval', expr]],
});

for (const w of [375, 1280]) {
  const m = parse(results[w] || '');
  const ok = !!m && m.imgTag && m.insideImg && m.insideBody && m.img.w > 0 && m.body.w > 0
    && m.note.startsWith('Free, no obligation.')
    && m.ftBorder === '0px'
    && (w === 1280
      ? m.img.r <= m.body.l + 1 && Math.min(m.img.b, m.body.b) - Math.max(m.img.t, m.body.t) > 40
      : m.img.t >= m.body.b - 1 && Math.max(m.img.r, m.body.r) - Math.min(m.img.l, m.body.l) > 20);
  line(ok, w === 1280 ? 'CL2a' : 'CL2b', `CTA layout and image at ${w}px`,
    m ? `img=${JSON.stringify(m.img)} body=${JSON.stringify(m.body)} inside=${m.insideImg}/${m.insideBody} note=${m.note}` : 'no result');
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
