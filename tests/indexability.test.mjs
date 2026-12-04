#!/usr/bin/env node
// tests/indexability.test.mjs — Gate IX.
// HARNESS: builds the demo and a real-domain client into _debug/indexability. No network.
//
// What it proves:
//   IX1 the demo is non-indexable: noindex meta, robots disallows all, no sitemap
//   IX2 an indexable client has index,follow, a real robots.txt and a sitemap
//   IX3 no global X-Robots-Tag remains in vercel.json (review pages keep their own)
//   IX4 a later non-indexable build removes a stale sitemap from the same output dir

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_debug', 'indexability');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what).padEnd(52)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 100) : ''}`);
};
const build = (slug, outFile) => spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', slug, '--out', outFile], {
  cwd: ROOT, encoding: 'utf8', timeout: 120000,
});
const read = (dir, name) => fs.readFileSync(path.join(OUT, dir, name), 'utf8');
const meta = (html) => (/<meta name="robots" content="([^"]*)"/.exec(html) || [])[1] || '';

const temp = [];
const fixture = (name, patch) => {
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', 'alder.json'), 'utf8'));
  const out = patch(base);
  const file = path.join(ROOT, 'clients', name + '.json');
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
  temp.push(file);
  return name;
};

try {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const demo = build('alder', path.join(OUT, 'demo', 'index.html'));
  const demoHtml = demo.status === 0 ? read('demo', 'index.html') : '';
  const demoRobots = fs.existsSync(path.join(OUT, 'demo', 'robots.txt')) ? read('demo', 'robots.txt') : '';
  line(demo.status === 0 && meta(demoHtml) === 'noindex,nofollow', 'IX1', 'the demo meta says noindex,nofollow',
    'meta=' + meta(demoHtml));
  const demoHasCanonical = /<link\b(?=[^>]*\brel="canonical")[^>]*>/i.test(demoHtml);
  const demoHasShareTags = /<(?:meta|link)\b(?=[^>]*(?:property|name)="(?:og:|twitter:))[^>]*>/i.test(demoHtml);
  line(!demoHasCanonical && !demoHasShareTags, 'IX1', 'a non-indexable build omits canonical and share metadata',
    `canonical=${demoHasCanonical} share=${demoHasShareTags}`);
  line(/User-agent:\s*\*\s/i.test(demoRobots) && /Disallow:\s*\/\s/i.test(demoRobots) && !/Allow:/.test(demoRobots),
    'IX1', 'the demo robots.txt disallows all', 'bytes=' + demoRobots.length);
  line(!fs.existsSync(path.join(OUT, 'demo', 'sitemap.xml')), 'IX1', 'the demo has no sitemap',
    'exists=' + fs.existsSync(path.join(OUT, 'demo', 'sitemap.xml')));

  const slug = fixture('audit-indexed', (c) => {
    c.slug = 'audit-indexed'; c.biz.slug = 'audit-indexed';
    c.biz.name = 'Indexed Roofing'; c.biz.brand = 'Indexed';
    c.biz.phone = '(515) 222-3344'; c.biz.email = 'hello@indexedroofing.com';
    c.biz.founder = 'A. Owner'; c.biz.rating = '4.9'; c.biz.reviews = '91';
    c.biz.roofs = '120'; c.biz.warranty = '15';
    c.domain = 'https://indexedroofing.com'; c.vercelProdHost = 'indexed.vercel.app';
    c.indexable = true; c.ownerEmail = 'owner@indexedroofing.com';
    c.legal = { privacy: 'https://indexedroofing.com/privacy', terms: 'https://indexedroofing.com/terms' };
    return c;
  });
  const indexed = build(slug, path.join(OUT, 'indexed', 'index.html'));
  const html = indexed.status === 0 ? read('indexed', 'index.html') : '';
  const robots = fs.existsSync(path.join(OUT, 'indexed', 'robots.txt')) ? read('indexed', 'robots.txt') : '';
  const sitemap = fs.existsSync(path.join(OUT, 'indexed', 'sitemap.xml')) ? read('indexed', 'sitemap.xml') : '';
  line(indexed.status === 0 && meta(html) === 'index,follow', 'IX2', 'a live client meta says index,follow',
    'meta=' + meta(html));
  const indexedHasCanonical = /<link\b(?=[^>]*\brel="canonical")[^>]*>/i.test(html);
  const indexedHasOg = /<meta\b(?=[^>]*\bproperty="og:title")[^>]*>/i.test(html);
  const indexedHasTwitter = /<meta\b(?=[^>]*\bname="twitter:title")[^>]*>/i.test(html);
  line(indexedHasCanonical && indexedHasOg && indexedHasTwitter, 'IX2', 'an indexable build keeps canonical and share metadata',
    `canonical=${indexedHasCanonical} og=${indexedHasOg} twitter=${indexedHasTwitter}`);
  line(/Allow:\s*\//i.test(robots) && !/Disallow:\s*\//i.test(robots)
      && robots.includes('https://indexedroofing.com/sitemap.xml'), 'IX2', 'a live client robots.txt allows all',
    'bytes=' + robots.length);
  line(sitemap.includes('https://indexedroofing.com/') && sitemap.includes('<lastmod>'), 'IX2', 'a live client has a sitemap',
    'bytes=' + sitemap.length);

  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const global = (cfg.headers || []).some(h => (h.headers || []).some(x => /x-robots-tag/i.test(x.key || '')));
  line(!global, 'IX3', 'vercel.json has no global X-Robots-Tag', 'header count=' + (cfg.headers || []).length);

  /* Rebuild a non-indexable client into the SAME directory: a stale sitemap must go. */
  const hidden = fixture('audit-hidden', (c) => {
    c.slug = 'audit-hidden'; c.biz.slug = 'audit-hidden';
    c.biz.name = 'Hidden Roofing'; c.biz.brand = 'Hidden'; c.indexable = false;
    return c;
  });
  const again = build(hidden, path.join(OUT, 'indexed', 'index.html'));
  line(again.status === 0 && !fs.existsSync(path.join(OUT, 'indexed', 'sitemap.xml'))
      && meta(read('indexed', 'index.html')) === 'noindex,nofollow', 'IX4',
    'a later non-indexable build clears a stale sitemap', 'exit=' + again.status);
} catch (err) {
  line(false, 'IXX', 'the gate ran to completion', String(err && err.message || err).slice(0, 140));
} finally {
  for (const f of temp) fs.rmSync(f, { force: true });
}
console.log(`\n${total - failed}/${total} passed`);
if (failed) process.exitCode = 1;
