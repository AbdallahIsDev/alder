#!/usr/bin/env node
// scripts/legal-build.mjs — render customer-facing legal drafts to PDF.
// Documentation tool only: no network, no database, no runtime code.
// Fails while any customer-facing text still has a blank or a review flag.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'docs', 'legal-drafts');
const OUT = path.join(ROOT, '_debug', 'legal-pdf');

const PDF_FILES = [
  ['terms-of-service.md', 'Terms of Service.pdf'],
  ['service-privacy-notice.md', 'Privacy policy.pdf'],
  ['refund-and-cancellation-policy.md', 'Return policy.pdf'],
];
const CUSTOMER_FILES = [
  ...PDF_FILES.map(([file]) => file),
  'what-is-included.md',
  'domain-guide-for-clients.md',
  'privacy-notice.md',
];

const read = (name) => fs.readFileSync(path.join(DIR, name), 'utf8');

/* Owner-set values live in ONE place: the table in docs/legal-drafts/README.md. */
function ownerValue(name) {
  const text = read('README.md');
  const re = new RegExp('\\|\\s*`?' + name + '`?\\s*\\|\\s*([^|]+?)\\s*\\|');
  const hit = re.exec(text);
  if (!hit) return null;
  const value = hit[1].trim();
  return /^[A-Za-z0-9]+$/.test(value) ? value : null;
}

const values = Object.fromEntries(['publishDays', 'includedChanges'].map((k) => [k, ownerValue(k)]));
const unresolvedTokens = new Set();
const resolve = (text) => text.replace(/\{\{(\w+)\}\}/g, (all, name) => {
  if (values[name]) return values[name];
  unresolvedTokens.add(name);
  return all;
});

const BAD_LINE = /\[[^\]\n]*\]|REVIEW FLAG|TO VERIFY AFTER WEBHOOK TEST|CHANGES WHEN WEBHOOK IS BUILT/i;
const problems = [];
const rendered = new Map();

for (const name of CUSTOMER_FILES) {
  const text = resolve(read(name));
  text.split(/\r?\n/).forEach((line, i) => {
    if (BAD_LINE.test(line)) problems.push(`${name}:${i + 1}: ${line.trim()}`);
  });
  rendered.set(name, text);
}
for (const name of unresolvedTokens) problems.push(`README.md: owner-set token {{${name}}} is not filled`);

/* Plain PDF writer: no dependency, Helvetica, one page per 62 lines. */
function pdf(lines, title) {
  const safe = (s) => s.replace(/[^\x20-\x7E]/g, '-').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const wrap = (line) => {
    const words = safe(line.replace(/^\s*[-#*]+\s*/, '').replace(/\*\*|`/g, '')).split(/\s+/);
    const rows = [];
    let row = '';
    for (const word of words) {
      if ((row + ' ' + word).trim().length > 88) { rows.push(row.trim()); row = word; }
      else row = (row + ' ' + word).trim();
    }
    if (row) rows.push(row);
    return rows.length ? rows : [''];
  };
  const flat = lines.flatMap(wrap);
  const pages = [];
  for (let i = 0; i < flat.length; i += 62) pages.push(flat.slice(i, i + 62));
  if (!pages.length) pages.push(['']);

  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const kids = pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ');
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  const fontId = 3 + pages.length * 2;
  pages.forEach((rows, i) => {
    const stream = ['BT', '/F1 10 Tf', '12 TL', '54 790 Td', `(PDF: ${safe(title)}) Tj`, 'T*',
      ...rows.map((row) => `(${row}) Tj T*`), 'ET'].join('\n');
    objs[3 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] `
      + `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`;
    objs[4 + i * 2] = `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`;
  });
  objs[fontId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i < objs.length; i++) {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const start = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

if (problems.length) {
  console.log(`legal:build FAIL — ${problems.length} unresolved blank(s) in customer-facing text:`);
  for (const p of problems) console.log(`  ${p}`);
  console.log('No PDF written. Fill the blanks in docs/legal-drafts/ and run again.');
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
for (const [file, name] of PDF_FILES) {
  const target = path.join(OUT, name);
  fs.writeFileSync(target, pdf(rendered.get(file).split(/\r?\n/), name.replace(/\.pdf$/i, '')));
  console.log(`legal:build wrote ${path.relative(ROOT, target)}`);
}
console.log('legal:build ok — no blanks or review flags in customer-facing text');
