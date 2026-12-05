#!/usr/bin/env node
// tests/button-icons.test.mjs — Gate BI: every button's icon name and position
// come from config, and call-button numbers come from biz.phone.
// HARNESS: two real client builds parsed with jsdom; no network, no database.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { buttonIconSlots } from '../lib/client-schema.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(54)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 140) : ''}`);
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const build = (client, out) => spawnSync(process.execPath,
  ['build-static.js', 'index.html', '--client', client, '--out', path.join(out, 'index.html')],
  { cwd: ROOT, encoding: 'utf8' });

for (const slug of ['alder', 'example']) {
  const out = path.join(ROOT, '_debug', 'button-icons-' + slug);
  const r = build(slug, out);
  const file = path.join(out, 'index.html');
  const doc = new JSDOM(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '').window.document;
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', slug + '.json'), 'utf8'));
  const bad = [];
  for (const slot of buttonIconSlots) {
    const name = String(cfg.copy['btn' + cap(slot) + 'Icon']);
    const pos = String(cfg.copy['btn' + cap(slot) + 'IconPosition']);
    const slotsFound = doc.querySelectorAll('[data-icon-slot="' + slot + '"]');
    /* 'sub' is the sub-page CTA band only: the home page has no such button, so it is not required here */
    if (!slotsFound.length && slot !== 'sub') bad.push(slot + ': no button slot');
    for (const el of slotsFound) {
      const icon = el.querySelector('svg, i svg');
      const label = el.querySelector('span.bl, span');
      const has = !!icon && (icon.querySelector('use')?.getAttribute('href') === '#i-phone'
        || icon.querySelector('path')?.getAttribute('d') === 'M3 8h10M9 4l4 4-4 4'
        || (name !== 'arrow-right' && icon.querySelector('path') !== null));
      /* the arrow is drawn on a 16-unit grid: a 24-unit box made it small and off-centre in the built page */
      if (has && icon.querySelector('path')?.getAttribute('d') === 'M3 8h10M9 4l4 4-4 4' && icon.getAttribute('viewBox') !== '0 0 16 16') bad.push(slot + ': arrow viewBox is not 0 0 16 16');
      if (name === 'none' && has) bad.push(slot + ': icon present');
      if (name !== 'none' && !has) bad.push(slot + ': icon missing');
      if (has && pos !== 'none' && label) {
        const before = icon.compareDocumentPosition(label) & 4;   // label follows icon
        if ((pos === 'left') !== !!before) bad.push(slot + ': wrong position ' + pos);
      }
      if (slot === 'call' && !el.textContent.includes(cfg.biz.phone)) bad.push('call: phone text missing');
    }
  }
  const tokens = [...doc.querySelectorAll('*')].some((e) => [...e.attributes].some((a) => a.value.includes('{{')));
  line(r.status === 0 && !bad.length && !tokens, slug === 'alder' ? 'BI1' : 'BI2',
    `${slug}: icons, positions and phone number from config`,
    `exit=${r.status} bad=${bad.slice(0, 5).join(',') || 'none'} tokens=${tokens}`);
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
