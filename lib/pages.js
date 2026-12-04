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
export const IMPLEMENTED = new Set(['home']);

/** Title, description and extra structured data for one page. */
export function pageMeta(page, ctx) {
  if (page.id === 'home') return { title: ctx.biz.seoTitle, desc: ctx.biz.desc, ld: [] };
  throw new Error('page not implemented yet: ' + page.id);
}

/** The <main> content of one page, as HTML (filled in by later steps). */
export function renderPage(page) {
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
