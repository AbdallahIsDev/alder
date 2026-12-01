#!/usr/bin/env node
// tests/logo.test.mjs — Gate LG: the mark comes from config, is visible in the
// header and footer at both sizes, and never uses a placeholder in path data.
// HARNESS: real browser on the built demo at 375/1280; loopback only.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBuiltPage } from './browser-probe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(54)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 140) : ''}`);
};

const cfg = JSON.parse(read('clients/alder.json'));
const html = read('index.html');
const noLogoTokens = !/d="\{\{logo/.test(html);
const noHex = !/#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/i.test(cfg.logo.svg);
line(noLogoTokens && noHex && cfg.logo.type === 'svg', 'LG1',
  'logo path comes from config, not a placeholder; colours are CSS tokens',
  `tokens=${noLogoTokens} hex=${noHex} type=${cfg.logo.type}`);

const expr = 'JSON.stringify((function(){var out={};[["header",".masthead .logo"],["footer","footer .logo"]].forEach(function(p){var a=document.querySelector(p[1]),m=a&&a.querySelector("[data-logo-mark]"),w=a&&a.querySelector(".word");var r=m?m.getBoundingClientRect():null;out[p[0]]={mark:!!m,tag:m?m.tagName:"",w:r?Math.round(r.width):0,h:r?Math.round(r.height):0,path:m?m.innerHTML.slice(0,80):"",text:w?w.textContent:"",fill:m?getComputedStyle(m.querySelector("path")||m).fill:""}});var bad=0;[].forEach.call(document.querySelectorAll("*"),function(e){[].forEach.call(e.attributes,function(a){if(a.value.indexOf("{{")>-1)bad++})});out.badAttrs=bad;return out})())';
const parse = (text) => {
  const hits = text.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('"{') && l.endsWith('}"'));
  return hits.length ? JSON.parse(JSON.parse(hits[hits.length - 1])) : null;
};
const results = await withBuiltPage({
  outDir: path.join(ROOT, '_debug', 'logo-build'), port: 8893, viewports: [375, 1280],
  commands: [['eval', expr]],
});
for (const w of [375, 1280]) {
  const m = parse(results[w] || '');
  const ok = !!m && m.badAttrs === 0 && ['header', 'footer'].every((k) => m[k]
    && m[k].mark && m[k].w > 20 && m[k].h > 20 && m[k].path.includes('M64 240')
    && m[k].text.includes(cfg.biz.brand) && m[k].fill !== 'rgb(0, 0, 0)');
  line(ok, w === 1280 ? 'LG2' : 'LG3', `header and footer logo visible at ${w}px`,
    m ? `header=${JSON.stringify(m.header)} footer=${JSON.stringify(m.footer)} badAttrs=${m.badAttrs}` : 'no result');
}

const devProbe = await withBuiltPage({
  outDir: path.join(ROOT, '_debug', 'logo-build'), port: 8894, viewports: [1280],
  urlPath: 'index.html?dev=1',
  commands: [['eval', expr]],
});
const dev = parse(devProbe[1280] || '');
line(!!dev && dev.badAttrs === 0 && dev.header.mark && dev.footer.mark, 'LG4',
  'dev page keeps placeholders out of every attribute', dev ? `badAttrs=${dev.badAttrs} marks=${dev.header.mark}/${dev.footer.mark}` : 'no result');

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
