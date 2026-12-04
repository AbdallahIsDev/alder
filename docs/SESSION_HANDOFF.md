# Session handoff: multi-page site

Branch `arena/9f0ea813-alder`, based on `main` at a8430de. Draft PR to `main`; do not merge.
The branch carries three commits from earlier in this session (ba6406d, deba5a0, fe1ee27) that are part of this work.

## What exists

- **Pages (built to `dist/` with directory URLs):** `/`, `/about/`, `/services/`, `/services/<slug>/` (one per configured
  service: demo has four), `/projects/`, `/reviews/`, `/faq/`, `/service-areas/`, `/contact/`, `/privacy/`, `/terms/`,
  `/404.html`. Each page is on or off in `pages`; the example client builds only `/` and `/404.html`.
- **Shared chrome:** header, mobile menu and footer lists come from `pages` and `services`. Legal footer links point at
  the built Privacy and Terms pages, or at an https override in `legal.*`.
- **Lead path:** every estimate entry point is a `[data-open-estimate]` link to the one `#est` modal, including the contact
  page. The modal delivers through `window.estimateDeliver`, which posts to `/api/lead`.
- **Config:** `lib/site.js` (page model and validation), `lib/pages.js` (renderers, roof motif, shared CTA band),
  `lib/client-schema.js` (copy keys), `content/roofing.json` (neutral copy, page labels, legal section text),
  `clients/alder.json` (demo, every demo item marked `demo: true`), `clients/example.json` (fixture, pages off).
- **Client check:** `npm run client:check -- <slug>` reads the multi-page rules: legal fields, page content and
  descriptions, placeholders, demo items. Demo values warn; a non-demo client fails with a readable list.
- **Docs:** `docs/ONBOARDING.md` (multi-page section, section-prefix scheme), `docs/FIRST_CLIENT_PLAYBOOK.md`
  (multi-page steps and a time estimate, not measured), `docs/DESIGN_SYSTEM.md` (roof motif), `docs/MULTIPAGE_DECISIONS.md`,
  `docs/legal-drafts/LAWYER_REVIEW.md` (client-website Privacy and Terms section).

## Verified (with evidence)

| Check | Result | Evidence |
|---|---|---|
| `npm run build` (demo) | exit 0 | 15 HTML files, assets copied |
| Build, clean non-demo fixture | exit 0 | LC6 in `tests/client-check.test.mjs` |
| Build, example client | exit 0 | 2 pages + sitemap (home only) |
| Home vs a8430de | identical except nav and footer | pixel diff with animations pinned; 1280 zero diff; 375 one lazy-loaded image differs in some runs (identical bytes in both builds) |
| Every page at 320 / 375 / 1280 | status 200, one h1, no horizontal overflow, no page errors | puppeteer run over 15 pages x 3 widths |
| Interactions | projects filter narrows (3 of 6 shown); FAQ item opens with `aria-expanded`; contact estimate link opens `#est` | puppeteer run at 1280 and 375 |
| Roof motif | desktop diagonal line with numbered circles; mobile vertical rule with square badges | screenshots at 1280 and 375 on `/services/roof-replacement/` |
| Radius | R1 passes and now scans `lib/pages.js` and `lib/site.js`; no raw px radius | `tests/radius.test.mjs` |

Suites that pass (DB-free, `ALDER_SKIP_ASSET_COPY=1` unless noted): client-config 26/26, client-links 13/13,
client-check 8/8, content-config 20/20, pages 11/11, contact-lead 5/5, footer-contact 4/4, indexability 8/8,
suite-list 3/3, css 8/8 (assets copied), build-linked-assets 3/3 (assets copied), and the other DB-free suites that
passed before.

## Environment-only failures (same on a8430de)

These fail identically on the untouched base and need something this sandbox lacks: a database, `vercel dev`, a
mail or Telegram stub, or the `agent-browser` CLI. They are not caused by this branch.
network-guard N2, isolation I1, build-cleanup, startup-sweep, fixture-safety, db-wall, health, digest, recipients,
lead-browser, operator-browser, billing-job, lifecycle, runner-flags, cta-layout, logo, button-hover,
visual-regression (needs the browser tool; the home visual check above was done by hand), disk-preflight, notify,
webhook, and radius R2 (computed-style check in a real browser).

## Not verified

- Real phones, Safari and Firefox, Lighthouse scores, a live deploy, and the lawyer's review (none has been done).
- The wizard's step-by-step clicks through the estimate modal (the lead test covers the wiring and the request, not the clicks).
- Radius R2 and the visual-regression suite (they need the external browser tool).
- Hover states and focus order on the new pages (checked by reading the CSS, not in a browser).
- Demo sample copy is visible on the demo site (FAQ answers, stats, trust lines). It is marked demo and blocked for
  non-demo clients by `client:check`.

## Decisions and open risks

- All decisions with reasons are in `docs/MULTIPAGE_DECISIONS.md`.
- Motif use: only the four service detail pages (process steps). Other pages are plain sections. Home keeps its own
  "How we work" section.
- Items 4 to 7 were committed together (2c8f478), not one commit each.
- Open risk: the legal text is a draft and needs a lawyer. Nothing on the site says it is reviewed.
- Open risk: the client-check rules are only as good as the field list; a new config key needs a rule.
