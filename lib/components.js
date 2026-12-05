// lib/components.js — reusable components for the generated pages: the shared building
// blocks (buttons, section heads, cards, FAQ, CTA band, roof motif, home How-we-work,
// contact form) as named functions returning markup. lib/pages.js composes pages from
// these; the home template (index.html) is the one page not built from components.
// Every visible string stays a {{copy key}} or an escaped config value, as in pages.js.

/** The one shared roof pitch: 6:12. Rise per run is the only geometry constant the motif uses. */
export const ROOF_PITCH = { rise: 6, run: 12 };
const ROOF_RISE_PER_RUN = ROOF_PITCH.rise / ROOF_PITCH.run;
const ROOF_W = 1000;                       /* the viewBox width; the run is half of it */
const ROOF_H = (ROOF_W / 2) * ROOF_RISE_PER_RUN;

/** Escape text for HTML. Config values are never trusted as markup. */
export const esc = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Section head for the pages that keep the ink band: the page's one h1, optional intro.
    No eyebrow label: it repeated the title on page after page. Arguments are HTML
    (keys as {{}} or escaped text). */
export function pageHead({ title, intro, actions = '' }) {
  return '<section class="wrap page-head"><div class="sec-head">'
    + '<h1 class="page-title">' + title + '</h1>'
    + (intro ? '<p class="sub2">' + intro + '</p>' : '')
    + actions + '</div></section>';
}

/** Estimate button, the same markup as the home hero and CTA (the modal opens from data-open-estimate). */
export const estimateButton = (cls = '') => '<a class="btn' + (cls ? ' ' + cls : '') + '" href="#estimate-form" data-open-estimate data-icon-slot="sub"><span class="bl">{{btnSub}}</span>'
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
export function card({ level, title, text, image, alt, meta, link }) {
  const h = 'h' + level;
  const photo = '<figure class="photo"><div class="ph l">' + (image ? '<img src="' + esc(image) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">' : '') + '</div></figure>';
  return '<article class="card">' + photo + '<div class="card-text"><' + h + '>' + esc(title) + '</' + h + '>'
    + (meta ? '<p class="card-meta">' + esc(meta) + '</p>' : '')
    + (text ? '<p>' + esc(text) + '</p>' : '')
    + (link ? '<p><a class="btn ghost" href="' + esc(link.href) + '">' + link.label + '</a></p>' : '')
    + '</div></article>';
}

/** Accordion items, the same markup as the home FAQ (.faq .fi). */
export const faqItems = (items) => '<div class="faq-list">' + items.map((q) => '<div class="fi"><button class="q" type="button" aria-expanded="false">'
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
export function howWorkSection() {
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
export function contactForm() {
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
  return form;
}

export function contactFormScript() {
  return `<script>(function(){var f=document.querySelector('[data-contact-form]');if(!f)return;`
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

}
