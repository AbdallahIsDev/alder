#!/usr/bin/env node
// tests/client-check.test.mjs — Gate LC.
// HARNESS: writes two fixture client files into clients/, reads them in-process,
// and builds the dirty one. No network, no database.
//
// What it proves:
//   LC1 a clean non-demo client passes with no errors
//   LC2 a dirty non-demo client lists every placeholder/demo value by name
//   LC3 the demo client only gets warnings and still passes
//   LC4 `npm run client:check -- <slug>` is the readable operator command
//   LC5 a build of a dirty non-demo client fails with the same list
//   LC8 a clean client whose Privacy and Terms pages are on needs no legal URL, and builds
//   LC9 a client whose Privacy or Terms page is off must give that legal URL (https)
//   LC10 a supplied legal URL that is not https is refused, page on or off
//   LC11 the Astro build gate (scripts/check-client-build.mjs) fails a dirty
//        non-demo client and an indexable sample, passes the clean fixture
//   LC12 sync-brand for a non-Alder client writes that client's name into the
//        generated brand JSON (the Astro prebuild regenerates it per client)
//   LC13 SITE_URL gate: indexable build without a real SITE_URL fails,
//        non-indexable demo build only warns

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkClient } from '../lib/client-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what).padEnd(52)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 100) : ''}`);
};
const read = (slug) => JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', slug + '.json'), 'utf8'));
const write = (slug, obj) => {
  const f = path.join(ROOT, 'clients', slug + '.json');
  fs.writeFileSync(f, JSON.stringify(obj, null, 2) + '\n');
  return f;
};

const temp = [];
const cleanSlug = 'audit-check-clean';
const dirtySlug = 'audit-check-dirty';
const sampleSlug = 'samples/audit-check-sample';
const sampleDir = path.join(ROOT, 'clients', 'samples');
const sampleFile = path.join(sampleDir, 'audit-check-sample.json');
let createdSampleDir = false;
try {
  const base = read('alder');
  const clean = JSON.parse(JSON.stringify(base));
  clean.slug = cleanSlug;
  clean.biz.slug = cleanSlug;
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
  /* A clean non-demo client must speak its own trade. Replace the demo's
     vertical vocabulary so the new "no roofing words" rule can pass. */
  const swap = [
    [/\broofing\b/gi, 'piping'], [/\broofs?\b/gi, 'pipes'], [/\broofer\b/gi, 'plumber'],
    [/\bshingles?\b/gi, 'fittings'], [/\bhail\b/gi, 'storm'], [/\binsurance\b/gi, 'coverage'],
    [/\bAlder\b/gi, 'Clean'], [/\bIowa\b/gi, 'the county'], [/\bDes Moines\b/gi, 'Springfield'],
    [/\bCedar Rapids\b/gi, 'Springfield'], [/\bAmes\b/gi, 'Springfield'],
  ];
  for (const k of Object.keys(clean.copy)) {
    /* tokens such as {{roofs}} name config keys: swap only the words between them */
    clean.copy[k] = clean.copy[k].split(/(\{\{[^}]*\}\})/).map((part, i) => {
      if (i % 2) return part;
      let v = part;
      for (const [re, to] of swap) v = v.replace(re, to);
      return v;
    }).join('');
  }
  /* Contact rows are their own config list; a real client cannot inherit the demo's. */
  clean.lists.footerContact = clean.lists.footerContact.map((it) => ({
    ...it,
    value: String(it.value).replace('(555) 018-4400', '(515) 222-3344')
      .replace('hello@alder-roofing.vercel.app', 'hello@cleanroofing.com')
      .replace('123 Main Street, Des Moines, IA', '1 Main Street, Springfield')
      .replace('Mon to Fri, 7am to 5pm', 'Mon to Fri, 8am to 5pm'),
    href: String(it.href || '').replace('+15550184400', '+15152223344')
      .replace('hello@alder-roofing.vercel.app', 'hello@cleanroofing.com'),
  }));
  /* The About values are client text: the demo's sample values would fail this check, so the clean client has its own. */
  clean.about = Object.assign({}, clean.about, { values: [
    { title: 'Clear written estimates', text: 'We put the price and the scope in writing before any work starts.' },
    { title: 'Local crews', text: 'The people who quote the job are the people who do it.' },
  ] });
  clean.demo = false;
  clean.demoValues = [];
  /* a real client has its own social pages (or none); the demo's platform home pages are not kept */
  for (const k of ['facebook', 'instagram', 'youtube', 'x', 'google']) clean.biz[k] = '';
  clean.indexable = true;
  clean.ownerEmail = 'owner@cleanroofing.com';
  clean.domain = 'https://cleanroofing.com';
  clean.vercelProdHost = 'clean.vercel.app';
  clean.legal = { businessName: 'Clean Roofing Company LLC', operatorName: 'Clean Roofing Company LLC',
    address: '14 Elm Court, Springfield', email: 'legal@cleanroofing.com', effectiveDate: '2026-12-04',
    governingLaw: 'Illinois, United States', privacy: 'https://cleanroofing.com/privacy', terms: 'https://cleanroofing.com/terms' };
  /* A real client's items are not demo items: drop the flag the demo file sets. */
  for (const k of ['services', 'projects', 'reviews', 'faqGroups', 'serviceAreas']) {
    if (Array.isArray(clean[k])) clean[k] = clean[k].map(({ demo, ...rest }) => rest);
  }
  temp.push(write(cleanSlug, clean));

  const good = checkClient(cleanSlug, ROOT);
  line(good.ok && good.errors.length === 0, 'LC1', 'a clean non-demo client passes',
    'errors=' + good.errors.length + ' warnings=' + good.warnings.length);

  /* LC8: pages on -> the built page is the legal link, so no URL is needed; the client still builds. */
  const noUrlSlug = 'audit-check-nourl';
  const noUrl = JSON.parse(JSON.stringify(clean));
  noUrl.slug = noUrlSlug;
  noUrl.biz.slug = noUrlSlug;
  noUrl.legal.privacy = '';
  noUrl.legal.terms = '';
  noUrl.pages = Object.assign({}, noUrl.pages, { privacy: { on: true }, terms: { on: true } });
  temp.push(write(noUrlSlug, noUrl));
  const noUrlRes = checkClient(noUrlSlug, ROOT);
  line(noUrlRes.ok && noUrlRes.errors.length === 0, 'LC8', 'pages on: a client needs no legal URL',
    'errors=' + noUrlRes.errors.length + ' ' + noUrlRes.errors.join(' | '));
  const noUrlOut = path.join(ROOT, '_debug', 'client-check', 'nourl', 'index.html');
  const noUrlBuilt = spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', noUrlSlug,
    '--out', noUrlOut], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const noUrlHtml = fs.existsSync(noUrlOut) ? fs.readFileSync(noUrlOut, 'utf8') : '';
  line(noUrlBuilt.status === 0 && /href="\/privacy\/"/.test(noUrlHtml) && /href="\/terms\/"/.test(noUrlHtml), 'LC8',
    'the no-URL client builds and links to the built legal pages', 'exit=' + noUrlBuilt.status);

  /* LC9: a page that is off needs its URL, and an empty one is refused. */
  const offSlug = 'audit-check-offurl';
  const offUrl = JSON.parse(JSON.stringify(noUrl));
  offUrl.slug = offSlug;
  offUrl.biz.slug = offSlug;
  offUrl.pages = Object.assign({}, offUrl.pages, { privacy: { on: false }, terms: { on: false } });
  temp.push(write(offSlug, offUrl));
  const offRes = checkClient(offSlug, ROOT);
  const offText = offRes.errors.join(' | ');
  line(!offRes.ok && offText.includes('missing legal URL: legal.privacy') && offText.includes('missing legal URL: legal.terms'),
    'LC9', 'pages off: each legal URL is required', 'errors=' + offRes.errors.length);

  /* LC10: a URL that is supplied must be https, with the page on or off. */
  const badSlug = 'audit-check-badurl';
  const bad2 = JSON.parse(JSON.stringify(noUrl));
  bad2.slug = badSlug;
  bad2.biz.slug = badSlug;
  bad2.legal.privacy = 'http://cleanroofing.com/privacy';
  bad2.legal.terms = 'cleanroofing.com/terms';
  temp.push(write(badSlug, bad2));
  const badRes = checkClient(badSlug, ROOT);
  const badText = badRes.errors.join(' | ');
  line(!badRes.ok && badText.includes('legal.privacy must be a full https://') && badText.includes('legal.terms must be a full https://'),
    'LC10', 'a supplied legal URL that is not https is refused', 'errors=' + badRes.errors.length);

  const dirty = JSON.parse(JSON.stringify(base));
  dirty.slug = dirtySlug;
  dirty.biz.slug = dirtySlug;
  dirty.demo = false;
  dirty.demoValues = [];
  dirty.domain = 'https://dirtyroofing.com'; /* the canonical below still points at the demo */
  delete dirty.legal;
  dirty.pages = Object.assign({}, dirty.pages, { privacy: { on: false }, terms: { on: false } });
  delete dirty.ownerEmail;
  delete dirty.indexable;
  temp.push(write(dirtySlug, dirty));
  const bad = checkClient(dirtySlug, ROOT);
  const text = bad.errors.join(' | ');
  const wanted = ['555', 'email', 'founder', 'rating', 'reviews', 'roofs', 'warranty',
    'privacy', 'terms', 'owner_email', 'indexable', 'domain', 'biz.url', 'demo host'];
  line(!bad.ok && wanted.every(k => text.includes(k)), 'LC2', 'the dirty client lists every problem',
    'errors=' + bad.errors.length + ' missing=' + wanted.filter(k => !text.includes(k)).join(','));
  line(bad.errors.every(s => s.trim().length > 8), 'LC2', 'each problem is a readable sentence',
    'sample=' + (bad.errors[0] || '').slice(0, 60));

  const demo = checkClient('alder', ROOT);
  line(demo.ok && demo.errors.length === 0 && demo.warnings.length > 0, 'LC3',
    'the demo only warns and still passes', 'warnings=' + demo.warnings.length);

  const cli = spawnSync(process.execPath, ['scripts/client-check.mjs', cleanSlug], { cwd: ROOT, encoding: 'utf8' });
  line(cli.status === 0 && /ok|clean|passed/i.test(cli.stdout + cli.stderr), 'LC4',
    'client:check reports a clean client', 'exit=' + cli.status);
  const cliBad = spawnSync(process.execPath, ['scripts/client-check.mjs', dirtySlug], { cwd: ROOT, encoding: 'utf8' });
  line(cliBad.status === 1 && /555/.test(cliBad.stdout + cliBad.stderr), 'LC4',
    'client:check fails a dirty client with named problems', 'exit=' + cliBad.status);

  const built = spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', dirtySlug,
    '--out', path.join(ROOT, '_debug', 'client-check', 'index.html')], { cwd: ROOT, encoding: 'utf8' });
  line(built.status === 1 && /555|demo value|owner_email/.test(built.stderr), 'LC5',
    'build refuses a dirty non-demo client', 'exit=' + built.status);

  /* LC7: the clean non-demo client also builds (no placeholder token survives). */
  const cleanBuilt = spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', cleanSlug,
    '--out', path.join(ROOT, '_debug', 'client-check', 'clean', 'index.html')], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const cleanNote = String(cleanBuilt.stderr || '').split('\n').find((l) => /placeholder|Unknown|error/i.test(l)) || '';
  line(cleanBuilt.status === 0, 'LC7', 'a clean non-demo client builds', 'exit=' + cleanBuilt.status + ' ' + cleanNote);
  createdSampleDir = !fs.existsSync(sampleDir);
  fs.mkdirSync(sampleDir, { recursive: true });
  const sample = JSON.parse(JSON.stringify(base));
  sample.slug = sampleSlug;
  sample.biz.slug = sampleSlug;
  sample.demo = false;
  sample.indexable = false;
  fs.writeFileSync(sampleFile, JSON.stringify(sample, null, 2) + '\n');
  temp.push(sampleFile);

  const ignored = spawnSync('git', ['check-ignore', '-q', '--', path.relative(ROOT, sampleFile)], { cwd: ROOT });
  line(ignored.status === 0, 'LC6', 'clients/samples config files are ignored by Git', 'exit=' + ignored.status);
  const sampleResult = checkClient(sampleSlug, ROOT);
  line(sampleResult.demo && sampleResult.ok && sampleResult.errors.length === 0 && sampleResult.warnings.length > 0,
    'LC6', 'sample configs report placeholders as warnings and pass',
    `demo=${sampleResult.demo} errors=${sampleResult.errors.length} warnings=${sampleResult.warnings.length}`);
  const sampleCli = spawnSync(process.execPath, ['scripts/client-check.mjs', sampleSlug], { cwd: ROOT, encoding: 'utf8' });
  line(sampleCli.status === 0 && /WARN/.test(sampleCli.stdout + sampleCli.stderr), 'LC6',
    'client:check accepts a sample path and prints warnings', 'exit=' + sampleCli.status);

  sample.indexable = true;
  fs.writeFileSync(sampleFile, JSON.stringify(sample, null, 2) + '\n');
  const rejected = spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', sampleSlug,
    '--out', path.join(ROOT, '_debug', 'client-check', 'indexed-sample', 'index.html')], { cwd: ROOT, encoding: 'utf8' });
  line(rejected.status === 1 && /sample.*indexable|indexable.*sample/i.test(rejected.stderr), 'LC6',
    'build refuses an indexable sample', 'exit=' + rejected.status);
  line(!fs.existsSync(path.join(ROOT, '_debug', 'client-check', 'indexed-sample', 'index.html')), 'LC6',
    'rejected sample build writes no HTML');

  sample.indexable = false;
  fs.writeFileSync(sampleFile, JSON.stringify(sample, null, 2) + '\n');
  const sampleBuild = spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', sampleSlug,
    '--out', path.join(ROOT, '_debug', 'client-check', 'sample', 'index.html')], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  line(sampleBuild.status === 0 && fs.existsSync(path.join(ROOT, '_debug', 'client-check', 'sample', 'index.html')),
    'LC6', 'build accepts a non-indexable sample slug', 'exit=' + sampleBuild.status);

  /* LC11: the Astro prebuild gate fails the same dirty config the legacy
     build refuses (and an indexable sample), and passes the clean fixture. */
  const gateEnv = (slug) => ({ ...process.env, CLIENT: slug });
  const gateDirty = spawnSync(process.execPath, ['scripts/check-client-build.mjs'], { cwd: ROOT, encoding: 'utf8', env: gateEnv(dirtySlug) });
  line(gateDirty.status === 1 && /not ready for a real client|555|demo value|owner_email/.test(gateDirty.stderr), 'LC11',
    'Astro build gate refuses a dirty non-demo client', 'exit=' + gateDirty.status);
  const gateCleanAstro = spawnSync(process.execPath, ['scripts/check-client-build.mjs'], { cwd: ROOT, encoding: 'utf8', env: { ...gateEnv(cleanSlug), SITE_URL: 'https://cleanroofing.com' } });
  line(gateCleanAstro.status === 0, 'LC11', 'Astro build gate passes a clean non-demo client', 'exit=' + gateCleanAstro.status);
  sample.indexable = true;
  fs.writeFileSync(sampleFile, JSON.stringify(sample, null, 2) + '\n');
  const gateSample = spawnSync(process.execPath, ['scripts/check-client-build.mjs'], { cwd: ROOT, encoding: 'utf8', env: gateEnv(sampleSlug) });
  line(gateSample.status === 1 && /sample configs must set indexable: false/.test(gateSample.stderr), 'LC11',
    'Astro build gate refuses an indexable sample', 'exit=' + gateSample.status);
  sample.indexable = false;
  fs.writeFileSync(sampleFile, JSON.stringify(sample, null, 2) + '\n');

  /* LC12: the Astro prebuild runs sync-brand for the selected client, so the
     function-bundled brand JSON carries that client's name, not Alder's.
     BRAND_OUT keeps the tracked lib/brand.generated.json untouched here. */
  const brandOut = path.join(ROOT, '_debug', 'client-check', 'brand-clean.json');
  temp.push(brandOut);
  const brandSync = spawnSync(process.execPath, ['scripts/sync-brand.mjs'], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, CLIENT: cleanSlug, BRAND_OUT: brandOut },
  });
  let brandName = '';
  try { brandName = JSON.parse(fs.readFileSync(brandOut, 'utf8')).name || ''; } catch { /* asserted below */ }
  line(brandSync.status === 0 && brandName === 'Clean Roofing', 'LC12',
    'sync-brand writes the selected (non-Alder) client name into the brand JSON',
    'exit=' + brandSync.status + ' name=' + brandName);

  /* LC13: SITE_URL gate (E5). The clean fixture is indexable, so the gate
     must fail without SITE_URL and with a localhost value; the Alder demo
     (non-indexable) only warns and still passes. */
  const noSiteEnv = { ...gateEnv(cleanSlug) };
  delete noSiteEnv.SITE_URL;
  const gateNoSite = spawnSync(process.execPath, ['scripts/check-client-build.mjs'], { cwd: ROOT, encoding: 'utf8', env: noSiteEnv });
  line(gateNoSite.status === 1 && /SITE_URL/.test(gateNoSite.stderr), 'LC13',
    'indexable build without SITE_URL fails the Astro gate', 'exit=' + gateNoSite.status);
  const gateLocalSite = spawnSync(process.execPath, ['scripts/check-client-build.mjs'], { cwd: ROOT, encoding: 'utf8', env: { ...gateEnv(cleanSlug), SITE_URL: 'http://localhost:3000' } });
  line(gateLocalSite.status === 1 && /SITE_URL/.test(gateLocalSite.stderr), 'LC13',
    'indexable build with localhost SITE_URL fails the Astro gate', 'exit=' + gateLocalSite.status);
  const demoEnv = { ...process.env, CLIENT: 'alder' };
  delete demoEnv.SITE_URL;
  const gateDemoSite = spawnSync(process.execPath, ['scripts/check-client-build.mjs'], { cwd: ROOT, encoding: 'utf8', env: demoEnv });
  line(gateDemoSite.status === 0, 'LC13',
    'non-indexable demo build only warns without SITE_URL', 'exit=' + gateDemoSite.status);
} catch (err) {
  line(false, 'LCX', 'the gate ran to completion', String(err && err.message || err).slice(0, 140));
} finally {
  for (const f of temp) fs.rmSync(f, { force: true });
  if (createdSampleDir) fs.rmdirSync(sampleDir);
}
console.log(`\n${total - failed}/${total} passed`);
if (failed) process.exitCode = 1;
