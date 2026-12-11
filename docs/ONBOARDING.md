# Onboarding a roofer

How a new business gets a lead page, a Telegram link, and the first test lead.
No secrets or customer data belong in this document.

> **Current status:** Architecture A is decided and the public API resolves its
> tenant from the request Host. Setup is still manual: static pages remain a
> one-selected-client build, automated domain/row provisioning is not implemented,
> and phone/postal rules and legal links are not configurable end to end.
> Retention, export, and request-deletion workflows are not implemented.

## Current manual steps

The tenant seam is implemented; provisioning is not. These are the current setup
tasks, not a safe self-service flow:

1. Choose one deployment/client and its domain. Do not take payment on Vercel
   Hobby; its current terms restrict it to personal, non-commercial use. Choose
   Vercel Pro or another host whose commercial terms fit.
2. Add one `public.businesses` row with the client's slug, name, owner email,
   timezone, review URL, **and `site_host`**. `site_host` is the exact Host the
   site is served on (`www.acmeroof.com` — lowercase, no scheme, no port, no
   trailing dot). It is what `resolveTenant()` matches: a business without it is
   never served, and its form fails closed with a 404. `timezone` exists in the
   schema; country, phone region, site URL, sender, legal text, and retention
   settings do not.
3. Add `clients/<slug>.json` and build the selected page with that client. It
   controls the static copy, the domain used for `robots.txt`/`sitemap.xml`, and
   the optional email sender. It is build-time input only: the API tenant comes
   from `site_host` and the request Host, never from this file.
4. Configure the deployment's environment names listed below, its email sender,
   domain, database, and outbound services. Use TEST credentials in previews.
5. Deploy the page and check its canonical URL, legal links, sender, and form.
   Legal links remain placeholders until approved client-specific URLs/text are
   implemented. Current postal validation is US ZIP-only.
6. Mint a bind code with `npm run bind -- <slug>` and have the owner connect a
   Telegram account to the bot.
7. Bind each additional recipient with a separate Telegram account using the
   existing invite flow. **One Telegram account/chat belongs to one business
   only.** `business_chats.tg_chat_id` is unique; the same account cannot receive
   alerts for two businesses.
8. Submit a test lead and verify owner email, Telegram alert, customer auto-
   reply, and review email/link. Do not use a real customer's data for a test.
9. Before signing, settle the host plan and ask a lawyer to approve legal text
   and retention (drafts: `docs/legal-drafts/`; checklist:
   `docs/PRE_LAUNCH_CHECKLIST.md`). A terminated business keeps its data; the
   60-day retention period is kept by hand, and the offboard script deletes
   immediately when you run it.

## Client file key map

`clients/<slug>.json` is build-time input only. `lib/client-schema.js` is the
source of truth for `copy` keys: the build refuses a missing, empty, unknown or
unused key. The renames below are complete; do not use the old numbered names.

| Area | Keys | Notes |
|---|---|---|
| `biz.*` identity | `slug`, `name`, `brand`, `brandAccent`, `founder`, `phone`, `countryCode`, `email`, `url`, `address`, `hours`, `area`, `base` | `brandAccent` is the suffix painted after the wordmark; previously a hardcoded `.`. `founder` now feeds `copy.aboutSignature`. |
| `biz.*` head/media | `seoTitle`, `desc`, `keywords`, `ogImage`, `twitter`, `hoursSchema`, `priceRange`, `rating`, `reviews`, `roofs`, `warranty`, `trust1`, `trust2` | `seoTitle` falls back to `name + category + base`; no roofing word is added by the build. |
| `biz.*` structured data/theme | `schemaType`, `serviceCatalogName`, `category`, `locale`, `themeColor`, `manifestLang`, `manifestCategories`, `storageKeyPrefix` | `schemaType` changes JSON-LD per vertical. `storageKeyPrefix` namespaces the modal's session/localStorage keys. |
| `biz.*` social slots | `facebook`, `instagram`, `google`, `youtube` | Legacy shape. Empty removes the tag. `youtube` feeds `sameAs` only; there is no YouTube footer glyph. |
| `copy.*` naming | Section prefixes: `about`, `ba`, `cta`, `faq`, `footer`, `form`, `hero`, `how`, `nav`, `preloader`, `projects`, `reviews`, `services`, `stat1..4` | `heroTitleA/B`, `servicesTitleA/B/C` and the old `misc1..5`, `hero1..5`, `faq1..9`-style names are gone. |
| `copy.*` buttons/icons | `btnEstimate`, `btnInspection`, `btnProjects`, `btnSend`, `btnClose`, `btnBack`, `btnContinue`, `btnStartOver`, plus `btn<Slot>Icon` and `btn<Slot>IconPosition` for all nine button slots | `btn<Slot>Icon` is one of `phone`, `arrow-right`, `arrow-up-right`, `mail`, `calendar`, `none`; `btn<Slot>IconPosition` is `left`, `right` or `none`. Icon and position are independent of button type. Call-button numbers come from `biz.phone`. |
| `copy.*` stats | `stat1Prefix`, `stat1Value`, `stat1Suffix`, `stat1Dec`, `stat1Label` through `stat4*` | Four complete fields per stat; the old `hero2..5` labels are gone. |
| `copy.*` legal wording | `formConsentLine`, `footerCopyright` | Config-driven, but any change to consent or copyright wording needs legal review. The © year stays computed in JS. |
| `mail.*` | `serviceReplacement`, `serviceStorm`, `serviceRepair`, `serviceInspection`, `homeHouse`, `homeMulti`, `homeCommercial`, `homeOther`, `timingAsap`, `timingMonth`, `timingQuarter`, `timingPlanning`, `ageLabel`, `emailSubject` | Email/notification labels and the customer mailto subject. All must be non-empty. |
| `assets` | optional object mapping `assets/...` paths to new `assets/...` paths | Applies to markup and the inline hero-video TIERS script. |
| `social` | optional array of `{ platform, url, label }`; platform `facebook`, `instagram` or `google` | Changes icon count/order and JSON-LD `sameAs`. URLs must be https; labels become aria-labels. Omit the array to keep the legacy `biz.*` slots. |
| `logo` | `{ type: "svg", viewBox, svg }` or `{ type: "image", src }` | The brand mark. SVG shapes are fixed `path`/`rect`/`circle`/`g`; colours must use `currentColor` or `var(--accent)`, never hex. No logo config means no mark element. |
| `lists` | `footerAbout`, `footerServices`: arrays of `{ label, href }`; `footerContact`: array of `{ label, value, href?, icon? }`; `offers`: array of service names | Footer-link `href` is limited to `#about`, `#how-we-work`, `#projects`, `#reviews`, `#faq`, `#services`. Contact `href` may be `tel:`, `mailto:` or `https://`; `icon` is one of `phone`, `arrow-right`, `arrow-up-right`, `mail`, `calendar`, `none`. The contact column renders only when it has items; labels become aria-labels, not new visible lines. A non-demo client needs at least one contact item. |

**Rule: a config refactor must not change the look.** Moving a string from the page into `clients/<slug>.json` is a plumbing change. Resting colours, hover motion, section geometry, icon shapes, animations and radii must stay identical unless the owner explicitly asks for a change. `tests/visual-regression.test.mjs` bakes both the current page and `main @ 4d39e72`, screenshots them at 375 and 1280, and compares header, hero, CTA, footer, a primary button at rest and on hover. Only the areas the owner intentionally changed are masked (the fine print that moved from hero to CTA, the CTA image slot, animated hero media and the added footer contact column); references are generated from that commit at test time rather than stored in the repo because the image set is large.

Structural values are deliberately **not** client keys: section anchors and ids,
the 4-step flow and its dots, aria semantics, structural SVG glyphs, animation
constants, number formatting and design tokens. The same list is in
`_debug/hardcode-audit.md` under "CANNOT / SHOULD NOT BE CONFIGURABLE".

The architecture decision and second-client gates are in
[`docs/proposals/multi-client-architecture.md`](proposals/multi-client-architecture.md).
Never insert a business through the anon key or from a browser.

## Tenant rules

1. Public APIs use `resolveTenant(req)`; Host alone selects the business.
2. Client settings are data, not client-specific code or one-off configuration branches.
3. Daily jobs process every active business by default and can target one `business_id`.
4. Never write `if (client === ...)` (or an equivalent slug special case) in shared code.
5. A client needing a custom UI gets a separate project built from this same repo.

## Mint a bind code

From the repo root, with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set
in `.env.local` (preferred) — otherwise in `.env` or the environment —
a non-empty value already in the environment wins, then `.env.local`,
then `.env`:

```bash
npm run bind -- <slug>
```

The script prints exactly four lines to stdout — the business name, a single-use
12-character code, its expiry (24 hours), and a `https://t.me/<bot>?start=<code>`
deep link. Every failure is one `bind: …` line to stderr with exit 1 and no
code is minted. A missing variable names the missing variable(s) only; an
unknown slug lists the valid slugs (slug and status only).

Send the roofer the deep link (or the code itself). They open the link and send
`/start <code>` to the bot, or send the bare code. The webhook claims the code
once — one update, one `business_chats` row — and the roofer's chat is bound to
that business. An expired or reused code binds nothing and says so in the chat.

Codes are minted in two places only: this local script, and `/invite` inside a chat
that is already bound (the bot then mints a code for **that** business). No public
endpoint creates them.

## Telegram menu and buttons

The owner menu has six entries (names only, no secrets):

- `leads` — Your latest requests
- `invite` — Connect a second phone
- `recipients` — Who receives alerts
- `remove_lead` — Remove a request
- `status` — Your service status
- `help` — How this works

The operator chat has its own scoped menu: `businesses`, `invite`, `help`, `id`.
After deploy, run `npm run tg:commands` once: it sets both menus plus the bot
description and short description (`setMyDescription` /
`setMyShortDescription`); print the names afterwards with
`npm run tg:commands:info`. The profile photo is set manually in BotFather
with `/setuserpic`. Every bot message reads as if the bot belongs to this
one business only. Unlinked chats get the "not connected" message and never
any business data. Plain (non-command) text gets a short hint, at most 3 per
chat per hour.

Inline buttons use the Bot API `style` field (only `primary`, `success`,
`danger` exist; older clients ignore it):

- Mark contacted — `primary`
- Job completed — `primary`
- Send request — `success` ("Mark done" when the lead has no email)
- Cancel — `danger`
- Try again — `primary` (only after a failed review email; resends the
  review email with the existing token, never changes status)

## Send a test lead

Open the client's page (or the demo), run through the estimate modal with a
real phone number, and submit. Check, in order:

1. The success view appears (thanks, recap, Close and Call).
2. One row appears in `leads` with the phone stored as E.164.
3. The owner gets an email ("New estimate request") and the Telegram alert
   points at the bound chat.
4. The customer gets the auto-reply; the review request carries one
   "Share your feedback" link to `/r/<token>`.

## What to check

- The phone lands as E.164 (e.g. `+15155550142`), never bare digits.
- An invalid phone is a 400 on the server and never stored. The server uses
  `libphonenumber-js/max` (real per-country patterns), and the modal caps
  digits per calling code from the same metadata (inlined at build time by
  `build-static.js`). A leading `00` works like `+`; one trunk `0` after the
  calling code is accepted and removed (Italy keeps its zero); North American
  numbers must have exactly 10 national digits. A 400 that names the phone
  shows "Enter a valid phone number." under the field and stays on step 4.
- Emails carry the logo as a CID inline image (attached by `lib/mail.js`
  from `logo.onDarkB64` in `lib/brand.generated.json`); the hosted PNGs in
  `assets/email/` are for the preview gallery only. `MAIL_REDIRECT_PREFIX`
  set to `off` removes the `[TEST for ...]` subject prefix while recipients
  are still redirected via `MAIL_REDIRECT_TO` (names only here, never values).
- The anon key still cannot read or write `businesses`, `bind_codes`, or
  `leads` (`tests/db-wall.test.mjs` proves the wall; run it through
  `node tests/run.mjs`).
- If the bind code was never claimed, the business has no chat binding and
  the owner sees a `tg_failed` event — a prompt to rerun `npm run bind`.

Env var names the code reads (never values): `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`,
`TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`,
`MAIL_REDIRECT_TO`, `SITE_URL`, `IP_HASH_SALT`.

## Multi-page site (added 2026-12-04)

The site is built as one page per URL from `clients/<slug>.json` and the content set named by its `contentSet`
(today: `content/roofing.json`). `CLIENT=<slug> npm run build` (Astro; the
prebuild gate runs `checkClient` + copy-schema gates for the selected client)
writes every page to `dist/` with directory URLs.

**Pages.** `pages.<id>` in the client file turns a page on or off, sets its order and nav label. Off or empty pages
never appear in the nav, the footer, the sitemap or the output. Page ids: `about`, `services`, `service` (one per
configured service), `projects`, `reviews`, `faq`, `areas`, `contact`, `privacy`, `terms`, `notFound`.

**Config keys.** `about` (image and alt), `services` (slug, title, summary, image, included, process 2–4 steps,
priceFactors without digits or currency symbols, faq, related), `projects`, `reviews` (a source label is required),
`faqGroups`, `serviceAreas` (off by default), `openingHours`, `contact` (emergencyNote, mapImage, mapAlt), `legal`
(businessName, operatorName, address, email, effectiveDate, governingLaw; privacy and terms accept an https override).
Demo items carry `"demo": true`; `npm run client:check -- <slug>` fails a non-demo client that still has them.

**Section-prefix scheme.** Every copy key is named `<section><Thing>`, where `<section>` is the section that owns the
text. The prefixes in use are: `about`, `aria`, `ba`, `btn`, `cta`, `dbg`, `faq`, `footer`, `form`, `hero`, `how`, `nav`,
`not` (not-found), `og`, `preloader`, `project`/`projects`, `reviews`, `rv`, `service`/`services`, `stat`, `step`,
`contact`, `areas`, `legal`, `privacy`, `terms`, `home`. Rules: a new section gets a new prefix, added to
`lib/client-schema.js` (copyKeys), to the content set and to every client file that needs it. A key must exist in all
three, or the build fails with "Unknown token(s)". Structural values (anchors, ids, aria semantics, SVG glyphs, animation
constants, design tokens) are never client keys.

**Adding a page.** Add the id to `PAGE_IDS` and the order to `DEFAULT_ORDER` in `lib/site.js`, a renderer in `lib/pages.js`
(added to `renderPage`), its label, title and description in the content set's `pages`, its copy keys, and a line
in `docs/MULTIPAGE_DECISIONS.md`. Then add a test assertion to `tests/pages.test.mjs`.

**Adding a content set for another trade.** Copy `content/roofing.json` to `content/<name>.json`, rewrite the copy and
the privacy/terms section text, and set `contentSet` in the client file. No code change is needed when the keys stay the
same. The motif pitch is one shared value (`ROOF_PITCH` in `lib/pages.js`) that can be swapped per trade.

**Out of scope (not built):** blog, online store, login, owner dashboard, database-backed pages.
