#!/usr/bin/env node
/* tests/browser-probe.mjs — shared real-browser probe for the UI regression gates.
 *
 * Runs the built page from a loopback static server and asks the installed
 * agent-browser CLI for computed styles, geometry and hover states. No network
 * calls leave the machine and no database is touched. All browser state lives
 * in a private session, closed in a finally block.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function cli() {
  const override = process.env.AGENT_BROWSER_BIN;
  const candidates = [
    override,
    'C:/Users/11/.workbuddy-ai/binaries/node/versions/22.22.2-6/agent-browser.cmd',
    'agent-browser.cmd',
    'agent-browser',
  ].filter(Boolean);
  const found = candidates.find((c) => {
    if (c.includes('/') || c.includes('\\')) return fs.existsSync(c);
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [c], { encoding: 'utf8' });
    return r.status === 0;
  });
  if (!found) throw new Error('agent-browser CLI not found; set AGENT_BROWSER_BIN');
  return found;
}

const run = (args, input) => {
  const r = spawnSync(cli(), args, {
    cwd: ROOT, encoding: 'utf8', input,
    env: { ...process.env, TEMP: path.join(ROOT, '_debug', 'browser-tmp'), TMP: path.join(ROOT, '_debug', 'browser-tmp'), TMPDIR: path.join(ROOT, '_debug', 'browser-tmp') },
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) throw new Error(`browser command failed (${r.status}): ${(r.stderr || r.stdout || '').slice(0, 300)}`);
  return r.stdout || '';
};

/** Build once, serve on a loopback port, run one batch per viewport, close everything. */
export async function withBuiltPage({ outDir, port = 8891, viewports, commands, session, urlPath }) {
  fs.mkdirSync(path.join(ROOT, '_debug', 'browser-tmp'), { recursive: true });
  const build = spawnSync(process.execPath,
    ['build-static.js', 'index.html', '--out', path.join(path.relative(ROOT, outDir), 'index.html')],
    { cwd: ROOT, encoding: 'utf8' });
  if (build.status !== 0) throw new Error('build failed: ' + (build.stderr || '').slice(0, 300));

  const server = spawn(process.execPath, ['scripts/serve.mjs', String(port)], { cwd: ROOT, stdio: 'ignore' });
  const rel = path.relative(ROOT, outDir).replace(/\\/g, '/');
  const url = `http://127.0.0.1:${port}/${urlPath || rel + '/index.html'}`;
  const sid = session || `ui-${process.pid}`;
  try {
    let up = false;
    for (let i = 0; i < 40; i++) {
      const r = spawnSync(process.execPath, ['-e',
        `fetch(${JSON.stringify(url)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))`], { encoding: 'utf8' });
      if (r.status === 0) { up = true; break; }
      await new Promise((res) => setTimeout(res, 100));
    }
    if (!up) throw new Error('local server did not start');
    const results = {};
    for (const w of viewports) {
      const cmds = [
        ['open', url],
        ['set', 'viewport', String(w), '900'],
        ['wait', '700'],
        ...commands,
      ];
      const text = run(['--session', sid, 'batch', '--bail'], JSON.stringify(cmds));
      results[w] = text;
    }
    return results;
  } finally {
    try { run(['--session', sid, 'close']); } catch { /* already closed */ }
    server.kill();
  }
}

export function browserBatch(session, commands, bail = true) {
  fs.mkdirSync(path.join(ROOT, '_debug', 'browser-tmp'), { recursive: true });
  return run(['--session', session, 'batch'].concat(bail ? ['--bail'] : []), JSON.stringify(commands));
}

export async function withLoopback(root, port, fn, urlPath = 'index.html') {
  const server = spawn(process.execPath, ['scripts/serve.mjs', String(port)], { cwd: root, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}/${urlPath}`;
  try {
    let up = false;
    for (let i = 0; i < 40; i++) {
      const r = spawnSync(process.execPath, ['-e',
        `fetch(${JSON.stringify(url)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))`], { encoding: 'utf8' });
      if (r.status === 0) { up = true; break; }
      await new Promise((res) => setTimeout(res, 100));
    }
    if (!up) throw new Error('local server did not start');
    return await fn(url);
  } finally {
    server.kill();
  }
}

/** Capture the six comparison views for one page, at both widths. */
export function captureSet(session, url, outDir, prefix) {
  fs.mkdirSync(outDir, { recursive: true });
  const meta = {};
  const rects = 'JSON.stringify((function(){var o={y:window.scrollY};[".hero .micro",".cta-sec .micro",".cta-img","video",".hero-poster",".masthead .btn:not(.phone)",".hero-in",".cta-body",".ft"].forEach(function(s,i){var e=document.querySelector(s),r=e?e.getBoundingClientRect():null;o["r"+i]=r?{x:r.left,y:r.top+window.scrollY,w:r.width,h:r.height}:null});return o})())';
  for (const w of [375, 1280]) {
    const shot = (name) => path.join(outDir, `${prefix}-${w}-${name}.png`).replace(/\\/g, '/');
    const scroll = (sel) => `window.scrollTo(0,document.querySelector("${sel}").getBoundingClientRect().top+window.scrollY)`;
    const views = ['header', 'hero', 'cta', 'footer', 'button-rest'];
    const cmds = [
      ['open', url], ['set', 'viewport', String(w), '900'], ['wait', '900'],
      /* The reference is built from main @ 4d39e72, where the fixed .dbg panel
         still rendered on a loopback host. This branch removes that panel from
         the build entirely. Hide it in BOTH captures so the comparison ignores
         only that region; the pixel tolerance below is unchanged. */
      ['eval', 'document.querySelector(".dbg") && document.querySelector(".dbg").remove()'],
      ['eval', 'document.documentElement.style.scrollBehavior="auto"'],
      ['eval', 'window.scrollTo(0,0)'], ['wait', '350'], ['screenshot', shot('header')], ['eval', rects],
      ['eval', scroll('.hero')], ['wait', '450'], ['screenshot', shot('hero')], ['eval', rects],
      ['eval', scroll('.cta-sec')], ['wait', '450'], ['screenshot', shot('cta')], ['eval', rects],
      ['eval', scroll('footer')], ['wait', '450'], ['screenshot', shot('footer')], ['eval', rects],
      ['eval', 'window.scrollTo(0,0)'], ['wait', '250'],
      ['screenshot', shot('button-rest')], ['eval', rects],
    ];
    if (w === 1280) {
      cmds.push(['hover', '.masthead .btn:not(.phone)'], ['wait', '650'], ['screenshot', shot('button-hover')], ['eval', rects]);
      views.push('button-hover');
    }
    const log = browserBatch(session, cmds, false);
    /* The 375 px hover view is the rest shot: copy it only after the batch has
       written that file. Copying before the batch fails on clean scratch dirs. */
    if (w !== 1280) fs.copyFileSync(shot('button-rest'), shot('button-hover'));
    const hits = log.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('"{') && l.endsWith('}"'));
    meta[w] = {};
    views.forEach((v, i) => { meta[w][v] = hits[i] ? JSON.parse(JSON.parse(hits[i])) : {}; });
    if (w === 375) meta[w]['button-hover'] = meta[w]['button-rest'];
  }
  browserBatch(session, [['close']]);
  return meta;
}

import { fileURLToPath } from 'node:url';
