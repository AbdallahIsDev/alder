#!/usr/bin/env node
// tests/footer-contact.test.mjs — Gate FC: the fourth footer column is a real
// config list, renders only with items, and adds no visible labels or dead links.
// HARNESS: two real builds into _debug, a temp client fixture, no network/DB.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkClient } from '../lib/client-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(54)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 140) : ''}`);
};
const build = (client, out) => spawnSync(process.execPath,
  ['build-static.js', 'index.html', '--client', client, '--out', path.join(out, 'index.html')],
  { cwd: ROOT, encoding: 'utf8' });

const demoOut = path.join(ROOT, '_debug', 'footer-contact-demo');
const r = build('alder', demoOut);
const html = fs.existsSync(path.join(demoOut, 'index.html')) ? fs.readFileSync(path.join(demoOut, 'index.html'), 'utf8') : '';
const col = /<div class="ft-col" data-contact-col\b[^>]*>([\s\S]*?)<\/div>/.exec(html);
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', 'alder.json'), 'utf8'));
const items = cfg.lists.footerContact;
const rows = col ? [...col[1].matchAll(/<li[^>]*>[\s\S]*?<\/li>/g)].map((m) => m[0]) : [];
const rendered = items.every((it, i) => rows[i] && rows[i].includes(it.value)
  && (!it.href || rows[i].includes('href="' + it.href + '"'))
  && rows[i].includes('aria-label="' + it.label + '"'));
line(r.status === 0 && !!col && rendered && rows.length === items.length, 'FC1',
  'demo contact column renders every configured row', `exit=${r.status} rows=${rows.length}/${items.length}`);
line(!col || !/>Phone</.test(col[1]), 'FC2', 'labels stay in aria, not new visible lines', `labels=${col ? />Phone</.test(col[1]) : 'n/a'}`);

/* A client with no contact rows must lose the whole column, title included. */
const slug = 'fc-empty-fixture';
const file = path.join(ROOT, 'clients', slug + '.json');
const emptyOut = path.join(ROOT, '_debug', 'footer-contact-empty');
try {
  fs.copyFileSync(path.join(ROOT, 'clients', 'alder.json'), file);
  const c = JSON.parse(fs.readFileSync(file, 'utf8'));
  c.slug = slug; c.biz.slug = slug; c.lists.footerContact = [];
  fs.writeFileSync(file, JSON.stringify(c, null, 2) + '\n');
  const r2 = build(slug, emptyOut);
  const h2 = fs.existsSync(path.join(emptyOut, 'index.html')) ? fs.readFileSync(path.join(emptyOut, 'index.html'), 'utf8') : '';
  const footer = (/<footer[\s\S]*?<\/footer>/.exec(h2) || [''])[0];
  line(r2.status === 0 && !h2.includes('data-contact-col') && !footer.includes('<h3>' + c.copy.footerContactTitle + '</h3>'),
    'FC3', 'no rows means no column and no empty title', `exit=${r2.status} column=${h2.includes('data-contact-col')}`);
  const real = JSON.parse(fs.readFileSync(file, 'utf8'));
  real.demo = false;
  fs.writeFileSync(file, JSON.stringify(real, null, 2) + '\n');
  const lint = checkClient(slug, ROOT);
  line(!lint.ok && lint.errors.some((p) => p.includes('lists.footerContact')), 'FC4',
    'client:check refuses a real client with no contact rows', lint.errors.filter((p) => p.includes('footerContact')).join(' | '));
} finally {
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
