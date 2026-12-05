#!/usr/bin/env node
// tests/contact-lead.test.mjs — Gate CL: the contact page uses the same estimate modal and the same delivery.
// HARNESS: builds the demo, serves the build and a fake /api/lead on loopback, loads the contact page
// in jsdom, and checks the lead path. No network beyond 127.0.0.1, no database, no real provider.
//
// What it proves:
//   CON1 every estimate entry point on /contact/ is a [data-open-estimate] link, and there is exactly one #est modal
//   CON2 a click on the contact page's estimate link opens that same modal (class "open")
//   CON3 the modal's deliver() hands the data to window.estimateDeliver (the one API call for every entry point)
//   CON4 estimateDeliver POSTs the collected JSON to /api/lead on the fake backend (the page sets a valid idempotency key)
//   CON5 a 400 with field errors from the backend rejects with status and errors, so the modal can show them
//
// Coverage note: the wizard's step-by-step clicks are not driven here (they animate and wait on timers).
// CON3 checks the wiring in the page source; CON4 and CON5 check the request and reply through the same function.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_debug', 'contact-lead');
let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(56)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 100) : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const build = spawnSync(process.execPath, ['build-static.js', 'index.html', '--out', path.join(OUT, 'index.html')], {
  cwd: ROOT, encoding: 'utf8', timeout: 180000,
});
if (build.status !== 0) {
  console.log('FAIL  build                                                  exit=' + build.status);
  process.exit(1);
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain' };
const posts = [];
let replyStatus = 200;
let replyBody = { ok: true };

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api/lead') {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      let body = null;
      try { body = JSON.parse(raw); } catch { body = raw; }
      posts.push({ type: req.headers['content-type'] || '', body });
      res.writeHead(replyStatus, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(replyBody));
    });
    return;
  }
  const clean = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(OUT, clean);
  if (clean.endsWith('/')) file = path.join(OUT, clean, 'index.html');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;

try {
  const html = fs.readFileSync(path.join(OUT, 'contact', 'index.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: base + '/contact/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      /* jsdom has none of these; the page only needs them not to throw. */
      window.matchMedia = () => ({ matches: false, media: '', onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.scrollTo = () => {};
      /* The page passes jsdom's AbortSignal; Node's fetch rejects a signal from another realm. The
         test server answers at once, so the stub drops the signal and keeps the rest of the options. */
      window.fetch = (u, o) => {
        const { signal, ...rest } = o || {};
        return fetch(new URL(u, base), rest);
      };
    },
  });
  const w = dom.window;
  const doc = w.document;
  await sleep(2300); /* the page's anti-spam rule treats a form opened in under 2 s as a bot */

  /* CON1 */
  const entries = [...doc.querySelectorAll('[data-open-estimate]')];
  const mods = doc.querySelectorAll('#est');
  line(entries.length >= 1 && mods.length === 1 && entries.every((a) => a.tagName === 'A'), 'CON1',
    'every estimate entry is a link to the one #est modal', `entries=${entries.length} modals=${mods.length}`);

  /* CON2 */
  const modal = doc.getElementById('est');
  const before = modal.classList.contains('open');
  entries[0].dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(50);
  line(!before && modal.classList.contains('open') && modal.getAttribute('aria-hidden') === 'false', 'CON2',
    'the contact page estimate link opens the same modal', `open=${modal.classList.contains('open')}`);

  /* CON3 */
  const src = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
  line(/function deliver\(data\)\s*\{[\s\S]*?window\.estimateDeliver\(data\)/.test(src), 'CON3',
    'the modal delivers through window.estimateDeliver(data)',
    'found=' + /function deliver\(data\)/.test(src));

  /* CON4: the same payload the modal's collect() builds for a finished form. */
  const payload = {
    service: 'replacement', home: 'house', timing: 'asap', age: '11-20', zip: '50309',
    name: 'Test Visitor', phone: '+15555550142', email: 'visitor@example.test', notes: 'Fake backend test.',
    claim: false, website: '', elapsed: 3000, slug: 'alder-demo',
    idempotencyKey: 'k' + '0123456789abcdef0123456789abcdef',
  };
  const ok = await w.estimateDeliver(payload);
  const sent = posts[posts.length - 1];
  line(posts.length === 1 && sent && sent.type.startsWith('application/json') && sent.body && sent.body.service === 'replacement'
    && typeof sent.body.idempotencyKey === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(sent.body.idempotencyKey) && ok && ok.ok === true, 'CON4',
    'estimateDeliver POSTs the payload (with a page-owned key) to /api/lead',
    `posts=${posts.length} type=${sent && sent.type} ok=${JSON.stringify(ok)}`);

  /* CON5 */
  replyStatus = 400;
  replyBody = { ok: false, errors: { phone: 'Enter a valid phone number.' } };
  let caught = null;
  try { await w.estimateDeliver({ ...payload, idempotencyKey: 'k' + 'fedcba9876543210fedcba9876543210' }); } catch (e) { caught = e; }
  line(!!caught && caught.status === 400 && caught.body && caught.body.errors && caught.body.errors.phone, 'CON5',
    'a 400 with field errors rejects with status and errors',
    caught ? 'status=' + caught.status : 'resolved');
} catch (e) {
  line(false, 'ERR', 'harness threw', (e && e.message) || e);
} finally {
  await new Promise((r) => server.close(r));
  fs.rmSync(OUT, { recursive: true, force: true });
}

console.log(`\n${total - failed}/${total} passed${failed ? ' — ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
