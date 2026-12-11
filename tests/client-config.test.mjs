#!/usr/bin/env node
// tests/client-config.test.mjs — Gate C.
// HARNESS: runs build-static.js a few times into _debug/client-build. No network.
//
// What it proves:
//   C1  Alder's page is byte-identical to the build from origin/main (455245e)
//   C2  clients/example.json builds a different page with none of Alder's name,
//       phone or domain left in it
//   C3  a missing client file fails with one line and writes nothing
//   C4  invalid JSON fails with one line
//   C5  a missing key is named
//   C6  an unknown key is refused
//   C7  a copy key that collides with BIZ is refused
//
// Mutation: change one value in clients/alder.json and C1 fails. Put the phone
// back inline in index.html and C2 fails.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveSender } from '../lib/client.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_debug', 'client-build');

/* The build of origin/main (fa6030d) with the CSS moved out of the page and
   linked root-absolute (visual-polish): the <style> block is gone and a <link>
   takes its place, so the page hash moved — 20948309… before, 23af892b… with a
   relative href, be79571b… with /assets/css/styles.css.

   lead-safety moved it to aa71755b… with the bounded form retry. This review
   moves it aa71755bf242ae8a7a9af32833d29bb52abfe5731e74ee05a3069a40ef4d20d5
   -> 80d6281c5d4a333db88b411d749b2acc42801b49ddb7c849f2731fa4c9cddbef
   (index.html only): the timeout rationale now matches maxDuration 30, and an
   in-page duplicate hides unsent edited recap values. The other three output
   hashes below are unchanged and prove no other client-data output changed.

   The lifecycle round moves it 80d6281c… -> 27a08c72… (index.html and
   clients/alder.json): the form has a panel for a held request and for an
   unavailable business; its four service options and the no-JS form print
   the services section's own keys (the 4th is "Free roof inspection", with
   the new copy key service4Hint); the dimmed area no longer closes the form.
   The manifest, robots and sitemap hashes are unchanged.

   The modal round moves it 27a08c72… -> 193536b8… (index.html and
   assets/css/styles.css): the thank-you screen is three groups instead of five
   siblings, its three "what happens next" lines are one line each at 320px, the
   held state really hides the recap and the next steps, the answers survive a
   close in sessionStorage, and the form may invite itself once per session.
   The manifest, robots and sitemap hashes are unchanged.

   The radius rounds move the HTML to e9dccc4d… (permanent 12 px scale,
   sitewide radius rule, CTA corners, back-to-top ring, no DEV radius row).
   Before 2026-11-26 this assertion pinned the origin/main build 193536b8…;
   after it pins this branch's build. Cost: an accidental HTML edit still fails
   until the baseline is moved deliberately. */
// 2026-11-28: moved deliberately for the site-lifecycle round (Parts 4-5:
// the neutral sentence for a terminated host, the estimate form's one border
// and the draft/focus rules). The manifest, robots and sitemap hashes below
// did not move.
// 2026-11-28 (PR43 review): moved deliberately for the held visitor pane —
// the recap now stays and the heading/body no longer repeat each other.
// Verified by rebuilding index.html with --client alder independently.
// 2026-11-28 (ui-fixes-2): moved for the entry-time phone filter, the new
// held panel, the shared field border and the focus target. Independently
// reproduced by building index.html with --client alder from this branch.
// 2026-11-29 (owner-bot-fixes): rebuilt for the /status, keyboard and
// entry-time changes. Independently reproduced with --client alder.
// 2026-11-30 (first-client-prep, items 1-2): moved deliberately because the
// footer social and legal links became config-driven (the demo now emits no
// dead anchors), the robots meta became the per-client "indexable" token, and
// a non-indexable demo writes a Disallow-all robots.txt with NO sitemap at all.
// The manifest hash is unchanged; the sitemap baseline is now the word
// "missing" for the demo. Independently reproduced with --client alder.
/* 2026-11-30 (content-config-pass): both baselines moved deliberately. The page
   now bakes every section/modal/form word from clients/<slug>.json, generates
   footer and OfferCatalog lists from config arrays, allows per-client asset path
   maps, and ships a key-placeholder dev BIZ. The manifest is generated from the
   client's themeColor, manifestLang and manifestCategories instead of a fixed
   file. Robots and sitemap are unchanged. Independently reproduced with
   `npm run build` (--client alder) on this branch. */
// 2026-12-03 (sample-safety, item 2): moved deliberately because built pages
// now omit the debug panel markup and panel script. Hash only; client data,
// robots, and manifest expectations are unchanged.
// 2026-12-04 (multipage-site item 1): the runtime window.BIZ object gains one key, siteRoot (the
// 2026-12-04 (multipage-site item 2): the header navigation and the footer link lists are generated from
// 2026-12-04 (multipage-site item 3): the home before/after script tolerates a page with no .ba section
// 2026-12-04: moved for multipage item 2 (nav and footer links come from config; the .ba guard for sub-pages).
// 2026-12-04 (multipage): the demo home is non-indexable, so it drops canonical and OG tags like every other page.
// 2026-12-04 (multipage item 5): the runtime window.BIZ object gains the copy keys of the new About and
// Services sections (11 keys). The visible home is byte-identical apart from its BIZ line; the hash moves for that reason only.
// 2026-12-04 (PR #57 follow-up, items 1-9): re-pinned. The home was diffed against 217006f: the only differences are the
// items in the brief (arrow viewBox on built buttons, the button copy and keys, the small About paragraph moved to /about/,
// the How we work step 1 wording, the footer social row with its URLs, and the BIZ line's new keys). Hash below.
// 2026-12-06 (legacy-exempt): moved deliberately because the built home's BIZ
// copy block changed with the contact revamp — new Astro-contact-only keys
// (contactFormIntro, contactEmailNote, contactDirectionsLabel) and the
// contactTitle/contactIntro value changes. Visible home unchanged; the
// manifest, robots and sitemap hashes did not move.
const BASELINE = 'be0f01815dac59f382b4f4ac5995e41815395e37cd3ebd35f46f5187d90b3286';
const BASELINE_MANIFEST = '5c71e53e4c518db5f535ca7c2db7213b3f3f039139349ee538daa8850d041bee';
const BASELINE_ROBOTS = 'a8f31103361fca68bef71fc69cff844b7c23bd3d64d2b872d74690cbda656bfc';
const BASELINE_SITEMAP = 'missing';

/* 2026-12-03 (sample-safety, item 1): non-indexable builds omit canonical,
   Open Graph and Twitter tags. Rebuilt from this branch with --client alder. */

let total = 0;
let failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what).padEnd(52)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 96) : ''}`);
};

const build = (args) => spawnSync(process.execPath, ['build-static.js', 'index.html', ...args], {
  cwd: ROOT, encoding: 'utf8', timeout: 120000,
});
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const outPath = (name) => path.join(OUT, name, 'index.html');

const tempClients = [];
const tempClient = (name, body) => {
  const file = path.join(ROOT, 'clients', name + '.json');
  fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body, null, 2));
  tempClients.push(file);
  return name;
};

try {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  /* C1: every file the build writes from client data. */
  const r1 = build(['--out', outPath('alder')]);
  const h1 = r1.status === 0 ? sha(outPath('alder')) : 'build-failed';
  const manifest = path.join(OUT, 'alder', 'site.webmanifest');
  const hm = fs.existsSync(manifest) ? sha(manifest) : 'missing';
  const dir1 = path.join(OUT, 'alder');
  const hr = fs.existsSync(path.join(dir1, 'robots.txt')) ? sha(path.join(dir1, 'robots.txt')) : 'missing';
  const hs = fs.existsSync(path.join(dir1, 'sitemap.xml')) ? sha(path.join(dir1, 'sitemap.xml')) : 'missing';
  line(h1 === BASELINE && hm === BASELINE_MANIFEST && hr === BASELINE_ROBOTS && hs === BASELINE_SITEMAP, 'C1',
    'Alder build matches the pinned baseline',
    `html=${h1.slice(0, 8)} man=${hm.slice(0, 6)} robots=${hr.slice(0, 6)} map=${hs.slice(0, 6)}`);

  /* C9: the email brand name follows the client file, not the blank template. */
  {
    const brand = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'brand.generated.json'), 'utf8'));
    line(brand.name === 'Alder Roofing', 'C9', 'the email brand name comes from the client file',
      `name=${JSON.stringify(brand.name)}`);
  }

  /* C17: the demo client's only production host is the deployment alias.
     MEANING CHANGE 2026-11-30 (first-client-prep item 2): before this round the
     assertion also required the demo robots.txt and sitemap.xml to carry that
     host. The demo is now non-indexable, so robots.txt disallows everything and
     no sitemap is written; the host rule now applies to the page plus robots.txt,
     and the absence of a sitemap is asserted here and in Gate IX. Since
     2026-12-03 the demo has no canonical/share tags; host attributes remain
     checked for the runtime debug gate. */
  {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', 'alder.json'), 'utf8'));
    const host = 'alder-roofing.vercel.app';
    const out = fs.readFileSync(outPath('alder'), 'utf8');
    const robots = fs.readFileSync(path.join(OUT, 'alder', 'robots.txt'), 'utf8');
    const noMap = !fs.existsSync(path.join(OUT, 'alder', 'sitemap.xml'));
    const files = [out, robots];
    /* MEANING CHANGE 2026-12-04 (multipage): a non-indexable page carries no canonical, so the
       demo page no longer names the host in a canonical link. The host still appears in the
       production-host attributes, and the page must not carry a canonical at all. */
    const noCanonical = !out.includes('rel="canonical"');
    const expected = [
      'data-prod-host="' + host + '"',
      'data-prod-vercel-host="' + host + '"',
    ];
    const noShare = !/<link\b(?=[^>]*\brel="canonical")[^>]*>|<(?:meta|link)\b(?=[^>]*(?:property|name)="(?:og:|twitter:))[^>]*>/i.test(out);
    const stale = ['alderroof.com', 'www.alderroof.com'].filter((v) => files.some((f) => f.includes(v)));
    const ok = cfg.domain === 'https://' + host && cfg.vercelProdHost === host
      && expected.every((v) => out.includes(v)) && noCanonical && noShare && /Disallow:\s*\//i.test(robots) && noMap
      && stale.length === 0;
    line(ok, 'C17', 'demo client generates only the real Vercel host',
      `cfg=${cfg.domain} expected=${expected.filter((v) => out.includes(v)).length}/${expected.length} canonical=${!noCanonical} noShare=${noShare} noMap=${noMap} stale=${stale.join('|') || 'none'}`);
  }

  /* C2 — and C12/C13 ride along with the same build. */
  const brandBefore = sha(path.join(ROOT, 'lib', 'brand.generated.json'));
  const r2 = build(['--client', 'example', '--out', outPath('example')]);
  const brandAfter = sha(path.join(ROOT, 'lib', 'brand.generated.json'));
  const out = r2.status === 0 ? fs.readFileSync(outPath('example'), 'utf8') : '';
  const leaked = ['Alder Roofing', '(555) 018-4400', 'alder-roofing.vercel.app',
    'Tear-off to final shingle', 'Four ways we', 'Ready for a roof you']
    .filter((v) => out.includes(v));
  line(r2.status === 0 && out.length > 0 && sha(outPath('example')) !== BASELINE && leaked.length === 0,
    'C2', 'a second client builds clean', `exit=${r2.status} leaked=${leaked.join('|') || 'none'}`);

  /* C12: the two files follow the client's own address. */
  {
    const dir2 = path.join(OUT, 'example');
    const robots = fs.readFileSync(path.join(dir2, 'robots.txt'), 'utf8');
    const map = fs.readFileSync(path.join(dir2, 'sitemap.xml'), 'utf8');
    const bad = ['alder-roofing.vercel.app', 'Alder'].filter((v) => robots.includes(v) || map.includes(v));
    line(bad.length === 0 && robots.includes('northline.example') && map.includes('northline.example'),
      'C12', 'robots and sitemap carry the second client address', `leaked=${bad.join('|') || 'none'}`);
  }

  /* C13: a sample build never touches the tracked brand file. */
  {
    const sample = path.join(ROOT, '_debug', 'brand-example.json');
    line(brandBefore === brandAfter && fs.existsSync(sample), 'C13',
      'a sample build leaves lib/brand.generated.json alone',
      `same=${brandBefore === brandAfter} sample=${fs.existsSync(sample)}`);
    fs.rmSync(sample, { force: true });
  }

  /* C14: the sender falls back to the deployment value. */
  {
    const a = resolveSender({ clientSender: 'a@x.test', envFrom: 'b@y.test' });
    const b = resolveSender({ clientSender: '', envFrom: 'b@y.test' });
    const c = resolveSender({ clientSender: '', envFrom: '' });
    line(a === 'a@x.test' && b === 'b@y.test' && c === null, 'C14',
      'a client sender wins, otherwise MAIL_FROM, otherwise the default', `${a}/${b}/${String(c)}`);
  }

  /* C15: the DEV gate's production host is baked from the client domain, not
     left empty or as a placeholder token. */
  {
    const hostOf = (name) => {
      const m = /data-prod-host="([^"]*)"/.exec(fs.readFileSync(outPath(name), 'utf8'));
      return m ? m[1] : '';
    };
    const aliasOf = (name) => {
      const m = /data-prod-vercel-host="([^"]*)"/.exec(fs.readFileSync(outPath(name), 'utf8'));
      return m ? m[1] : '';
    };
    const alderHost = hostOf('alder'), exampleHost = hostOf('example');
    const alias = aliasOf('alder');
    const ok = /^[a-z0-9.-]+$/.test(alderHost) && /^[a-z0-9.-]+$/.test(exampleHost)
      && alderHost !== exampleHost && /^[a-z0-9.-]+$/.test(alias);
    line(ok, 'C15', 'build bakes real production hosts for each client',
      `alder=${alderHost || '(empty)'} example=${exampleHost || '(empty)'} alias=${alias || '(empty)'}`);
  }

  /* C3 */
  const r3 = build(['--client', 'no-such-client', '--out', outPath('missing')]);
  const e3 = String(r3.stderr || '').trim().split('\n').filter(Boolean);
  line(r3.status === 1 && e3.length === 1 && /clients\/no-such-client\.json not found/.test(e3[0])
    && !fs.existsSync(outPath('missing')), 'C3', 'a missing client file fails once and writes nothing',
    `exit=${r3.status} lines=${e3.length}`);

  /* C4 */
  const bad = tempClient('t-badjson', '{ "biz": {');
  const r4 = build(['--client', bad, '--out', outPath('badjson')]);
  line(r4.status === 1 && /not valid JSON/.test(String(r4.stderr || '')), 'C4', 'invalid JSON fails with one line',
    `exit=${r4.status}`);

  /* C5 */
  const alder = JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', 'alder.json'), 'utf8'));
  const missingKey = JSON.parse(JSON.stringify(alder));
  delete missingKey.biz.phone;
  const mk = tempClient('t-missing', missingKey);
  const r5 = build(['--client', mk, '--out', outPath('missingkey')]);
  line(r5.status === 1 && /missing: phone/.test(String(r5.stderr || '')), 'C5', 'a missing key is named',
    `exit=${r5.status}`);

  /* C16: a client without a Vercel production alias cannot build. */
  {
    const noAlias = JSON.parse(JSON.stringify(alder));
    delete noAlias.vercelProdHost;
    const mk = tempClient('t-no-alias', noAlias);
    const r = build(['--client', mk, '--out', outPath('noalias')]);
    line(r.status === 1 && /vercelProdHost/.test(String(r.stderr || '')) && !fs.existsSync(outPath('noalias')),
      'C16', 'a client without vercelProdHost is refused', `exit=${r.status}`);
  }

  /* C6 */
  const unknown = JSON.parse(JSON.stringify(alder));
  unknown.biz.nickname = 'x';
  const uk = tempClient('t-unknown', unknown);
  const r6 = build(['--client', uk, '--out', outPath('unknownkey')]);
  line(r6.status === 1 && /unknown key\(s\): nickname/.test(String(r6.stderr || '')), 'C6', 'an unknown key is refused',
    `exit=${r6.status}`);

  /* C7 */
  const clash = JSON.parse(JSON.stringify(alder));
  clash.copy.name = 'collides';
  const ck = tempClient('t-clash', clash);
  const r7 = build(['--client', ck, '--out', outPath('clash')]);
  line(r7.status === 1 && /collide with BIZ: name/.test(String(r7.stderr || '')), 'C7', 'a copy key cannot shadow BIZ',
    `exit=${r7.status}`);
  /* C10: a copy key no token uses is a build error naming it. */
  {
    const extra = JSON.parse(JSON.stringify(alder));
    extra.copy.extraOne = 'nobody uses this';
    const ek = tempClient('t-unused', extra);
    const r = build(['--client', ek, '--out', outPath('unused')]);
    const err = String(r.stderr || '');
    line(r.status === 1 && err.includes('not used by the page') && err.includes('extraOne'),
      'C10', 'an unused copy key is refused and named', `exit=${r.status}`);
  }

  /* C8: a slug is a file name, nothing else. */
  /* An empty value means "use the default", so it is not in this list. */
  for (const bad of ['../evil', 'Alder', 'alder_copy', '-alder', 'alder.json']) {
    const r = build(['--client', bad, '--out', outPath('slug')]);
    const err = String(r.stderr || '').trim().split('\n').filter(Boolean);
    const ok = r.status === 1 && err.length === 1
      && /Invalid client slug|clients\/alder\.json not found/.test(err[0])
      && !fs.existsSync(outPath('slug'));
    line(ok, 'C8', 'an unsafe or empty slug is refused: ' + JSON.stringify(bad),
      `exit=${r.status} ${err[0] ? err[0].slice(0, 40) : ''}`);
  }
  /* C12: asset paths are a client map, including the inline video TIERS. */
  {
    const cfg = JSON.parse(JSON.stringify(alder));
    cfg.assets = {
      'assets/images/cta-roof.webp': 'assets/images/cta-roof-v2.webp',
      'assets/images/hero/hero-4k.av1.mp4': 'assets/images/hero/hero-4k-v2.av1.mp4',
    };
    const k = tempClient('t-assets', cfg);
    const r = build(['--client', k, '--out', outPath('assets')]);
    const page = r.status === 0 ? fs.readFileSync(outPath('assets'), 'utf8') : '';
    line(r.status === 0 && page.includes('cta-roof-v2.webp') && page.includes('hero-4k-v2.av1.mp4')
      && !page.includes('assets/images/cta-roof.webp'), 'C12', 'asset overrides reach markup and the video script',
      `exit=${r.status}`);
    cfg.assets = { 'bad': 'assets/images/x.webp' };
    const bad = tempClient('t-assets-bad', cfg);
    const rb = build(['--client', bad, '--out', outPath('assets-bad')]);
    line(rb.status === 1 && /invalid mapping/.test(String(rb.stderr || '')),
      'C12', 'an invalid asset mapping is refused', `exit=${rb.status}`);
  }

  /* C13: the social list can change count, order, labels and sameAs. */
  {
    const cfg = JSON.parse(JSON.stringify(alder));
    cfg.social = [
      { platform: 'google', url: 'https://example.test/g', label: 'Reviews at Example' },
      { platform: 'instagram', url: 'https://example.test/i', label: 'Photos at Example' },
    ];
    const k = tempClient('t-social', cfg);
    const r = build(['--client', k, '--out', outPath('social')]);
    const page = r.status === 0 ? fs.readFileSync(outPath('social'), 'utf8') : '';
    const social = (/<div class="ft-social"[^>]*>([\s\S]*?)<\/div>/.exec(page) || ['', ''])[1];
    line(r.status === 0 && (social.match(/<a /g) || []).length === 2
      && page.includes('aria-label="Reviews at Example"') && page.includes('aria-label="Photos at Example"')
      && (() => { const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(page);
           if (!m) return false; const g = JSON.parse(m[1])['@graph'];
           return JSON.stringify(g[0].sameAs) === JSON.stringify(['https://example.test/g', 'https://example.test/i']); })(),
    'C13', 'the social list drives icons, labels and structured data', `exit=${r.status}`);
    cfg.social = [{ platform: 'tiktok', url: 'https://example.test/t', label: 'TikTok' }];
    const bad = tempClient('t-social-bad', cfg);
    const rb = build(['--client', bad, '--out', outPath('social-bad')]);
    line(rb.status === 1 && /no template glyph/.test(String(rb.stderr || '')),
      'C13', 'an unknown social platform is refused', `exit=${rb.status}`);
  }

  /* C14: OfferCatalog entries are real lists; footer links are no longer client data. */
  {
    const cfg = JSON.parse(JSON.stringify(alder));
    cfg.lists.offers = ['First service', 'Second service'];
    const k = tempClient('t-lists', cfg);
    const r = build(['--client', k, '--out', outPath('lists')]);
    const page = r.status === 0 ? fs.readFileSync(outPath('lists'), 'utf8') : '';
    const offers = (/"itemListElement":\s*(\[[\s\S]*?\])/.exec(page) || ['', ''])[1];
    line(r.status === 0 && offers.includes('First service')
      && offers.includes('Second service') && !offers.includes('Full roof replacement'),
    'C14', 'OfferCatalog entries can shrink', `exit=${r.status}`);
    cfg.lists.footerAbout = [{ label: 'External', href: 'https://example.test/' }];
    const bad = tempClient('t-lists-bad', cfg);
    const rb = build(['--client', bad, '--out', outPath('lists-bad')]);
    line(rb.status === 1 && /no longer read/.test(String(rb.stderr || '')),
      'C14', 'a client footer link list is refused (links come from pages)', `exit=${rb.status}`);
  }

} catch (e) {
  line(false, 'C0', 'client-config harness ran', e && e.message ? e.message.slice(0, 80) : 'threw');
} finally {
  for (const f of tempClients) { try { fs.rmSync(f, { force: true }); } catch {} }
  try { fs.rmSync(OUT, { recursive: true, force: true }); } catch {}
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
