#!/usr/bin/env node
// tests/astro-build.test.mjs — Gate AB: the Astro production build.
// HARNESS: runs `npm run build` twice (demo alder + one clean non-demo
// fixture) into _debug/astro-gate scratch (cleaned up after). No network,
// no database. The clean fixture build rewrites lib/brand.generated.json
// via the prebuild sync-brand step; it is restored to Alder's afterwards.
//
// What it proves:
//   AB1 the demo build exits 0 and emits exactly the expected URL set
//       (no /faq/ page, no sitemap for the non-indexable demo)
//   AB2 the clean non-demo fixture builds, respects pages.*.on (reviews
//       off -> no /reviews/ route), and emits a sitemap listing exactly
//       the built 200 URLs (no /faq/, no 404)
//   AB3 every built page has exactly one h1 and a unique title/description
//   AB4 every root-relative internal link resolves to a built file and
//       every #anchor target id exists (#estimate-form is the modal
//       JS hook and is exempt by design)
//   AB5 robots.txt follows indexable: disallow-all for the demo,
//       Allow + Sitemap line for the indexable fixture

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what).padEnd(52)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 110) : ''}`);
};
const read = (slug) => JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', slug + '.json'), 'utf8'));

const SCRATCH = path.join(ROOT, '_debug', 'astro-gate');
const fixtureSlug = 'audit-astro-clean';
const fixtureFile = path.join(ROOT, 'clients', fixtureSlug + '.json');

function build(client, outDir) {
  const env = { ...process.env };
  if (client) env.CLIENT = client; else delete env.CLIENT;
  /* the clean fixture is indexable, so the prebuild SITE_URL gate needs the real origin */
  if (client === fixtureSlug) env.SITE_URL = 'https://cleanroofing.com';
  return spawnSync('npm', ['run', 'build', '--', '--outDir', outDir],
    { cwd: ROOT, encoding: 'utf8', timeout: 600000, env, shell: process.platform === 'win32' });
}
function urlSet(dir) {
  const out = [];
  const walk = (d, rel = '') => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(dir, r), r);
      else if (e.name.endsWith('.html')) {
        const rel = r.split(path.sep).join('/');
        out.push(rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? '/' + rel.slice(0, -'index.html'.length) : '/' + rel);
      }
    }
  };
  walk(dir);
  return out.sort();
}
function pageChecks(dir, label) {
  const pages = urlSet(dir).map((u) => ({
    url: u,
    html: fs.readFileSync(u === '/' ? path.join(dir, 'index.html')
      : u === '/404.html' ? path.join(dir, '404.html')
      : path.join(dir, u.slice(1), 'index.html'), 'utf8'),
  }));
  const badH1 = pages.filter((p) => (p.html.match(/<h1[\s>]/g) || []).length !== 1).map((p) => p.url);
  const titles = pages.map((p) => (/<title>([^<]*)<\/title>/.exec(p.html) || [])[1] || '');
  const descs = pages.map((p) => (/<meta name="description" content="([^"]*)"/.exec(p.html) || [])[1] || '');
  const dupMeta = titles.some((t) => !t) || descs.some((d) => !d)
    || new Set(titles).size !== titles.length || new Set(descs).size !== descs.length;
  line(badH1.length === 0 && !dupMeta, 'AB3', label + ': one h1 and unique title/description per page',
    badH1.length ? 'badH1=' + badH1.join(',') : pages.length + ' pages');

  const idsByUrl = new Map(pages.map((p) => [p.url, new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
  const dead = [];
  for (const p of pages) {
    for (const m of p.html.matchAll(/href="([^"]*)"/g)) {
      const href = m[1];
      if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(href) || href === '' || href === '#') continue;
      if (href.startsWith('#')) {
        const id = href.slice(1);
        if (id !== 'estimate-form' && !idsByUrl.get(p.url)?.has(id)) dead.push(p.url + ' ' + href);
        continue;
      }
      if (!href.startsWith('/')) continue;
      const [cleanPath, hash] = href.split('#');
      const target = cleanPath === '/' ? path.join(dir, 'index.html')
        : cleanPath.endsWith('/') ? path.join(dir, cleanPath.slice(1), 'index.html')
        : path.join(dir, cleanPath.slice(1));
      if (!fs.existsSync(target)) { dead.push(p.url + ' ' + href); continue; }
      if (hash && hash !== 'estimate-form') {
        const targetUrl = cleanPath === '' ? p.url : (cleanPath.endsWith('/') ? cleanPath : cleanPath + '/');
        const ids = idsByUrl.get(targetUrl === '/' ? '/' : targetUrl);
        if (ids && !ids.has(hash)) dead.push(p.url + ' ' + href);
      }
    }
  }
  line(dead.length === 0, 'AB4', label + ': internal links and anchors resolve',
    dead.length ? dead.slice(0, 3).join('; ') : 'all resolve');
  return pages;
}

const EXPECTED_ALDER = ['/', '/404.html', '/about/', '/contact/', '/privacy/', '/projects/', '/reviews/',
  '/service-areas/', '/services/', '/services/repairs-leaks/', '/services/roof-inspection/',
  '/services/roof-replacement/', '/services/storm-damage/', '/terms/'].sort();
const EXPECTED_CLEAN = EXPECTED_ALDER.filter((u) => u !== '/reviews/');

try {
  fs.rmSync(SCRATCH, { recursive: true, force: true });
  const alderDir = path.join(SCRATCH, 'alder');
  const alderBuild = build(null, alderDir);
  line(alderBuild.status === 0, 'AB1', 'demo build exits 0', 'exit=' + alderBuild.status);
  if (alderBuild.status === 0) {
    const urls = urlSet(alderDir);
    line(JSON.stringify(urls) === JSON.stringify(EXPECTED_ALDER), 'AB1', 'demo URL set is exact (no /faq/, no extra)',
      'count=' + urls.length + ' extra=' + urls.filter((u) => !EXPECTED_ALDER.includes(u)).join(',') + ' missing=' + EXPECTED_ALDER.filter((u) => !urls.includes(u)).join(','));
    pageChecks(alderDir, 'demo');
    const robots = fs.existsSync(path.join(alderDir, 'robots.txt')) ? fs.readFileSync(path.join(alderDir, 'robots.txt'), 'utf8') : '';
    line(/Disallow: \//.test(robots) && !fs.existsSync(path.join(alderDir, 'sitemap.xml')), 'AB5',
      'demo (non-indexable): disallow robots, no sitemap', 'sitemap=' + fs.existsSync(path.join(alderDir, 'sitemap.xml')));
  }

  /* Clean non-demo fixture: the same transform tests/client-check.test.mjs
     uses for its clean client, plus reviews switched off (E2 coverage). */
  const clean = JSON.parse(JSON.stringify(read('alder')));
  clean.slug = fixtureSlug;
  clean.biz.slug = fixtureSlug;
  clean.biz.name = 'Clean Roofing';
  clean.biz.brand = 'Clean';
  clean.biz.phone = '(515) 222-3344';
  clean.biz.email = 'hello@cleanroofing.com';
  clean.biz.founder = 'A. Owner';
  clean.biz.rating = '4.9';
  clean.biz.reviews = '91';
  clean.biz.roofs = '120';
  clean.biz.warranty = '15';
  clean.biz.trust1 = 'Family owned';
  clean.biz.trust2 = 'Free estimates';
  clean.biz.url = 'https://cleanroofing.com/';
  clean.biz.seoTitle = 'Clean Roofing | Roof replacement in Iowa';
  clean.biz.desc = 'Roof replacement across {{area}} by our own crew.';
  clean.biz.area = 'Iowa'; clean.biz.base = 'Iowa';
  clean.biz.address = '1 Main Street, Des Moines, IA';
  clean.biz.keywords = ['roof replacement Iowa'];
  clean.copy.aboutSignature = 'We work across {{area}}.';
  const swap = [
    [/\broofing\b/gi, 'piping'], [/\broofs?\b/gi, 'pipes'], [/\broofer\b/gi, 'plumber'],
    [/\bshingles?\b/gi, 'fittings'], [/\bhail\b/gi, 'storm'], [/\binsurance\b/gi, 'coverage'],
    [/\bAlder\b/gi, 'Clean'], [/\bIowa\b/gi, 'the county'], [/\bDes Moines\b/gi, 'Springfield'],
    [/\bCedar Rapids\b/gi, 'Springfield'], [/\bAmes\b/gi, 'Springfield'],
  ];
  for (const k of Object.keys(clean.copy)) {
    clean.copy[k] = clean.copy[k].split(/(\{\{[^}]*\}\})/).map((part, i) => {
      if (i % 2) return part;
      let v = part;
      for (const [re, to] of swap) v = v.replace(re, to);
      return v;
    }).join('');
  }
  clean.lists.footerContact = clean.lists.footerContact.map((it) => ({
    ...it,
    value: String(it.value).replace('(555) 018-4400', '(515) 222-3344')
      .replace('hello@alder-roofing.vercel.app', 'hello@cleanroofing.com')
      .replace('123 Main Street, Des Moines, IA', '1 Main Street, Springfield')
      .replace('Mon to Fri, 7am to 5pm', 'Mon to Fri, 8am to 5pm'),
    href: String(it.href || '').replace('+15550184400', '+15152223344')
      .replace('hello@alder-roofing.vercel.app', 'hello@cleanroofing.com'),
  }));
  clean.about = Object.assign({}, clean.about, { values: [
    { title: 'Clear written estimates', text: 'We put the price and the scope in writing before any work starts.' },
    { title: 'Local crews', text: 'The people who quote the job are the people who do it.' },
  ] });
  clean.demo = false;
  clean.demoValues = [];
  for (const k of ['facebook', 'instagram', 'youtube', 'x', 'google']) clean.biz[k] = '';
  clean.indexable = true;
  clean.ownerEmail = 'owner@cleanroofing.com';
  clean.domain = 'https://cleanroofing.com';
  clean.vercelProdHost = 'clean.vercel.app';
  clean.legal = { businessName: 'Clean Roofing Company LLC', operatorName: 'Clean Roofing Company LLC',
    address: '14 Elm Court, Springfield', email: 'legal@cleanroofing.com', effectiveDate: '2026-12-04',
    governingLaw: 'Illinois, United States', privacy: 'https://cleanroofing.com/privacy', terms: 'https://cleanroofing.com/terms' };
  for (const k of ['services', 'projects', 'reviews', 'faqGroups', 'serviceAreas']) {
    if (Array.isArray(clean[k])) clean[k] = clean[k].map(({ demo, ...rest }) => rest);
  }
  clean.pages.reviews.on = false;
  fs.writeFileSync(fixtureFile, JSON.stringify(clean, null, 2) + '\n');

  const cleanDir = path.join(SCRATCH, 'clean');
  const cleanBuild = build(fixtureSlug, cleanDir);
  line(cleanBuild.status === 0, 'AB2', 'clean non-demo build exits 0', 'exit=' + cleanBuild.status);
  if (cleanBuild.status === 0) {
    const urls = urlSet(cleanDir);
    line(JSON.stringify(urls) === JSON.stringify(EXPECTED_CLEAN), 'AB2',
      'clean URL set is exact (reviews off -> no /reviews/ route)',
      'count=' + urls.length + ' extra=' + urls.filter((u) => !EXPECTED_CLEAN.includes(u)).join(',') + ' missing=' + EXPECTED_CLEAN.filter((u) => !urls.includes(u)).join(','));
    pageChecks(cleanDir, 'clean fixture');
    const sitemapPath = path.join(cleanDir, 'sitemap.xml');
    const locs = fs.existsSync(sitemapPath)
      ? [...fs.readFileSync(sitemapPath, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace('https://cleanroofing.com', '') || '/')
      : [];
    const wantSitemap = urls.filter((u) => u !== '/404.html').sort();
    line(JSON.stringify([...locs].sort()) === JSON.stringify(wantSitemap) && !locs.some((l) => l.includes('/faq')),
      'AB5', 'indexable fixture: sitemap lists exactly the built 200 URLs (no /faq/)',
      'locs=' + locs.length + ' want=' + wantSitemap.length);
    const robots = fs.existsSync(path.join(cleanDir, 'robots.txt')) ? fs.readFileSync(path.join(cleanDir, 'robots.txt'), 'utf8') : '';
    line(/Allow: \//.test(robots) && /Sitemap: https:\/\/cleanroofing\.com\/sitemap\.xml/.test(robots), 'AB5',
      'indexable fixture: robots allows and points at the sitemap', '');
  }
} catch (err) {
  line(false, 'ABX', 'the gate ran to completion', String(err && err.message || err).slice(0, 140));
} finally {
  /* The clean build's prebuild rewrote lib/brand.generated.json with the
     fixture's name; restore Alder's tracked brand file. */
  try {
    spawnSync(process.execPath, ['scripts/sync-brand.mjs'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, CLIENT: 'alder' } });
  } catch { /* best effort; a stale brand file would show in git status */ }
  fs.rmSync(fixtureFile, { force: true });
  fs.rmSync(SCRATCH, { recursive: true, force: true });
}
console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
