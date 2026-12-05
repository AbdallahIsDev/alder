# Astro Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the whole site in Astro + React islands + shadcn/ui + Tailwind inside `site/`, pixel- and behaviour-identical to today's builder output, then cut over only after parity review.

**Architecture:** Old builder (`build-static.js`, `index.html`, `lib/`) stays untouched and green until T8. New Astro app in `site/` consumes the same client/content JSON and assets. Static sections are `.astro` components; interactive pieces (modal wizard, sliders, hero) are React islands using restyled shadcn components. T7 proves parity against a saved baseline build; T8 (owner-gated) switches Vercel to the Astro build.

**Tech Stack:** Astro (static), @astrojs/react, Tailwind CSS, shadcn/ui (copied sources in `site/src/components/ui/`), TypeScript, Node 24.

**Spec:** `docs/superpowers/specs/2026-12-05-astro-migration-design.md`

## Global Constraints

- Nothing outside `site/` changes in T1–T7 (plus the two docs files for this plan/spec). Old builder output must stay byte-identical: baseline SHA256 of `dist/index.html`, `dist/about/index.html`, `dist/services/index.html`, `dist/contact/index.html`, `dist/projects/index.html` is recorded in the ledger before T1 dispatch.
- Design tokens only: colours/fonts/radius/spacing from `design-tokens.json` and `:root` in `assets/css/styles.css`. shadcn restyled to them (accent #D93917 primary, ink dark variant, ghost/phone/plain). No shadows. Radius 4px tokens.
- Same routes as today (no `/faq/` page for Alder; nav FAQ -> `/#faq`). Same copy from `clients/alder.json` merged over `content/roofing.json`. No invented facts, no leftover `{{tokens}}` in output.
- Lead POST payload identical to today's modal `collect()`: service, zip, home, age, timing, name, phone, email, notes, claim, website, elapsed, slug, idempotencyKey.
- `api/*.js` unchanged. No new unit tests (owner order); verify with builds + existing suites + parity checks. Never run the full test suite.
- Sub-agents never dispatch sub-agents, never push, never touch `main`. Each task commits on `astro-migration` only.

## Review Focus

- Hero slider/video + split-heading + GSAP reveal parity (T3) — most likely silent breakage.
- Modal wizard payload/state parity incl. held/unavailable/draft restore (T5).
- Asset URLs (`/assets/…`, fonts) resolving in Astro build incl. subroutes (T1 sync script).
- Mobile overflow from Tailwind preflight/utilities at 320px (every task).
- No-JS fallback (noscript form) present in Astro output (T5/T6).

---

### Task 1: Scaffold `site/` — Astro + React + Tailwind + shadcn Button

**Files:**
- Create: `site/package.json`, `site/astro.config.mjs`, `site/tsconfig.json`, `site/src/pages/index.astro`, `site/src/layouts/PreviewLayout.astro`, `site/src/components/ui/button.tsx`, `site/src/styles/tokens.css`, `site/scripts/sync-assets.mjs`
- Modify: none outside `site/`

**Interfaces:**
- Consumes: token values from `design-tokens.json`, `assets/css/tokens.generated.css`, `:root` vars in `assets/css/styles.css`, `.btn` variant behaviour in styles.css (~lines 318-410, 4530-4580).
- Produces: `site/` builds with `npm run build` (in `site/`) to `site/dist/`; assets synced so `/assets/fonts/…` and `/assets/images/…` resolve when `site/dist` is served; `Button` component with variants `default | dark | ghost | phone | plain`, sizes matching today's 48px/44px heights, `asChild` support; preview page at `/` rendering every variant + a sample `CtaSection`-shaped block placeholder is NOT required yet.

- [ ] **Step 1:** Scaffold Astro static + React + Tailwind (current stable, Tailwind v4 Vite plugin or v3 per shadcn Astro guidance — pick one, record in report). No changes to root `package.json`.
- [ ] **Step 2:** `sync-assets.mjs`: copy `../assets` -> `site/public/assets` (skip if identical), fonts included. Wire as `prebuild` script.
- [ ] **Step 3:** `tokens.css`: map project tokens to Tailwind theme/CSS variables (accent, ink, cream, muted, radius tokens, Geist/Inter `@font-face` same files).
- [ ] **Step 4:** Copy shadcn `button.tsx` (+ `lib/utils` cn helper), restyle variants to project look (accent default with arrow-square slot preserved via children, dark ink, ghost hairline, phone outline, plain). No default shadcn colours/shadows/radius.
- [ ] **Step 5:** Preview `index.astro` showing variants on light + dark backgrounds. Build: `npm --prefix site run build` exit 0; serve `site/dist` and confirm `/assets/fonts` file returns 200 (curl).
- [ ] **Step 6:** Commit `feat(site): scaffold Astro app with token-matched shadcn Button`.

### Task 2: Data layer + Layout (header, nav, footer)

**Files:**
- Create: `site/src/data/site.ts`, `site/src/layouts/BaseLayout.astro`, `site/src/components/Header.astro`, `site/src/components/Footer.astro`, `site/src/components/MobileMenu.astro`
- Modify: `site/src/pages/index.astro` (wrap in BaseLayout)

**Interfaces:**
- Consumes: `clients/alder.json` + `content/roofing.json` merge semantics from `lib/site.js` (read it; replicate merge + page plan for Alder: about/services+details/projects/reviews/service-areas/contact/privacy/terms on, faq OFF with nav entry `/#faq`); chrome markup from `index.html` header/footer + `lib/pages.js applyChrome` output in baseline `dist/`.
- Produces: `getSite()` returning `{biz, copy, pages, services, faqGroups, about, contact, openingHours, credentials, nav}` with alder merged copy (tokens already resolved values, no `{{}}`); BaseLayout emitting head meta (title/description/robots per indexable rule), header (logo, nav links, phone, estimate button, menu button), mobile menu, footer (Company/Services/Contact columns, 2 social icons FB+IG with supplied paths from `lib/icons.js`, trust badges, legal line). Estimate buttons keep `data-open-estimate` + `href="#estimate-form"`.

- [ ] **Step 1:** Implement data layer reading `../clients/${CLIENT||'alder'}.json` + `../content/roofing.json` copy merge (client wins), pages plan mirroring `planPages` for alder.
- [ ] **Step 2:** Build Header/Footer/MobileMenu components matching baseline markup/classes; reuse existing CSS by importing a ported `site.css` distilled from `assets/css/styles.css` chrome sections — do not restyle from scratch.
- [ ] **Step 3:** BaseLayout with meta rules (non-indexable demo: noindex, no canonical/OG like today's subpages; home follows same rule per current build).
- [ ] **Step 4:** Build + curl-compare header/footer HTML against baseline `dist/index.html` (text/links/hrefs equal). Commit.

### Task 3: Home sections A — Hero, Stats, About, Services cards

**Files:**
- Create: `site/src/components/home/Hero.astro`, `Stats.astro`, `AboutHome.astro`, `ServicesHome.astro`; port needed home CSS into `site/src/styles/home.css` (distilled from styles.css sections, token-only)
- Modify: `site/src/pages/index.astro` (compose sections; placeholder slots for later tasks must be clearly marked comments)

**Interfaces:**
- Consumes: `getSite()` copy/biz; baseline `dist/index.html` markup for these sections; hero assets in `assets/images/hero/`.
- Produces: Hero with slider+video modes behaving as today (inspect `index.html` hero scripts; port as Astro script tags or a React island — report choice), pre-split heading structure (`.sw>.w>.wi` + hidden `.sr` — replicate exactly, do not invent), CTAs; Stats band; About section WITHOUT eyebrow label and WITHOUT `.sign` top border (`.about .sign` rule equivalent); Services cards using `Card` component (shadcn card restyled or Astro card matching `.card`).

- [ ] **Step 1:** Port CSS for these sections verbatim (values unchanged).
- [ ] **Step 2:** Implement components from baseline markup copy.
- [ ] **Step 3:** Build; compare section HTML/text/links vs baseline (script-extract sections). Record differences in report; zero unintended diffs allowed.
- [ ] **Step 4:** Commit.

### Task 4: Home sections B — HowWork, Before/After, Reviews, FAQ, CTA component

**Files:**
- Create: `site/src/components/HowWorkSection.astro`, `site/src/components/home/BeforeAfter.tsx` (island), `site/src/components/home/Reviews.astro`, `site/src/components/home/FaqHome.astro`, `site/src/components/CtaSection.astro`, `site/src/components/ui/accordion.tsx` (shadcn, restyled)

**Interfaces:**
- Consumes: `getSite()`; `HowWorkSection` must render identically to the component already extracted in `lib/components.js howWorkSection()` (same markup/classes/copy keys).
- Produces: `CtaSection` props `{title?, sub?, note?, image?, imageAlt?}` defaulting to site copy (ctaTitle/ctaSub/ctaNote/ctaImageAlt), rendering today's `.cta-sec` markup with direct (non-lazy-held) image src; BeforeAfter island with same pairs/nav behaviour; Reviews using `#i-star` symbol + 5 SVG stars per card, `role="img"` + aria label from copy; FAQ via shadcn Accordion restyled to `.faq .fi/.q/.a` look.

- [ ] **Step 1:** Implement components + port CSS.
- [ ] **Step 2:** Compose into home page after Stats/About/Services slots.
- [ ] **Step 3:** Build; section-compare vs baseline. Commit.

### Task 5: Estimate modal wizard (React island) + noscript form

**Files:**
- Create: `site/src/components/EstimateModal.tsx`, `site/src/components/ui/dialog.tsx`, `input.tsx`, `select.tsx`, `checkbox.tsx`, `label.tsx` (shadcn restyled), `site/src/lib/estimateDeliver.ts`
- Modify: `site/src/layouts/BaseLayout.astro` (mount modal island + noscript form), `site/src/pages/index.astro`

**Interfaces:**
- Consumes: modal behaviour spec in `index.html` lines ~2310-2926 (steps, validation messages from copy keys, draft sessionStorage key `alder-est-draft-v1`, auto-open invitation rules, held/unavailable panels, honeypot + elapsed anti-spam, `estimateDeliver` semantics: slug, idempotency key reuse until success, one network retry).
- Produces: island mounted once per page; all `data-open-estimate` links open it (event delegation from a small inline script); payload keys exactly: service, zip, home, age, timing, name, phone, email, notes, claim, website, elapsed, slug, idempotencyKey; noscript form posting to `/api/lead` with same field names.

- [ ] **Step 1:** Port deliver logic (fetch retry, key handling) as TS module.
- [ ] **Step 2:** Build wizard UI with shadcn Dialog/Form controls restyled to `.est` look (dark dialog, 32px close button, option cards for service/home/timing, custom select for age dropdowns…).
- [ ] **Step 3:** Wire open triggers, draft restore, auto-open invitation (10s desktop/8s phone, same guards/storage keys), sent/held/unavailable panels from copy.
- [ ] **Step 4:** Build; manual curl/DOM checks per report checklist (payload keys by reading code + jsdom-free smoke via built HTML grep). Commit.

### Task 6: Sub-pages routes

**Files:**
- Create: `site/src/pages/about/index.astro`, `services/index.astro`, `services/[slug]/index.astro`, `projects/index.astro`, `reviews/index.astro`, `service-areas/index.astro`, `contact/index.astro`, `privacy/index.astro`, `terms/index.astro`, `404.astro`, `site/src/components/ContactForm.tsx`

**Interfaces:**
- Consumes: components from T2–T5 (`CtaSection`, `HowWorkSection`, `Card`, `ServiceRow`-equivalent inside services page, `ContactForm` shadcn form posting via same deliver module).
- Produces: every route above with same content/order as today's renderers in `lib/pages.js`+`lib/components.js` (About: statement+photo square 1/1 offset, value cards 3-col, HowWorkSection, credentials, CTA; Services: split title, numbered rows, motif, FAQ excerpt -> `/#faq`; Contact: dark opening, phone/email actions, form+details grid, map if configured; legal from content sections).

- [ ] **Step 1:** Implement routes one by one reusing components.
- [ ] **Step 2:** Build; per-route section compare vs baseline `dist/` (text, headings order, links).
- [ ] **Step 3:** Commit per route group (about+services, rest) — two commits.

### Task 7: Parity verification (no production switch)

**Files:**
- Create: `site/scripts/parity-check.mjs` (extracts visible text + links + img srcs per route from baseline `dist/` vs `site/dist/`, reports diffs)
- Modify: none outside `site/` and this plan's docs

**Interfaces:**
- Consumes: baseline `dist/` built from old builder at `fix/subpage-redesign` tip (regenerate with `npm run build` at root in a scratch copy or before T1 — controller provides path in dispatch).
- Produces: parity report file in workspace; list of remaining intentional diffs (e.g. React attrs) vs defects. Verdict: ready / not ready for T8.

- [ ] **Step 1:** Baseline build saved aside; run parity script per route.
- [ ] **Step 2:** Fix defects found (in `site/` only) until only whitelisted diffs remain (documented in report).
- [ ] **Step 3:** Run existing suites against OLD builder (`node tests/pages.test.mjs`, `content-config`, `radius`, `client-links`) — must stay green, proving nothing broke.
- [ ] **Step 4:** Commit script + fixes; write verdict section into this plan file (append results).

### Task 8: Cutover — OWNER-GATED, do not auto-execute

Stop after T7. Controller presents parity report; owner approves cutover separately. Scope then: move `site/` to root, switch `vercel.json` buildCommand/outputDirectory, delete old builder in its own reviewed commit, rerun suites adapted to new output.

## Task 7 parity verdict

Date: 2026-12-05. Baseline: `C:\Users\11\projects\Roofing-2\dist` (old builder at base `6d29875`, 14 routes, complete — no regeneration needed). New: fresh `npm --prefix site run build` in this worktree. Harness: `site/scripts/parity-check.mjs` (per route: visible text excl. `.sr`/`svg` internals/scripts/`noscript`/`[hidden]`/aria-hidden subtrees, heading sequence, links href+text, media src/srcset/alt/poster, title/meta description/robots, JSON-LD parsed equality; `site.webmanifest` byte compare). Exit 0 run: 14 routes, 0 defects. **Correction (final whole-branch review):** that run did not compare `<button>` elements, and the `.tot` back-to-top button was missing on all 14 routes at the time — so no "exact on all 14 routes" claim is made. Parity is claimed only under the harness's stated exclusions (below); the `.tot` gap was found by final review and fixed in the final-review fix wave below, after which the harness also compares buttons. The switch remains gated on the browser pass + per-client robots/sitemap regardless of this verdict.

Per-route result: `/`, `/404.html`, `/about/`, `/contact/`, `/privacy/`, `/projects/`, `/reviews/`, `/service-areas/`, `/services/`, `/services/repairs-leaks/`, `/services/roof-inspection/`, `/services/roof-replacement/`, `/services/storm-damage/`, `/terms/` — all "OK no defects". `/site.webmanifest` byte-identical (873 bytes). JSON-LD parsed-equal on home (the only route carrying it); title/meta description/meta robots equal everywhere; link sets and media sequences (count, order, effective src/srcset/alt) equal everywhere.

Whitelist applied (only remaining diffs): bx static markup (bx-p/bx-ph, `.bx-l`, twin `svg.bx-2`); pre-split heading/paragraph spans (`.sw/.w/.wi`, `.sr` excluded from visible text and separately checked ⊆ baseline visible text — all passed); Radix FAQ `h3.contents` wrapper headings (6 extra headings on home, texts identical to baseline `.q` buttons); Astro serialization (astro-island tags, hashed `_astro/` assets); `data-page-node-id` absent (477 on home baseline, 0 new); estimate anchors `href="#estimate-form"` vs baseline mailto rewrite (canonicalised via `data-open-estimate`, text unchanged); HOME CTA media direct `src`/`srcset` vs baseline held-back `data-src`/`data-srcset` (3 entries: 2 sources + img; all other home media keeps baseline held-back form, subpages direct in both); React SSR attribute casing normalised by parser lower-casing. Two script-scope exclusions, stated in the harness header: closed-at-rest overlays (mobile menu both sides; estimate modal serialized closed in baseline, rendered as nothing SSR by closed Radix dialog; dead `.pre` preloader — baseline CSS `.pre{display:none}`, unported per controller ruling in `progress.md`, flagged by name on every route).

Defect fixed in `site/` during T7: `site/dist` shipped no `robots.txt` (baseline dist has one; alder demo = `User-agent: *` / `Disallow: /`). Added `site/public/robots.txt` byte-identical to baseline (28 bytes); rebuild emits it. Commit: this task's commit (`test(site): parity check against baseline build`). No shared-component or CSS changes were needed; no baseline-route defects remain.

Old-builder suites (worktree root, after `npm install` there — root `node_modules` was absent in this worktree, environment only, no source change): `node tests/pages.test.mjs` 11/11 exit 0; `node tests/content-config.test.mjs` 20/20 exit 0; `node tests/radius.test.mjs` 3/3 exit 0; `node tests/client-links.test.mjs` 13/13 exit 0. Full suite not run.

Mutation sanity for the harness: mutating one contact link href in a scratch copy of `site/dist` makes the script exit 1 and name the link defect.

**Verdict: READY for T8 cutover consideration** (owner-gated regardless; nothing switched). The actual switch is explicitly gated on (a) the owed browser visual/behaviour pass below and (b) per-client robots/sitemap generation at cutover — this verdict alone does not authorise switching. Rest-state parity is claimed only under the harness's stated exclusions (named overlays: estimate modal content UNVERIFIED by this harness, dead `.pre` preloader unported; mobile menu compared separately; buttons in the compared main/menu scopes must match exactly, in order, with no whitelist — see the final-review fix wave below) and holds on all 14 routes within those exclusions; the old builder remains green and untouched. The original "exact on all 14 routes" reading was wrong — buttons were not compared then and `.tot` was missing — and is withdrawn.

Still owed before an owner-approved switch — browser visual/behaviour pass (rest-state parity cannot see these): mobile menu open/close; hero video tiers + slider mode behaviour; before/after drag; FAQ toggle behaviour (Radix vs baseline first-open state); modal flows including Radix select Escape/focus, draft restore, held/unavailable panels (payload path already covered by the T5 harness against a fake endpoint — do not redo); footer sticky/wordmark reveal; contact form in-browser submit edge cases beyond the T5 fake-endpoint harness. Also for T8 scope: `site/public/robots.txt` is alder-specific disallow-all — an indexable client at cutover needs per-client robots/sitemap generation (old builder did this per client).

### Final review fix wave (2026-12-05)

`.tot` back-to-top ported into `BaseLayout` (button once per page as the last element inside `<main class="page">`, immediately before `</main>`, as in the baseline built output on all 14 routes; ring/arrow SVGs and `aria-label` from `copy.ariaBackTop`; `.tot`/`.ring` CSS ported into `site/src/styles/site.css` incl. `html.tot-cta`/`html.tot-dark`, reduced-motion and ≤700px rules and the one-base-radius list; the baseline scroll script ported verbatim as the last inline script, incl. the 55%-of-viewport show threshold, `--p` ring progress, Lenis/smooth click-to-top, and the `--legal-shift` footer-legal driver `site.css` already anticipated). Parity harness now extracts and compares buttons (aria-label + visible text + sorted class tokens + type + aria-expanded, set and order) in main scope and inside the mobile-menu subtree, with no whitelist for `.tot`; estimate-modal buttons remain under the modal UNVERIFIED exclusion. New parity result: exit 0, 14 routes, 0 defects (`/site.webmanifest` byte-identical, 873 bytes), main-scope button counts equal on every route (home 10/10 incl. `.tot`). Mutation spot-check: changing the `.tot` aria-label in a temp copy of `site/dist` makes parity exit 1 naming the home buttons missing/extra defect (2 defects); the real `site/dist` was not mutated. The switch remains gated on the browser pass + per-client robots/sitemap generation; nothing was switched.
