#!/usr/bin/env node
// scripts/check-client-build.mjs — the Astro build gate (prebuild).
//
// Re-runs the legacy build-static.js client gates for the selected client
// (CLIENT env, default "alder") so `npm run build` fails the same way the
// legacy build did instead of shipping a config it would have rejected:
//   - sample configs must set indexable: false
//   - checkClient lint (lib/client-check.js): demo/placeholder values,
//     missing owner/legal/live settings — errors fail, demo/sample warn only
//   - copy schema (lib/client-schema.js): missing / unknown / empty copy
//     keys and invalid button-icon names or positions
//   - the legacy unused-copy gate is NOT ported: Astro consumes copy
//     dynamically (whole-object props, indexed slot access, list-driven
//     fields), so a word scan false-fails on keys the page does use.
//     Unknown-key and missing-key schema failures above still catch typos.
//   - assets-remap shape (the remap itself is applied in src/data/site.ts
//     to config-driven image paths)
//
// No secrets or customer details are printed: problem messages name keys
// and settings only, exactly as scripts/client-check.mjs already prints.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkClient } from '../lib/client-check.js';
import { copyKeys, nonEmptyCopy, iconPositions, buttonIconNames, buttonIconNameKeys, buttonIconPositionKeys } from '../lib/client-schema.js';
import { loadContentSet } from '../lib/site.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const slug = String(process.env.CLIENT || 'alder').trim();
const fail = (msg) => { console.error('build gate: ' + msg); process.exit(1); };

if (!/^(?:samples\/)?[a-z0-9][a-z0-9-]*$/.test(slug)) {
  fail('invalid client slug "' + slug + '". Set CLIENT=<slug> to a file under clients/.');
}
const clientPath = path.join(ROOT, 'clients', slug + '.json');
if (!fs.existsSync(clientPath)) fail('clients/' + slug + '.json not found. Set CLIENT=<slug> to a file under clients/.');
let client;
try { client = JSON.parse(fs.readFileSync(clientPath, 'utf8')); }
catch (e) { fail('clients/' + slug + '.json is not valid JSON: ' + String(e.message).slice(0, 120)); }
if (!client || typeof client !== 'object' || !client.biz || typeof client.biz !== 'object') {
  fail('clients/' + slug + '.json needs a "biz" object.');
}
const isSample = slug.startsWith('samples/');
if (isSample && client.indexable === true) fail('sample configs must set indexable: false.');

/* SITE_URL (E5): review-request links are built from SITE_URL at runtime.
   A missing or localhost value in a production build would ship broken
   links silently, so an indexable build fails here; a non-indexable demo
   build only warns (its links are never emailed). */
{
  const siteUrl = String(process.env.SITE_URL || '').trim();
  const isLocalhost = /(^|\/\/)(localhost|127\.0\.0\.1)([:/]|$)/.test(siteUrl);
  if (client.indexable === true && (!siteUrl || isLocalhost)) {
    fail('SITE_URL must be set to the public origin for an indexable build (got "' + (siteUrl || '(unset)') + '"). Review-request links are built from it.');
  }
  if (client.indexable !== true && (!siteUrl || isLocalhost)) {
    console.log('build gate: WARN SITE_URL is ' + (siteUrl || 'unset') + ' (non-indexable client; review links are not emailed, but set the real origin before going live).');
  }
}

/* assets-remap shape (build-static.js): mappings must be assets/... paths. */
if (client.assets !== undefined) {
  if (!client.assets || typeof client.assets !== 'object' || Array.isArray(client.assets)) {
    fail('clients/' + slug + '.json assets must be an object of "assets/..." path mappings.');
  }
  for (const [from, to] of Object.entries(client.assets)) {
    if (!/^assets\/[\w./-]+$/.test(from) || typeof to !== 'string' || !/^assets\/[\w./-]+$/.test(to)) {
      fail('clients/' + slug + '.json assets: invalid mapping ' + JSON.stringify(from) + ' → ' + JSON.stringify(to));
    }
  }
}

/* checkClient lint: errors fail a real client; demo/sample only warn. */
let lint;
try { lint = checkClient(slug, ROOT); }
catch (e) { fail('client check could not run: ' + String(e.message).slice(0, 120)); }
if (!lint.ok) {
  fail('clients/' + slug + '.json is not ready for a real client:\n  ' + lint.errors.join('\n  '));
}
if (lint.warnings.length) {
  console.log('build gate: ' + lint.warnings.length + ' warning(s) for demo/sample client ' + slug + ' (not failing the build):');
  for (const w of lint.warnings) console.log('  WARN  ' + w);
}

/* Merged copy (content set first, client wins) for the schema gates. */
let contentSet = null;
if (client.contentSet !== undefined) {
  if (typeof client.contentSet !== 'string') fail('clients/' + slug + '.json contentSet must be a name such as "roofing".');
  try { contentSet = loadContentSet(ROOT, client.contentSet); }
  catch (e) { fail('clients/' + slug + '.json: ' + String(e.message).slice(0, 160)); }
}
const clientCopy = client.copy && typeof client.copy === 'object' ? client.copy : {};
const copy = Object.assign({}, contentSet && contentSet.copy && typeof contentSet.copy === 'object' ? contentSet.copy : {}, clientCopy);

/* Schema gate (build-static.js): missing / unknown / empty copy, bad icons. */
const mergedKeys = Object.keys(copy);
const missingCopy = copyKeys.filter((k) => !mergedKeys.includes(k));
const unknownCopy = mergedKeys.filter((k) => !copyKeys.includes(k));
const emptyCopy = nonEmptyCopy.filter((k) => !String(copy[k] ?? '').trim());
const badIcons = buttonIconPositionKeys.filter((k) => !iconPositions.includes(copy[k]))
  .concat(buttonIconNameKeys.filter((k) => !buttonIconNames.includes(copy[k])));
if (missingCopy.length || unknownCopy.length || emptyCopy.length || badIcons.length) {
  fail('clients/' + slug + '.json copy does not match lib/client-schema.js:'
    + (missingCopy.length ? '\n  missing: ' + missingCopy.join(', ') : '')
    + (unknownCopy.length ? '\n  unknown: ' + unknownCopy.join(', ') : '')
    + (emptyCopy.length ? '\n  empty: ' + emptyCopy.join(', ') : '')
    + (badIcons.length ? '\n  bad button icon: ' + badIcons.join(', ') + ' (use ' + iconPositions.join(', ') + ' / ' + buttonIconNames.join(', ') + ')' : ''));
}

console.log('build gate: clients/' + slug + '.json passed checkClient + schema gates.');
