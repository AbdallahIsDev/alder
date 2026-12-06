#!/usr/bin/env node
/* ============================================================================================
   build-static.js : bake the BIZ config into plain HTML (no JavaScript needed to show the details)

   The landing page keeps every client-specific detail in one BIZ object and fills {{tokens}} in
   the HTML when the page loads. This script does that work ahead of time, so the HTML you hand
   to a client - or to a crawler, which runs no JavaScript - already contains the real values:
     - every {{token}} in text and attributes (title, meta, canonical, OG/Twitter, tel:/mailto:)
       is replaced, HTML-escaped, and tokens inside JSON-LD are JSON-escaped
     - empty, '#' and unfilled values are dropped from JSON-LD, and any meta/link tag whose value
       came out empty is removed, so a client without a handle or a domain ships no dead tags
     - the {{phone}} text and the tel: link both come from the same phone value (+ countryCode)
     - social icons with an empty link are removed
     - the "hide the page until values load" guard is removed
     - the BIZ block is removed (no other script reads it; if one ever does, the build keeps a copy)
     - THE BUILD FAILS if any {{token}} survives anywhere in the head, the markup or the JSON-LD

   Usage
     node build-static.js                                   uses ./index.html -> ./dist/index.html
     node build-static.js page.html --out dist/acme.html
     node build-static.js page.html --config clients/acme.json --out dist/acme/index.html

   --config is a JSON file with only the BIZ keys you want to override for that client, so one
   template can produce many clients without editing the HTML:  { "name": "Acme Roofing", "phone": "(515) 555-0100" }

   If an assets/ folder sits next to the input file it is copied next to the output (the page
   references assets/images/*), along with robots.txt and sitemap.xml. site.webmanifest is not
   copied: it is generated from BIZ here, and the build fails if any token is left in it.
   Needs Node 16.7+. No dependencies. ES module, because package.json sets "type": "module".
   ============================================================================================ */
'use strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { checkClient } from './lib/client-check.js';
import { copyKeys as schemaCopyKeys, nonEmptyCopy, iconPositions, buttonIconSlots, buttonIconNames, buttonIconNameKeys, buttonIconPositionKeys, allButtonIconKeys } from './lib/client-schema.js';
import { iconSvg, socialSvg, ICON_NAMES } from './lib/icons.js';
import { resolveSite, loadContentSet, planPages, navPages } from './lib/site.js';
import { IMPLEMENTED, pageMeta, renderPage, applyChrome } from './lib/pages.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* ---- arguments ---- */
const args = process.argv.slice(2), opt = { input: null, config: null, out: null, client: null };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--config') opt.config = args[++i];
  else if (a === '--client') opt.client = args[++i];
  else if (a === '--out') opt.out = args[++i];
  else if (a === '-h' || a === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^[^\n]*\n/, '')); process.exit(0); }
  else if (a.startsWith('--')) fail('Unknown option ' + a);
  else if (!opt.input) opt.input = a;
  else fail('Unexpected argument ' + a);
}
opt.input = opt.input || path.join(__dirname, 'index.html');
opt.out = opt.out || path.join('dist', 'index.html');
function fail(msg) { console.error('build-static: ' + msg); process.exit(1); }
const warnings = [];

/* ---- read the template and its BIZ object ---- */
if (!fs.existsSync(opt.input)) fail('Input file not found: ' + opt.input);
let html = fs.readFileSync(opt.input, 'utf8');

const blockRe = /<script>\s*\/\* =+ BUSINESS CONFIG[\s\S]*?<\/script>/;
const block = html.match(blockRe);
if (!block) fail('Could not find the BUSINESS CONFIG script block in ' + opt.input + '. Was it renamed or removed?');
const lit = block[0].match(/var BIZ = (\{[\s\S]*?\n\});/);
if (!lit) fail('Could not find "var BIZ = { ... };" inside the BUSINESS CONFIG block.');
let template;
try { template = vm.runInNewContext('(' + lit[1] + ')', Object.create(null), { timeout: 1000 }); }
catch (e) { fail('The BIZ object does not parse: ' + e.message); }

/* ---- the client file: every client value comes from clients/<slug>.json ---- */
opt.client = String(opt.client || process.env.CLIENT || 'alder').trim();
/* A slug is a file name, optionally under the ignored samples/ folder. */
if (!/^(?:samples\/)?[a-z0-9][a-z0-9-]*$/.test(opt.client)) {
  fail('Invalid client slug "' + opt.client + '". Use <slug> or samples/<slug> with lowercase letters, digits and hyphens.');
}
const isSample = opt.client.startsWith('samples/');
const clientPath = path.join(__dirname, 'clients', opt.client + '.json');
if (!fs.existsSync(clientPath)) {
  fail('clients/' + opt.client + '.json not found. Pass --client <slug> or set CLIENT=<slug>.');
}
let clientFile;
try { clientFile = JSON.parse(fs.readFileSync(clientPath, 'utf8')); }
catch (e) { fail('clients/' + opt.client + '.json is not valid JSON: ' + e.message); }
if (!clientFile || typeof clientFile !== 'object' || !clientFile.biz || typeof clientFile.biz !== 'object') {
  fail('clients/' + opt.client + '.json needs a "biz" object.');
}
if (isSample && clientFile.indexable === true) fail('sample configs must set indexable: false.');
/* Optional asset overrides: the template keeps the demo paths; a client maps the
   old relative path to its own file. Applies to markup AND the inline video TIERS
   script, so the browser never sees a path the build did not approve. */
if (clientFile.assets !== undefined) {
  if (!clientFile.assets || typeof clientFile.assets !== 'object' || Array.isArray(clientFile.assets)) {
    fail('clients/' + opt.client + '.json assets must be an object of "assets/..." path mappings.');
  }
  for (const [from, to] of Object.entries(clientFile.assets)) {
    if (!/^assets\/[\w./-]+$/.test(from) || typeof to !== 'string' || !/^assets\/[\w./-]+$/.test(to)) {
      fail('clients/' + opt.client + '.json assets: invalid mapping ' + JSON.stringify(from) + ' → ' + JSON.stringify(to));
    }
    html = html.split(from).join(to);
  }
}

/* A real client may not inherit a demo placeholder or omit a live setting.
   The demo and the sample client declare "demo": true and only get warnings. */
if (clientFile.demo !== true || isSample) {
  let lint;
  try { lint = checkClient(opt.client, __dirname); }
  catch (e) { fail('client check could not run: ' + String(e.message).slice(0, 120)); }
  if (!lint.ok) {
    fail('clients/' + opt.client + '.json is not ready for a real client:\n  ' + lint.errors.join('\n  '));
  }
}

/* ---- 2b. the brand mark comes from config, never from a placeholder token.
   The template carries a neutral fallback glyph for the dev page; the build
   replaces it with the configured inline SVG or image, or removes it entirely.
   Only fixed shape tags and paint attributes cross this boundary. */
{
  const markRe = /<svg\b([^>]*\bdata-logo-mark\b[^>]*)>[\s\S]*?<\/svg>/g;
  const logo = clientFile.logo;
  if (!logo || !logo.type) {
    html = html.replace(markRe, '');
  } else if (logo.type === 'svg') {
    const inner = String(logo.svg || '');
    if (!inner || inner.includes('{{') || /<script|on[a-z]+\s*=|url\s*\(|<\/svg>|<foreignObject/i.test(inner)) {
      fail('clients/' + opt.client + '.json logo.svg is not a safe inline SVG fragment.');
    }
    const allowed = /^<\/?(?:path|rect|circle|g)\b[^>]*>$/;
    const tags = inner.match(/<\/?[a-zA-Z]+[^>]*>/g) || [];
    if (!tags.length || tags.some((t) => !allowed.test(t))) {
      fail('clients/' + opt.client + '.json logo.svg may contain only path, rect, circle and g shapes.');
    }
    const attrs = inner.match(/\s([a-zA-Z-]+)\s*=/g) || [];
    const okAttrs = new Set([' d=', ' fill=', ' stroke=', ' stroke-width=', ' x=', ' y=', ' width=', ' height=', ' rx=', ' ry=', ' cx=', ' cy=', ' r=', ' transform=', ' viewBox=']);
    if (attrs.some((a) => !okAttrs.has(a))) fail('clients/' + opt.client + '.json logo.svg has a disallowed SVG attribute.');
    const viewBox = String(logo.viewBox || '').trim();
    const boxAttr = /^[\d.\s-]+$/.test(viewBox) ? viewBox : '0 0 512 512';
    html = html.replace(markRe, (_all, attrs) =>
      '<svg' + attrs.replace(/viewBox="[^"]*"/, 'viewBox="' + boxAttr + '"') + '>' + inner + '</svg>');
  } else if (logo.type === 'image') {
    const src = String(logo.src || '').trim();
    if (!/^assets\/[\w./-]+$/.test(src)) fail('clients/' + opt.client + '.json logo.src must be an assets/... path.');
    html = html.replace(markRe, '<img data-logo-mark src="' + esc(src) + '" alt="" width="40" height="40">');
  } else {
    fail('clients/' + opt.client + '.json logo.type must be svg or image.');
  }
}

/* ---- the niche content set: default copy and generic structure. The client file overrides any
   key. A client with no "contentSet" gets no defaults. Copy from both is merged, client wins. ---- */
let contentSet = null;
if (clientFile.contentSet !== undefined) {
  if (typeof clientFile.contentSet !== 'string') fail('clients/' + opt.client + '.json contentSet must be a name such as "roofing".');
  try { contentSet = loadContentSet(__dirname, clientFile.contentSet); }
  catch (e) { fail('clients/' + opt.client + '.json: ' + e.message); }
}
const clientCopy = clientFile.copy && typeof clientFile.copy === 'object' ? clientFile.copy : {};
const copy = Object.assign({}, contentSet && contentSet.copy && typeof contentSet.copy === 'object' ? contentSet.copy : {}, clientCopy);
const site = resolveSite(clientFile, contentSet);
if (site.errors.length) {
  fail('clients/' + opt.client + '.json has problems in its pages or structured content:\n  ' + site.errors.join('\n  '));
}

/* Every template key must be present, so no value can silently fall back to the
   template's client. Unknown keys are a typo, not a feature. */
const templateKeys = Object.keys(template);
const missingKeys = templateKeys.filter(k => !(k in clientFile.biz) && !(k in copy));
if (missingKeys.length) {
  fail('clients/' + opt.client + '.json is missing: ' + missingKeys.join(', ')
    + '. Every key the template defines must be present, or a value would come from another client.');
}
const extraBizKeys = Object.keys(clientFile.biz).filter(k => !templateKeys.includes(k));
if (extraBizKeys.length) {
  fail('clients/' + opt.client + '.json biz has unknown key(s): ' + extraBizKeys.join(', ')
    + '. Remove them or add them to the template BIZ.');
}
const allowedExtra = new Set(['copy', 'mail', 'assets', 'lists', 'logo', 'domain', 'lastmod', 'sender', 'vercelProdHost',
  'social', 'legal', 'indexable', 'demo', 'demoNote', 'demoValues', 'ownerEmail', 'contentSet', 'pages', 'services',
  'projects', 'reviews', 'reviewRequestUrl', 'faqGroups', 'serviceAreas', 'openingHours', 'credentials', 'contact', 'about']);
const unknownKeys = Object.keys(clientFile).filter(k => k !== 'slug' && k !== 'biz' && !allowedExtra.has(k));
if (unknownKeys.length) fail('clients/' + opt.client + '.json has unknown key(s): ' + unknownKeys.join(', ') + '.');
if (!String(clientFile.vercelProdHost || '').trim()) {
  fail('clients/' + opt.client + '.json vercelProdHost is required (the Vercel production alias).');
}
const copyKeys = Object.keys(clientCopy);
const clash = copyKeys.filter(k => k in clientFile.biz);
if (clash.length) fail('clients/' + opt.client + '.json copy key(s) collide with BIZ: ' + clash.join(', ') + '.');

/* A copy key no token uses is a typo or a leftover: it would sit in the file
   looking like it does something. The reverse (a token with no key) already fails.
   This runs before the schema so a stray key is named as unused, not as unknown. */
{
  const pageSrc = fs.readFileSync(path.join(__dirname, 'lib', 'pages.js'), 'utf8');
  const named = new Set([...pageSrc.matchAll(/['"](\w+)['"]/g)].map(m => m[1]));
  const rendererTokens = [...pageSrc.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]);
  const contentTokens = contentSet ? [...JSON.stringify(contentSet).matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]) : [];
  const used = new Set([...html.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).concat(allButtonIconKeys, [...named], rendererTokens, contentTokens));
  // Astro-only contact keys: consumed by the Astro contact page (src/pages/contact).
  // The legacy template/renderer never references them, so they must not fail
  // the legacy rollback build.
  const astroOnlyCopyKeys = new Set(['contactFormIntro', 'contactEmailNote', 'contactDirectionsLabel']);
  const unused = Object.keys(copy).filter(k => !used.has(k) && !astroOnlyCopyKeys.has(k));
  if (unused.length) {
    fail('clients/' + opt.client + '.json copy key(s) not used by the page: ' + unused.join(', ') + '.');
  }
}

/* The schema is the contract between the page and a client file. A missing key
   leaves a visible slot blank; an unknown key is a typo; an empty required key
   is a dead slot hiding on the page. All three fail before any output is written. */
const mergedKeys = Object.keys(copy);
const missingCopy = schemaCopyKeys.filter(k => !mergedKeys.includes(k));
const unknownCopy = mergedKeys.filter(k => !schemaCopyKeys.includes(k));
const emptyCopy = nonEmptyCopy.filter(k => !String(copy[k] ?? '').trim());
const badIcons = buttonIconPositionKeys.filter(k => !iconPositions.includes(copy[k]))
  .concat(buttonIconNameKeys.filter(k => !buttonIconNames.includes(copy[k])));
if (missingCopy.length || unknownCopy.length || emptyCopy.length || badIcons.length) {
  fail('clients/' + opt.client + '.json copy does not match lib/client-schema.js:'
    + (missingCopy.length ? '\n  missing: ' + missingCopy.join(', ') : '')
    + (unknownCopy.length ? '\n  unknown: ' + unknownCopy.join(', ') : '')
    + (emptyCopy.length ? '\n  empty: ' + emptyCopy.join(', ') : '')
    + (badIcons.length ? '\n  bad button icon: ' + badIcons.join(', ') + ' (use ' + iconPositions.join(', ') + ' / ' + buttonIconNames.join(', ') + ')' : ''));
}

/* ---- merge client overrides ---- */
let biz = Object.assign({}, template, clientFile.biz, copy);
if (clientFile.domain) {
  try { biz.prodHost = new URL(clientFile.domain).hostname; } catch { /* the domain check below fails with a clear message */ }
}
if (clientFile.vercelProdHost) biz.prodVercelHost = String(clientFile.vercelProdHost);
/* Legal links are optional client config, not page code. An absent URL becomes an
   empty token and step 3 removes the whole anchor, so no href="#" can ship. */
/* Legal links default to the built Privacy and Terms pages; a client URL overrides them. A page that is
   off (or not built) removes its footer link, so no link leads to a missing page. */
const builtIds = new Set(planPages(site, '').filter(p => IMPLEMENTED.has(p.id)).map(p => p.id));
biz.privacyUrl = site.legal.privacy || (builtIds.has('privacy') ? '/privacy/' : '');
biz.termsUrl = site.legal.terms || (builtIds.has('terms') ? '/terms/' : '');

/* One switch, default off: the demo is never indexed by accident. */
const indexable = clientFile.indexable === true;
biz.robotsContent = indexable ? 'index,follow' : 'noindex,nofollow';
if (opt.config) {
  if (!fs.existsSync(opt.config)) fail('Config file not found: ' + opt.config);
  let over; try { over = JSON.parse(fs.readFileSync(opt.config, 'utf8')); } catch (e) { fail('Config is not valid JSON: ' + e.message); }
  Object.keys(over).forEach(k => { if (!(k in template) && k !== 'year') warnings.push('Config key "' + k + '" is not in the BIZ object and is ignored by the page.'); });
  biz = Object.assign(biz, over);
}
['name', 'brand', 'phone', 'countryCode', 'email'].forEach(k => { if (!String(biz[k] || '').trim()) fail('BIZ.' + k + ' is empty. It is required.'); });

/* same derivation as the runtime script: tel link = countryCode + 10-digit number */
let digits = String(biz.phone).replace(/\D/g, ''); const cc = String(biz.countryCode).replace(/\D/g, '');
if (digits.length > 10 && digits.indexOf(cc) === 0) digits = digits.slice(cc.length);
biz.tel = biz.countryCode + digits;
if (!biz.year) biz.year = new Date().getFullYear();

/* ---- values the head needs, normalised once ---- */
biz.url = String(biz.url || '').trim().replace(/\/+$/, '');
if (biz.url) biz.url += '/';
biz.siteRoot = biz.url;                                       /* the shared origin, for og:image and the structured data on every page */
biz.seoTitle = String(biz.seoTitle || '').trim() ||
  (String(biz.name) + ' | ' + (String(biz.category || '').trim() ? String(biz.category).trim() + ' in ' : '')
   + String(biz.base || biz.area));
if (Array.isArray(biz.keywords)) biz.keywords = biz.keywords.join(', ');
biz.ogImage = String(biz.ogImage || '').replace(/^\/+/, '');  /* path only; the absolute URL is url + ogImage */
if (!biz.url) warnings.push('BIZ.url is empty, so canonical, og:url and og:image cannot be absolute. Link previews need a real domain.');

Object.keys(biz).forEach(k => { biz[k] = String(biz[k]); });

/* a value may reference another one (desc mentions the area), so resolve them before they are used */
const tokenRe = /\{\{(\w+)\}\}/g;
for (let pass = 0; pass < 3; pass++) {
  let moved = false;
  Object.keys(biz).forEach(k => {
    if (biz[k].indexOf('{{') < 0) return;
    const next = biz[k].replace(tokenRe, (m, kk) => (kk in biz ? biz[kk] : m));
    if (next !== biz[k]) { biz[k] = next; moved = true; }
  });
  if (!moved) break;
}

/* ---- 1. remove the BIZ block (its values are baked in below) ---- */
html = html.replace(blockRe, () => '');
let keptBiz = false;
if (/\bBIZ\b/.test(html.replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, ''))) { /* some other script reads BIZ: keep the final values for it */
  /* The page's inline scripts run while the body parses, so the runtime config
     must exist BEFORE the first of them. Appending it before </body> made every
     bare `BIZ` reference a ReferenceError in the built page. */
  const runtime = '<script>window.BIZ=' + JSON.stringify(biz).replace(/</g, '\\u003c') + ';</script>\n';
  const head = /<head\b[^>]*>/i;
  if (!head.test(html)) fail('The template has no <head> to carry the runtime BIZ values.');
  html = html.replace(head, (open) => open + '\n' + runtime);
  keptBiz = true;
  warnings.push('A script outside the config still reads BIZ, so a copy of the values was kept in the page.');
}

/* ---- 2. drop the "hide the page until the values are filled in" guard ---- */
html = html
  .replace(/,\s*'biz-pending'/, '')
  .replace(/setTimeout\(function\(\)\{document\.documentElement\.classList\.remove\('biz-pending'\)\},3000\);?/, '')
  .replace(/[ \t]*html\.biz-pending body \{ visibility: hidden \}\r?\n/, '');
if (/biz-pending/.test(html)) warnings.push('The "biz-pending" guard was only partly removed. Check the <head> script and the CSS.');

/* ---- 3. optional footer links with an empty URL disappear (same as the runtime) ---- */
const templateSocialHtml = html;   /* keep the glyphs: a client list may replace what the demo hid */
html = html.replace(/<div class="ft-social"[^>]*>[\s\S]*?<\/div>/, group =>
  group.replace(/<a href="\{\{(\w+)\}\}"[^>]*>[\s\S]*?<\/a>/g, (a, key) => (key in biz && biz[key].trim() === '' ? '' : a)));
html = html.replace(/<div class="ft-legal"[^>]*>[\s\S]*?<\/div>/, group =>
  group.replace(/<a href="\{\{(privacyUrl|termsUrl)\}\}"[^>]*>[\s\S]*?<\/a>/g, (a, key) => (biz[key].trim() === '' ? '' : a)));

/* ---- 4. replace the tokens, but only in markup (never inside script, style or comments) ---- */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---- 3b. optional social list. Clients that need a different set of icons (or a
   different count) supply "social": [{ platform, url, label }]. Unknown platforms
   and non-https URLs fail the build; the icon itself stays a fixed structural
   glyph copied from the template, never client data. Clients without the array
   keep the legacy facebook/instagram/google token slots. */
if (clientFile.social !== undefined) {
  if (!Array.isArray(clientFile.social)) fail('clients/' + opt.client + '.json social must be an array.');
  const groupRe = /(<div class="ft-social"[^>]*>)([\s\S]*?)(<\/div>)/;
  const group = groupRe.exec(html);
  const templateGroup = groupRe.exec(templateSocialHtml);
  if (!group || !templateGroup) fail('The template has no .ft-social block to fill from the social list.');
  const glyphs = {};
  for (const m of templateGroup[2].matchAll(/<a href="\{\{(\w+)\}\}"[^>]*>[\s\S]*?<\/a>/g)) glyphs[m[1]] = m[0];
  const live = [];
  for (const item of clientFile.social) {
    if (!item || typeof item !== 'object') fail('clients/' + opt.client + '.json social items must be objects.');
    const platform = String(item.platform || '');
    const url = String(item.url || '').trim();
    const label = String(item.label || '').trim();
    if (!glyphs[platform]) fail('clients/' + opt.client + '.json social platform "' + platform + '" has no template glyph (use ' + Object.keys(glyphs).join(', ') + ').');
    if (!url) continue;                                          /* an empty URL removes the icon, as before */
    if (!/^https:\/\//.test(url)) fail('clients/' + opt.client + '.json social URLs must be https.');
    if (!label) fail('clients/' + opt.client + '.json social label is required for ' + platform + '.');
    const oldAria = /aria-label="\{\{social\w+Label\}\}"/.exec(glyphs[platform]);
    if (!oldAria) fail('The template social glyph for ' + platform + ' has no aria-label.');
    live.push({ url, label, anchor: glyphs[platform].replace('{{' + platform + '}}', esc(url)).replace(oldAria[0], 'aria-label="' + esc(label) + '"') });
  }
  html = html.replace(groupRe, (_all, open, _old, close) => open + live.map(x => x.anchor).join('') + close);
  html = html.replace(/"sameAs":\s*\[[^\]]*\]/, () => '"sameAs": ' + JSON.stringify(live.map(x => x.url)));
}

/* ---- 3c. optional real lists. A client may have more or fewer footer links and
   offers than the demo. The source keeps a fully tokenised fallback list for the
   dev page; when "lists" is present the build replaces only the marked <ul>s and
   the OfferCatalog array. Anchors stay structural and are validated. */
if (clientFile.lists !== undefined) {
  if (!clientFile.lists || typeof clientFile.lists !== 'object' || Array.isArray(clientFile.lists)) {
    fail('clients/' + opt.client + '.json lists must be an object.');
  }
  const L = clientFile.lists;
  /* Footer link lists are not client data: they come from the page plan (lib/pages.js applyChrome). */
  for (const name of ['footerAbout', 'footerServices']) {
    if (name in L) fail('clients/' + opt.client + '.json lists.' + name + ' is no longer read: footer links come from the pages and services in the config.');
  }
  /* The fourth footer column exists only when the client supplies contact rows.
     Label is an aria-label, never a new visible line: the demo's look is unchanged. */
  const contact = L.footerContact;
  if (!Array.isArray(contact) || contact.length === 0) {
    html = html.replace(/<div class="ft-col" data-contact-col\b[^>]*>[\s\S]*?<\/div>/, '');
  } else {
    const rows = contact.map((item) => {
      if (!item || typeof item !== 'object') fail('clients/' + opt.client + '.json lists.footerContact items must be objects.');
      const label = String(item.label || '').trim(), value = String(item.value || '').trim();
      const href = String(item.href || '').trim();
      const icon = String(item.icon || 'none').trim();
      if (!label || !value) fail('clients/' + opt.client + '.json lists.footerContact needs label and value.');
      if (href && !/^(?:tel:|mailto:|https:\/\/)/.test(href)) fail('clients/' + opt.client + '.json lists.footerContact href must be tel:, mailto: or https://');
      if (icon && !ICON_NAMES.includes(icon)) fail('clients/' + opt.client + '.json lists.footerContact has an unknown icon: ' + icon);
      const glyph = iconSvg(icon);
      const body = glyph + esc(value);
      return href
        ? '<li><a href="' + esc(href) + '" aria-label="' + esc(label) + '">' + body + '</a></li>'
        : '<li aria-label="' + esc(label) + '">' + body + '</li>';
    });
    const re = /(<ul[^>]*data-list="footerContact"[^>]*>)[\s\S]*?(<\/ul>)/;
    if (!re.test(html)) fail('The template has no data-list="footerContact" list.');
    html = html.replace(re, (_all, open, close) => open + rows.join('') + close);
  }
  if ('offers' in L) {
    if (!Array.isArray(L.offers) || !L.offers.length || L.offers.some(s => !String(s || '').trim())) {
      fail('clients/' + opt.client + '.json lists.offers must be a non-empty array of service names.');
    }
    const block = JSON.stringify(L.offers.map(name => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: String(name) } })), null, 2);
    const re = /("itemListElement":\s*)\[[\s\S]*?\](\s*\n\s*\})/;
    if (!re.test(html)) fail('The template has no OfferCatalog itemListElement to fill from lists.offers.');
    html = html.replace(re, (_all, open, close) => open + block + close);
  }
} else {
  /* No lists at all means no contact rows either. */
  html = html.replace(/<div class="ft-col" data-contact-col\b[^>]*>[\s\S]*?<\/div>/, '');
}

/* ---- 3d. button icons: name and position come from config per slot, never
   from a token in path data. The dev page keeps a fixed fallback glyph. */
{
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  for (const slot of buttonIconSlots) {
    const name = String(copy['btn' + cap(slot) + 'Icon'] || 'none');
    const pos = String(copy['btn' + cap(slot) + 'IconPosition'] || 'none');
    const glyph = iconSvg(name);
    const re = new RegExp('(<(?:a|button)\\b[^>]*data-icon-slot="' + slot + '"[^>]*>)([\\s\\S]*?)(<\\/(?:a|button)>)', 'g');
    html = html.replace(re, (_all, open, inner, close) => {
      const found = /(<i\b[^>]*>)[\s\S]*?(<\/i>)|(<svg\b[^>]*>)[\s\S]*?(<\/svg>)/.exec(inner);
      const label = found ? inner.slice(0, found.index) + inner.slice(found.index + found[0].length) : inner;
      const wrapped = found && found[1] ? '<i>' + glyph + '</i>' : glyph;
      const icon = pos !== 'none' && glyph ? wrapped : '';
      return open + (pos === 'left' ? icon + label : label + icon) + close;
    });
  }
}

/* ---- per-page finish: the same steps for every page, run on that page's own markup. Nothing here
   reads the template's home sections, so a sub-page cannot inherit them. ---- */
const jsonEsc = s => JSON.stringify(s).slice(1, -1);
const unknown = new Set(), used = new Set();
let ldCount = 0;
function finishPage(source, pb, meta) {
let html = source;
const biz = pb;
/* per-page head: a sub-page drops the home's business data (it adds only the data it has), a
   non-indexable page drops the search and share tags, and a page's own structured data is added. */
if (meta.dropLd) html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, '');
if (meta.noSeo) {
  html = html.replace(/<head\b[\s\S]*?<\/head>/i, head => head
    .replace(/[ \t]*<meta (?:property="og:[^"]*"|name="twitter:[^"]*")[^>]*>[ \t]*\r?\n?/g, '')
    .replace(/[ \t]*<link rel="canonical"[^>]*>[ \t]*\r?\n?/g, ''));
}
if (meta.ld && meta.ld.length) {
  const blocks = meta.ld.map(obj => '<script type="application/ld+json">' + JSON.stringify(obj, null, 2).replace(/</g, '\\u003c') + '</script>').join('\n  ');
  html = html.replace(/<\/head>/i, () => '  ' + blocks + '\n</head>');
}
const fill = (text, enc) => text.replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in biz)) { unknown.add(k); return m; } used.add(k); return enc(biz[k]); });
const parts = html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/i);
html = parts.map((seg, i) => {
  if (i % 2 === 0) return fill(seg, esc);                                   /* markup */
  if (/^<script[^>]*type=["']application\/ld\+json["']/i.test(seg)) return fill(seg, jsonEsc); /* structured data */
  return seg;                                                               /* scripts, styles, comments untouched */
}).join('');
/* footer social icons: an empty URL removes the icon; each icon's glyph is the one in lib/icons.js */
html = html.replace(/<a href=""[^>]*data-social="\w+"[^>]*>[\s\S]*?<\/a>/g, '');
html = html.replace(/(<a\b[^>]*data-social="(\w+)"[^>]*>)[\s\S]*?(<\/a>)/g, (m, open, name, close) => open + socialSvg(name) + close);
/* the About story's second paragraph is hidden when its copy is empty: no empty element ships */
html = html.replace(/<p class="about-sub"[^>]*>\s*<\/p>\s*/g, '');
if (unknown.size) fail('Unknown token(s) in the HTML: ' + [...unknown].map(k => '{{' + k + '}}').join(', ') + '. Add them to BIZ or fix the typo.');

/* ---- 5. optional tags whose value came out empty are removed ----
   twitter:site with no handle, a canonical with no domain, and anything a client config blanks.
   Only inside <head>, and only meta/link, so no body markup can be hit. */
const headStart = html.search(/<head\b[^>]*>/i), headEnd = html.search(/<\/head>/i);
if (headStart > -1 && headEnd > headStart) {
  let head = html.slice(headStart, headEnd).replace(/[ \t]*<(?:meta|link)\b[^>]*?\b(?:content|href)=""[^>]*>[ \t]*\r?\n?/gi, '');
  if (!indexable) {
    head = head
      .replace(/[ \t]*<link\b(?=[^>]*\brel=["'][^"']*\bcanonical\b[^"']*["'])[^>]*>[ \t]*\r?\n?/gi, '')
      .replace(/[ \t]*<meta\b(?=[^>]*\b(?:property|name)=["'](?:og:|twitter:))[^>]*>[ \t]*\r?\n?/gi, '');
  }
  html = html.slice(0, headStart) + head + html.slice(headEnd);
}

/* ---- 6. JSON-LD: fill was step 4, now prune the empty / '#' / unfilled values and re-serialise ----
   Same rule as the runtime script, so a client without Instagram never ships "sameAs": ["#"]. */
const badValue = v => typeof v === 'string' && (v === '' || v === '#' || v.indexOf('{{') > -1 || /^assets\//.test(v));
const prune = o => {
  if (Array.isArray(o)) { const arr = o.map(prune).filter(v => v !== undefined); return arr.length ? arr : undefined; }
  if (o && typeof o === 'object') {
    const out = {}; let n = 0;
    Object.keys(o).forEach(k => { const v = prune(o[k]); if (v !== undefined) { out[k] = v; if (k !== '@type' && k !== '@context') n++; } });
    return n ? out : undefined;
  }
  return badValue(o) ? undefined : o;
};
html = html.replace(/(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => {
  let data;
  try { data = JSON.parse(body); } catch (e) { fail('JSON-LD does not parse after the tokens were filled: ' + e.message); }
  const pruned = prune(data);
  if (!pruned) { warnings.push('A JSON-LD block was empty after pruning and was removed.'); return ''; }
  ldCount++;
  return open + '\n  ' + JSON.stringify(pruned, null, 2).replace(/\n/g, '\n  ') + '\n  ' + close;
});

/* ---- 7. no-JS fallback for the estimate buttons ----
   With JavaScript the button opens the estimate modal. Without it, #estimate-form points at nothing,
   so it becomes an email link. (JS still intercepts the click, so nothing changes for normal visitors.) */
const mailto = 'mailto:' + biz.email + '?subject=' + encodeURIComponent('Free estimate request');
html = html.replace(/(<a\b[^>]*?)href="#estimate-form"([^>]*?data-open-estimate)/g, (m, a, b) => a + 'href="' + esc(mailto) + '"' + b);
html = html.replace(/(<a\b[^>]*?data-open-estimate[^>]*?)href="#estimate-form"/g, (m, a) => a + 'href="' + esc(mailto) + '"');
if (/href="#estimate-form"/.test(html)) warnings.push('Some "#estimate-form" links were not rewritten to the email fallback.');

/* ---- 8. THE CHECK: no placeholder may survive into the shipped page ----
   Crawlers run no JavaScript, so a token left in the head is a broken preview, and one left in the
   body is visible text. Comments are exempt (they are never rendered) and scripts/styles are not
   scanned - the only script that used the token syntax was the BIZ block, removed in step 1. */
const headHtml = (html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i) || [, ''])[1];
const stripComments = s => s.replace(/<!--[\s\S]*?-->/g, '');
const survivors = [];
const scan = (src, where) => {
  const re = /\{\{[^}\n]{0,60}\}\}/g; let m;
  while ((m = re.exec(src))) {
    const from = Math.max(0, m.index - 45);
    survivors.push('  ' + where + ': ' + m[0] + '   ...' + src.slice(from, m.index + m[0].length + 45).replace(/\s+/g, ' ') + '...');
  }
};
scan(stripComments(headHtml), 'head');
html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/i).forEach((seg, i) => { if (i % 2 === 0) scan(seg, 'body'); });
if (survivors.length) fail('placeholder tokens survived the build:\n' + survivors.join('\n') + '\nAdd the missing key to BIZ, or remove the token.');

return html;
}

/* ---- 9. header comment, brand sync, and the output directory ----
   sync-brand.mjs writes lib/brand.generated.json and assets/email/*.png from the
   page's :root block and logo, so the emails always match the landing page. */
/* Debug UI is source-only. Runtime host checks still protect the localhost page;
   built client HTML contains neither the panel nor its control code. */
function stripMarkedBlock(start, end) {
  const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startRe = new RegExp(escaped(start), 'g');
  const endRe = new RegExp(escaped(end), 'g');
  if ([...html.matchAll(startRe)].length !== 1 || [...html.matchAll(endRe)].length !== 1) {
    fail('expected exactly one ' + start + ' / ' + end + ' marker pair.');
  }
  const blockRe = new RegExp(escaped(start) + '[\\s\\S]*?' + escaped(end));
  html = html.replace(blockRe, '');
}
stripMarkedBlock('<!-- DEBUG_PANEL_BUILD_STRIP_START -->', '<!-- DEBUG_PANEL_BUILD_STRIP_END -->');
stripMarkedBlock('/* DEBUG_PANEL_BUILD_STRIP_START */', '/* DEBUG_PANEL_BUILD_STRIP_END */');
import { spawnSync } from 'node:child_process';
const tokenSync = spawnSync(process.execPath, [path.join(__dirname, 'scripts', 'sync-design-tokens.mjs')], {
  cwd: __dirname, stdio: 'inherit',
});
if (tokenSync.status !== 0) fail('sync-design-tokens.mjs failed; not building with stale tokens.');

const sync = spawnSync(process.execPath, [path.join(__dirname, 'scripts', 'sync-brand.mjs')], {
  cwd: __dirname, stdio: 'inherit',
  env: {
    ...process.env,
    CLIENT: opt.client,
    /* Only the default client writes the tracked brand file. A sample build goes
       to _debug/ so it cannot change what the next commit contains. */
    ...(opt.client === 'alder' ? {} : { BRAND_OUT: path.join(__dirname, '_debug', 'brand-' + opt.client + '.json') }),
  },
});
if (sync.status !== 0) fail('sync-brand.mjs failed; not building with stale brand tokens.');

/* ---- 9b. phone calling-code table, from libphonenumber-js max metadata ----
   For each calling code, [min, max] NATIONAL length across its countries.
   Inlined into the modal script (compact JSON, ~2.5 KB) so the phone input
   can cap digits per country without shipping the full library. The source
   page carries a PHONE_CC placeholder (null until built). */
{
  const metaPath = path.join(__dirname, 'node_modules', 'libphonenumber-js', 'metadata.max.json');
  if (!fs.existsSync(metaPath)) fail('libphonenumber-js metadata.max.json not found; run npm install first.');
  let meta;
  try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch (e) { fail('libphonenumber-js metadata does not parse: ' + e.message); }
  const table = {};
  for (const [code, countries] of Object.entries(meta.country_calling_codes || {})) {
    let min = Infinity, max = 0, found = false;
    for (const c of Array.isArray(countries) ? countries : []) {
      const entry = (meta.countries || {})[c];
      if (!entry || !Array.isArray(entry[3])) continue;
      found = true;
      min = Math.min(min, ...entry[3]);
      max = Math.max(max, ...entry[3]);
    }
    if (found) table[code] = [min, max];
  }
  // NANP numbers always have exactly 10 national digits; the metadata min
  // covers one small territory, which let 7-digit "US" numbers pass.
  if (table['1']) table['1'] = [10, 10];
  const tableJson = JSON.stringify(table);
  if (tableJson.length >= 6 * 1024) fail('calling-code table is ' + tableJson.length + ' bytes, over the 6 KB target.');
  const defCc = String(biz.countryCode || '+1').replace(/\D/g, '') || '1';
  if (!Object.prototype.hasOwnProperty.call(table, defCc)) warnings.push('BIZ.countryCode +' + defCc + ' is not in the calling-code table; the phone input falls back to 8-15 digits.');
  if (!html.includes('/*__PHONE_CC__*/')) fail('phone calling-code placeholder not found in the modal script.');
  html = html.replace('/*__PHONE_CC__*/null', tableJson);
  html = html.replace("/*__PHONE_DEFAULT__*/'1'", JSON.stringify(defCc));
  console.log('  phone caps: ' + Object.keys(table).length + ' calling codes, ' + tableJson.length + ' bytes, default +' + defCc);
}

html = html.replace(/<head\b[^>]*>/i, tag => tag + '\n  <!-- Static build: business details are baked in from the BIZ config by build-static.js. Rebuild after changing them. The footer year below is the year this build ran; the page corrects it to the current year on load, so it stays right without a rebuild. -->');
const outDir = path.dirname(path.resolve(opt.out));
fs.mkdirSync(outDir, { recursive: true });

/* ---- 4b. the pages: one finished HTML per planned page. The home page is the template itself;
   every other page is the shared shell with its own <main> content. ---- */
const markAt = (needle) => {
  const i = html.indexOf(needle);
  if (i < 0) fail('The template is missing ' + needle + '.');
  if (html.indexOf(needle, i + 1) >= 0) fail('The template has more than one ' + needle + '.');
  return i;
};
const cut = { main: markAt('<main class="page"'), hero: markAt('<section class="hero"'), top: markAt('<!-- BACK TO TOP'), end: markAt('</main>') };
const SHELL = {
  head: html.slice(0, cut.main),
  chrome: html.slice(cut.main, cut.hero),
  mainTail: html.slice(cut.top, cut.end),
  after: html.slice(cut.end),
};
const plan = planPages(site, biz.url).filter(p => IMPLEMENTED.has(p.id));
const pageOutputs = [];
/* A sub-page sits one folder down: root-relative links start at the site root (assets/ -> /assets/,
   #top -> /, #anchor -> /#anchor). The estimate anchor is left for the no-JS step below. */
const toSiteRoot = (text) => text
  .replace(/(["'=(\s,])assets\//g, '$1/assets/')
  .replace(/(<a\b[^>]*?)href="#top"/g, '$1href="/"')
  .replace(/(<a\b[^>]*?)href="#(?!estimate-form")/g, '$1href="/#');
for (const p of plan) {
  const isHome = p.id === 'home';
  const meta = isHome
    /* the home keeps its business data; a non-indexable client drops the search and share tags here too */
    ? { title: biz.seoTitle, desc: biz.desc, ld: [], noSeo: !indexable, dropLd: false }
    : Object.assign(pageMeta(p, { biz, site, plan, copy }), {
      /* a sub-page of a non-indexable client, and the 404 page, carry no search or share tags */
      noSeo: !indexable || p.id === 'notFound', dropLd: true,
    });
  const url = isHome ? biz.url : biz.url.replace(/\/+$/, '') + p.path;
  /* legal tokens: the Privacy and Terms text fills from legal.* on every page (only the legal pages use them) */
  const legalTokens = { legalBusinessName: site.legal.businessName, legalOperatorName: site.legal.operatorName,
    legalAddress: site.legal.address, legalEmail: site.legal.email, legalEffectiveDate: site.legal.effectiveDate,
    legalGoverningLaw: site.legal.governingLaw };
  const pb = Object.assign({}, biz, legalTokens, { seoTitle: meta.title, desc: meta.desc, url,
    robotsContent: meta.noSeo ? 'noindex,nofollow' : biz.robotsContent });
  const source = isHome
    ? html
    /* the home's .masthead (header, menu and hero) is never closed in the template; a sub-page closes it
       after the header and menu so the dark band covers only the header, not the page content */
    : toSiteRoot(SHELL.head + SHELL.chrome + '</div>' + renderPage(p, { biz, site, plan, copy }) + SHELL.mainTail + SHELL.after);
  const out = finishPage(applyChrome(source, { biz, site, plan, copy }, p), pb, meta);
  const file = isHome ? path.resolve(opt.out) : path.join(outDir, p.dir, p.file);
  pageOutputs.push({ page: p, file, html: out, title: meta.title, desc: meta.desc });
}
if (unknown.size) fail('Unknown token(s) in the HTML: ' + [...unknown].map(k => '{{' + k + '}}').join(', ') + '. Add them to BIZ or fix the typo.');
for (const field of ['title', 'desc']) {
  const seen = new Map();
  for (const o of pageOutputs) {
    const v = String(o[field] || '').trim();
    if (!v) fail('Page ' + o.page.path + ' has an empty ' + field + '.');
    if (seen.has(v)) fail('Pages ' + seen.get(v) + ' and ' + o.page.path + ' share the same ' + field + '.');
    seen.set(v, o.page.path);
  }
}
html = pageOutputs[0].html;

const assets = path.join(path.dirname(path.resolve(opt.input)), 'assets');
let copied = '';
if (fs.existsSync(assets) && path.resolve(outDir) !== path.dirname(path.resolve(opt.input))) {
  // dereference: assets/ may be a junction (the test dev root links it). Without
  // it cpSync recreates the link and Windows refuses (EPERM).
  if (process.env.ALDER_SKIP_ASSET_COPY === '1') { copied = ' (assets copy skipped)'; } else {
    const destAssets = path.join(outDir, 'assets');
    /* Vercel's dev build can leave a dist/assets directory behind. cpSync
       refuses to merge a junction source into an existing directory
       (ERR_FS_CP_NON_DIR_TO_DIR), so copy the resolved children instead of
       the junction itself. No delete: the host's safe-delete shim owns rmSync. */
    const srcAssets = fs.realpathSync(assets);
    fs.mkdirSync(destAssets, { recursive: true });
    for (const entry of fs.readdirSync(srcAssets)) {
      fs.cpSync(path.join(srcAssets, entry), path.join(destAssets, entry), { recursive: true, force: true });
    }
    copied = ' (assets/ copied)';
  }
}
/* robots.txt and sitemap.xml are generated from the client's own address and its
   "indexable" switch, in the same CRLF form the static files used. A client kept
   off the index disallows everything and has no sitemap at all. */
{
  const domain = String(clientFile.domain || '').replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(domain)) {
    fail('clients/' + opt.client + '.json domain must be https://<host> with no trailing slash.');
  }
  const lastmod = String(clientFile.lastmod || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastmod)) {
    fail('clients/' + opt.client + '.json lastmod must be YYYY-MM-DD.');
  }
  const robots = indexable
    ? 'User-agent: *\r\nAllow: /\r\n\r\nSitemap: ' + domain + '/sitemap.xml\r\n'
    : 'User-agent: *\r\nDisallow: /\r\n';
  const listed = pageOutputs.map(o => o.page).filter(p => p.id !== 'notFound');
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\r\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\r\n'
    + listed.map(p => '  <url>\r\n    <loc>' + domain + p.path + '</loc>\r\n    <lastmod>' + lastmod
      + '</lastmod>\r\n  </url>\r\n').join('')
    + '</urlset>\r\n';
  fs.writeFileSync(path.join(outDir, 'robots.txt'), robots);
  const mapPath = path.join(outDir, 'sitemap.xml');
  if (indexable) fs.writeFileSync(mapPath, sitemap);
  else fs.rmSync(mapPath, { force: true }); /* a previous build into this dir may have left one */
}

/* ---- 10. the web app manifest, generated from BIZ ----
   site.webmanifest is a template: name, short_name and description are BIZ values, so the same
   template serves every client. It is NOT copied verbatim - an unfilled token would ship.

   To change the icon: create -v2 files, update the manifest icon URLs, the apple-touch-icon and the
   favicon; never change the manifest id; keep manifest max-age 0. */
const srcDir = path.dirname(path.resolve(opt.input));
const mfSrc = path.join(srcDir, 'site.webmanifest');
let manifestKB = '';
if (fs.existsSync(mfSrc)) {
  const raw = fs.readFileSync(mfSrc, 'utf8');
  const filled = raw.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in biz ? jsonEsc(biz[k]) : m));
  const stray = filled.match(/\{\{[^}\n]{0,60}\}\}/g);
  if (stray) fail('site.webmanifest has unfilled token(s): ' + [...new Set(stray)].join(', ') + '. Add the key to BIZ.');
  let mf;
  try { mf = JSON.parse(filled); } catch (e) { fail('site.webmanifest is not valid JSON after the tokens were filled: ' + e.message); }

  mf.categories = String(biz.manifestCategories || '').split(',').map(s => s.trim()).filter(Boolean);
  /* the installability contract, checked here rather than in a browser: a name, a short name that
     fits under the launcher icon, a start_url, a standalone display, and 192 + 512 any icons. */
  ['name', 'short_name', 'start_url', 'display', 'icons'].forEach(k => { if (!mf[k]) fail('site.webmanifest is missing "' + k + '".'); });
  if (mf.display !== 'standalone') warnings.push('Manifest display is "' + mf.display + '", not "standalone".');
  if (String(mf.short_name).length > 12) warnings.push('Manifest short_name is ' + String(mf.short_name).length + ' characters; launchers clip around 12.');
  const purposes = new Set();
  mf.icons.forEach(ic => {
    const p = String(ic.purpose || 'any');
    if (p.indexOf('any') > -1 && p.indexOf('maskable') > -1) fail('Icon "' + ic.src + '" is purpose "any maskable". Split it into two entries: a combined value makes Android crop the "any" icon too.');
    purposes.add(p);
    if (!/^\d+x\d+$/.test(String(ic.sizes))) fail('Icon "' + ic.src + '" needs an exact "WxH" size, not "' + ic.sizes + '".');
    if (!fs.existsSync(path.join(srcDir, ic.src))) fail('Manifest icon does not exist on disk: ' + ic.src);
  });
  ['any', 'maskable'].forEach(p => { if (!purposes.has(p)) warnings.push('Manifest has no "' + p + '" icon.'); });
  if (!mf.icons.some(ic => ic.sizes === '192x192') || !mf.icons.some(ic => ic.sizes === '512x512')) warnings.push('Manifest needs a 192x192 and a 512x512 icon to be installable.');

  if (path.resolve(outDir) !== srcDir) {
    fs.writeFileSync(path.join(outDir, 'site.webmanifest'), JSON.stringify(mf, null, 2) + '\n', 'utf8');
    manifestKB = ' (site.webmanifest generated, ' + ((fs.statSync(path.join(outDir, 'site.webmanifest')).size) / 1024).toFixed(1) + ' KB)';
  }
} else warnings.push('No site.webmanifest next to the input file: the page is not installable.');

/* the page is written last: a build that fails on the manifest leaves no new HTML pointing at an old one */
for (const o of pageOutputs) { fs.mkdirSync(path.dirname(o.file), { recursive: true }); fs.writeFileSync(o.file, o.html, 'utf8'); }

/* ---- 11. heads-up about placeholder values that should not ship ---- */
const looksPlaceholder = {
  phone: v => /555/.test(v), email: v => /example|\.test\b/i.test(v),
  url: v => /example|\.test\b|localhost|127\.0\.0\.1/i.test(v),
  founder: v => /^\[.*\]$/.test(v), address: v => /123 Main/i.test(v),
  facebook: v => v === '#', instagram: v => v === '#', youtube: v => v === '#', x: v => v === '#', google: v => v === '#'
};
Object.keys(looksPlaceholder).forEach(k => { if (k in biz && looksPlaceholder[k](biz[k])) warnings.push('BIZ.' + k + ' looks like a placeholder: "' + biz[k] + '"'); });
const left = ['rating', 'reviews', 'roofs', 'warranty'].filter(k => k in template && !opt.config);
if (left.length) warnings.push('Stats (' + left.join(', ') + ') are still the demo values unless you pass a --config. Confirm them with the client.');

/* length checks: warnings, because "about 60" is a guideline and the copy is the client's */
if (biz.seoTitle.length > 60) warnings.push('BIZ.seoTitle is ' + biz.seoTitle.length + ' characters; search results truncate around 60.');
if (biz.desc.length < 120 || biz.desc.length > 160) warnings.push('BIZ.desc is ' + biz.desc.length + ' characters; aim for 120-160.');
if (biz.ogImage && !fs.existsSync(path.join(path.dirname(path.resolve(opt.input)), biz.ogImage))) warnings.push('BIZ.ogImage does not exist on disk: ' + biz.ogImage);
if (!biz.ogImage) warnings.push('BIZ.ogImage is empty: link previews will have no picture.');

const kb = (fs.statSync(opt.out).size / 1024).toFixed(0);
console.log('Built ' + opt.out + ' (' + kb + ' KB)' + copied + manifestKB);
console.log('  tokens filled: ' + [...used].sort().join(', '));
console.log('  phone shown as "' + biz.phone + '", dials ' + biz.tel);
console.log('  title ' + biz.seoTitle.length + ' chars, description ' + biz.desc.length + ' chars, ' + ldCount + ' JSON-LD block(s)');
const emptySocial = ['facebook', 'instagram', 'youtube', 'x', 'google'].filter(k => !String(biz[k] || '').trim());
if (emptySocial.length) console.log('  social icons removed: ' + emptySocial.join(', '));
warnings.forEach(w => console.log('  ! ' + w));
