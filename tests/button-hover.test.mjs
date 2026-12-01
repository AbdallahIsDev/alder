#!/usr/bin/env node
// tests/button-hover.test.mjs — Gate BH: primary buttons keep the original
// colours in every context and the square-expands hover effect works.
// HARNESS: real browser, built demo, 1280px. Expected values are taken from the
// reference build of main @ 4d39e72. Loopback only, no database.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withBuiltPage } from './browser-probe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(54)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 160) : ''}`);
};
const parseAll = (text) => text.split('\n').map((l) => l.trim())
  .filter((l) => l.startsWith('"{') && l.endsWith('}"')).map((l) => JSON.parse(JSON.parse(l)));

const variants = [
  { name: 'header', sel: '.masthead .btn:not(.phone)', bg: 'rgb(217, 57, 23)', badge: 'rgb(255, 255, 255)', badgeColor: 'rgb(217, 57, 23)' },
  { name: 'hero', sel: '.hero .cta .btn:not(.ghost)', bg: 'rgb(217, 57, 23)', badge: 'rgb(255, 255, 255)', badgeColor: 'rgb(217, 57, 23)' },
  { name: 'cta', sel: '.cta-sec .cta-actions .btn:not(.phone)', bg: 'rgb(28, 31, 36)', badge: 'rgb(255, 255, 255)', badgeColor: 'rgb(28, 31, 36)' },
];

for (const v of variants) {
  const expr = 'JSON.stringify((function(){var b=document.querySelector("' + v.sel + '"),i=b.querySelector("i"),l=b.querySelector(".bx-l");return {cls:b.className,bg:getComputedStyle(b).backgroundColor,badge:i?getComputedStyle(i).backgroundColor:"",badgeColor:i?getComputedStyle(i).color:"",size:getComputedStyle(b).backgroundSize,after:l?getComputedStyle(l,"::after").transform:"",padR:getComputedStyle(b).paddingRight,btnH:Math.round(b.getBoundingClientRect().height),iW:i?Math.round(i.getBoundingClientRect().width):0,iH:i?Math.round(i.getBoundingClientRect().height):0}})())';
  const commands = [['eval', expr], ['hover', v.sel], ['wait', '650'], ['eval', expr]];
  const out = await withBuiltPage({
    outDir: path.join(ROOT, '_debug', 'hover-build'), port: 8895, viewports: [1280],
    commands, session: 'bh-' + v.name,
  });
  const got = parseAll(out[1280] || '');
  const rest = got[0], hover = got[1];
  const square = 38;
  const okRest = !!rest && rest.cls.includes('bx-p') && rest.bg === v.bg
    && rest.badge === v.badge && rest.badgeColor === v.badgeColor && rest.size === square + 'px ' + square + 'px'
    && rest.padR === '4px' && rest.iW === square && rest.iH === square;
  const okHover = !!hover && hover.size === 'calc(100% + 2px) calc(100% + 2px)'
    && hover.after === 'none' && rest && rest.after !== 'none';
  line(okRest, 'BH1', `${v.name} primary resting colours match main`,
    rest ? `bg=${rest.bg} badge=${rest.badge}/${rest.badgeColor} size=${rest.size} padR=${rest.padR} square=${rest.iW}x${rest.iH} h=${rest.btnH}` : 'no result');
  line(okHover, 'BH2', `${v.name} square expands and label rolls on hover`,
    hover ? `size=${hover.size} after=${hover.after}` : 'no result');
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
