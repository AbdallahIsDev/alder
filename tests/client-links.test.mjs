#!/usr/bin/env node
// tests/client-links.test.mjs — Gate CL.
// HARNESS: builds the demo and a linked client into _debug/client-links. No network.
//
// What it proves:
//   CL1 the demo footer has no dead href="#" and no social or legal anchors
//   CL2 a client with social and legal URLs renders those anchors, with those hrefs
//   CL3 title, meta description and OG title carry no emoji or odd characters
//   CL4 the social and legal fields are config, never client-specific code

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_debug', 'client-links');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what).padEnd(52)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 100) : ''}`);
};
const build = (slug, dir) => spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', slug, '--out', path.join(OUT, dir, 'index.html')], {
  cwd: ROOT, encoding: 'utf8', timeout: 120000,
});
const page = (dir) => fs.readFileSync(path.join(OUT, dir, 'index.html'), 'utf8');
const metaFrom = (h, re) => (re.exec(h) || [])[1] || '';
const anchors = (html, re) => (html.match(re) || []).length;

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

  const demo = build('alder', 'demo');
  const demoHtml = demo.status === 0 ? page('demo') : '';
  line(demo.status === 0, 'CL0', 'the demo builds', 'exit=' + demo.status);
  line(!demoHtml.includes('href="#"'), 'CL1', 'the demo has no dead href="#"',
    'count=' + anchors(demoHtml, /href="#"/g));
  const socialGroup = (/<div class="ft-social"[\s\S]*?<\/div>/.exec(demoHtml) || [''])[0];
  /* MEANING CHANGE 2026-12-05 (owner): the demo footer shows only Facebook and Instagram
     (the other social URLs are empty in alder's config); each opens in a new tab. Before: five icons. */
  line(anchors(socialGroup, /<a\b/g) === 2 && anchors(socialGroup, /target="_blank" rel="noopener noreferrer"/g) === 2, 'CL1', 'the demo footer shows two social icons (Facebook, Instagram), each in a new tab',
    'anchors=' + anchors(socialGroup, /<a\b/g));
  const legalGroup = (/<div class="ft-legal"[\s\S]*?<\/footer>/.exec(demoHtml) || [''])[0];
  /* MEANING CHANGE 2026-12-04 (multipage item 2): the footer's legal links
     default to the real Privacy and Terms pages when those pages are on, so
     the demo now links to /privacy/ and /terms/ instead of showing no link. */
  line(!!legalGroup && /<a href="\/privacy\/"[^>]*>Privacy<\/a>/.test(legalGroup) && /<a href="\/terms\/"[^>]*>Terms<\/a>/.test(legalGroup),
    'CL1', 'the demo footer links to the real legal pages',
    'legal=' + anchors(legalGroup, /<a href="\/(privacy|terms)\/"[^>]*>/g));

  const slug = fixture('audit-linked', (c) => {
    c.slug = 'audit-linked';
    c.biz.slug = 'audit-linked';
    c.biz.name = 'Linked Roofing';
    c.biz.brand = 'Linked';
    c.biz.facebook = 'https://facebook.com/linkedroofing';
    c.biz.instagram = 'https://instagram.com/linkedroofing';
    c.biz.google = 'https://google.com/maps/place/linkedroofing';
    c.biz.youtube = '';
    c.biz.trust1 = 'Family owned and operated';
    c.biz.trust2 = 'Free estimates';
    c.legal = { privacy: 'https://linked.example/privacy', terms: 'https://linked.example/terms' };
    c.domain = 'https://linked.example';
    c.vercelProdHost = 'linked.vercel.app';
    c.indexable = true;
    return c;
  });
  const linked = build(slug, 'linked');
  const html = linked.status === 0 ? page('linked') : '';
  line(linked.status === 0, 'CL0', 'the linked client builds', 'exit=' + linked.status);
  line(html.includes('href="https://facebook.com/linkedroofing"')
      && html.includes('href="https://instagram.com/linkedroofing"')
      && html.includes('href="https://google.com/maps/place/linkedroofing"'),
    'CL2', 'social icons follow the client URLs', 'count=' + anchors(html, /href="https:\/\/(?:facebook|instagram|google)/g));
  line(html.includes('href="https://linked.example/privacy"')
      && html.includes('href="https://linked.example/terms"'),
    'CL2', 'legal links follow the client URLs', 'count=' + anchors(html, /href="https:\/\/linked\.example\/(?:privacy|terms)"/g));
  line(!html.includes('href="#"'), 'CL2', 'the linked client has no dead link', 'count=' + anchors(html, /href="#"/g));

  const meta = (re) => (re.exec(html) || [])[1] || '';
  const texts = [meta(/<title>([\s\S]*?)<\/title>/),
    meta(/<meta name="description" content="([^"]*)"/),
    meta(/<meta property="og:title" content="([^"]*)"/)];
  const odd = texts.filter((t) => /[\u0000-\u001f\uD800-\uDFFF]|[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/u.test(t));
  /* MEANING CHANGE 2026-12-04 (multipage): a non-indexable page carries no OG tags, so OG is checked only when present. */
  line(texts[0] && texts[1] && odd.length === 0, 'CL3', 'title, description and OG (when present) have no emoji',
    'fields=' + texts.filter(Boolean).length + ' odd=' + odd.length);

  const source = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  line(source.includes('{{facebook}}') && source.includes('{{privacyUrl}}')
      && !/href="#"/.test(source.slice(source.indexOf('class="ft-legal"'), source.indexOf('class="ft-legal"') + 1200)),
    'CL4', 'footer links are tokens in the shared template', 'template=' + source.length);

  /* CL5: demo markers and a clean title. The horse in a browser-tool screenshot
     is the harness marker, not page text; no emoji may come from the client. */
  const demoCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'clients', 'alder.json'), 'utf8'));
  const wanted = ['biz.phone', 'biz.email', 'biz.founder', 'biz.rating', 'biz.reviews',
    'biz.roofs', 'biz.warranty', 'biz.trust1', 'copy.aboutSignature'];
  line(demoCfg.demo === true && Array.isArray(demoCfg.demoValues)
      && wanted.every(k => demoCfg.demoValues.includes(k)), 'CL5',
    'demo values are marked in the client config', 'marked=' + (demoCfg.demoValues || []).length);
  const demoTexts = [metaFrom(demoHtml, /<title>([\s\S]*?)<\/title>/)];
  const oddDemo = demoTexts.filter(t => /[\u0000-\u001f\uD800-\uDFFF]|[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/u.test(t));
  /* MEANING CHANGE 2026-12-04: the non-indexable demo carries no canonical and no Open Graph or Twitter tag;
     the title is required and must have no emoji. */
  const demoNoShare = !/<link\b(?=[^>]*\brel="canonical")[^>]*>|<(?:meta|link)\b(?=[^>]*(?:property|name)="(?:og:|twitter:))[^>]*>/i.test(demoHtml);
  line(demoTexts.every(Boolean) && oddDemo.length === 0 && demoNoShare, 'CL5', 'the demo title has no emoji and no share metadata',
    `odd=${oddDemo.length} noShare=${demoNoShare}`);
  line(html.includes('Family owned and operated') && !html.includes('Licensed and insured'), 'CL5',
    'trust badges come from the client config', 'demo=' + demoHtml.includes('Licensed and insured'));
} catch (err) {
  line(false, 'CLX', 'the gate ran to completion', String(err && err.message || err).slice(0, 140));
} finally {
  for (const f of temp) fs.rmSync(f, { force: true });
}
console.log(`\n${total - failed}/${total} passed`);
if (failed) process.exitCode = 1;
