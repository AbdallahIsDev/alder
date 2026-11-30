// lib/client-check.js — the operator's lint for a client config file.
//
// A demo client may hold invented values; a real client may not. The check is
// data-driven: every demo-only value is listed by clients/alder.json under
// demoValues, so adding a new placeholder to the demo automatically becomes a
// failure for the next client. Missing live-client settings are named too.
// No secrets, no lead data.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyKeys, nonEmptyCopy, iconPositionKeys, iconPositions, demoMarkers, mailKeys } from './client-schema.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const getPath = (obj, key) => String(key).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const isHttp = (v) => typeof v === 'string' && /^https:\/\/[a-z0-9.-]+(?:[/]|$)/i.test(v.trim());
const realDomain = (v) => isHttp(v) && !/\.vercel\.app$/i.test(String(v).replace(/\/+$/, ''))
  && !/\.example$/i.test(String(v).replace(/\/+$/, ''));

function demoValues(root) {
  try {
    const demo = JSON.parse(fs.readFileSync(path.join(root, 'clients', 'alder.json'), 'utf8'));
    return (demo.demoValues || []).map((key) => ({ key, value: getPath(demo, key) }))
      .filter((x) => x.value !== undefined && String(x.value).trim() !== '');
  } catch { return []; }
}

/**
 * @returns {{demo:boolean, errors:string[], warnings:string[], ok:boolean, problems:string[]}}
 */
export function checkClient(slug, root = ROOT) {
  const file = path.join(root, 'clients', slug + '.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  const biz = config.biz || {};
  const legal = config.legal || {};
  const problems = [];
  const add = (message) => problems.push(message);

  for (const { key, value } of demoValues(root)) {
    if (String(getPath(config, key) ?? '').trim() === String(value).trim()) {
      add('demo value still present at ' + key + ' (' + String(value).slice(0, 40) + ')');
    }
  }
  if (/555[\s().-]*\d{3}[\s.-]*\d{4}/.test(String(biz.phone || ''))) add('demo 555 phone number in biz.phone');
  if (/@(?:[\w.-]+\.)?example\.com$|@[\w.-]*\.?vercel\.app$/i.test(String(biz.email || ''))) {
    add('placeholder email in biz.email (example.com or .vercel.app)');
  }
  const owner = config.ownerEmail || config.owner_email;
  if (!owner || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(owner))
      || /@(?:[\w.-]+\.)?example\.com$|@[\w.-]*\.?vercel\.app$/i.test(String(owner))) {
    add('missing owner_email (a real address, not example.com or .vercel.app)');
  }
  for (const k of ['privacy', 'terms']) {
    if (!isHttp(legal[k])) add('missing legal URL: legal.' + k + ' (https:// required)');
  }
  if (typeof config.indexable !== 'boolean') add('indexable must be explicitly true or false');
  if (!realDomain(config.domain)) add('missing real domain (https, not .vercel.app or .example)');
  if (String(biz.url || '').replace(/\/+$/, '') !== String(config.domain || '').replace(/\/+$/, '')) {
    add('biz.url does not match domain (the canonical and OG links would point at another client)');
  }
  if (/alder-roofing\.vercel\.app|Alder Roofing/.test(JSON.stringify(config))) {
    add('demo host or demo business name still present in the client file');
  }
  /* A real client must fill every visible slot with its own words. The demo
     values and the vertical's own vocabulary are refused, not just the name. */
  const missingCopy = copyKeys.filter((k) => !Object.prototype.hasOwnProperty.call(config.copy || {}, k));
  const emptyCopy = nonEmptyCopy.filter((k) => !String((config.copy || {})[k] ?? '').trim());
  const badIcons = iconPositionKeys.filter((k) => !iconPositions.includes((config.copy || {})[k]));
  if (missingCopy.length) add('missing visible copy keys: ' + missingCopy.join(', '));
  if (emptyCopy.length) add('empty visible copy keys: ' + emptyCopy.join(', '));
  if (badIcons.length) add('invalid button icon position: ' + badIcons.join(', ') + ' (use ' + iconPositions.join(', ') + ')');
  const vertical = demoMarkers.filter((re) => re.test(JSON.stringify(config.copy || {})))
    .map((re) => re.source);
  if (vertical.length) add('demo/vertical wording still in copy: ' + vertical.join(', '));
  const missingMail = mailKeys.filter((k) => !String((config.mail || {})[k] ?? '').trim());
  if (missingMail.length) add('missing or empty mail labels: ' + missingMail.join(', '));

  const demo = config.demo === true;
  return {
    demo,
    errors: demo ? [] : problems.slice(),
    warnings: demo ? problems.slice() : [],
    ok: demo || problems.length === 0,
    problems,
  };
}
