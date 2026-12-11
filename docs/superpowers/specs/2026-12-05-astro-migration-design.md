# Astro migration — design

Date: 2026-12-05. Branch: `astro-migration` in worktree `_worktrees/astro-migration`,
based on `fix/subpage-redesign` (all current work pushed to origin as that branch;
`main` is not pushed to by agents — owner merges, per AGENTS.md §3).

## Why

Owner decision (2026-12-05): migrate the whole site to Astro with shadcn/ui
components and Tailwind CSS, reusing components everywhere (buttons with variants,
cards, dropdowns, forms, modal, CTA section, How-we-work section), styled to look
exactly like the current UI. The current builder (`build-static.js` + `lib/pages.js`
+ `lib/components.js` + the serialized `index.html` template) stays untouched until
parity is proven; migration builds in a separate `site/` Astro app inside this worktree.

## Non-negotiables

- **Nothing breaks.** The old builder keeps producing today's site until the cutover
  task (T8), which is owner-gated. `api/*.js` Vercel functions do not change.
- **Same design.** Colours, Geist/Inter, 4px radius (FAQ/CTA exceptions), no shadows,
  spacing tokens, motion behaviour. shadcn components are restyled onto the project
  tokens (design-tokens.json / `:root` in styles.css) — no shadcn default theme.
- **Same content system.** `clients/<slug>.json` merged over `content/<set>.json`
  (client wins) remains the data source. No invented facts. No leftover `{{tokens}}`.
- **Same lead behaviour.** Modal wizard and contact form POST the identical payload
  to `/api/lead` via the same semantics as today's `estimateDeliver` (slug +
  idempotency key, retry once on network error, held/unavailable states).
- **Same routes.** `/`, `/about/`, `/services/`, `/services/<slug>/`, `/projects/`,
  `/reviews/`, `/service-areas/`, `/contact/`, `/privacy/`, `/terms/`, `/404.html`.
  No `/faq/` page (Alder); nav FAQ links to `/#faq`; Vercel redirect stays.
- No new unit tests (owner order, still in force). Verification is builds, existing
  suites against the old builder, and parity comparison of new build output.

## Architecture

- `site/` = standalone Astro app (static output). Own `package.json`, so the root
  builder and its scripts are untouched during migration.
- React islands (`@astrojs/react`) only where interaction lives: modal wizard,
  before/after slider, hero slider/video controls, FAQ maybe. Static sections are
  plain `.astro` components — no hydration cost.
- shadcn/ui components copied into `site/src/components/ui/` (button, input,
  select, checkbox, label, accordion, dialog, card, badge…) and restyled with
  Tailwind theme variables mapped to project tokens. Tailwind preflight is scoped/
  checked so it cannot silently restyle legacy CSS during parity work.
- Shared components mirror today's `lib/components.js` boundaries, now real
  components: `Button` (variants: default=accent, dark, ghost, phone, plain),
  `CtaSection` (props: title, sub, note, image, actions), `HowWorkSection`,
  `SectionHead`, `Card`, `ServiceRow`, `ValueCard`, `ContactForm`, `EstimateModal`.
- Data layer in `site/src/data/`: load + merge client/content JSON exactly like
  `lib/site.js` does today (biz, copy, pages, services, faqGroups, about, contact),
  expose typed getters. Per-client build: `CLIENT=<slug>` env, default `alder`,
  replicating `build-static.js --client`.
- Assets: fonts and images served from same URLs (`/assets/…`). Astro `public/`
  populated by copying/syncing the existing `assets/` tree at build time (script in
  `site/scripts/sync-assets.mjs`), so no image is re-encoded or renamed.

## Cutover (T8, owner-gated, not in this plan's automatic scope)

Only after T7 parity review: move `site/` to repo root structure, switch
`vercel.json` buildCommand/outputDirectory, retire `build-static.js`/`index.html`/
`lib/pages.js` in a separate reviewed commit. Until then both builders coexist.

## Risks

- Home template behaviours hidden in inline scripts (split headings, GSAP reveals,
  hero slider, before/after, roof-slope clip progress) — parity checklist in T7 must
  cover each by name; anything not portable is reimplemented as an island/script
  with identical visible results.
- Tailwind preflight vs legacy CSS during comparison builds — Astro site uses only
  its own CSS until cutover.
- React hydration changing no-JS behaviour — noscript fallback form must exist in
  the Astro build too (same fields/names posting to `/api/lead`).
