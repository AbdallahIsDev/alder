// lib/pages.js — renders the pages that are not the home template, and the parts of every page that
// the build generates from configuration (header nav, mobile menu, footer link lists).
//
// Rules:
//   - every visible string is a copy key ({{key}}, filled by build-static.js from the client file merged
//     over its content set) or a value from the client's structured config (escaped here);
//   - reusable components live in lib/components.js; structural markup lives there and in the
//     page renderers here, nowhere else;
//   - a section with no data is not rendered at all.

import { navPages } from './site.js';
import { esc, ROOF_PITCH, pageHead, estimateButton, ctaBand, card, faqItems, roofMotif, howWorkSection, contactForm, contactFormScript } from './components.js';

export { esc, ROOF_PITCH, ctaBand, roofMotif };

/** Every page id this build can render. A page id missing here is never emitted. */
export const IMPLEMENTED = new Set(['home', 'about', 'services', 'service', 'projects', 'reviews', 'faq', 'areas',
  'contact', 'privacy', 'terms', 'notFound']);

const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'type';
const fillBiz = (biz, text) => String(text || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in biz ? String(biz[k]) : m));

/** Title, description and extra structured data for one page. */
export function pageMeta(page, ctx) {
  const { biz, site, copy } = ctx;
  if (page.id === 'home') return { title: biz.seoTitle, desc: biz.desc, ld: [] };
  if (page.id === 'notFound') return { title: copy.notFoundTitle + ' | ' + biz.name, desc: copy.notFoundText, ld: [] };
  if (page.id === 'service') {
    const s = site.services.find((x) => x.slug === page.slug);
    return {
      title: s.title + ' | ' + biz.name, desc: s.summary,
      ld: [{ '@context': 'https://schema.org', '@type': 'Service', name: s.title, description: s.summary,
        provider: { '@type': 'Organization', name: biz.name, url: biz.url } }],
    };
  }
  if (page.id === 'faq') {
    const items = site.faqGroups.flatMap((g) => g.items);
    return {
      title: fillBiz(biz, site.pages.faq.title) || (site.pages.faq.label + ' | ' + biz.name), desc: fillBiz(biz, site.pages.faq.description),
      ld: items.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((q) => ({
        '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }] : [],
    };
  }
  const pg = site.pages[page.id];
  return { title: fillBiz(biz, pg.title) || (pg.label + ' | ' + biz.name), desc: fillBiz(biz, pg.description), ld: [] };
}

/* The estimate steps for the Services overview: neutral defaults in the content set. */
const ESTIMATE_STEPS = [
  { title: '{{estimateStep1Title}}', text: '{{estimateStep1Desc}}' },
  { title: '{{estimateStep2Title}}', text: '{{estimateStep2Desc}}' },
  { title: '{{estimateStep3Title}}', text: '{{estimateStep3Desc}}' },
];

function renderAbout(ctx) {
  const { site } = ctx;
  const img = site.about.image;
  const photo = '<figure class="photo"><div class="ph l">' + (img ? '<img src="' + esc(img) + '" alt="{{aboutPhotoAlt}}" loading="lazy" decoding="async">' : '') + '</div></figure>';
  /* About opens with the story, not a title band: statement heading, the crew photo
     beside it, signature and the estimate action under the text. */
  const parts = ['<section class="wrap about-open"><div class="about-open-grid"><div class="about-text">'
    + '<div><h1 class="page-title">{{aboutHeading}}</h1><p class="reveal">{{aboutP1}}</p><p class="about-sub">{{aboutP2}}</p></div>'
    + '<div class="sign"><div><p>{{aboutSignature}}</p><p class="role">{{aboutRole}}</p></div>'
    + estimateButton('dark') + '</div>'
    + '</div>' + photo + '</div></section>'];
  const values = (site.about && site.about.values) || [];
  if (values.length) {
    parts.push('<section class="wrap svc-part about-values"><h2>{{aboutValuesTitle}}</h2><ol class="val-rows">'
      + values.map((v, i) => '<li class="val-row"><span class="val-no" aria-hidden="true">' + String(i + 1).padStart(2, '0') + '</span><div><h3>' + esc(v.title) + '</h3>'
        + (v.text ? '<p>' + esc(v.text) + '</p>' : '') + '</div></li>').join('') + '</ol></section>');
  }
  parts.push(howWorkSection());
  if (site.credentials && site.credentials.length) {
    parts.push('<section class="wrap svc-part"><h2>{{aboutCredentialsTitle}}</h2><ul class="check-list">'
      + site.credentials.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul></section>');
  }
  parts.push(ctaBand());
  return parts.join('');
}

/** Services overview: the home services heading as the page title, then one numbered
    row per configured service. A row shows a thumbnail only when the service has an
    image in config — never an empty photo block. */
function renderServices(ctx) {
  const { site } = ctx;
  const arrow = '<span class="svc-arrow" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span>';
  const cards = site.services.map((s, i) => {
    const thumb = s.image
      ? '<figure class="photo svc-thumb"><div class="ph l"><img src="' + esc(s.image) + '" alt="' + esc(s.imageAlt) + '" loading="lazy" decoding="async"></div></figure>'
      : '';
    return '<li><a class="svc-row" data-svc-row href="/services/' + esc(s.slug) + '/">'
      + '<span class="svc-no" aria-hidden="true">' + String(i + 1).padStart(2, '0') + '</span>'
      + '<div class="svc-row-main"><h2>' + esc(s.title) + '</h2><p>' + esc(s.summary) + '</p></div>'
      + thumb + arrow + '</a></li>';
  }).join('');
  /* FAQ excerpt: the first three questions of the client's FAQ, with a link to the full page. Hidden when there are none. */
  const excerpt = site.faqGroups.reduce((all, g) => all.concat(g.items), []).slice(0, 3);
  const faq = excerpt.length
    ? '<section class="faq"><div class="wrap faq-in"><div class="sec-head list"><p class="label">{{faqEyebrow}}</p>'
      + '<h2>{{servicesFaqTitle}}</h2></div>' + faqItems(excerpt)
      + '<p class="page-actions"><a class="btn ghost" href="/#faq">{{faqExcerptLinkLabel}}</a></p></div></section>'
    : '';
  return '<section class="wrap svc-open"><div class="sec-head split"><div class="sh-l">'
    + '<h1 class="page-title">{{servicesTitleA}}<span class="hl">{{servicesTitleB}}</span>{{servicesTitleC}}</h1></div>'
    + '<div class="sh-r"><p class="intro">{{servicesIntro}}</p></div></div></section>'
    + '<section class="wrap"><ol class="svc-index">' + cards + '</ol></section>'
    + roofMotif(ESTIMATE_STEPS, 'svc-estimate', '{{servicesStepsTitle}}')
    + faq + ctaBand();
}

/** One service: hero, what is included, process (roof line), what affects the price, related, FAQ, CTA. */
function renderService(ctx, page) {
  const { site } = ctx;
  const s = site.services.find((x) => x.slug === page.slug);
  const parts = [];
  parts.push(pageHead({ title: esc(s.title), intro: esc(s.summary),
    actions: '<p class="page-actions">' + estimateButton() + '</p>' }));
  if (s.included.length) {
    parts.push('<section class="wrap svc-part"><h2>{{serviceIncludedTitle}}</h2><ul class="check-list">'
      + s.included.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></section>');
  }
  if (s.process.length >= 2) parts.push(roofMotif(s.process, 'svc-process', '{{serviceProcessTitle}}'));
  if (s.priceFactors.length) {
    parts.push('<section class="wrap svc-part"><h2>{{servicePriceTitle}}</h2><ul class="plain-list">'
      + s.priceFactors.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></section>');
  }
  const related = s.related.map((slug) => site.services.find((x) => x.slug === slug)).filter(Boolean);
  if (related.length) {
    parts.push('<section class="wrap svc-part"><h2>{{serviceRelatedTitle}}</h2><div class="grid">'
      + related.map((r) => card({ level: 3, title: r.title, text: r.summary, image: r.image, alt: r.imageAlt,
        link: { href: '/services/' + r.slug + '/', label: '{{serviceViewLabel}}' } })).join('') + '</div></section>');
  }
  if (s.faq.length) {
    parts.push('<section class="faq"><div class="wrap faq-in"><div class="sec-head list"><p class="label">{{faqEyebrow}}</p>'
      + '<h2>{{serviceFaqTitle}}</h2></div>' + faqItems(s.faq) + '</div></section>');
  }
  parts.push(ctaBand());
  return parts.join('');
}

/** Projects: a gallery with a type filter. Filtering only hides cards (a small script); no project means no page. */
function renderProjects(ctx) {
  const { site } = ctx;
  const types = [...new Map(site.projects.map((p) => [slugify(p.type), p.type])).entries()];
  const filter = '<div class="filter" role="group" aria-label="{{projectsFilterLabel}}" data-project-filter>'
    + '<button class="btn ghost" type="button" aria-pressed="true" data-filter="all">{{projectsAllLabel}}</button>'
    + types.map(([slug, label]) => '<button class="btn ghost" type="button" aria-pressed="false" data-filter="' + slug + '">' + esc(label) + '</button>').join('')
    + '</div>';
  const cards = site.projects.map((p) => '<div class="project" data-project-type="' + slugify(p.type) + '">'
    + card({ level: 2, title: p.title, text: p.summary, image: p.image, alt: p.imageAlt, meta: [p.type, p.location].filter(Boolean).join(' · ') }) + '</div>').join('');
  const script = '<script>(function(){var f=document.querySelector("[data-project-filter]");if(!f)return;'
    + 'var btns=f.querySelectorAll("button[data-filter]");var items=document.querySelectorAll("[data-project-type]");'
    + 'btns.forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-filter");'
    + 'btns.forEach(function(x){x.setAttribute("aria-pressed",x===b?"true":"false")});'
    + 'items.forEach(function(it){it.hidden=!(k==="all"||it.getAttribute("data-project-type")===k)});});});})();</script>';
  return pageHead({ title: '{{projectsTitle}}', intro: '{{projectsIntro}}' })
    + '<section class="wrap"><div class="filter-wrap">' + filter + '</div><div class="grid projects-grid">' + cards + '</div>' + script + '</section>' + ctaBand();
}

/** Reviews: config only. The source is labelled; a review link appears only when one is configured. */
function renderReviews(ctx) {
  const { site } = ctx;
  const items = site.reviews.map((r) => '<li class="card review"><blockquote><p>' + esc(r.quote) + '</p></blockquote>'
    + '<p class="card-meta">' + esc(r.name) + (r.meta ? ' · ' + esc(r.meta) : '') + '</p>'
    + '<p class="card-meta">' + esc(r.source) + '</p></li>').join('');
  const link = site.reviewRequestUrl ? '<p><a class="btn ghost" href="' + esc(site.reviewRequestUrl) + '">{{reviewsLinkLabel}}</a></p>' : '';
  return pageHead({ title: '{{reviewsPageTitle}}' })
    + '<section class="wrap"><ul class="review-list">' + items + '</ul>' + link + '</section>' + ctaBand();
}

/** FAQ: grouped by category, the same accordion as the home; FAQPage data is in the head. */
function renderFaq(ctx) {
  const { site } = ctx;
  const groups = site.faqGroups.filter((g) => g.items.length).map((g) => '<section class="faq"><div class="wrap faq-in">'
    + '<div class="sec-head list"><h2>' + esc(g.title) + '</h2></div>' + faqItems(g.items) + '</div></section>').join('');
  return pageHead({ title: '{{faqPageTitle}}', intro: '{{faqPageIntro}}' }) + groups + ctaBand();
}

/** Service areas: plain text, no map. */
function renderAreas(ctx) {
  const { site } = ctx;
  const items = site.serviceAreas.map((a) => '<li><strong>' + esc(a.name) + '</strong>' + (a.text ? ' ' + esc(a.text) : '') + '</li>').join('');
  return pageHead({ title: '{{areasTitle}}', intro: '{{areasIntro}}' })
    + '<section class="wrap"><ul class="plain-list area-list">' + items + '</ul></section>' + ctaBand();
}

/** Contact: details from config (each row hidden when empty), emergency note, optional map image. */
function renderContact(ctx) {
  const { biz, site } = ctx;
  const hours = site.openingHours.length
    ? site.openingHours.map((h) => esc(h.days) + ' ' + esc(h.time)).join('<br>')
    : (biz.hours ? esc(biz.hours) : '');
  /* Phone and email are the actions, so they open the page; the quiet facts
     (address, area, hours) stay in the details list below. Each action is
     rendered only when its value is configured. */
  const arrow = '<span class="svc-arrow" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span>';
  const phone = biz.phone
    ? '<p class="contact-action"><span class="contact-k">{{contactPhoneLabel}}</span><a class="contact-phone-link" href="tel:' + esc(biz.tel) + '">' + esc(biz.phone) + arrow + '</a></p>'
    : '';
  const mail = biz.email
    ? '<p class="contact-action"><span class="contact-k">{{contactEmailLabel}}</span><a class="contact-mail-link" href="mailto:' + esc(biz.email) + '">' + esc(biz.email) + '</a></p>'
    : '';
  const rows = [
    ['contactAddressLabel', biz.address ? esc(biz.address) : ''],
    ['contactAreaLabel', biz.area ? esc(biz.area) : ''],
    ['contactHoursLabel', hours],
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
  const side = (details || emergency) ? '<div class="contact-side">' + details + emergency + '</div>' : '';
  const body = '<section class="wrap contact-grid contact-main"><div class="contact-form-col"><h2 class="contact-form-title">{{contactFormTitle}}</h2>' + contactForm() + '</div>' + side + '</section>';
  const mapSection = map ? '<section class="wrap">' + map + '</section>' : '';
  return '<section class="contact-open"><div class="wrap"><h1 class="page-title">{{contactTitleA}}<span class="hl">{{contactTitleB}}</span></h1>'
    + '<p class="sub2">{{contactIntro}}</p>' + phone + mail + '</div></section>' + body + contactFormScript() + mapSection + ctaBand();
}

/** Privacy and terms: the sections come from the content set; {{legal*}} tokens are filled from legal.* at build time. */
function legalBody(sections) {
  return sections.map((sec) => '<section class="legal-sec"><h2>' + esc(sec.heading) + '</h2>'
    + (sec.paragraphs || []).map((p) => '<p>' + esc(p) + '</p>').join('')
    + (sec.items && sec.items.length ? '<ul class="plain-list">' + sec.items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul>' : '')
    + (sec.after ? '<p>' + esc(sec.after) + '</p>' : '') + '</section>').join('');
}
function renderPrivacy(ctx) {
  return pageHead({ title: '{{privacyTitle}}', intro: '{{legalEffectiveDate}}' })
    + '<section class="wrap legal">' + legalBody(ctx.site.privacySections) + '</section>';
}
function renderTerms(ctx) {
  return pageHead({ title: '{{termsTitle}}', intro: '{{legalEffectiveDate}}' })
    + '<section class="wrap legal">' + legalBody(ctx.site.termsSections) + '</section>';
}

/** 404: same header and footer; links only to pages that are built. */
function renderNotFound(ctx) {
  const { plan, site } = ctx;
  const links = [['/', '{{homeLabel}}']];
  if (plan.some((p) => p.id === 'services')) links.push(['/services/', esc(site.pages.services.label)]);
  if (plan.some((p) => p.id === 'contact')) links.push(['/contact/', esc(site.pages.contact.label)]);
  return pageHead({ title: '{{notFoundTitle}}', intro: '{{notFoundText}}' })
    + '<section class="wrap"><ul class="plain-list not-found-links">' + links.map(([h, l]) => '<li><a class="btn ghost" href="' + h + '">' + l + '</a></li>').join('') + '</ul></section>';
}

/** The <main> content of one page, as HTML. */
export function renderPage(page, ctx) {
  switch (page.id) {
    case 'about': return renderAbout(ctx);
    case 'services': return renderServices(ctx);
    case 'service': return renderService(ctx, page);
    case 'projects': return renderProjects(ctx);
    case 'reviews': return renderReviews(ctx);
    case 'faq': return renderFaq(ctx);
    case 'areas': return renderAreas(ctx);
    case 'contact': return renderContact(ctx);
    case 'privacy': return renderPrivacy(ctx);
    case 'terms': return renderTerms(ctx);
    case 'notFound': return renderNotFound(ctx);
    default: throw new Error('page not implemented: ' + page.id);
  }
}

/** Label of a built page from the content set / client config, never a literal. */
function labelOf(ctx, id) {
  const p = ctx.site.pages[id];
  return p ? p.label : '';
}

/**
 * Replace the navigation placeholders with the built, on-menu pages. The home page also links to its own
 * "How we work" section (a home anchor, not a page). `current` gets aria-current="page".
 * An empty list removes its container, so an empty nav never ships.
 */
export function applyChrome(source, ctx, current) {
  const nav = navPages(ctx.plan).filter((p) => p.id !== 'home' && p.id !== 'service' && p.id !== 'notFound');
  /* FAQ has no page of its own in this build (switched off): its nav item stays and
     points at the FAQ section on the home page, which the template always renders. */
  if (!nav.some((p) => p.id === 'faq')) {
    const at = nav.findIndex((p) => p.id === 'contact');
    const entry = { id: 'faq', path: '/#faq' };
    if (at >= 0) nav.splice(at, 0, entry); else nav.push(entry);
  }
  const isCur = (p) => (current && p.path === current.path) ? ' aria-current="page"' : '';
  const label = (p) => (p.id === 'service' ? ctx.site.services.find((s) => s.slug === p.slug).title : labelOf(ctx, p.id));
  const home = current && current.id === 'home';
  const svcPlan = ctx.plan.filter((p) => p.id === 'service');

  const homeMain = home ? '<a href="#how-we-work">{{navHowWeWork}}</a>' : '';
  const homeMobile = home ? '<a href="#how-we-work"><span class="mk" style="--i:0"><span class="mi">{{navHowWeWork}}</span></span></a>' : '';
  const mainRows = homeMain + nav.map((p) => '<a href="' + esc(p.path) + '"' + isCur(p) + '>' + esc(label(p)) + '</a>').join('');
  const mobileRows = homeMobile + nav.map((p, i) => '<a href="' + esc(p.path) + '"' + isCur(p) + '><span class="mk" style="--i:' + (i + (home ? 1 : 0))
    + '"><span class="mi">' + esc(label(p)) + '</span></span></a>').join('');
  const aboutRows = nav.map((p) => '<li><a href="' + esc(p.path) + '"' + isCur(p) + '>' + esc(label(p)) + '</a></li>').join('');
  const svcRows = svcPlan.map((p) => '<li><a href="' + esc(p.path) + '"' + isCur(p) + '>' + esc(label(p)) + '</a></li>').join('');

  let out = source;
  const rep = (marker, rows) => { out = out.replace(marker, () => rows); };
  rep('<!--NAV_LINKS-->', mainRows);
  rep('<!--NAV_MOBILE-->', mobileRows);
  rep('<!--LIST_footerAbout-->', aboutRows);
  rep('<!--LIST_footerServices-->', svcRows);
  if (!mainRows) out = out.replace(/<nav class="links"[^>]*>\s*<\/nav>/, '');
  if (!mobileRows) out = out.replace(/<nav aria-label="\{\{ariaMobileNav\}\}"[^>]*>\s*<\/nav>/, '');
  if (!aboutRows) out = dropFooterColumn(out, 'footerAbout');
  if (!svcRows) out = dropFooterColumn(out, 'footerServices');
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
