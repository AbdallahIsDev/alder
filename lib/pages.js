// lib/pages.js — the parts of each page that the build generates from configuration:
// the header navigation, the mobile menu and the footer link lists. The renderers for
// each sub-page's <main> are added in later steps of the multi-page work.
//
// Every visible string comes from the client's config or copy (merged with its content
// set). Nothing here is a sentence. Structural markup (classes, ids, aria wiring) is fixed
// here and matches the home page exactly.

import { navPages } from './site.js';

/** Escape text for HTML. Config values are never trusted as markup. */
export const esc = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Pages this build can render. A page id missing here is never emitted. */
export const IMPLEMENTED = new Set(['home', 'contact']);

/** Title, description and extra structured data for one page. Values come from pages.<id> (config). */
export function pageMeta(page, ctx) {
  const { biz, site } = ctx;
  const fill = (text) => String(text || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in biz ? String(biz[k]) : m));
  if (page.id === 'home') return { title: biz.seoTitle, desc: biz.desc, ld: [] };
  if (page.id === 'service') {
    const s = site.services.find(x => x.slug === page.slug);
    return { title: fill(s.title) + ' | ' + biz.name, desc: fill(s.summary), ld: [] };
  }
  const pg = site.pages[page.id];
  return {
    title: fill(pg.title) || (pg.label + ' | ' + biz.name),
    desc: fill(pg.description),
    ld: [],
  };
}

/** Shared section head: eyebrow, the page's one h1, and an intro line. Keys are copy keys. */
function pageHead(eyebrow, titleKeys, intro) {
  const title = titleKeys.map(k => '{{' + k + '}}').join('');
  return '<section class="wrap page-head"><div class="sec-head"><p class="label">{{' + eyebrow + '}}</p>'
    + '<h1 class="page-title">' + title + '</h1>'
    + (intro ? '<p class="sub2">{{' + intro + '}}</p>' : '') + '</div></section>';
}

/** The final CTA band, the same markup as the home page's #estimate section. */
export function ctaBand() {
  return '<section class="cta-sec" id="estimate" aria-label="{{ariaCta}}"><div class="wrap cta-in">'
    + '<div class="cta-body"><h2>{{ctaTitle}}</h2><p class="cta-sub">{{ctaSub}}</p>'
    + '<div class="cta-actions"><a class="btn" href="#estimate-form" data-open-estimate data-icon-slot="estimate"><span class="bl">{{btnEstimate}}</span><i><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8h10M9 4l4 4-4 4"/></svg></i></a>'
    + '<a class="btn phone" data-icon-slot="call" href="tel:{{tel}}" aria-label="{{btnCallPrefix}}{{phone}}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-phone"/></svg><span>{{phone}}</span></a></div>'
    + '<p class="micro">{{ctaNote}}</p></div>'
    + '<div class="cta-img"><div class="ph l" data-src="assets/images/cta-roof.avif"><picture><source data-srcset="assets/images/cta-roof.avif" type="image/avif"><source data-srcset="assets/images/cta-roof.webp" type="image/webp"><img data-src="assets/images/cta-roof.webp" alt="{{ctaImageAlt}}" width="940" height="564" loading="lazy" decoding="async"></picture></div></div>'
    + '</div></section>';
}

/** Contact page main content: details from config (hidden when empty), emergency note, optional map image. */
function renderContact(ctx) {
  const { biz, site } = ctx;
  const rows = [
    ['contactPhoneLabel', biz.phone ? '<a href="tel:' + esc(biz.tel) + '">' + esc(biz.phone) + '</a>' : ''],
    ['contactEmailLabel', biz.email ? '<a href="mailto:' + esc(biz.email) + '">' + esc(biz.email) + '</a>' : ''],
    ['contactAddressLabel', biz.address ? esc(biz.address) : ''],
    ['contactAreaLabel', biz.area ? esc(biz.area) : ''],
    ['contactHoursLabel', biz.hours ? esc(biz.hours) : ''],
  ].filter(([, v]) => v);
  const details = rows.length
    ? '<dl class="contact-list">' + rows.map(([k, v]) => '<div><dt>{{' + k + '}}</dt><dd>' + v + '</dd></div>').join('') + '</dl>'
    : '';
  const emergency = site.contact.emergencyNote
    ? '<aside class="contact-note" aria-labelledby="contact-emergency"><h2 id="contact-emergency" class="contact-note-title">{{contactEmergencyTitle}}</h2><p>' + esc(site.contact.emergencyNote) + '</p></aside>'
    : '';
  const map = site.contact.mapImage
    ? '<figure class="photo contact-map"><div class="ph l"><img src="' + esc(site.contact.mapImage) + '" alt="' + esc(site.contact.mapAlt) + '" loading="lazy" decoding="async"></div></figure>'
    : '';
  const body = (details || emergency || map)
    ? '<section class="wrap contact-grid">' + details + emergency + map + '</section>'
    : '';
  return pageHead('contactEyebrow', ['contactTitleA', 'contactTitleB'], 'contactIntro') + body + ctaBand();
}

/** The <main> content of one page, as HTML. Pages that are not implemented throw. */
export function renderPage(page, ctx) {
  if (page.id === 'contact') return renderContact(ctx);
  throw new Error('page not implemented yet: ' + page.id);
}

/** Label of a built page from the content set / client config, never a literal. */
function labelOf(ctx, id) {
  const p = ctx.site.pages[id];
  return p ? p.label : '';
}

/**
 * Replace the navigation placeholders in a page's markup with the pages that are built and on
 * the menu. `current` is the page being built; its link gets aria-current="page".
 * An empty list removes its container, so an empty nav never ships.
 */
export function applyChrome(source, ctx, current) {
  const nav = navPages(ctx.plan).filter(p => p.id !== 'home' && p.id !== 'service' && p.id !== 'notFound');
  const isCur = (p) => (current && p.path === current.path) ? ' aria-current="page"' : '';
  const label = (p) => (p.id === 'service' ? ctx.site.services.find(s => s.slug === p.slug).title : labelOf(ctx, p.id));

  const mainRows = nav.map(p => '<a href="' + esc(p.path) + '"' + isCur(p) + '>' + esc(label(p)) + '</a>').join('');
  const mobileRows = nav.map((p, i) => '<a href="' + esc(p.path) + '"' + isCur(p) + '><span class="mk" style="--i:' + i
    + '"><span class="mi">' + esc(label(p)) + '</span></span></a>').join('');
  const aboutRows = nav.map(p => '<li><a href="' + esc(p.path) + '"' + isCur(p) + '>' + esc(label(p)) + '</a></li>').join('');
  const svcPlan = ctx.plan.filter(p => p.id === 'service');
  const svcRows = svcPlan.map(p => '<li><a href="' + esc(p.path) + '"' + isCur(p) + '>' + esc(label(p)) + '</a></li>').join('');

  let out = source;
  const rep = (marker, rows) => { out = out.replace(marker, () => rows); };
  rep('<!--NAV_LINKS-->', mainRows);
  rep('<!--NAV_MOBILE-->', mobileRows);
  rep('<!--LIST_footerAbout-->', aboutRows);
  rep('<!--LIST_footerServices-->', svcRows);
  if (!nav.length) out = out.replace(/<nav class="links"[^>]*>\s*<\/nav>/, '');
  if (!nav.length) out = out.replace(/<nav aria-label="\{\{ariaMobileNav\}\}"[^>]*>\s*<\/nav>/, '');
  if (!nav.length) out = dropFooterColumn(out, 'footerAbout');
  if (!svcPlan.length) out = dropFooterColumn(out, 'footerServices');
  return out;
}

/** Remove the whole footer column whose list is named `name` (the column holds the title and list). */
function dropFooterColumn(html, name) {
  const at = html.indexOf('data-list="' + name + '"');
  if (at < 0) return html;
  const start = html.lastIndexOf('<div class="ft-col"', at);
  const end = html.indexOf('</ul>', at);
  const close = html.indexOf('</div>', end);
  if (start < 0 || end < 0 || close < 0) return html;
  return html.slice(0, start) + html.slice(close + '</div>'.length);
}
