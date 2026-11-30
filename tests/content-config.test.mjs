#!/usr/bin/env node
// tests/content-config.test.mjs — Gate CC (content comes from the client file).
// HARNESS: reads the template and builds both clients with build-static.js.
// No network, no database.
//
// What it proves:
//   CC1 the hero is one clean block (badge, title, subtitle, buttons) with no
//       reply promise; the promise sits under the final CTA button from config
//   CC2 the built page shows that wording in the CTA section only
//
// Mutations:
//   put the promise back under the hero buttons                -> CC1, CC2
//   hardcode the CTA note instead of the token                 -> CC1
//   remove ctaNote from a client file                          -> CC2 (build fails)

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_debug', 'content-build');

let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(58)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 120) : ''}`);
};
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const heroOf = (s) => (/<section class="hero"[\s\S]*?<\/section>/.exec(s) || [''])[0];
const ctaOf = (s) => (/<section class="cta-sec"[\s\S]*?<\/section>/.exec(s) || [''])[0];

try {
  const html = read('index.html');
  for (const slug of ['alder', 'example']) {
    const cfg = JSON.parse(read(`clients/${slug}.json`));
    if (typeof cfg.copy.ctaNote !== 'string' || !cfg.copy.ctaNote.trim()) {
      line(false, 'CC2', `${slug}: ctaNote is a non-empty config key`, `value=${JSON.stringify(cfg.copy.ctaNote)}`);
      continue;
    }
    const out = path.join(OUT, slug, 'index.html');
    const r = spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', slug, '--out', out], {
      cwd: ROOT, encoding: 'utf8', timeout: 120000,
    });
    if (r.status !== 0) { line(false, 'CC2', `${slug}: build succeeds`, String(r.stderr || '').slice(0, 100)); continue; }
    const built = fs.readFileSync(out, 'utf8');
    const inHero = /reply within|no obligation/i.test(heroOf(built));
    const expected = cfg.copy.ctaNote.replace('{{reply}}', cfg.biz.reply);
    const inCta = ctaOf(built).includes(expected);
    const afterButton = /class="cta-actions"[\s\S]{0,1200}<\/div>\s*<p class="micro">\{\{ctaNote\}\}<\/p>/.test(html);
    line(!inHero && inCta && afterButton, 'CC2', `${slug}: promise only in the CTA, from config`,
      `hero=${inHero} cta=${inCta} token=${afterButton}`);
  }
  const sourceHeroClean = !/\{\{ctaNote\}\}/.test(heroOf(html)) && !/micro/.test(heroOf(html));
  const sourceCta = /<div class="cta-actions"[\s\S]*?<\/div>\s*<p class="micro">\{\{ctaNote\}\}<\/p>/.test(ctaOf(html));
  line(sourceHeroClean && sourceCta, 'CC1', 'hero is one clean block; note follows the CTA button',
    `heroClean=${sourceHeroClean} ctaNote=${sourceCta}`);
} catch (e) {
  line(false, 'CC0', 'content-config harness ran', (e && e.message ? e.message : String(e)).slice(0, 120));
} finally {
  fs.rmSync(OUT, { recursive: true, force: true });
}
console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
