// lib/pages.js — renders the main content of each page that is not the home page.
// Every visible string comes from the client's copy (merged with its content set)
// or from a structured list in the client file. No literal sentence lives here.
// The home page is the template itself (index.html) and is not rendered here.

/** Pages this build can render. A page id missing here is never emitted. */
export const IMPLEMENTED = new Set(['home']);

/** Title, description and extra structured data for one page. */
export function pageMeta(page, ctx) {
  if (page.id === 'home') return { title: ctx.biz.seoTitle, desc: ctx.biz.desc, ld: [] };
  throw new Error('page not implemented yet: ' + page.id);
}

/** The <main> content of one page, as HTML. */
export function renderPage(page) {
  throw new Error('page not implemented yet: ' + page.id);
}
