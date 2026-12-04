// lib/site.js — the page model. Which pages a client gets, and the structured
// content they show, from clients/<slug>.json plus the niche content set that
// the client names with "contentSet" (content/<name>.json).
//
// Rules this file enforces (build fails with a readable list):
//   - a page id is one of PAGE_IDS; "pages" flags are booleans
//   - every service has a slug (unique, lowercase), a title and a summary
//   - related services point at services that exist
//   - URLs are directory-style paths built here, never typed by a client
//   - a list item only renders when its page is built (see planPages)
//
// Nothing here renders HTML. lib/pages.js renders; build-static.js writes files.
// No network, no database, no secrets.

import fs from 'node:fs';
import path from 'node:path';

export const PAGE_IDS = ['about', 'services', 'projects', 'reviews', 'faq', 'areas', 'contact', 'privacy', 'terms'];
export const DEFAULT_ORDER = { about: 10, services: 20, projects: 30, reviews: 40, faq: 50, areas: 60, contact: 70, privacy: 80, terms: 90 };
export const NAV_DEFAULT = { about: true, services: true, projects: true, reviews: true, faq: true, areas: false, contact: true, privacy: false, terms: false };
/* A content set may supply defaults for these keys; a client file overrides any of them. */
export const CONTENT_SET_KEYS = ['copy', 'pages', 'services', 'faqGroups', 'privacySections', 'termsSections'];
/* Fields a client file may use for its own structured content. */
export const CLIENT_LIST_KEYS = ['services', 'projects', 'reviews', 'faqGroups', 'serviceAreas', 'openingHours', 'credentials'];
/* Prices and numbers never appear in what affects the price: the page explains factors, not figures. */
const NUMBER_RE = /\d|[$€£%]/;
function priceFactorsOf(list, where, errors) {
  return list.map((x) => {
    const t = str(x);
    if (NUMBER_RE.test(t)) errors.push(where + '.priceFactors must not contain numbers or prices: "' + t.slice(0, 40) + '"');
    return t;
  }).filter(Boolean);
}
export const LEGAL_FIELDS = ['businessName', 'operatorName', 'address', 'email', 'effectiveDate', 'governingLaw'];
export const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const HTTPS_RE = /^https:\/\/[a-z0-9.-]+(?:\/[^\s"<>]*)?$/i;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v === undefined || v === null ? '' : String(v)).trim();

/** Reads content/<name>.json. The name is a slug: it is a file name, nothing else. */
export function loadContentSet(root, name) {
  if (!SLUG_RE.test(String(name || ''))) throw new Error('contentSet "' + name + '" is not a slug');
  const file = path.join(root, 'content', name + '.json');
  if (!fs.existsSync(file)) throw new Error('content/' + name + '.json not found');
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error('content/' + name + '.json is not valid JSON: ' + e.message); }
  const bad = Object.keys(data).filter((k) => k !== 'name' && k !== 'label' && !CONTENT_SET_KEYS.includes(k));
  if (bad.length) throw new Error('content/' + name + '.json has unknown key(s): ' + bad.join(', '));
  return data;
}

/**
 * Merge a client file over its content set and validate the structured parts.
 * Returns the resolved site plus a list of problems (empty when valid).
 * `content` may be null when the client names no content set.
 */
export function resolveSite(client, content) {
  const errors = [];
  const base = content || {};
  const pick = (key, fallback) => (client[key] !== undefined ? client[key] : fallback);

  /* pages: per-page flags, content set first, client overrides per key */
  const pages = {};
  const setPages = isObj(base.pages) ? base.pages : {};
  const clientPages = isObj(client.pages) ? client.pages : {};
  for (const id of Object.keys(clientPages)) {
    if (!PAGE_IDS.includes(id)) errors.push('pages.' + id + ' is not a page id (use ' + PAGE_IDS.join(', ') + ')');
  }
  for (const id of PAGE_IDS) {
    /* per key: the client overrides one field of a page without restating the others */
    const src = Object.assign({}, isObj(setPages[id]) ? setPages[id] : {}, isObj(clientPages[id]) ? clientPages[id] : {});
    if (src.on !== undefined && typeof src.on !== 'boolean') errors.push('pages.' + id + '.on must be true or false');
    if (src.nav !== undefined && typeof src.nav !== 'boolean') errors.push('pages.' + id + '.nav must be true or false');
    if (src.order !== undefined && !Number.isFinite(Number(src.order))) errors.push('pages.' + id + '.order must be a number');
    if (src.label !== undefined && typeof src.label !== 'string') errors.push('pages.' + id + '.label must be text');
    if (src.title !== undefined && typeof src.title !== 'string') errors.push('pages.' + id + '.title must be text');
    if (src.description !== undefined && typeof src.description !== 'string') errors.push('pages.' + id + '.description must be text');
    const label = str(src.label);
    const title = str(src.title), description = str(src.description);
    if (src.on === true && !description) errors.push('pages.' + id + ' is on but has no description (the search snippet uses it)');
    if (src.on === true && !label) errors.push('pages.' + id + ' is on but has no label (the navigation and the page title use it)');
    pages[id] = {
      on: src.on === true,
      nav: src.nav !== undefined ? src.nav === true : NAV_DEFAULT[id],
      order: src.order !== undefined ? Number(src.order) : DEFAULT_ORDER[id],
      label, title, description,
    };
  }

  /* services: the list of service pages. The client's list replaces the set's. */
  const services = [];
  const serviceSrc = pick('services', base.services || []);
  if (!Array.isArray(serviceSrc)) errors.push('services must be an array');
  else {
    const seen = new Set();
    serviceSrc.forEach((raw, i) => {
      const s = isObj(raw) ? raw : {};
      const slug = str(s.slug), title = str(s.title), summary = str(s.summary);
      const where = 'services[' + i + ']';
      if (!SLUG_RE.test(slug)) errors.push(where + ' needs a slug (lowercase letters, digits, hyphens)');
      else if (seen.has(slug)) errors.push(where + ' slug "' + slug + '" is used twice');
      seen.add(slug);
      if (!title) errors.push(where + ' (' + slug + ') needs a title');
      if (!summary) errors.push(where + ' (' + slug + ') needs a summary (it is the page description)');
      const list = (key) => {
        const v = s[key] === undefined ? [] : s[key];
        if (!Array.isArray(v)) { errors.push(where + '.' + key + ' must be an array'); return []; }
        return v;
      };
      const process = list('process').map((st, j) => {
        if (!isObj(st) || !str(st.title) || !str(st.text)) errors.push(where + '.process[' + j + '] needs title and text');
        return { title: str(st && st.title), text: str(st && st.text), fact: str(st && st.fact) };
      });
      if (process.length && (process.length < 2 || process.length > 4)) errors.push(where + '.process needs 2 to 4 steps (the roof line has room for 4)');
      const faq = list('faq').map((q, j) => {
        if (!isObj(q) || !str(q.question) || !str(q.answer)) errors.push(where + '.faq[' + j + '] needs question and answer');
        return { question: str(q && q.question), answer: str(q && q.answer) };
      });
      services.push({
        slug, title, summary,
        included: list('included').map((x) => str(x)).filter(Boolean),
        process,
        priceFactors: priceFactorsOf(list('priceFactors'), where, errors),
        faq,
        related: list('related').map((x) => str(x)).filter(Boolean),
        image: str(s.image), imageAlt: str(s.imageAlt),
        demo: s.demo === true,
      });
    });
    services.forEach((s) => s.related.forEach((r) => { if (!seen.has(r)) errors.push('services.' + s.slug + '.related names "' + r + '", which is not a service'); }));
  }

  const projects = [];
  const projSrc = pick('projects', []);
  if (!Array.isArray(projSrc)) errors.push('projects must be an array');
  else projSrc.forEach((p, i) => {
    const x = isObj(p) ? p : {};
    if (!str(x.title)) errors.push('projects[' + i + '] needs a title');
    if (!str(x.type)) errors.push('projects[' + i + '] needs a type (used for the filter)');
    projects.push({
      title: str(x.title), type: str(x.type), location: str(x.location), summary: str(x.summary),
      image: str(x.image), imageAlt: str(x.imageAlt), demo: x.demo === true,
    });
  });

  const reviews = [];
  const revSrc = pick('reviews', []);
  if (!Array.isArray(revSrc)) errors.push('reviews must be an array');
  else revSrc.forEach((r, i) => {
    const x = isObj(r) ? r : {};
    if (!str(x.quote)) errors.push('reviews[' + i + '] needs a quote');
    if (!str(x.name)) errors.push('reviews[' + i + '] needs a name or initials');
    if (!str(x.source)) errors.push('reviews[' + i + '] needs a source label (where the review was written)');
    reviews.push({ quote: str(x.quote), name: str(x.name), meta: str(x.meta), source: str(x.source), demo: x.demo === true });
  });
  const reviewRequestUrl = str(pick('reviewRequestUrl', ''));
  if (reviewRequestUrl && !HTTPS_RE.test(reviewRequestUrl)) errors.push('reviewRequestUrl must be an https:// address or empty');

  const faqGroups = [];
  const faqSrc = pick('faqGroups', base.faqGroups || []);
  if (!Array.isArray(faqSrc)) errors.push('faqGroups must be an array');
  else faqSrc.forEach((g, i) => {
    const x = isObj(g) ? g : {};
    if (!str(x.title)) errors.push('faqGroups[' + i + '] needs a title');
    const items = Array.isArray(x.items) ? x.items : [];
    items.forEach((q, j) => { if (!isObj(q) || !str(q.question) || !str(q.answer)) errors.push('faqGroups[' + i + '].items[' + j + '] needs question and answer'); });
    faqGroups.push({ demo: x.demo === true, title: str(x.title), items: items.filter((q) => isObj(q) && str(q.question) && str(q.answer)).map((q) => ({ question: str(q.question), answer: str(q.answer) })) });
  });

  const serviceAreas = [];
  const areaSrc = pick('serviceAreas', []);
  if (!Array.isArray(areaSrc)) errors.push('serviceAreas must be an array');
  else areaSrc.forEach((a, i) => {
    const x = isObj(a) ? a : {};
    if (!str(x.name)) errors.push('serviceAreas[' + i + '] needs a name');
    serviceAreas.push({ name: str(x.name), text: str(x.text), demo: x.demo === true });
  });

  const openingHours = [];
  const hourSrc = pick('openingHours', []);
  if (!Array.isArray(hourSrc)) errors.push('openingHours must be an array');
  else hourSrc.forEach((h, i) => {
    const x = isObj(h) ? h : {};
    if (!str(x.days) || !str(x.time)) errors.push('openingHours[' + i + '] needs days and time');
    openingHours.push({ days: str(x.days), time: str(x.time) });
  });

  const credentials = [];
  const credSrc = pick('credentials', []);
  if (!Array.isArray(credSrc)) errors.push('credentials must be an array of strings');
  else credSrc.forEach((c) => { if (str(c)) credentials.push(str(c)); });

  const aboutSrc = isObj(client.about) ? client.about : {};
  const about = { image: str(aboutSrc.image), values: [] };
  if (about.image && !/^assets\/[\w./-]+$/.test(about.image)) errors.push('about.image must be an assets/... path or empty');
  /* About values: the client's own list. Empty = the section is not shown. */
  const valuesSrc = aboutSrc.values === undefined ? [] : aboutSrc.values;
  if (!Array.isArray(valuesSrc)) errors.push('about.values must be a list');
  else {
    if (valuesSrc.length > 6) errors.push('about.values allows at most 6 items');
    valuesSrc.forEach((v, j) => {
      if (!isObj(v) || !str(v.title) || !str(v.text)) errors.push('about.values[' + j + '] needs title and text');
      else about.values.push({ title: str(v.title), text: str(v.text), demo: v.demo === true });
    });
  }
  const contact = isObj(client.contact) ? client.contact : {};
  const contactOut = {
    emergencyNote: str(contact.emergencyNote),
    mapImage: str(contact.mapImage),
    mapAlt: str(contact.mapAlt),
  };
  if (contactOut.mapImage && !/^assets\/[\w./-]+$/.test(contactOut.mapImage)) errors.push('contact.mapImage must be an assets/... path or empty');

  const legal = isObj(client.legal) ? client.legal : {};
  const legalOut = {};
  for (const k of LEGAL_FIELDS) legalOut[k] = str(legal[k]);
  legalOut.privacy = str(legal.privacy);
  legalOut.terms = str(legal.terms);
  if (legalOut.privacy && !HTTPS_RE.test(legalOut.privacy)) errors.push('legal.privacy must be an https:// address or empty (empty uses the built-in page)');
  if (legalOut.terms && !HTTPS_RE.test(legalOut.terms)) errors.push('legal.terms must be an https:// address or empty (empty uses the built-in page)');
  if (legalOut.email && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(legalOut.email)) errors.push('legal.email is not an email address');

  const privacySections = Array.isArray(pick('privacySections', base.privacySections)) ? pick('privacySections', base.privacySections) : [];
  const termsSections = Array.isArray(pick('termsSections', base.termsSections)) ? pick('termsSections', base.termsSections) : [];

  /* related services default to the other services, in order, when a client gives none */
  for (const s of services) {
    if (!s.related.length) s.related = services.filter((o) => o.slug !== s.slug).slice(0, 3).map((o) => o.slug);
  }

  return {
    pages, services, projects, reviews, reviewRequestUrl, faqGroups, serviceAreas, openingHours,
    credentials, about, contact: contactOut, legal: legalOut, privacySections, termsSections,
    errors,
  };
}

/**
 * The list of pages this build emits. Home always. Every other page only when
 * it is switched on AND has content, so an empty page never becomes an empty box.
 * `dir` is the folder under the output directory ('' for home).
 */
export function planPages(site, siteRoot) {
  const out = [{ id: 'home', dir: '', path: '/', file: 'index.html', nav: false, order: 0 }];
  const add = (id, dir, has, extra = {}) => {
    const p = site.pages[id];
    if (!p || !p.on || !has) return;
    out.push(Object.assign({ id, dir, path: '/' + (dir ? dir + '/' : ''), file: 'index.html', nav: p.nav, order: p.order }, extra));
  };
  add('about', 'about', true);
  add('services', 'services', site.services.length > 0);
  for (const s of site.services) {
    if (!site.pages.services || !site.pages.services.on) break;
    out.push({ id: 'service', dir: 'services/' + s.slug, path: '/services/' + s.slug + '/', file: 'index.html', nav: false, order: 0, slug: s.slug });
  }
  add('projects', 'projects', site.projects.length > 0);
  add('reviews', 'reviews', site.reviews.length > 0);
  add('faq', 'faq', site.faqGroups.some((g) => g.items.length > 0));
  add('areas', 'service-areas', site.serviceAreas.length > 0);
  add('contact', 'contact', true);
  add('privacy', 'privacy', true);
  add('terms', 'terms', true);
  out.push({ id: 'notFound', dir: '', path: '/404.html', file: '404.html', nav: false, order: 999 });
  void siteRoot;
  return out;
}

/** Header/footer navigation: pages that are built and switched on for the menu, in order. */
export function navPages(plan) {
  return plan.filter((p) => p.nav).sort((a, b) => a.order - b.order);
}

/** Every page path a list may link to (used to drop links to pages that are not built). */
export function builtPaths(plan) {
  return new Set(plan.map((p) => p.path));
}
