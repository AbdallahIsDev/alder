// lib/pages.js — renders the pages that are not the home template, and the parts of every page that
// the build generates from configuration (header nav, mobile menu, footer link lists).
//
// Rules:
//   - every visible string is a copy key ({{key}}, filled by build-static.js from the client file merged
//     over its content set) or a value from the client's structured config (escaped here);
//   - structural markup (classes, ids, aria wiring, the roof geometry) lives here and nowhere else;
//   - a section with no data is not rendered at all.

import { navPages } from './site.js';

/** The one shared roof pitch: 6:12. Rise per run is the only geometry constant the motif uses. */
export const ROOF_PITCH = { rise: 6, run: 12 };
const ROOF_RISE_PER_RUN = ROOF_PITCH.rise / ROOF_PITCH.run;
const ROOF_W = 1000;                       /* the viewBox width; the run is half of it */
const ROOF_H = (ROOF_W / 2) * ROOF_RISE_PER_RUN;

/** Escape text for HTML. Config values are never trusted as markup. */
export const esc = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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

/** Section head for the pages that keep the ink band: the page's one h1, optional intro.
    No eyebrow label: it repeated the title on page after page. Arguments are HTML
    (keys as {{}} or escaped text). */
function pageHead({ title, intro, actions = '' }) {
  return '<section class="wrap page-head"><div class="sec-head">'
    + '<h1 class="page-title">' + title + '</h1>'
    + (intro ? '<p class="sub2">' + intro + '</p>' : '')
    + actions + '</div></section>';
}

/** Estimate button, the same markup as the home hero and CTA (the modal opens from data-open-estimate). */
const estimateButton = (cls = '') => '<a class="btn' + (cls ? ' ' + cls : '') + '" href="#estimate-form" data-open-estimate data-icon-slot="sub"><span class="bl">{{btnSub}}</span>'
  + '<i><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8h10M9 4l4 4-4 4"/></svg></i></a>';

/** The final CTA band, the same markup as the home page's #estimate section. */
export function ctaBand() {
  return '<section class="cta-sec" id="estimate" aria-label="{{ariaCta}}"><div class="wrap cta-in">'
    + '<div class="cta-body"><h2>{{ctaTitle}}</h2><p class="cta-sub">{{ctaSub}}</p>'
    + '<div class="cta-actions">' + estimateButton()
    + '<a class="btn phone" data-icon-slot="call" href="tel:{{tel}}" aria-label="{{btnCallPrefix}}{{phone}}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-phone"/></svg><span>{{phone}}</span></a></div>'
    + '<p class="micro">{{ctaNote}}</p></div>'
    + '<div class="cta-img"><div class="ph l"><picture><source srcset="assets/images/cta-roof.avif" type="image/avif"><source srcset="assets/images/cta-roof.webp" type="image/webp"><img src="assets/images/cta-roof.webp" alt="{{ctaImageAlt}}" width="940" height="564" loading="lazy" decoding="async"></picture></div></div>'
    + '</div></section>';
}

/** A card: image (or the solid cream block when there is none), heading, text, optional link. */
function card({ level, title, text, image, alt, meta, link }) {
  const h = 'h' + level;
  const photo = '<figure class="photo"><div class="ph l">' + (image ? '<img src="' + esc(image) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">' : '') + '</div></figure>';
  return '<article class="card">' + photo + '<div class="card-text"><' + h + '>' + esc(title) + '</' + h + '>'
    + (meta ? '<p class="card-meta">' + esc(meta) + '</p>' : '')
    + (text ? '<p>' + esc(text) + '</p>' : '')
    + (link ? '<p><a class="btn ghost" href="' + esc(link.href) + '">' + link.label + '</a></p>' : '')
    + '</div></article>';
}

/** Accordion items, the same markup as the home FAQ (.faq .fi). */
const faqItems = (items) => '<div class="faq-list">' + items.map((q) => '<div class="fi"><button class="q" type="button" aria-expanded="false">'
  + esc(q.question) + '</button><div class="a"><div><p>' + esc(q.answer) + '</p></div></div></div>').join('') + '</div>';

/**
 * The roof line: one diagonal gable at the shared 6:12 pitch, numbered circles on the line, the steps
 * as a list. Desktop draws the line and circles; mobile hides the line and shows square badges on a
 * vertical rule. The line draws and the circles light up on scroll (see the script), and the final
 * state is shown without JavaScript and under reduced motion.
 */
export function roofMotif(steps, headingId, headingHtml) {
  const n = steps.length;
  const dots = steps.map((s, i) => {
    const f = (i + 0.5) / n;                         /* centre of the i-th column, 0..1 along the run */
    const top = Math.abs(2 * f - 1) * 100;           /* height on the gable: apex at the middle, eaves at the ends */
    return '<span class="roof-dot" style="left:' + (f * 100).toFixed(2) + '%;top:' + top.toFixed(2) + '%">' + (i + 1) + '</span>';
  }).join('');
  const list = steps.map((s, i) => '<li class="roof-step"><span class="roof-badge" aria-hidden="true">' + (i + 1) + '</span>'
    + '<h3>' + esc(s.title) + '</h3>' + (s.text ? '<p>' + esc(s.text) + '</p>' : '') + '</li>').join('');
  return '<section class="roof-motif" aria-labelledby="' + headingId + '"><div class="wrap roof-in">'
    + '<div class="sec-head"><h2 id="' + headingId + '">' + headingHtml + '</h2></div>'
    + '<div class="roof-track" aria-hidden="true"><svg viewBox="0 0 ' + ROOF_W + ' ' + ROOF_H + '" preserveAspectRatio="none" focusable="false">'
    + '<path class="roof-line" pathLength="1" d="M0 ' + ROOF_H + ' L' + (ROOF_W / 2) + ' 0 L' + ROOF_W + ' ' + ROOF_H + '"/></svg>' + dots + '</div>'
    + '<ol class="roof-steps" style="--n:' + n + '">' + list + '</ol></div>'
    + '<script>(function(){var m=document.querySelector(".roof-motif");if(!m)return;'
    + 'var still=matchMedia("(prefers-reduced-motion: reduce)").matches||!("IntersectionObserver" in window);'
    + 'if(still){m.classList.add("is-drawn");m.querySelectorAll(".roof-dot").forEach(function(d){d.classList.add("is-lit")});return;}'
    + 'm.classList.add("roof-js");var io=new IntersectionObserver(function(es){es.forEach(function(e){'
    + 'if(!e.isIntersecting)return;e.target.classList.add(e.target===m?"is-drawn":"is-lit");io.unobserve(e.target);});},{threshold:0.5});'
    + 'io.observe(m);m.querySelectorAll(".roof-dot").forEach(function(d){io.observe(d)});})();</script>'
    + '</section>';
}

/** The home's own "How we work" section (`.hws`), built from the same copy keys the home
    template uses. About carries this section itself, not the simplified roof-line motif. */
function howWorkSection() {
  const steps = [
    { x: '0.18', pos: '18%', y: '70.7%', t: '{{step1Title}}', d: '{{step1Desc}}', f: '{{step1Fact}}' },
    { x: '0.48', pos: '48%', y: '51.9%', t: '{{step2Title}}', d: '{{step2Desc}}', f: '{{step2Fact}}' },
    { x: '0.78', pos: '78%', y: '33.0%', t: '{{step3Title}}', d: '{{step3Desc}}', f: '{{step3Fact}}' },
  ];
  return '<section class="hws" id="how-we-work" aria-label="{{ariaHowWeWork}}">'
    + '<svg class="roof-slope" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1000 760" data-roof-slope><defs><clipPath class="roof-clip" clipPathUnits="userSpaceOnUse"><rect class="roof-clip-rect" x="0" y="0" width="1000" height="760"/></clipPath></defs><polygon class="roof-fill" points="0,623.2 860,212.8 1000,288.8 1000,760 0,760"></polygon><polyline class="roof-line" points="0,623.2 860,212.8 1000,288.8"></polyline></svg>'
    + '<div class="hws-in"><div class="hws-head"><p class="label">{{howEyebrow}}</p><h2>{{howTitleA}}<span class="hl">{{howTitleB}}</span></h2><p class="hws-sub">{{howSub}}</p></div>'
    + '<ol class="steps">' + steps.map((s, i) => '<li class="step" data-x="' + s.x + '" style="--x:' + s.pos + ';--y:' + s.y + '"><span class="n">' + (i + 1) + '</span><div><h3>' + s.t + '</h3><p>' + s.d + '</p><span class="step-fact">' + s.f + '</span></div></li>').join('') + '</ol>'
    + '<div class="hws-close"><p>{{howClosing}}</p><a class="btn" href="#estimate-form" data-open-estimate data-icon-slot="how"><span class="bl">{{howCtaLabel}}</span></a></div>'
    + '</div></section>';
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
      + '<p class="page-actions"><a class="btn ghost" href="/faq/">{{faqExcerptLinkLabel}}</a></p></div></section>'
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
  /* The contact form posts to the same lead endpoint as the modal, with the same field
     names and values as the no-JS form (lib/pages.js cannot reuse the modal's wizard, so
     these are plain fields). With JavaScript it goes through window.estimateDeliver. */
  const field = (name, label, inner) => '<div class="f"><label for="cf-' + name + '">{{' + label + '}}</label>' + inner + '<p class="err" data-err="' + name + '"></p></div>';
  const select = (name, options) => field(name, 'form' + name[0].toUpperCase() + name.slice(1) + 'Label',
    '<select id="cf-' + name + '" name="' + name + '" required><option value="">{{formChooseOne}}</option>'
    + options.map((o) => '<option value="' + o[0] + '">' + o[1] + '</option>').join('') + '</select>');
  const form = '<form class="contact-form" data-contact-form method="post" action="/api/lead" novalidate>'
    + '<input type="hidden" name="slug" value="{{slug}}">'
    + '<div class="hp" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"></div>'
    + '<div class="contact-alert" role="alert" tabindex="-1" hidden><b>{{formErrorTitle}}</b><span>{{formErrorBefore}} <a href="tel:{{tel}}">{{phone}}</a>{{formErrorAfter}}</span></div>'
    + '<div class="cf-grid">'
    + field('name', 'formNameLabel', '<input id="cf-name" name="name" type="text" autocomplete="name" maxlength="80" required>')
    + field('phone', 'formPhoneLabel', '<input id="cf-phone" name="phone" type="tel" autocomplete="tel" maxlength="32" required>')
    + field('zip', 'formZipLabel', '<input id="cf-zip" name="zip" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="5" placeholder="{{formZipPlaceholder}}" required>')
    + select('service', [['replacement', '{{service1Title}}'], ['storm', '{{service2Title}}'], ['repair', '{{service3Title}}'], ['unsure', '{{service4Title}}']])
    + select('home', [['house', '{{formHome1}}'], ['multi', '{{formHome2}}'], ['commercial', '{{formHome3}}'], ['other', '{{formHome4}}']])
    + select('timing', [['asap', '{{formTiming1}}'], ['month', '{{formTiming2}}'], ['quarter', '{{formTiming3}}'], ['planning', '{{formTiming4}}']])
    + select('age', [['Under 10 years', '{{formAge1}}'], ['10 to 20 years', '{{formAge2}}'], ['Over 20 years', '{{formAge3}}'], ['Not sure', '{{formAge4}}']])
    + field('email', 'formEmailLabel', '<input id="cf-email" name="email" type="email" autocomplete="email" maxlength="254">')
    + '<div class="f cf-full"><label for="cf-notes">{{formNotesLabel}}</label><textarea id="cf-notes" name="notes" maxlength="2000" rows="4"></textarea><p class="err" data-err="notes"></p></div>'
    + '</div>'
    + '<label class="chk"><input type="checkbox" name="claim"><span>{{formClaimLabel}}</span></label>'
    + '<p class="fine">{{formConsentLine}}</p>'
    + '<button class="btn dark" type="submit" data-contact-submit data-sending="{{formSendingLabel}}"><span class="bl">{{btnSend}}</span></button>'
    + '<ul class="cf-msgs" hidden>'
    + [['name', '{{formErrName}}'], ['phone', '{{formErrPhone}}'], ['zip', '{{formErrZip}}'], ['service', '{{formErrService}}'], ['home', '{{formErrHome}}'], ['age', '{{formErrAge}}'], ['timing', '{{formErrTiming}}'], ['email', '{{formErrEmail}}'], ['notes', '{{formErrNotes}}']]
      .map((m) => '<li data-msg="' + m[0] + '">' + m[1] + '</li>').join('')
    + '</ul>'
    + '</form>'
    + '<div class="contact-sent" data-contact-sent hidden><h2 tabindex="-1">{{formThanksTitle}}</h2><p>{{formThanksLead}}</p></div>'
    + '<div class="contact-sent contact-held" data-contact-held hidden><h2 tabindex="-1">{{formHeldTitle}}</h2><p>{{formHeldLead}}</p><p>{{formHeldText}}</p></div>'
    + '<div class="contact-sent contact-unavail" data-contact-unavail hidden><h2 tabindex="-1">{{formUnavailableTitle}}</h2><p>{{formUnavailableLead}}</p><p>{{formUnavailableText2}}</p></div>';
  const script = `<script>(function(){var f=document.querySelector('[data-contact-form]');if(!f)return;`
    + `var box=f.querySelector('.contact-alert'),btn=f.querySelector('[data-contact-submit]'),bt=btn.querySelector('.bl'),old=bt.textContent;`
    + `function err(n,m){var e=f.querySelector('[data-err="'+n+'"]');if(e)e.textContent=m||'';}`
    + `function finish(sel){f.hidden=true;var el=document.querySelector(sel);el.hidden=false;var h=el.querySelector('[tabindex]');if(h)h.focus();el.scrollIntoView({block:'start'});}`
    + `f.addEventListener('submit',function(ev){ev.preventDefault();if(btn.disabled)return;`
    + `['service','zip','home','age','timing','name','phone','email','notes'].forEach(function(n){err(n,'');});box.hidden=true;`
    + `var d={};new FormData(f).forEach(function(v,k){d[k]=typeof v==='string'?v.trim():v;});d.claim=!!f.querySelector('[name="claim"]').checked;`
    + `var msgs={};f.querySelectorAll('[data-msg]').forEach(function(li){msgs[li.getAttribute('data-msg')]=li.textContent;});`
    + `var bad=null;function need(n,ok){if(!ok&&!bad)bad=n;}`
    + `need('name',(d.name||'').length>=2);need('phone',(d.phone||'').replace(/\\D/g,'').length>=10);need('zip',/^\\d{5}$/.test(d.zip||''));`
    + `need('service',!!d.service);need('home',!!d.home);need('age',!!d.age);need('timing',!!d.timing);`
    + `need('email',!d.email||/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(d.email));need('notes',(d.notes||'').length<=2000);`
    + `if(bad){err(bad,msgs[bad]);var t=f.querySelector('[name="'+bad+'"]');if(t)t.focus();return;}`
    + `if(d.website){finish('[data-contact-sent]');return;}`
    + `if(typeof window.estimateDeliver!=='function'){box.hidden=false;box.focus();return;}`
    + `btn.disabled=true;bt.textContent=btn.getAttribute('data-sending')||old;`
    + `window.estimateDeliver(d).then(function(out){finish(out&&out.held===true?'[data-contact-held]':'[data-contact-sent]');},`
    + `function(e2){btn.disabled=false;bt.textContent=old;`
    + `if(e2&&e2.body&&e2.body.unavailable===true){finish('[data-contact-unavail]');return;}`
    + `var fe=e2&&e2.body&&e2.body.errors,first=null;`
    + `if(fe){for(var k in fe){if(Object.prototype.hasOwnProperty.call(fe,k)){err(k,fe[k]);if(!first)first=k;}}if(first){var t2=f.querySelector('[name="'+first+'"]');if(t2)t2.focus();return;}}`
    + `box.hidden=false;box.focus();});});})();</script>`;
  const side = (details || emergency) ? '<div class="contact-side">' + details + emergency + '</div>' : '';
  const body = '<section class="wrap contact-grid contact-main"><div class="contact-form-col"><h2 class="contact-form-title">{{contactFormTitle}}</h2>' + form + '</div>' + side + '</section>';
  const mapSection = map ? '<section class="wrap">' + map + '</section>' : '';
  return '<section class="contact-open"><div class="wrap"><h1 class="page-title">{{contactTitleA}}<span class="hl">{{contactTitleB}}</span></h1>'
    + '<p class="sub2">{{contactIntro}}</p>' + phone + mail + '</div></section>' + body + script + mapSection + ctaBand();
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
