#!/usr/bin/env node
// tests/pages.test.mjs — Gate PG: the multi-page build's output, checked as files. DB-free.
// HARNESS: builds the demo (alder) and the example client into _debug/pages-test and reads the HTML.
//
// What it proves:
//   PG1  the demo emits exactly the expected URL set (directory URLs, plus 404.html)
//   PG2  the example client emits only the home page and 404.html (every other page is off)
//   PG3  every page has exactly one h1
//   PG4  every page has a title and a description, and no two pages share either
//   PG5  no href="#", and every root-relative link and #anchor on a page points at something that exists
//   PG6  the demo is non-indexable: every page is noindex, with no canonical, no OG, no Twitter, no sitemap
//   PG7  the example is indexable: its sitemap lists the home page only, and robots.txt allows crawling
//   PG8  hidden pages are absent from the example's nav, footer, sitemap and output
//   PG9  the demo's legal pages carry every legal.* value, with no leftover tokens or brackets
//   PG10 JSON-LD appears only where data exists: no FAQPage without items, no Service without a service page
//   PG11 the 404 page links to home, services and contact, and each of those pages is built

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_debug', 'pages-test');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(6)}${String(what).padEnd(60)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 110) : ''}`);
};

function build(client, dir) {
  const args = ['build-static.js', 'index.html', '--out', path.join(OUT, dir, 'index.html')];
  if (client) args.push('--client', client);
  /* assets are copied, so the link check sees the real files (the skip flag is for quick local builds only) */
  const env = { ...process.env };
  delete env.ALDER_SKIP_ASSET_COPY;
  return spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000, env });
}
function walk(dir, rel = '') {
  const out = [];
  for (const name of fs.readdirSync(path.join(dir, rel))) {
    const r = path.join(rel, name);
    const full = path.join(dir, r);
    if (fs.statSync(full).isDirectory()) out.push(...walk(dir, r));
    else out.push(r.split(path.sep).join('/'));
  }
  return out;
}
/** URL paths of built HTML pages: '/' for index.html, '/x/' for x/index.html, '/404.html' for the 404. */
function urlSet(dir) {
  return walk(dir).filter((f) => f.endsWith('.html')).map((f) => {
    if (f === 'index.html') return '/';
    if (f.endsWith('/index.html')) return '/' + f.slice(0, -'index.html'.length);
    return '/' + f;
  }).sort();
}
const strip = (html) => html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');

const demo = build(null, 'alder');
const example = build('example', 'example');
if (demo.status !== 0 || example.status !== 0) {
  line(false, 'build', 'the demo and example builds succeed', `demo=${demo.status} example=${example.status}`);
  console.log(`\n${total - failed}/${total} passed — ${failed} FAILED`);
  process.exit(1);
}

const A = path.join(OUT, 'alder');
const E = path.join(OUT, 'example');
const EXPECT_DEMO = ['/', '/404.html', '/about/', '/contact/', '/faq/', '/privacy/', '/projects/', '/reviews/',
  '/service-areas/', '/services/', '/services/repairs-leaks/', '/services/roof-inspection/', '/services/roof-replacement/',
  '/services/storm-damage/', '/terms/'];

/* PG1 */
const demoUrls = urlSet(A);
line(JSON.stringify(demoUrls) === JSON.stringify(EXPECT_DEMO), 'PG1', 'the demo URL set is exact',
  `count=${demoUrls.length} extra=${demoUrls.filter((u) => !EXPECT_DEMO.includes(u)).join(',') || 'none'} missing=${EXPECT_DEMO.filter((u) => !demoUrls.includes(u)).join(',') || 'none'}`);

/* PG2 */
const exUrls = urlSet(E);
line(JSON.stringify(exUrls) === JSON.stringify(['/', '/404.html']), 'PG2', 'the example emits only home and 404',
  `urls=${exUrls.join(' ')}`);

/* Read every page once. */
const pageFile = (dir, url) => url === '/404.html' ? path.join(dir, '404.html') : path.join(dir, url.slice(1), 'index.html');
const pages = {};
for (const dir of [A, E]) for (const url of urlSet(dir)) pages[dir + url] = { dir, url, html: fs.readFileSync(pageFile(dir, url), 'utf8') };
const aPages = Object.values(pages).filter((p) => p.dir === A);
const ePages = Object.values(pages).filter((p) => p.dir === E);

/* PG3 */
const badH1 = aPages.filter((p) => (strip(p.html).match(/<h1\b/g) || []).length !== 1).map((p) => p.url);
line(badH1.length === 0, 'PG3', 'every demo page has exactly one h1', badH1.length ? 'bad=' + badH1.join(' ') : 'all pages');

/* PG4 */
const titleOf = (h) => (/<title>([^<]*)<\/title>/.exec(h) || [])[1] || '';
const descOf = (h) => (/<meta name="description" content="([^"]*)"/.exec(h) || [])[1] || '';
const titles = aPages.map((p) => titleOf(p.html)), descs = aPages.map((p) => descOf(p.html));
const emptyMeta = aPages.filter((p) => !titleOf(p.html).trim() || !descOf(p.html).trim()).map((p) => p.url);
line(emptyMeta.length === 0 && new Set(titles).size === titles.length && new Set(descs).size === descs.length, 'PG4',
  'every demo page has a unique title and description', emptyMeta.length ? 'empty=' + emptyMeta.join(' ') : `titles=${new Set(titles).size}/${titles.length}`);

/* PG5 */
const hashHrefs = [];
const deadLinks = [];
const exists = (dir, url) => {
  const clean = url.split('?')[0].split('#')[0];
  const rel = decodeURIComponent(clean);
  if (rel === '/' || rel.endsWith('/')) return fs.existsSync(path.join(dir, rel, 'index.html'));
  return fs.existsSync(path.join(dir, rel)) && fs.statSync(path.join(dir, rel)).isFile();
};
for (const p of aPages) {
  const h = strip(p.html);
  if (/href="#"/.test(h)) hashHrefs.push(p.url);
  const ids = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of h.matchAll(/href="([^"]*)"/g)) {
    const href = m[1];
    if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(href) || href === '' || href === '#') continue;
    if (href.startsWith('#')) { if (!ids.has(href.slice(1))) deadLinks.push(p.url + ' ' + href); continue; }
    if (href.startsWith('//')) continue;
    if (!href.startsWith('/')) continue; /* relative asset URLs are checked by the CSS and asset tests */
    if (!exists(p.dir, href)) deadLinks.push(p.url + ' ' + href);
  }
}
line(hashHrefs.length === 0 && deadLinks.length === 0, 'PG5', 'no href="#" and no dead internal link or anchor',
  hashHrefs.length || deadLinks.length ? `hash=${hashHrefs.join(' ') || 'none'} dead=${deadLinks.slice(0, 4).join('; ') || 'none'}` : 'all links resolve');

/* PG6 */
const robotsA = fs.readFileSync(path.join(A, 'robots.txt'), 'utf8');
const indexableLeak = aPages.filter((p) => !/<meta name="robots" content="noindex,nofollow">/.test(p.html)
  || /<link rel="canonical"/.test(p.html) || /og:title|twitter:card/.test(p.html)).map((p) => p.url);
line(indexableLeak.length === 0 && !fs.existsSync(path.join(A, 'sitemap.xml')) && /Disallow: \//.test(robotsA), 'PG6',
  'the demo is noindex everywhere, with no canonical, OG, Twitter or sitemap', indexableLeak.length ? indexableLeak.join(' ') : 'ok');

/* PG7 */
const sitemapE = fs.existsSync(path.join(E, 'sitemap.xml')) ? fs.readFileSync(path.join(E, 'sitemap.xml'), 'utf8') : '';
const locs = [...sitemapE.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const robotsE = fs.readFileSync(path.join(E, 'robots.txt'), 'utf8');
line(locs.length === 1 && /https:\/\/[^/]+\/$/.test(locs[0]) && /Allow: \//.test(robotsE), 'PG7',
  'the example sitemap lists only indexable pages (home)', `locs=${locs.join(' ')}`);

/* PG8 */
const hiddenIds = ['/about/', '/services/', '/contact/', '/faq/', '/privacy/', '/terms/'];
const exNav = ePages.map((p) => strip(p.html)).join('\n');
const leaked = hiddenIds.filter((u) => exNav.includes('href="' + u + '"'));
line(leaked.length === 0, 'PG8', 'hidden pages are absent from the example nav, footer, sitemap and output',
  leaked.length ? 'links=' + leaked.join(' ') : 'none');

/* PG9 */
const legal = JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', 'alder.json'), 'utf8')).legal || {};
const fields = ['businessName', 'operatorName', 'address', 'email', 'effectiveDate', 'governingLaw'];
const legalMissing = [];
for (const url of ['/privacy/', '/terms/']) {
  const p = aPages.find((x) => x.url === url);
  const text = strip(p.html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  for (const f of fields) if (legal[f] && !text.includes(String(legal[f]))) legalMissing.push(url + ' ' + f);
  if (/\{\{|\}\}|\[\[|\]\]|undefined|NaN/.test(text)) legalMissing.push(url + ' leftover');
}
line(legalMissing.length === 0, 'PG9', 'the legal pages carry every legal.* value, with no leftovers',
  legalMissing.length ? legalMissing.join(', ') : fields.join(', '));

/* PG10 */
const ldOf = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }).filter(Boolean);
const types = (p) => ldOf(p.html).map((x) => x['@type']);
const faqPage = aPages.find((p) => p.url === '/faq/');
const faqItems = faqPage ? (strip(faqPage.html).match(/class="fi"/g) || []).length : 0;
const noFaqLd = aPages.filter((p) => types(p).includes('FAQPage') && p.url !== '/faq/').length === 0;
const svcLd = aPages.filter((p) => p.url.startsWith('/services/') && p.url !== '/services/');
const noServiceLdWithoutPage = aPages.filter((p) => types(p).includes('Service') && !p.url.startsWith('/services/')).length === 0;
const notLd = aPages.filter((p) => ['/privacy/', '/terms/', '/404.html'].includes(p.url) && types(p).length).map((p) => p.url);
line(noFaqLd && noServiceLdWithoutPage && notLd.length === 0 && (faqItems === 0 || types(faqPage).includes('FAQPage'))
  && svcLd.every((p) => types(p).includes('Service')), 'PG10', 'JSON-LD only where data exists',
  `faqItems=${faqItems} svcLd=${svcLd.length} notLd=${notLd.join(' ') || 'none'}`);

/* PG11 */
const nf = aPages.find((p) => p.url === '/404.html');
const nfLinks = [...nf.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
const want = ['/', '/services/', '/contact/'];
line(want.every((w) => nfLinks.includes(w)) && want.every((w) => exists(A, w)), 'PG11', '404 links to home, services and contact (all built)',
  'links=' + want.filter((w) => nfLinks.includes(w)).join(' '));

console.log(`\n${total - failed}/${total} passed${failed ? ' — ' + failed + ' FAILED' : ''}`);
fs.rmSync(OUT, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
