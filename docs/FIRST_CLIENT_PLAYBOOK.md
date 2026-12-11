# First client playbook

The exact operator steps to put client number one live with **today's** code.
Nothing here assumes the unbuilt multi-client renderer. Each command is copied
from this repository; each "Verify" line is a check you can do in minutes.
Secrets and bind codes are never written into docs or pasted into a ticket.

## Read this first: one Vercel project, or one per client?

**One Vercel project cannot serve several client websites today. Each client
needs its own build and its own Vercel project (or at least its own deployment
with a different `CLIENT` build value).**

Proof, not a guess:

- `build-static.js:70-84` selects exactly one `clients/<slug>.json`, and
  `vercel.json:2` runs one build command with the default client `alder`. The
  page is baked per build: every business value is written into `dist/index.html`.
  `lib/client.js` reads the `CLIENT` env var, never the request `Host`.
- The API **does** resolve tenants by `Host` (`lib/tenant.js` against
  `businesses.site_host`), and the 2026-11-30 playbook dry run posted two leads
  with two `Host` values into the TEST project: each landed under its own
  business, with zero rows crossing. So alerts and lead storage are already
  multi-tenant; the **HTML page is not**.
- The dry run built the demo and a fake client into separate directories. The
  demo page contained only `Alder Roofing`; the fake client's page contained
  only its own name, with `index,follow` and a sitemap. A single deployment of
  either output serves that one client's copy to every host.
- The reusable multi-client architecture stays intact: `docs/MULTI_TENANT_DESIGN.md`
  §7 step 6 is the host-based page renderer that would make one project serve
  many clients. It is **not built**. Steps 1–5 there are also not built; today
  we use the manual one-build-per-client path described below.

Consequence: keep one Vercel project for the demo alias, and create a new
project for each paying client until the renderer ships. The shared Telegram
bot, Supabase database and Resend account can still serve all of them.

---

## Steps, in order

## Prospect samples: video first, URL after reply

Record a walkthrough from localhost and send the video first. No sample URL is
published until the prospect replies. Then create an unlisted sample only for
that prospect, with `clients/samples/<slug>.json`; build it using
`CLIENT=samples/<slug> npm run build` and check it using
`npm run client:check -- samples/<slug>`. The sample must have
`indexable: false`; the build rejects an indexable sample. An unlisted URL is
public to anyone who receives it, and no password gate is configured.

Approved owner wording: “prepared for you, not listed publicly, I take it down
after 7 days”. Do not claim secrecy, permanent erasure, bespoke design, or name
the page's source layout style.

Copy only the verified business name, public phone, address or area, and hours
from its public Google profile. Never copy Google photos or reviews. Keep all
other fields neutral or hidden, including ratings, review text, project photos,
credentials, founder details, and unverified claims. The default
`assets/images/og-image.jpg` carries Alder branding and claims; do not use it
for a sample. A non-indexable build omits canonical, Open Graph, and Twitter
tags, while indexable-client tags remain unchanged.

### Sample teardown after 7 days

1. Stop sending the URL and record the slug/project/deployment/domain only.
2. Vercel Dashboard → project → **Settings → General → Delete Project**.
   This removes the project, deployments, project env vars, and project domains.
   Verify its URL is unavailable. If the project stays, remove all deployments,
   project env vars, and domains manually.
3. TEST row: run `npm run offboard -- <slug>` with TEST credentials, review the
   dry-run counts, then run `npm run offboard -- <slug> --yes --confirm <slug>`
   against TEST. Production row: dry-run first with production credentials;
   after checking the slug and counts, run
   `npm run offboard -- <slug> --yes --confirm <slug> --i-know-this-is-prod`.
4. Remove `clients/samples/<slug>.json` and sample-only assets/build output.
5. Verify the old URL and database rows are gone. Git history/clones, cached
   pages/assets, provider logs/backups, and sent Telegram/email messages can
   survive; none can be recalled by this checklist.

The default OG image contains Alder branding and claims even though the
non-indexable page no longer emits social metadata. Other shared assets also
need review before any sample publication.

---

### 1. Gather the client's content
Collect: real photographs (hero, crew, before/after pairs), the hero video or
permission to reuse the shared one, the real phone number and calling code,
street address and opening hours, working area and base town, the Google review
URL, the owner's real email, reviewed Privacy and Terms URLs, and the logo/brand
colours if they differ. Have a lawyer approve the legal text first
(`docs/legal-drafts/`); never ship the drafts as they are.

**Verify:** you have a folder with every item named above and the legal pages
are reachable at their https URLs.

### 2. Create `clients/<slug>.json`
Copy `clients/alder.json` (or `clients/example.json`) to
`clients/<slug>.json`. The slug is lowercase letters, digits and hyphens.
Replace **every** value, not just the name: `biz.url`, `seoTitle`, `desc`,
`area`, `base`, `address`, `hours`, `keywords`, `ogImage`, `rating`, `reviews`,
`roofs`, `warranty`, `trust1`/`trust2`, the four social URLs, `phone`, `email`,
`founder`, the `copy` blocks (especially `aboutSignature`), `domain`, `vercelProdHost`,
`lastmod`, optional `sender`, and `legal.privacy` / `legal.terms`. Set
`"demo": false`, `"indexable": true`, `"demoValues": []` and `ownerEmail`.
`biz.url` must equal `domain` (ignoring the trailing slash) or the canonical and
OG links point at another client.

Fill the renamed and newer groups too:

- `biz.brandAccent` (the suffix after the wordmark), `biz.schemaType`,
  `biz.serviceCatalogName`, `biz.category`, `biz.locale`, `biz.themeColor`,
  `biz.manifestLang`,
  `biz.manifestCategories`, `biz.storageKeyPrefix`. `aboutSignature` should read
  `{{founder}} {{brand}}` so the founder slot has one source of truth.
- `copy.*` uses section prefixes (`about`, `ba`, `cta`, `faq`, `footer`, `form`,
  `hero`, `how`, `nav`, `preloader`, `projects`, `reviews`, `services`,
  `stat1..4`). The old numbered names (`misc1..5`, `hero1..5`, `services3/5/7/9`,
  `footer9..12`, `reviews1..5`, `faq1..9`) are gone. `btnEstimateIcon`,
  `btnInspectionIcon` and `btnProjectsIcon` take `left`, `right` or `none`.
  Each stat has `statNPrefix`, `statNValue`, `statNSuffix`, `statNDec`,
  `statNLabel`. See `lib/client-schema.js` for the full key list.
- `mail.*`: all fourteen labels (`serviceReplacement`, `serviceStorm`,
  `serviceRepair`, `serviceInspection`, `homeHouse`, `homeMulti`,
  `homeCommercial`, `homeOther`, `timingAsap`, `timingMonth`, `timingQuarter`,
  `timingPlanning`, `ageLabel`, `emailSubject`) must be non-empty. They drive
  the email rows and the customer's prefilled mailto subject.
- `logo` is the brand mark: `{ "type": "svg", "viewBox": "0 0 512 512", "svg": "..." }` with fixed shape tags, or `{ "type": "image", "src": "assets/..." }`. Colours use `currentColor` or `var(--accent)`. Omit it to render no mark.
- `logo` is the brand mark: `{ "type": "svg", "viewBox": "0 0 512 512", "svg": "..." }` with fixed shape tags, or `{ "type": "image", "src": "assets/..." }`. Colours use `currentColor` or `var(--accent)`. Omit it to render no mark.
- `lists.footerAbout` and `lists.footerServices` are arrays of `{ label, href }`;
  `href` may only be `#about`, `#how-we-work`, `#projects`, `#reviews`, `#faq`
  or `#services`. `lists.offers` is an array of service names for the JSON-LD
  catalog. `lists.footerContact` is an array of `{ label, value, href?, icon? }`
  for the fourth footer column: `href` may be `tel:`, `mailto:` or `https://`,
  `icon` is one of `phone`, `arrow-right`, `arrow-up-right`, `mail`, `calendar`,
  `none`, and the whole column disappears when the array is empty. A non-demo
  client needs at least one contact item. A client may have more or fewer items
  than the demo.
- `social` is optional: an array of `{ platform, url, label }` with platform
  `facebook`, `instagram` or `google`. It changes the icon count and the
  structured-data `sameAs`. Leave it out to keep the legacy `biz.facebook`,
  `biz.instagram`, `biz.google` slots. `biz.youtube` feeds `sameAs` only.
- `assets` is optional: an object mapping an old `assets/...` path to the
  client's own `assets/...` path. It rewrites the markup and the inline video
  TIERS, so a renamed hero clip still plays.
- Ask a lawyer to approve `copy.formConsentLine` and `copy.footerCopyright`
  before launch. The © year is computed; never hardcode it.

**Verify:** `npm run client:check -- <slug>` prints `ok:` and exits 0. A copied
demo file fails here with named lines; this is the gate that caught the demo
canonical and the 555 phone during the dry run.

### 3. Run the lint again after any edit
`npm run client:check -- <slug>` is also run automatically by the Astro
prebuild gate (`scripts/check-client-build.mjs`) for the selected `CLIENT`
on every `npm run build`, so a bad file cannot produce a half-built site.
An indexable build also fails there without a real `SITE_URL` origin.

**Verify:** both the direct command and `CLIENT=<slug> npm run build` pass.

### 4. Add the business row
Supabase dashboard → production project → SQL Editor → run an insert into
`public.businesses` with the client's `slug`, `name`, `status` `active`,
`timezone`, `owner_email`, `google_review_url` and **`site_host`** (the exact
Host the site will be served on: lowercase, no scheme, no port, no trailing
dot). Never insert through the anon key or a browser.

**Verify:** `select slug,status,site_host,owner_email from public.businesses
where slug = '<slug>';` returns one `active` row. A client without `site_host`
is never served and its form fails closed with 404.

### 5. The business buys its own domain

The business buys, renews and owns the domain at a registrar of its choice. We
never buy or renew a domain for a business. Ask only for the domain name and
the registrar's name, then send the DNS records for the client to add
themselves. **Never ask for their registrar password.** See
`docs/legal-drafts/domain-guide-for-clients.md` and the decision record in
`docs/ONBOARDING_FLOW.md`. Keep the site on the temporary address with
`indexable: false` until the domain is connected.

**Verify:** you have the exact domain name and registrar name, and the client
has confirmed they can add DNS records at their registrar.

### 6. Create or reuse the Vercel project, attach the domain and DNS
Vercel dashboard → **Add New → Project** → import `AbdallahIsDev/alder` → set
the framework build command to `npm run build` with `CLIENT=<slug>` as a
build-time environment variable (and `SITE_URL` set to the client's public
origin — required for an indexable build). Output directory stays `dist`.
Do **not** link a new project while probing the CLI: `vercel dev` in an
unlinked directory creates a project and gives `.env` precedence. In the
project: **Settings → Environment Variables**, set every name in
`SESSION_HANDOFF.md` §3 for **Production and Preview**. Then **Settings →
Domains → Add**, enter `<client-domain>`, and add the DNS records Vercel prints
at the registrar. Upgrade the team to **Vercel Pro** before taking money:
Hobby is non-commercial under Vercel's terms.

**Verify:** the Domains page shows the domain as valid with a certificate, and
`https://<client-domain>/` resolves to this project, not the demo.

### 7. Set the build client and deploy
`CLIENT=<slug> npm run build` (Astro) writes every page to `dist/` with
directory URLs, plus `robots.txt`, `site.webmanifest` and — for an
indexable client only — a real `sitemap.xml`.
Commit nothing from `dist/`. Then deploy the project (push the configured
branch or use the dashboard deployment).

**Verify:** `dist/index.html` contains the client's name, no other client's
name, `content="index,follow"`, and a sitemap exists. On the live URL: no
console errors, no `.dbg` panel, and `curl -sI https://<client-domain>/` shows
no `X-Robots-Tag`. If the client is not live yet, keep `indexable: false` and
rebuild with `true` on go-live day.

### 8. Bind the owner's Telegram
From a shell with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the
**production** project: `npm run bind -- <slug>`. Send the printed deep link
privately to the owner; they tap it and press Start. One Telegram account
belongs to one business only. Bind extra phones with the owner's `/invite`;
never share a bind code in a group or screenshot.

**Verify:** operator chat `/businesses` → the client's screen says
`Telegram: Connected` with the right phone count. If the bind was never
claimed, the owner sees a `tg_failed` event; mint a new code.

### 9. Send a test lead
`node scripts/send-test-lead.mjs <slug> --email <a-real-inbox-you-control>
--phone <real-number> --yes --url https://<client-domain>` sends one clearly
labelled real lead through the deployed endpoint. Use an inbox you control: the
auto-reply goes there.

**Verify:** the success screen appears; one row in `leads` has the phone in
E.164; the owner gets the Telegram alert and "New estimate request" email; the
test inbox gets the auto-reply with one "Share your feedback" link. Check
`/api/health` with `x-health-secret`: `last_24h.created` and `tg_sent` are at
least 1. Delete the test lead afterwards with `npm run delete:lead -- <id>
--yes --confirm <id> --i-know-this-is-prod`.

### 10. Turn on billing
The business must be `active` (a `demo` row is never billed). Operator chat
`/businesses` → open the client → **Extend 30 days** → **Confirm**. Money is
recorded by hand; the system does not see payments.

**Verify:** the screen reads `Paid until: <date>`. A double tap says
`Already extended.` and changes nothing.

### 11. Calendar reminders
Put the date minus three days in your own calendar for the first cycle, and a
monthly reminder for every cycle after that. Compare with the reminder the
system sends.

**Verify:** the operator chat receives `Billing today` on the reminder day;
if it says `Notice not delivered`, contact the client yourself.

### 12. Support channel
The support address in `lib/lifecycle-config.js` is the single source of truth
for every notice's **Contact support** link; `OPERATOR_EMAIL` is the Reply-To
and the daily-alarm fallback. Confirm both are the channels a person reads.

**Verify:** tap **Contact support** in a TEST notice and reply to a TEST email;
both reach you. Run `npm run tg:commands` after any deploy that changes a
command, then `npm run tg:commands:info` → "up to date".

---

## What the dry run found (2026-11-30, TEST project only)

A fake client was onboarded end to end on localhost with the TEST database:
lint passed, both builds were clean and isolated, a bind code claimed once,
a test lead was stored under the new business with 3 Telegram and 2 email fake
requests, and a lead posted to the demo host stayed under the demo business.
One step failed on the first pass: copying the demo file left the demo
`biz.url`, `seoTitle` and canonical in the "new" client's page. The linter now
refuses a `biz.url` that disagrees with `domain` and any demo host/name in the
file; step 2 above names those values. All fake rows, files and chats were
deleted; the TEST counts returned exactly to baseline (2 businesses, 1 lead,
0 chats, 25 events). No production writes were made.

## Multi-page client (added 2026-12-04)

One client file, one content set and one image folder produce the whole site. The steps, in order:

1. Copy `clients/example.json` to `clients/<slug>.json`. Set `contentSet` (today `roofing`), the domain and the owner email.
2. Turn pages on or off in `pages`. Pages with no content stay off; the build refuses a page that is on with nothing in it.
3. Fill `services` (2–4 process steps each, price factors as words only), `projects`, `reviews` (only real, sourced reviews,
   with a source label), `faqGroups`, `serviceAreas`, `openingHours`, `contact`, `about`.
4. Fill `legal.*` from the business's real details: business name, operator name, postal address, email, effective date,
   governing law. Leave `legal.privacy` and `legal.terms` blank to use the built pages.
5. Put real images in `assets/images` (or the client's image paths). A missing image shows a plain cream block, with no text.
6. Run `npm run client:check -- <slug>`. Fix every named problem. Demo values and sample text must be removed.
7. Run `npm run build` for the client. Check the URL list, the sitemap (indexable clients only) and the 404 page.
8. Have the lawyer review the Privacy and Terms text (see `docs/legal-drafts/LAWYER_REVIEW.md`) before launch.

**Time estimate (not measured on a real client).** For a client whose copy, photos and details already exist: about 3 to 5
hours of operator time for steps 1–7. Add time for writing copy (the content set is neutral; a real client usually needs
its own), for photographing projects, and for the lawyer's review, which is outside the operator's control.
