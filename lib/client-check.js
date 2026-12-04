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
import { copyKeys, nonEmptyCopy, iconPositions, buttonIconNames, buttonIconNameKeys, buttonIconPositionKeys, demoMarkers, mailKeys } from './client-schema.js';
import { ICON_NAMES } from './icons.js';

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
  /* the content set supplies neutral defaults; the client's own copy wins key by key (as in build-static.js) */
  const merged = Object.assign({}, contentSetCopy(config, root), config.copy || {});
  const missingCopy = copyKeys.filter((k) => !Object.prototype.hasOwnProperty.call(merged, k));
  const emptyCopy = nonEmptyCopy.filter((k) => !String(merged[k] ?? '').trim());
  const badIcons = buttonIconPositionKeys.filter((k) => !iconPositions.includes(merged[k]))
    .concat(buttonIconNameKeys.filter((k) => !buttonIconNames.includes(merged[k])));
  if (missingCopy.length) add('missing visible copy keys: ' + missingCopy.join(', '));
  if (emptyCopy.length) add('empty visible copy keys: ' + emptyCopy.join(', '));
  if (badIcons.length) add('invalid button icon: ' + badIcons.join(', ') + ' (use ' + iconPositions.join(', ') + ' and ' + buttonIconNames.join(', ') + ')');
  const vertical = demoMarkers.filter((re) => re.test(JSON.stringify(config.copy || {})))
    .map((re) => re.source);
  if (vertical.length) add('demo/vertical wording still in copy: ' + vertical.join(', '));
  const missingMail = mailKeys.filter((k) => !String((config.mail || {})[k] ?? '').trim());
  if (missingMail.length) add('missing or empty mail labels: ' + missingMail.join(', '));
  if (config.assets !== undefined) {
    if (!config.assets || typeof config.assets !== 'object' || Array.isArray(config.assets)) {
      add('assets must be an object of "assets/..." path mappings');
    } else {
      for (const [from, to] of Object.entries(config.assets)) {
        if (!/^assets\/[\w./-]+$/.test(from) || typeof to !== 'string' || !/^assets\/[\w./-]+$/.test(to)) {
          add('invalid assets mapping: ' + from + ' → ' + String(to));
        }
      }
    }
  }
  if (config.lists !== undefined) {
    if (!config.lists || typeof config.lists !== 'object' || Array.isArray(config.lists)) add('lists must be an object');
    else {
      const anchors = ['#about', '#how-we-work', '#projects', '#reviews', '#faq', '#services'];
      for (const name of ['footerAbout', 'footerServices']) {
        if (!(name in config.lists)) continue;
        if (!Array.isArray(config.lists[name])) { add('lists.' + name + ' must be an array'); continue; }
        for (const item of config.lists[name]) {
          if (!item || !String(item.label || '').trim()) add('lists.' + name + ' has an empty label');
          if (!anchors.includes(String(item.href || ''))) add('lists.' + name + ' has an unknown anchor: ' + String(item.href));
        }
      }
      const contact = config.lists.footerContact;
      if (!Array.isArray(contact) || contact.length === 0) {
        add('missing contact rows: lists.footerContact needs at least one label/value item');
      } else {
        for (const item of contact) {
          if (!item || typeof item !== 'object') { add('lists.footerContact items must be objects'); continue; }
          if (!String(item.label || '').trim() || !String(item.value || '').trim()) {
            add('lists.footerContact has an item without label or value');
          }
          const href = String(item.href || '').trim();
          if (href && !/^(?:tel:|mailto:|https:\/\/)/.test(href)) {
            add('lists.footerContact href must be tel:, mailto: or https://: ' + href);
          }
          if (item.icon !== undefined && !ICON_NAMES.includes(String(item.icon))) {
            add('lists.footerContact has an unknown icon: ' + String(item.icon));
          }
        }
      }
      if ('offers' in config.lists && (!Array.isArray(config.lists.offers)
        || !config.lists.offers.length || config.lists.offers.some(s => !String(s || '').trim()))) {
        add('lists.offers must be a non-empty array of service names');
      }
    }
  }
  if (!config.logo || !['svg', 'image'].includes(String(config.logo.type))) {
    add('missing brand mark: logo.type must be svg or image');
  } else if (config.logo.type === 'svg') {
    if (!String(config.logo.svg || '').trim()) add('logo.svg is empty');
    if (/#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/i.test(JSON.stringify(config.logo))) {
      add('logo colours must come from CSS tokens (currentColor or var), not hex');
    }
  } else if (!/^assets\/[\w./-]+$/.test(String(config.logo.src || ''))) {
    add('logo.src must be an assets/... path');
  }
  if (config.social !== undefined) {
    if (!Array.isArray(config.social)) add('social must be an array');
    else {
      const known = ['facebook', 'instagram', 'google'];
      for (const item of config.social) {
        if (!item || typeof item !== 'object') { add('social items must be objects'); continue; }
        if (!known.includes(String(item.platform || ''))) add('unknown social platform: ' + String(item.platform));
        if (String(item.url || '').trim() && !/^https:\/\//.test(String(item.url))) add('social URL must be https: ' + String(item.platform));
        if (String(item.url || '').trim() && !String(item.label || '').trim()) add('social label is missing for ' + String(item.platform));
      }
    }
  }

  const demo = config.demo === true;
  return {
    demo,
    errors: demo ? [] : problems.slice(),
    warnings: demo ? problems.slice() : [],
    ok: demo || problems.length === 0,
    problems,
  };
}

/** Copy from the named content set (content/<name>.json), or {} when none is named or it is unreadable. */
function contentSetCopy(config, root) {
  const name = String(config.contentSet || '');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) return {};
  try {
    const file = path.join(root, 'content', name + '.json');
    const set = JSON.parse(fs.readFileSync(file, 'utf8'));
    return set && typeof set.copy === 'object' ? set.copy : {};
  } catch {
    return {};
  }
}
