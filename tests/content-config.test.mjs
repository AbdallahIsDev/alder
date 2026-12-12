#!/usr/bin/env node
// tests/content-config.test.mjs — Gate CC (content comes from the client file).
// HARNESS: reads the template and builds both clients with build-static.js.
// No network, no database.
//
// What it proves:
//   CC1 the hero is one clean block (badge, title, subtitle, buttons) with no
//       reply promise; the promise sits under the final CTA button from config
//   CC2 the built page shows that wording in the CTA section only
//
// Mutations:
//   put the promise back under the hero buttons                -> CC1, CC2
//   hardcode the CTA note instead of the token                 -> CC1
//   remove ctaNote from a client file                          -> CC2 (build fails)

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_debug', 'content-build');

let total = 0, failed = 0;
const line = (ok, id, what, d) => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(5)}${String(what).padEnd(58)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 120) : ''}`);
};
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const norm = (v) => String(v).replace(/\s+/g, ' ').trim();
const heroOf = (s) => (/<section class="hero"[\s\S]*?<\/section>/.exec(s) || [''])[0];
const ctaOf = (s) => (/<section class="cta-sec"[\s\S]*?<\/section>/.exec(s) || [''])[0];

try {
  const html = read('index.html');
  for (const slug of ['alder', 'example']) {
    const cfg = JSON.parse(read(`clients/${slug}.json`));
    if (typeof cfg.copy.ctaNote !== 'string' || !cfg.copy.ctaNote.trim()) {
      line(false, 'CC2', `${slug}: ctaNote is a non-empty config key`, `value=${JSON.stringify(cfg.copy.ctaNote)}`);
      continue;
    }
    const out = path.join(OUT, slug, 'index.html');
    const r = spawnSync(process.execPath, ['build-static.js', 'index.html', '--client', slug, '--out', out], {
      cwd: ROOT, encoding: 'utf8', timeout: 120000,
    });
    if (r.status !== 0) { line(false, 'CC2', `${slug}: build succeeds`, String(r.stderr || '').slice(0, 100)); continue; }
    const built = fs.readFileSync(out, 'utf8');
    const inHero = /reply within|no obligation/i.test(heroOf(built));
    const expected = cfg.copy.ctaNote.replace('{{reply}}', cfg.biz.reply);
    const inCta = ctaOf(built).includes(expected);
    const afterButton = /class="cta-actions"[\s\S]{0,1200}<\/div>\s*<p class="micro">\{\{ctaNote\}\}<\/p>/.test(html);
    line(!inHero && inCta && afterButton, 'CC2', `${slug}: promise only in the CTA, from config`,
      `hero=${inHero} cta=${inCta} token=${afterButton}`);
  }
  const sourceHeroClean = !/\{\{ctaNote\}\}/.test(heroOf(html)) && !/micro/.test(heroOf(html));
  const sourceCta = /<div class="cta-actions"[\s\S]*?<\/div>\s*<p class="micro">\{\{ctaNote\}\}<\/p>/.test(ctaOf(html));
  line(sourceHeroClean && sourceCta, 'CC1', 'hero is one clean block; note follows the CTA button',
    `heroClean=${sourceHeroClean} ctaNote=${sourceCta}`);

  /* CC3: every button label and icon position is config-driven. */
  {
    const labels = ['btnEstimate', 'btnHero', 'btnAbout', 'howCtaLabel', 'btnCta', 'btnSub', 'btnInspection', 'btnProjects', 'btnClose', 'btnBack', 'btnStartOver', 'btnContinue', 'btnSend'];
    const missing = labels.filter((k) => !html.includes('{{' + k + '}}'));
    const hard = ['>Get a Free Estimate', '>Get a Free Inspection', '>See Our Recent Roofs', '>Send My Request', '>Back</button>', '>Start over</button>', '>Get a free estimate<']
      .filter((s) => html.includes(s));
    const positions = ['btnEstimateIconPosition', 'btnInspectionIconPosition', 'btnProjectsIconPosition']
      .filter((k) => !JSON.parse(read('clients/alder.json')).copy[k]);
    const arrow = !html.includes('d="{{btnArrowPath}}"');
    const slots = (html.match(/data-icon-slot="/g) || []).length;
    const cfg = JSON.parse(read('clients/alder.json')).copy;
    const defaults = cfg.btnEstimateIcon === 'arrow-right' && cfg.btnInspectionIcon === 'arrow-right'
      && cfg.btnProjectsIcon === 'none' && cfg.btnCallIcon === 'phone' && cfg.btnCallIconPosition === 'left';
    const example = JSON.parse(read('clients/example.json')).copy;
    const variant = example.btnEstimateIcon === 'arrow-up-right' && example.btnEstimateIconPosition === 'left';
    line(missing.length === 0 && hard.length === 0 && positions.length === 0 && arrow && slots >= 17 && defaults && variant, 'CC3',
      'button labels, icon positions and arrow come from config',
      `missing=${missing.join(',') || 'none'} hard=${hard.length} pos=${positions.length} arrow=${arrow} slots=${slots} defaults=${defaults} variant=${variant}`);
  }

  /* CC4: the built page keeps a runtime config for labels written by JS. */
  {
    const built = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const cfg = JSON.parse(read('clients/alder.json')).copy;
    const ok = built.includes('window.BIZ=') && built.includes('BIZ.btnSend')
      && built.includes(cfg.btnEstimate) && built.includes(cfg.btnInspection)
      && built.includes('data-icon-slot="estimate"')
      && built.includes('<path d="M3 8h10M9 4l4 4-4 4"/>');
    line(ok, 'CC4', 'built page keeps BIZ for JS labels and bakes button config',
      `BIZ=${built.includes('window.BIZ=')} js=${built.includes('BIZ.btnSend')} labels=${built.includes(cfg.btnEstimate)} icon=${built.includes('<path d="M3 8h10M9 4l4 4-4 4"/>')}`);
  }

  /* CC5: all four stats (including the 4th) have value/prefix/suffix/label in config. */
  {
    const cfg = JSON.parse(read('clients/alder.json')).copy;
    const fields = ['Value', 'Prefix', 'Suffix', 'Dec', 'Label'];
    const missing = [1, 2, 3, 4].flatMap((n) => fields.filter((f) => !('stat' + n + f in cfg)));
    const hardcoded = ['data-to="100"', '<i>+</i>', '<i>★</i>', '<i>yr</i>', '<i>%</i>']
      .filter((s) => html.includes(s));
    const built = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const statsSection = (/<section class="stats"[\s\S]*?<\/section>/.exec(built) || [''])[0];
    const baked = cfg.stat4Value === '100' && statsSection.includes('>' + cfg.stat4Value + '<') && statsSection.includes(cfg.stat4Suffix);
    /* MEANING CHANGE 2026-11-30: the formatter now coerces a dev placeholder to
       a number first; the decimal digit itself must still reach toLocaleString. */
    const decimals = /data-dec="1"/.test(statsSection) && /minimumFractionDigits: n, maximumFractionDigits: n/.test(html);
    line(missing.length === 0 && hardcoded.length === 0 && baked && decimals, 'CC5',
      'four stats fully configured; decimals and suffixes survive the count-up',
      `missing=${missing.join(',') || 'none'} hard=${hardcoded.length} baked=${baked} decimals=${decimals}`);
  }

  /* CC6: the brand dot is a client value; no hardcoded dot character remains. */
  {
    const hard = (html.match(/<b[^>]*>\.<\/b>/g) || []).length;
    const a = JSON.parse(read('clients/alder.json')).biz.brandAccent;
    const e = JSON.parse(read('clients/example.json')).biz.brandAccent;
    const built = fs.readFileSync(path.join(OUT, 'example', 'index.html'), 'utf8');
    const ok = hard === 0 && a === '.' && e === '!' && html.includes('{{brandAccent}}')
      && built.includes('>!</b>') && !built.includes('>.</b>');
    line(ok, 'CC6', 'brand accent is config; example client renders its own mark',
      `hard=${hard} alder=${JSON.stringify(a)} example=${JSON.stringify(e)} built=${built.includes('>!</b>')}`);
  }

  /* CC7: every section heading, eyebrow, intro and section aria label is config. */
  {
    const a = JSON.parse(read('clients/alder.json')).copy;
    const keys = ['howTitleA', 'howTitleB', 'baTitleA', 'baTitleB', 'baTitleC',
      'reviewsTitleA', 'reviewsTitleB', 'reviewsTitleC', 'faqTitleA', 'faqTitleB', 'faqTitleC',
      'ariaStats', 'ariaAbout', 'ariaServices', 'ariaHowWeWork', 'ariaBeforeAfter',
      'ariaReviews', 'ariaFaq', 'ariaCta', 'ariaFooter', 'ariaMainNav', 'ariaMobileNav', 'ariaBackTop'];
    const missing = keys.filter((k) => typeof a[k] !== 'string' || !html.includes('{{' + k + '}}'));
    const hard = ['From first call to', 'final shingle', 'See the ', 'difference',
      'say about working with us', 'Questions ', 'us regularly', 'aria-label="Services"',
      'aria-label="Back to top"'].filter((s) => html.includes(s));
    const built = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const baked = built.includes(a.howTitleA + '<span class="hl">' + a.howTitleB + '</span>')
      && built.includes(a.baTitleA + '<span class="hl">' + a.baTitleB + '</span>' + a.baTitleC)
      && built.includes('aria-label="' + a.ariaServices + '"');
    line(missing.length === 0 && hard.length === 0 && baked, 'CC7',
      'all section headings and aria labels come from config',
      `missing=${missing.join(',') || 'none'} hard=${hard.length} baked=${baked}`);
  }

  /* CC8: every footer column title, link label and bottom badge is config-driven (links: pages and services). */
  {
    const cfg = JSON.parse(read('clients/alder.json'));
    /* The footer link labels are page labels and service names now (generated from config, not copy). */
    const keys = ['footerAboutTitle', 'footerServicesTitle', 'footerContactTitle', 'footerCopyright', 'footerPrivacyLabel', 'footerTermsLabel'];
    const missing = keys.filter((k) => typeof cfg.copy[k] !== 'string' || !html.includes('{{' + k + '}}'));
    const hard = ['>About</a>', '>How we work</a>', '>Services</h3>', '>Roof replacement</a>',
      '>Storm and hail damage</a>', '>Repairs and leak detection</a>', '>Free roof inspection</a>']
      .filter((s) => html.includes(s));
    const built = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const contact = built.includes(cfg.biz.phone) && built.includes(cfg.biz.email) && built.includes(cfg.biz.address);
    const badges = cfg.biz.trust1 === 'Licensed and insured' && cfg.biz.trust2 === 'Locally owned'
      && built.includes(cfg.biz.trust1) && built.includes(cfg.biz.trust2);
    line(missing.length === 0 && hard.length === 0 && contact && badges, 'CC8',
      'footer columns, links, contact rows and badges come from config',
      `missing=${missing.join(',') || 'none'} hard=${hard.length} contact=${contact} badges=${badges}`);
  }

  /* CC9: an empty image slot is one cream block; no gradient and no path label. */
  {
    const css = read('assets/css/styles.css');
    const phBlock = /\.ph\s*\{([^}]*)\}/.exec(css);
    const cream = !!phBlock && /background:\s*var\(--cream\)/.test(phBlock[1]);
    const noGradient = !!phBlock && !/gradient/i.test(phBlock[1]);
    const noLabel = !/content:\s*attr\(data-src\)/.test(css) && !/\.ph::after\s*\{[^}]*content:/.test(css);
    const allSlots = ['hero-video', 'about-crew', 'service-replacement', 'ba-1-before',
      'cta-roof', 'review-1'].every((s) => html.includes(s));
    const rvCream = /\.rv-media\s*\{[^}]*background:\s*var\(--cream\)/.test(css);
    line(cream && noGradient && noLabel && allSlots && rvCream, 'CC9',
      'missing images show a cream block, never a gradient or a path',
      `cream=${cream} noGradient=${noGradient} noLabel=${noLabel} slots=${allSlots} reviews=${rvCream}`);
  }
  /* CC10: head, structured data, logo and manifest follow the client file. */
  {
    const a = JSON.parse(read('clients/alder.json'));
    const e = JSON.parse(read('clients/example.json'));
    const builtA = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const builtE = fs.readFileSync(path.join(OUT, 'example', 'index.html'), 'utf8');
    const hard = ['"@type": "RoofingContractor"', '"name": "Roofing services"',
      '"name": "Full roof replacement"', 'fill="#D93917"'].filter((s) => html.includes(s));
    const ld = (s) => (/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(s) || [, ''])[1];
    const aOk = ld(builtA).includes('"@type": "' + a.biz.schemaType + '"')
      && ld(builtA).includes('"name": "' + a.copy.service1Title + '"')
      && ld(builtA).includes('"name": "' + a.biz.serviceCatalogName + '"');
    const eOk = ld(builtE).includes('"@type": "' + e.biz.schemaType + '"')
      && ld(builtE).includes('"name": "' + e.copy.service1Title + '"');
    const mf = fs.readFileSync(path.join(OUT, 'alder', 'site.webmanifest'), 'utf8');
    const manifest = JSON.parse(mf);
    const mfOk = manifest.lang === a.biz.manifestLang
      && JSON.stringify(manifest.categories) === JSON.stringify(['business', 'home'])
      && manifest.theme_color === a.biz.themeColor;
    const logo = html.includes('data-logo-mark') && !/d="\{\{logo/.test(html) && JSON.parse(read('clients/alder.json')).logo.svg.includes('<path');
    line(hard.length === 0 && aOk && eOk && mfOk && logo, 'CC10',
      'head, JSON-LD, logo and manifest are client data',
      `hard=${hard.length} alder=${aOk} example=${eOk} manifest=${mfOk} logo=${logo}`);
  }
  /* CC11: every image alternative, review card and before/after label is client copy.
     MEANING CHANGE 2026-12-05 (owner): review stars are the #i-star SVG icon, not the
     rvStars glyph text — that key is gone from schema and both clients; the star rating
     words still come from rvStarsAria. Before: five ★ glyphs from the rvStars copy key. */
  {
    const cfg = JSON.parse(read('clients/alder.json')).copy;
    const keys = ['preloaderLabel', 'preloaderNote', 'heroSlide1Alt', 'heroSlide2Alt', 'heroSlide3Alt',
      'aboutPhotoAlt', 'service1Alt', 'service2Alt', 'service3Alt', 'service4Alt', 'baPrevLabel',
      'baNextLabel', 'baBeforeTag', 'baAfterTag', 'ctaImageAlt', 'rvStarsAria'];
    for (let n = 1; n <= 5; n++) keys.push('rv' + n + 'Quote', 'rv' + n + 'Name', 'rv' + n + 'Meta', 'rv' + n + 'Initial', 'rv' + n + 'Color');
    for (let n = 1; n <= 4; n++) keys.push('baPair' + n + 'BeforeAlt', 'baPair' + n + 'AfterAlt');
    for (const n of [1, 2, 3, 5]) keys.push('rv' + n + 'Alt');
    const missing = keys.filter((k) => !html.includes('{{' + k + '}}'));
    const hard = ['>Initialising<', 'Roof system spec', 'They showed me photos', 'Dana R.',
      'alt="Roof before the work', '>Before</span>', '★★★★★', 'aria-label="5 out of 5 stars"']
      .filter((s) => html.includes(s));
    const built = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const baked = built.includes('alt="' + cfg.rv1Alt + '"') && built.includes(cfg.rv1Quote)
      && built.includes('aria-label="' + cfg.rvStarsAria.replace('{{rating}}', '4.8') + '"')
      && built.includes('id="i-star"') && built.includes('href="#i-star"')
      && built.includes('alt="' + cfg.baPair4AfterAlt + '"');
    line(missing.length === 0 && hard.length === 0 && baked, 'CC11',
      'alts, reviews, stars and slider labels come from config',
      `missing=${missing.join(',') || 'none'} hard=${hard.length} baked=${baked}`);
  }
  /* CC12: no visible form word, validation error or status remains inline. */
  {
    const cfg = JSON.parse(read('clients/alder.json')).copy;
    const hard = ['>What do you need help with?</h3>', 'Choose what you need help with.',
      'Enter your 5-digit ZIP code.', 'We only use your details', 'We got your request.',
      'What happens next', 'This website is currently unavailable.', 'Request saved',
      'You’re offline.', "setNext('Try again')", "alder-est-draft-v1",
      'aria-label="Free estimate request"', 'placeholder="5 digits"']
      .filter((s) => html.includes(s));
    const js = ['formErrService', 'formErrZip', 'formErrHome', 'formErrAge', 'formErrTiming',
      'formErrName', 'formErrPhone', 'formErrEmail', 'formErrNotes', 'formHeldText',
      'formUnavailableText2', 'formThanksTemplate', 'formStatusSent', 'formRetryLabel']
      .filter((k) => !html.includes('BIZ.' + k));
    const built = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const baked = built.includes(cfg.formConsentLine) && built.includes(cfg.formStep1Heading)
      && built.includes(cfg.formThanksLead) && built.includes(cfg.formNextStep3);
    line(hard.length === 0 && js.length === 0 && baked, 'CC12',
      'form labels, errors and statuses are client data',
      `hard=${hard.length} missingJS=${js.join(',') || 'none'} baked=${baked}`);
  }
  /* CC13: every visible string in the built page comes from the client file.
     The allowlist holds only UI chrome that is deliberately structural (aria
     roles, the debug panel, numeric and symbolic readouts) — never business copy. */
  {
    const { JSDOM } = await import('jsdom');
    const values = (o, out = []) => {
      if (typeof o === 'string') out.push(o);
      else if (Array.isArray(o)) o.forEach(v => values(v, out));
      else if (o && typeof o === 'object') Object.values(o).forEach(v => values(v, out));
      return out;
    };
    const norm = v => String(v).replace(/\s+/g, ' ').trim();
    const allow = new Set(['Main', 'Menu', 'Open menu', 'Close menu', 'Close', 'Site footer',
      'Back to top', 'Main navigation', 'Mobile navigation', 'Services', 'How we work',
      'Projects', 'Reviews', 'FAQ', 'FAQs', 'Frequently asked questions', 'Customer reviews',
      'Before and after', 'Get a free estimate', 'Previous project', 'Next project',
      'Before', 'After', 'Menu', 'Roof system', 'DEBUG', 'DEBUG PANEL']);
    for (const slug of ['alder', 'example']) {
      const cfg = JSON.parse(read(`clients/${slug}.json`));
      const flat = Object.assign({}, cfg.biz, cfg.copy, cfg.mail);
      const composed = [cfg.biz.brand + ' home'];
      for (let i = 1; i <= 4; i++) composed.push([cfg.copy.formStepWord, i, cfg.copy.formStepOf, 4].join(' '));
      const known = [...values(cfg), ...composed].flatMap(v => {
        const n = norm(v);
        let resolved = n;
        for (let i = 0; i < 3; i++) resolved = resolved.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in flat ? flat[k] : m));
        return [n, norm(resolved)];
      }).filter(Boolean);
      const built = fs.readFileSync(path.join(OUT, slug, 'index.html'), 'utf8');
      const d = new JSDOM(built).window.document;
      const seen = new Set();
      for (const el of d.querySelectorAll('body *')) {
        if (el.closest('script, style, template, .dbg')) continue;
        for (const a of ['alt', 'aria-label', 'title', 'placeholder']) {
          const v = el.getAttribute(a); if (v && norm(v)) seen.add(norm(v));
        }
        for (const node of el.childNodes) {
          if (node.nodeType === 3 && norm(node.textContent)) seen.add(norm(node.textContent));
        }
      }
      const odd = [...seen].filter(x => x.length > 1 && !/^[\d\s.,:;·%+★×-]+$/.test(x)
        && !allow.has(x) && !known.some(c => c.includes(x) || (c.length >= 8 && x.includes(c))));
      line(odd.length === 0, 'CC13', `${slug}: visible text, alt and aria come from config`,
        `checked=${seen.size} odd=${odd.length ? odd.slice(0, 4).join(' | ') : 'none'}`);
    }
  }

  /* CC14: no customer-facing sentence is a literal inside a page script. The
     allowlist covers debug/console labels and template fragments whose words
     come from config through a template literal. */
  {
    const cfg = JSON.parse(read('clients/alder.json'));
    const known = (v) => String(v);
    const configured = [];
    const collect = (o) => {
      if (typeof o === 'string') configured.push(norm(o));
      else if (Array.isArray(o)) o.forEach(collect);
      else if (o && typeof o === 'object') Object.values(o).forEach(collect);
    };
    collect(cfg);
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join('\n');
    const literals = [...scripts.matchAll(/['"`]([^'"`\n]{4,140})['"`]/g)]
      .map(m => norm(m[1]))
      .filter(x => /^[A-Za-z][A-Za-z ,.'!?·-]*$/.test(x) && x.includes(' '));
    const allow = new Set(['the hero as it is now', 'nothing loaded', 'ResizeObserver loop',
      'the footer has started showing', 's and the draft is yesterday',
      'check your connection', 'we couldn', 'Collapse debug panel',
      'main .btn, .ba-nav button', 'header, .menu, .est, .dbg',
      'Drag to compare before and after', 't send it', 'what happens next']);
    const odd = [...new Set(literals)].filter(x => !allow.has(x) && !configured.some(c => c && (c.includes(x) || (c.length >= 8 && x.includes(c)))));
    line(odd.length === 0, 'CC14', 'page scripts carry no hardcoded customer sentence',
      `checked=${new Set(literals).size} odd=${odd.length ? odd.slice(0, 4).join(' | ') : 'none'}`);
  }

  /* CC15: schema keys and page tokens are the same set, in both directions. */
  {
    const { copyKeys, allButtonIconKeys } = await import('../lib/client-schema.js');
    const vm = await import('node:vm');
    const lit = /var BIZ = (\{[\s\S]*?\n\});/.exec(html);
    if (!lit) { line(false, 'CC15', 'the BIZ literal is present', 'missing'); }
    else {
      const template = vm.runInNewContext('(' + lit[1] + ')', Object.create(null), { timeout: 1000 });
      const markup = html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/i)
        .filter((_part, i) => i % 2 === 0).join('');
      const tokens = new Set([...markup.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]));
      const templateKeys = new Set(Object.keys(template));
      const jsKeys = new Set([...html.matchAll(/\bBIZ\.(\w+)/g)].map(m => m[1]));
      /* Derived by build-static.js, not declared in the template. siteRoot is the shared origin (structural, not a client value). */
      const derived = new Set(['prodHost', 'prodVercelHost', 'robotsContent', 'tel', 'privacyUrl', 'termsUrl', 'siteRoot', ...allButtonIconKeys]);
      const unknown = [...tokens].filter(k => !copyKeys.includes(k) && !templateKeys.has(k) && !derived.has(k));
      /* sub-page copy keys are named in the renderer (lib/pages.js) rather than in the template */
      const renderer = fs.readFileSync(path.join(ROOT, 'lib', 'pages.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'lib', 'components.js'), 'utf8');
      const named = k => renderer.includes("'" + k + "'") || renderer.includes('{{' + k + '}}');
      const unused = copyKeys.filter(k => !tokens.has(k) && !jsKeys.has(k) && !derived.has(k) && !named(k));
      line(unknown.length === 0 && unused.length === 0, 'CC15',
        'every page key is in the schema and every schema key is used',
        `tokens=${tokens.size} unknown=${unknown.join(',') || 'none'} unused=${unused.join(',') || 'none'}`);
    }
  }

  /* CC16: the runtime config must be defined BEFORE the page scripts that read
     it. A copy appended before </body> looked harmless in source but raised
     ReferenceError: BIZ is not defined in every built page. */
  {
    const built = fs.readFileSync(path.join(OUT, 'alder', 'index.html'), 'utf8');
    const at = built.indexOf('<script>window.BIZ=');
    const headEnd = built.indexOf('</head>');
    const uses = built.indexOf('BIZ.', Math.max(0, at));
    const count = (built.match(/window\.BIZ=/g) || []).length;
    line(at > -1 && at < headEnd && uses > at && count === 1, 'CC16',
      'built page defines window.BIZ before any script reads it',
      `at=${at} headEnd=${headEnd} uses=${uses} count=${count}`);
  }

  /* CC17: the dev page shows "{{key}}" placeholders even inside numeric data
     attributes. The count-up formatter must coerce them to 0, not throw
     RangeError: minimumFractionDigits value is out of range. */
  {
    const src = read('index.html');
    const safe = /const nf = \(v, d\) => \{ const n = Number\(d\) \|\| 0;/.test(src)
      && /d = Number\(el\.dataset\.dec\) \|\| 0/.test(src);
    line(safe, 'CC17', 'dev placeholders cannot crash the stat counter',
      `coerced=${safe}`);
  }

  /* CC17: the dev page shows "{{key}}" placeholders even inside numeric data
     attributes. The count-up formatter must coerce them to 0, not throw
     RangeError: minimumFractionDigits value is out of range. */
  {
    const src = read('index.html');
    const safe = /const nf = \(v, d\) => \{ const n = Number\(d\) \|\| 0;/.test(src)
      && /d = Number\(el\.dataset\.dec\) \|\| 0/.test(src);
    line(safe, 'CC17', 'dev placeholders cannot crash the stat counter',
      `coerced=${safe}`);
  }

} catch (e) {
  line(false, 'CC0', 'content-config harness ran', (e && e.message ? e.message : String(e)).slice(0, 120));
} finally {
  fs.rmSync(OUT, { recursive: true, force: true });
}
console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
