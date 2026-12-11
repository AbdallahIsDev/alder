#!/usr/bin/env node
// tests/vercel-config.test.mjs — Gate V.
// HARNESS: in-process, no network. Parses vercel.json only.
//
// What it proves:
//   V1  git.deploymentEnabled exists and the only branch enabled is main
//   V2  a branch name resolves the way Vercel resolves it: a branch matching a
//       true rule deploys, a branch matching no rule deploys by default, and
//       'main-preview' must not match 'main'.
//   V2b a partial config proves the no-rule default without touching the real one
//   V3  the Astro deploy settings are intact: buildCommand npm run build,
//       outputDirectory dist, functions, the /faq -> /#faq redirects, the
//       /r/:token rewrites, crons and headers
//   V4  api/lead.js declares maxDuration 30 (inside the owner's verified 300 s
//       project ceiling), api/tg.js has no unrequested override, and every
//       function entry traces the generated brand JSON and client configs
//
// The matcher below models the documented behaviour (minimatch patterns, a
// branch matching a true rule deploys, no match deploys by default). The config
// uses '**' and an exact name, so the model is unambiguous here — this is not a
// minimatch clone.
//
// Mutation: delete the "main": true entry and V1/V2 fail; put '*' back instead of
// '**' and the feature/hero-copy case fails, because '*' does not cross a slash.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

let failed = 0;
let total = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what).padEnd(52)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 96) : ''}`);
};

/** minimatch subset: ** crosses '/', * does not, ? is one non-slash char. */
function globToRegExp(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') { out += '.*'; i++; } else { out += '[^/]*'; }
    } else if (ch === '?') {
      out += '[^/]';
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${out}$`);
}

/**
 * True when `branch` deploys under this deploymentEnabled map, using Vercel's
 * documented rule: a branch matching at least one rule deploys when any matching
 * rule is true; a branch matching NO rule deploys by default.
 */
function deploys(enabled, branch) {
  const matching = Object.entries(enabled || {}).filter(([p]) => globToRegExp(p).test(branch));
  if (!matching.length) return true;
  return matching.some(([, value]) => value === true);
}

const enabled = (CONFIG.git && CONFIG.git.deploymentEnabled) || null;

/* V1: the block is there, main is the only true rule, and at least one rule
   turns the rest off. Which glob does that is V2's business. */
{
  const trues = enabled ? Object.keys(enabled).filter((k) => enabled[k] === true) : [];
  const falses = enabled ? Object.keys(enabled).filter((k) => enabled[k] === false) : [];
  const ok = !!enabled && trues.join(',') === 'main' && falses.length >= 1;
  line(ok, 'V1', 'deploymentEnabled: only main is enabled',
    enabled ? `true=${trues.join(',') || 'none'} false=${falses.join(',') || 'none'}` : 'git.deploymentEnabled missing');
}

/* V2: resolution, including the slash and prefix traps. */
{
  const cases = [
    ['main', true],
    ['feature/hero-copy', false],
    ['a/b/c', false],
    ['main-preview', false],
    ['operator-redirects', false],
    ['vercel-storage', false],
  ];
  const bad = enabled ? cases.filter(([b, want]) => deploys(enabled, b) !== want) : cases.map(([b]) => b);
  line(!!enabled && bad.length === 0, 'V2', 'a branch deploys only when a true rule matches',
    bad.length ? `wrong: ${bad.join(',')}` : `${cases.length} branches resolve`);
}

/* V2b: a config that matches only some branches still deploys the rest. This
   object exists only inside the test; the real config must match everything. */
{
  const partial = { main: true };
  const ok = deploys(partial, 'feature/hero-copy') === true
    && deploys(partial, 'a/b/c') === true
    && deploys(partial, 'main') === true;
  line(ok, 'V2b', 'a branch matching no rule deploys by default',
    `partial=${JSON.stringify(partial)}`);
}

/* V3: the Astro deploy settings. MEANING CHANGE 2026-12-11 (Astro cutover):
   buildCommand is now `npm run build` (astro build via the root package.json,
   old builder dormant as build:legacy), and the two /faq 301 redirects to
   /#faq are part of the config (FAQ has no page of its own — E3 decision).
   Before: legacy buildCommand pinned, no redirects key. */
{
  const redirects = CONFIG.redirects || [];
  const faqRedirects = redirects.filter((r) => r && (r.source === '/faq' || r.source === '/faq/')
    && r.destination === '/#faq' && r.permanent === true);
  const ok = CONFIG.buildCommand === 'npm run build'
    && CONFIG.installCommand === 'npm install'
    && CONFIG.outputDirectory === 'dist'
    && CONFIG.functions && CONFIG.functions['api/*.js']
    && Array.isArray(CONFIG.redirects) && faqRedirects.length === 2
    && Array.isArray(CONFIG.rewrites) && CONFIG.rewrites.length === 2
    && CONFIG.rewrites.some((r) => r.source === '/r/:token/go')
    && CONFIG.rewrites.some((r) => r.source === '/r/:token')
    && Array.isArray(CONFIG.crons) && CONFIG.crons.length === 2
    && Array.isArray(CONFIG.headers) && CONFIG.headers.length >= 4;
  line(ok, 'V3', 'Astro deploy settings intact (build, faq redirects, rewrites, crons, headers)',
    `build=${CONFIG.buildCommand} redirects=${redirects.length} faq=${faqRedirects.length} rewrites=${(CONFIG.rewrites || []).length} crons=${(CONFIG.crons || []).length} headers=${(CONFIG.headers || []).length}`);
}

/* V4: 30 s comfortably covers the configured 6 s owner round plus the 3 s
   auto-reply and ordinary DB work, while staying far below the owner's verified
   300 s project setting. tg.js has no evidence-based need for its own override.
   Every key keeps includeFiles. A number, not a string: a string is rejected at
   deploy time, which is exactly the kind of mistake this catches before a push. */
{
  const lead = CONFIG.functions && CONFIG.functions['api/lead.js'];
  const tg = CONFIG.functions && CONFIG.functions['api/tg.js'];
  // includeFiles traces the generated brand/token JSON and the client configs
  // the functions read at runtime (lib/brand.js, lib/client.js) into every
  // function bundle (D1/E4: per-client builds must ship their own branding).
  const includesBoth = (f) => {
    const inc = f && f.includeFiles;
    if (Array.isArray(inc)) return inc.includes('lib/*.generated.json') && inc.includes('clients/*.json');
    /* Vercel requires includeFiles as a single string glob (array form is
       rejected at deploy — found by vercel dev during the cutover). */
    return typeof inc === 'string' && inc.includes('lib/*.generated.json') && inc.includes('clients/*.json');
  };
  const allInclude = Object.values(CONFIG.functions || {}).every(includesBoth);
  const ok = !!lead && tg === undefined
    && lead.maxDuration === 30 && Number.isInteger(lead.maxDuration)
    && allInclude;
  line(ok, 'V4', 'lead: maxDuration 30; no tg override; includeFiles everywhere',
    `lead=${lead && lead.maxDuration} tgOverride=${tg !== undefined} includeFiles=${allInclude}`);
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
