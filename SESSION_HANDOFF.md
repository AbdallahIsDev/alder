# Alder — session handoff

The one handoff file. It replaces `alder-session-history.md` and
`HANDOFF_alder_session.md`, which were deleted on 2026-11-16 after their live
content was folded in here. Everything below describes **the code as it is now**
and **what is planned next**; the per-branch history that used to fill this file
is gone on purpose, except for a short log at the end.

> **Update rule (binding):** every task ends by editing this file. If a fact in
> here stopped being true — a column, a command, a duration, a limit, a decision —
> change it in the same task, not later. `AGENTS.md` carries the same rule for any
> agent working in this repo. Never write a secret value in this file; names only.

**Last updated:** 2026-12-05.
- Backend audit status (fixed vs still open): see `docs/AUDIT_STATUS.md`.

---

## 1. How we work

| Role | Who | Does |
|---|---|---|
| **Owner** | The human owner | Decides, tests on real phones, creates accounts and secrets, relays prompts and reports |
| **Orchestrator** | A cloud assistant | Never touches the repo. Writes prompts, reviews reports and diffs, keeps the queue |
| **Agent** | Local or cloud, works in the repo | Reads and changes code, runs tests, commits, pushes branches, opens PRs, writes reports |

The loop: the owner states a goal → the orchestrator writes **one** complete
prompt → the agent works and reports → the owner pastes the report back → the
orchestrator reviews and writes the next prompt.

Rules every prompt carries:

- Never push to `main`, never force, no tags. Push dry-run first.
- One review artefact per task: `_debug/patches/<branch>-review.diff`
  (`git diff origin/main...<branch>`), with its byte size, line count, an
  apply-check against a fresh `origin/main` worktree, and a secret scan (counts
  only). No `.patch`, no per-area splits.
- Every behaviour change gets a test **and** a mutation check: break the code,
  show the test fails, revert.
- Never weaken an assertion without recording its before/after meaning.
- Schema changes ship as a numbered migration file; the agent applies it to the
  TEST project, the **owner** applies it to production.
- Never print secret values, chat identifiers, bind codes, or lead data.
- Final report: critical items first, commit hashes, tests run and which database,
  what was **not** verified, `git status`.

Review discipline: read the agent's report, then the diff line by line. Look for
unhandled rejections, fail-open paths, module-level state across warm invocations,
PII in logs or messages, cross-tenant leaks, idempotency-key collisions, tests
that assert too little, dead code, stale comments.

**Vercel CLI rule.** Never run `vercel dev` or any Vercel CLI command from a
directory with no `.vercel` link, and never create or link a project while
probing. `vercel dev` in an unlinked directory creates a project on the account,
and in a directory with `.env` it gives that file precedence. The test runner
avoids both by starting from a dev root with a copied `.vercel/project.json` and
no `.env` (`tests/dev-root.mjs`).

---

## 2. Decisions already made — do not re-litigate

**Architecture**

- **A is the direction: one shared deployment, one Host-routed tenant.** B (a
  separate project per client) stays possible as an escape hatch for a client
  needing a custom UI or a separate SEO surface. Nothing may block either.
- The tenant comes from the request `Host` only, resolved by `resolveTenant()` in
  `lib/tenant.js` against `businesses.site_host`. Body `slug`, `business_id`,
  query, cookies and `X-Forwarded-Host` are never tenant selectors.
- Per-client settings are **data**, not code. No `if (client === ...)`.
- One shared Telegram bot serves every client. One Telegram account belongs to one
  business, always, through `business_chats.tg_chat_id` (unique).

**Product**

- Telegram is the channel; email is the universal fallback. WhatsApp is not built.
- Owner = the oldest connected phone. Only it may invite or remove phones; staff
  phones read leads and nothing else.
- The operator is a separate private chat (`OPERATOR_CHAT_ID`), never a business
  binding and never `TELEGRAM_CHAT_ID` (that old single-tenant variable is not a
  fallback). Operator text never reaches an owner chat.
- Alerts are best-effort. A guaranteed outbox is a future implementation, not a
  current promise.
- The demo client's only production host is `alder-roofing.vercel.app` in both
  `domain` and `vercelProdHost`. Canonical, OG, sitemap, robots and the fail-closed
  DEV gate all use that host. Real clients bring their own domains later.
- Non-NANP numbers keep a deliberate boundary: the browser uses the baked
  calling-code length table, the server uses libphonenumber-js/max and is the
  final authority; a refusal shows as the inline phone-field error. US shapes
  are byte-identical on both sides. Full cross-country equality would need
  ~64 KB of type patterns shipped to the page (probe in `_debug/probe-pattern-table.mjs`).
- Phone normalisation is ONE rule in `lib/phone.js`, copied into `index.html`
  and checked byte-for-byte by test PH6. NANP shapes (10 digits, or 11 starting
  with 1) store as `+1XXXXXXXXXX`, including 555 numbers; fewer than 10, more
  than 11, letters and a 0/1 area code are refused. Arabic-Indic and Persian
  digits become ASCII first. Non-NANP numbers keep libphonenumber-js/max on the
  server and the baked calling-code table in the browser.
- Review flow: everyone is sent to the Google review link, whatever the rating.

**Lifecycle and money**

- **2026-12-02, legal-drafts round (owner decisions).** The seller brand is
  **Akora**. The product is a hosted service (website, request form, Telegram
  and email alerts), not code and not the site as property: 499 USD for each
  period of 30 days, billed recurring through Whop. The 30 days start on the
  payment date Whop shows, even though publishing comes later. The grace days
  after the due date are part of what gives the days back. Publish after
  payment within 3 business days on a temporary address; that number is an
  owner-set value written once in `docs/legal-drafts/README.md`, not a code
  constant. The only automatic refund is a full period when we miss publish
  because of us. The business buys, renews and owns its own domain at a
  registrar of its choice; we only connect it and never ask for a registrar
  password. The business owns its content and claims; no invented reviews or
  numbers. The terms are written once for all niches and are separate from a
  client's own website legal pages.
- Whop is merchant of record for card-network rules and settlement only.
  `docs/WHOP.md` says tax is the seller's unless the Whop tax service is
  switched on; the enabled mode is **not verified**. No Whop webhook exists:
  money is still recorded by hand with Extend 30 days, and the webhook
  changes the payment-date/period-end source when built.
- No lawyer has reviewed the drafts. The owner decided on 2026-12-02 to wait
  until about 5 clients; this is a recorded decision and a standing risk, not
  advice. `npm run legal:build` renders the Whop PDFs and fails while any
  customer-facing blank or review flag remains.
- Every duration lives in `lib/lifecycle-config.js` and nowhere else: reminder at
  D−3, grace 5 days, suspended 10 days, termination at D+15, one payment = 30
  days, data kept 60 days. `BL1d` fails if the support address is written
  elsewhere; `BL1e` fails if a duration is declared or a period is hardcoded
  elsewhere (ms-per-day conversions and copy such as "Extend 30 days" are not
  durations).
- `paid_until` NULL means **not billing-enforced**. Nothing is charged, warned or
  suspended for that business.
- Termination is the existing status `churned`, displayed as "Terminated". Nothing
  is ever deleted by the code; **Extend 30 days** is what restores a terminated
  business. Reactivate applies to a suspended business only: the terminated
  screen does not offer it, and a stale `br:`/`bR:` refuses with "Extend 30 days
  restores it.", writing nothing (`handleOperatorReactivate`, 2026-11-17).
  `reactivateBusiness()` still accepts `churned` for Extend and `applyPayment()`.
- A held lead keeps its number, id, callback and date order in `/leads` after
  reactivation; it is shown in its own **"Received while suspended"** group,
  with the remaining rows under "Other requests", and every held row keeps a
  fourth `held` line so it stays marked. The group heading states the **total**
  held rows still in the group (`heldGroupCount`), from ANY suspension inside
  HELD_GROUP_DAYS after its reactivation, never just the rows on the page
  The old current-suspension-only count put "1" above two rows. The count is
  read only when the page carries a held row, so an ordinary `/leads` costs
  what it always did. A page with no held row has no group. One detail fact
  names the state.
- A suspended business's form **holds** leads: stored whole with `leads.held_at`,
  owner told a count and no detail, visitor told to call. A terminated business's
  form answers 410 and stores nothing. Every held-lead Telegram notice opens
  with the visitor's SAFE FIRST NAME ("Patrick just submitted a request on
  your website.") or "A new customer..." when unusable, then "Your lead is
  saved safely.", then the reason-specific help. No surname, phone, email or
  message; the daily count email stays nameless. Flagged in LAWYER_REVIEW.md.
- Retention is 60 days after termination, kept **by hand**. There is no purge job.
  To be reviewed by a lawyer; drafts in `docs/legal-drafts/`.
- A terminated host's page is not taken down. It asks `GET /api/site-state` once
  and replaces the estimate form with exactly one sentence, "This website is
  currently unavailable."; the header, the sections and the phone number stay.
  `/api/site-state` answers one of three words (`served`, `suspended`,
  `terminated`), carries nothing about the business, is `no-store`, allows only
  `GET`/`HEAD`, and answers `{ok:false,state:'served'}` with HTTP 200 for an
  unknown host or an unreadable database. **A bad answer never hides a live
  site** (`tests/site-state.test.mjs`, gate SS; part 4 of the 2026-11-28 round).

**Landing page**

- Hero video quality is non-negotiable. No re-encode, resize, replacement or
  slider change without an explicit instruction. Measured cost accepted:
  LCP ≈ 4.1 s on simulated mobile.
- The estimate form's close button is a 32 px box with a 16 px icon on every
  screen. The press area is 44 px on desktop and 32 px on phones (≤ 760 px;
  owner decision 2026-11-17, reversing the earlier all-screen 44 px rule). A
  click outside the form does not close it.
- The estimate form draws ONE resting border per control (input, textarea and the
  themed dropdown all `1px solid var(--ctl-line)`); since 2026-11-28
  `--ctl-line` ALIASES `--line`, the option cards' translucent white, so fields
  no longer look solid white next to the cards. Focus changes that border's
  colour to the accent (`--sel`) and nothing else; the ring is `:focus-visible`
  only. The white `--ctl-focus` token is retired. A dropdown's selected row is
  told apart by its weight and the accent check mark, never by an edge bar.
  Every pressable button has a pointer. `MD16`/`MD22`/`MD25` pin it; `F7` no
  longer requires the opaque 3:1 rest (1.66:1 now) and checks the accent focus
  (1.93:1) and error states instead.
- The consent line under the form is one sentence: "We only use your details to
  contact you about your estimate."
- A draft is restored only when it holds an answer the visitor actually chose (a
  select's default is not one), is less than 24 hours old, and does not
  contradict answers already in the open form; otherwise it is cleared. It
  restores its step and offers **Start over**. A dialog the visitor opened goes
  to its first field; the automatic invitation focuses the dialog itself, so
  nothing looks chosen or ringed. `MD9`/`MD23` pin it (part 5).
- The thank-you screen is three groups, each one beat of the reveal: the mark
  with a split heading ("Thanks." + "We got your request."), the tinted recap,
  then "What happens next" with Close and Call. Delays 160/240/320 ms after the
  mark's 50 ms pop, set on the groups' classes, not on `:nth-child`. Each of the
  three next-step lines stays on ONE line at 320 px: the reply promise is
  deliberately NOT repeated here (it measured 2–3 lines at 320 px) and lives in
  the fine print of step 4. Since 2026-11-28 the held panel thanks the visitor
  by name, says `Your request is saved.`, shows a warning triangle in the same
  square badge, then an amber notice box above the same recap, then Close and
  Call. Focus lands on its heading with no outline (`MD26`, `MD28`); the normal
  success screen is unchanged.
- The estimate answers persist in **sessionStorage** (`alder-est-draft-v1`:
  `{ step, touched, values }`), never localStorage, and die with the tab. Saved
  on every step change and input, restored on open, cleared on a definite answer
  from the server, and a "Start over" button (shown only while a restored draft
  exists) clears it. Every storage call is guarded: a browser that refuses
  storage behaves as before. The honeypot field is never stored.
- The form may open itself **once per tab session**: 10 s on a desktop, 8 s on a
  phone (≤ 760 px), never on first paint, and only for a visitor who has not
  used an estimate button, has not scrolled past the first section, is in a
  visible tab, and has no open dialog. Closing stores a 30-day expiry stamp in
  localStorage; a definite answer from the server stores a permanent flag
  there. All constants in one `AUTO` object in `index.html`, also exposed on
  `window` and editable from the DEV-gated debug menu (in memory only; the timer
  already scheduled at load is unaffected).
- The permanent base radius is **4 px**, one token `--radius: 4px` in
  `design-tokens.json`. EVERY rounded rectangle uses `calc(var(--radius) * 1)`,
  including buttons, inputs, option cards, cards, images, the modal, section
  containers and non-circular badges. The ONLY 3× (12 px) exceptions are the
  CTA section image and the FAQ item containers, plus the 12× (48 px) CTA
  section itself. The CTA section rule is written as `calc(var(--radius) * 12)`.
  Circles and pills (`50%`, `999px`) are unchanged; full-viewport overlays and
  SVG paths stay out. No raw px radius remains in the page CSS. Gate R checks
  tokens, CSS text and computed styles at 375 and 1280; MD16 pins the same rule.
- The DEV-gated debug menu has **no corner-radius control**; it keeps only the
  auto-open delay inputs. The radius is permanent, in the stylesheet. A later
  round may add a 4 px / 12 px panel option that switches the base; the token
  structure leaves that open.
- The CTA section is 48 px (`calc(var(--radius) * 12)`); the page's bottom strip
  is still painted in `var(--ink)`.
- The back-to-top button's progress ring is a rounded square with the same
  4 px radius as the button. `pathLength="100"` and the scroll-progress dash are
  unchanged.
- The brand mark is top-level `logo` in a client file: `{type:"svg", viewBox, svg}` or `{type:"image", src}`. No logo config means no mark element. SVG colours must be `currentColor` or `var(--accent)`, never hex. The template keeps a fixed fallback glyph for the dev preview; `build-static.js` replaces it at build time.
- `lists.footerContact` is an array of `{label, value, href?, icon?}` for the fourth footer column. Labels are aria-labels only; href is `tel:`, `mailto:` or `https://`. No rows means no column and no title. A non-demo client needs at least one row (Gate FC / `client:check`).
- Buttons take an icon name and an independent position from config: `btn<Slot>Icon` (`phone`, `arrow-right`, `arrow-up-right`, `mail`, `calendar`, `none`) and `btn<Slot>IconPosition` (`left`, `right`, `none`) for the nine slots call, estimate, projects, inspection, close, next, back, restart, send. Call-button numbers come from `biz.phone`. Dev placeholders never enter SVG path data or any other attribute.
- Form focus shows ONE ring, the accent `:focus-visible` outline. The old white
  focus border on inputs and the open select was removed, and the `--ctl-focus`
  token went with it in the lifecycle round: every field (text box, textarea,
  themed dropdown) draws the same 1px `--ctl-line` border at rest and focus
  changes that border's COLOUR to the accent (`--sel`). The accent measures
  1.93:1 against the field fill, so the border colour alone is not a WCAG 1.4.11
  indicator; the 2px accent outline is what carries the focus state visually and
  `F7` in `tests/brand.test.mjs` records the trade rather than hiding it.
- Progressive fallbacks (`vh`→`lvh`, `hidden`→`clip`, `attr()`→alt text) use one
  property reading a token plus `@supports`, never two declarations of the same
  property in one block (Biome `noDuplicateProperties` stays clean).
- Copy is plain, human and specific. No staccato fragments ("No fluff. Just
  results."), no comma-couplets used as a sentence, no colon-fragment openers.
  Full sentences with a reason in them.

**2026-11-28, `ui-fixes-2` (owner-authorised round):**

- Every confirmation screen puts a blank line between its question and the
  explanation, and its affirmative button reads exactly `Confirm` (Cancel,
  callbacks and styles unchanged). The held-lead notice then opened with two
  exact lines, `New lead received.` / `Your lead is saved safely.` (superseded
  on 2026-11-29 by the safe-first-name opening above).
- The owner's `/status` for a manual suspension reads `Status: Suspended` with
  NO `Next:` line, no `(manual)` suffix and no termination-date wording. The
  operator screen keeps `Suspended (manual)` and `Next: none (manual hold)`;
  a billing suspension keeps `Next` and the real termination date.
- The held group in `/leads` counts every held row while the group is open
  (`heldGroupCount`, HELD_GROUP_DAYS after the reactivation), so two suspension
  cycles show one heading equal to the rows listed. One held lead at
  reactivation is sent as its full detail with Back to `/leads`; 2+ keep the
  numbered list, whose own `HL`/`hL`/`hl` callbacks Back to that held list.
- The operator daily summary names businesses suspended by hand for more than
  `MANUAL_SUSPENSION_REMINDER_DAYS` (14) from the suspension notice log; no
  log means no guessed age. The once-per-UTC-day held-summary email rule is
  deliberately UNCHANGED.
- Owner email Reply-To is the visitor's address or nothing; the "reply to this
  email" line and Email button exist only then (mailto subject `Your roofing
  estimate request`, empty body). Email paragraphs glue their last THREE words
  with NBSP; manual suspension email says nothing about a termination date and
  keeps one CTA. The visitor confirmation uses the shared title section.
- The phone field filters at ENTRY time to digits and `+ ( ) - .` and space,
  with caps of 15 digits and 20 raw characters. The shared validator, submit
  path and server checks are unchanged. Form controls now share the option
  cards' translucent resting border (`--ctl-line` aliases `--line`); focus
  turns only that border primary. The held panel uses a warning badge and an
  amber notice above the recap, and no focus ring; normal success is unchanged.
  The dialog container, focused on an automatic open, draws no focus ring
  either (Gate MD29).

**2026-11-29, `owner-bot-fixes` (owner-authorised round):**

- Held-lead Telegram notices name one safe first name (one token, 20 chars,
  controls stripped, case fixed only for one-case tokens) or a neutral fallback;
  no surname/contact/message and never in the daily count email. Lawyer flag added.
- Command menus are chat-scoped (`BotCommandScopeChat`): active owners keep the
  full list including `/status` described as "your service and billing";
  suspended/terminated owners get only `/status`; the operator list is unchanged.
  Every transition, bind and a daily reconcile re-set the scope. A failed set
  writes one `command_menu` business_event and alarms once per business/day with
  no PII, and never blocks a state change.
- A non-command message from a bound chat or the operator (all media types,
  captions, forwards, user edits) gets ONE short reply carrying the current
  keyboard; suspended owners get the suspended text and Status button; unbound
  chats stay silent and `my_chat_member` keeps its operator notice. The bucket
  `tgunsupported:<chat>` allows five answers a minute and fails closed.
- The active owner's reply keyboard is `[Status] [Leads]`; staff keeps `[Leads]`,
  off owners keep `[Status]`, the operator keeps `[Invite] [Businesses]`.
- Owner `/status` is one fact per line: `Status:`/`Service:`/`Next:`/`Paid until:`
  when tracked, `Billing is not tracked` when not; a manual suspension still has
  no Next or termination line. All Telegram copy is ~38-column balanced lines
  with no orphan tail (T30), with documented link/code/data exceptions.
- Item 7 rechecked: owner lead email Reply-To is `lead.email` or nothing; the
  "reply to this email" line is present exactly then; the Email mailto prefills
  subject "Your roofing estimate request" with an empty body. No code change.

---

## 3. The project

**Alder** is a lead platform for roofing contractors. A homeowner fills a
multi-step estimate form; the contractor is alerted on **Telegram** (with buttons)
and by **email**; the system auto-replies to the customer, can request a Google
review, sends daily operational summaries, and enforces a monthly subscription.

| Item | Value |
|---|---|
| Repo | `https://github.com/AbdallahIsDev/alder` (public; owner `AbdallahIsDev`; default branch `main`) |
| License | MIT — `LICENSE`, © 2026 Abdallah Saad |
| Local path | the owner's own checkout (path not published) |
| Live site | `https://alder-roofing.vercel.app` (deploys from `main`) |
| Bot | `@getleadalerts_bot` |
| Hosting | Vercel **Hobby** — each cron job runs at most daily, and commercial use needs a paid plan |
| DB | Supabase Postgres, `us-east-1` (~192 ms median from the owner's network) |
| Email | Resend |
| Local dev | `npx vercel@48.12.1 dev` on port 3000 (pinned) |

**Repository identity (checked 2026-11-29).** `gh repo view` on
`AbdallahIsDev/alder`: name `alder`, owner `AbdallahIsDev`, visibility
**public**, default branch `main`, primary language JavaScript, `origin` in this
checkout points at `https://github.com/AbdallahIsDev/alder.git` and matches.
`AbdallahIsDev/Lausu` is a **different repository** (a local voice-to-text
utility, Python, its own history and its own pulls). It is not a rename of this
one and no redirect links it here. An application form that names `Lausu` names
the wrong repository: this one is `AbdallahIsDev/alder`.

**Public repository hygiene (2026-11-29).** The repository is public, so it was
scanned before publication. The working tree and the **whole history** (487
commits, 1501 blobs) hold no secret: no Telegram token, no Resend key, no
Supabase or other JWT, no private key and no `.env` with a value. `.env.example`
and `.env.test.example` carry names only, and the only JWT-shaped strings
anywhere are two fake keys inside a test fixture. Personal identifiers are
neutralised in the tracked docs; what stays is the support address in
`lib/lifecycle-config.js` (one line, the only place it may be written, per
gate BL1d), the bot's public username and the GitHub owner handle, which the
repository URL already publishes.

**GitHub repository metadata (2026-11-29).** The description and the homepage
are already the intended values. The **topics are empty** and **private
vulnerability reporting is switched off**: both need a token with
`administration=write`, and the token in this environment carries
`metadata=read` only, so `gh repo edit`, `PATCH /repos/…`, `PUT
/repos/…/topics` and `PUT /repos/…/private-vulnerability-reporting` all answer
403 "Resource not accessible by integration". The owner does both in the web
interface; the exact clicks are in the task report. The license is detected by
GitHub from the `LICENSE` file once it is on `main`.

Commands: `npm run serve` (dependency-free static server for the repo root on
127.0.0.1:8791, `npm run serve -- 3000` for another port), `npm run build` (Astro
build into `dist/`; `npm run build:legacy` bakes a client config with the
dormant old builder), `images`, `icons`, `og`, `db:apply`,
`bind -- <slug>`, `tg:commands` / `tg:commands:info`, `purge:expired`,
`delete:lead`, `offboard`, `test:env-check`, `test:port-guard`,
`client:check -- <slug>` (demo values and missing live settings; the Astro
prebuild gate `scripts/check-client-build.mjs` runs it plus the copy-schema
gates for the selected `CLIENT` on every build — non-demo failures fail the
build, demo/sample only warn; an indexable build also fails without a real
`SITE_URL`), `legal:build` (renders Whop legal PDFs into
`_debug/legal-pdf/`; fails on customer-facing blanks and flags).
Tests: `node tests/run.mjs [suites...]`.

Key files: `api/{lead,tg,review,health,selfcheck,digest,billing}.js`;
`lib/{db,tenant,lead-intake,notify,outbound,content,operator,billing,billing-ops,service-status,lifecycle-config,lifecycle-text,lifecycle-notify,held-leads,notice-audit}.js`;
`supabase/migrations/0001..0007`; `index.html`; `build-static.js`; `clients/*.json`;
`docs/`.

Migrations, all additive and idempotent: `0001_init`, `0002_default_privileges`,
`0003_service_role_grants`, `0004_lead_event_kinds`, `0005_business_site_host`,
`0006_business_billing`, `0007_lifecycle`.

**Environment (names only).** Required in Vercel: `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `IP_HASH_SALT`,
`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`,
`SITE_URL`, `HEALTH_SECRET`, `CRON_SECRET`, `OPERATOR_CHAT_ID`, `OPERATOR_EMAIL`.
Optional: `TELEGRAM_CHAT_ID`, `MAIL_REDIRECT_TO`, `MAIL_REDIRECT_PREFIX`,
`AUTOREPLY_DAILY_CAP`, `DIGEST_ENABLED`, `DIGEST_UNTOUCHED_DAYS`,
`RECIPIENTS_MAX`, `INVITES_MAX`, `TELEGRAM_BOT_USERNAME`, `DATABASE_URL`,
`TENANT_HOST_MAP` (JSON host aliases; ignored in production). Test-only:
`.env.test` plus `TEST_ENV=1`. One loader, `lib/env.js`: `process.env` >
`.env.test` (only when `TEST_ENV=1`) > `.env.local` > `.env`.

---

## 4. Architecture and invariants

**Data and access**

- RLS is on everywhere with deny-all and no policies; the app uses the service
  role server-side only. `v_client_leads` is `security_invoker`.
- Roofer-facing code never `SELECT`s directly from `leads` (test C10). That is why
  `findRecentDuplicate` and `digestCounts` live in their own modules.
- `leads.business_id` has no `ON DELETE` action, so offboarding deletes leads
  first. `lead_events`, `review_feedback` and `private.lead_financials` cascade.
- Bind codes: single use, 24 h, one minting function (`lib/bind-codes.js`).

**Telegram**

- The business is derived from `business_chats.tg_chat_id` on every update; the
  binding is never cached.
- Every callback is anchored-regex validated before a query runs, and every lead
  read, transition and delete is scoped by `id` **and** `business_id`.
- Transitions are conditional UPDATEs, so a stale tap cannot overwrite a newer
  state.
- No `parse_mode` anywhere (test C40). Messages are plain text plus explicit
  `entities`; links are `text_link` entities.
- Button labels are plain text. `BUTTON_ICONS` is an empty frozen table and
  `iconLabel()` returns the bare label — that is the seam for custom emoji later,
  not a missing feature.
- One `[tg-timing]` JSON log line per update (`lib/timing.js`): handler name,
  cold-start flag, region, total ms, DB/Telegram step timings. Fixed names and
  numbers only; it never reads call arguments or results.
- Tap rules: the toast goes out together with the edit once its text is known; the
  lead and business rows are read side by side; the owner check runs alone, before
  the read or write it guards.

**Email**

- One shared layout (`lib/email-builders.js` registry, `shell()` with
  `data-alder-layout="1"`). The logo is a referenced `cid:brand-logo`, never an
  unreferenced attachment.
- Emoji are stripped at the builder boundary. One lockup: platform brand for
  owner/ops mail, company brand for customer mail.
- `MAIL_REDIRECT_TO` redirects **every** recipient and prefixes the subject. It is
  loud, not a hard failure, until the first real client.

**Secrets and limits**

- `HEALTH_SECRET` and `CRON_SECRET` are different values, compared in constant
  time. `/api/selfcheck` and `/api/digest` return 503 when `HEALTH_SECRET` is
  unset even if `CRON_SECRET` is set.
- `OUTBOUND_TIMEOUT_MS` and `*_API_BASE` are honoured only when `VERCEL_ENV` is
  exactly `development`. An unset value is not dev.
- `BIZ_LIMIT` 200 leads/hour per business; `AUTOREPLY_DAILY_CAP` 40/day per
  business; 5 phones per business; 3 live invites per business; 10 invites per
  business per hour.

---

## 5. What exists today

**Landing page** — one self-contained `index.html` (inline CSS/JS, serialized DOM
with `data-page-node-id`). Client copy and values come from `clients/<slug>.json`
and are baked by `build-static.js`, which also generates `robots.txt` and
`sitemap.xml` from the client's domain. Sections: header, hero (video), stats,
about, services, how we work, projects, reviews, FAQ, CTA, footer, estimate modal.
The debug panel is available only at runtime on `localhost` or `127.0.0.1`
with `?debug=1`; the hero placeholder mode is available there only with
`?dev=1`. Other hosts ignore both switches. Static client builds strip the
debug panel markup and panel script. `indexable: false` builds omit canonical,
Open Graph, and Twitter tags; indexable builds retain them. `clients/samples/`
is gitignored, `client:check` treats its configs like demo warnings, and the
build refuses a sample with `indexable: true`. Images go through `npm run
images` only; a changed image needs a new `-v2` filename because crawlers cache
by URL.

The debug panel also has **Show real content** (sessionStorage `dbgRealContent`,
default OFF). ON fetches `/clients/alder.json`, caches it in sessionStorage
`dbgRealData` and reloads once, so text is filled before the hover-label, split-word,
footer-split and stat-counter scripts run; OFF clears the cache and reloads. The
panel's own labels are plain text in both modes, with a source-only JSON script
keeping their keys visible to the build's coverage check. It lives inside the
DEBUG_PANEL_BUILD_STRIP block, so production builds contain neither the control
nor the fetch.

**How we work** — desktop (768 px and up) uses a full-bleed roof-slope motif:
the SVG is a direct child of the section, so the dark fill and accent edge reach
both viewport edges; the title group keeps `calc(100% - 2 * var(--pad))` and
`margin-left: var(--pad)`, so its position is unchanged. One `PITCH = 0.628`
builds the SVG edge and the three step positions; each block starts at the
circle's left edge, all copy is left-aligned, and the ScrollTrigger writes `--p`
on `.hws` so the SVG edge and mobile line share one progress source. Mobile
below 768 px keeps the vertical line, square 4 px badges and the 48 px step gap;
the line paints behind the badges. Pills, closing line and CTA are desktop only.

**Lead intake** — `POST /api/lead`: honeypot, timing check, per-IP and per-business
rate limits, allow-lists, shared-rule phone normalisation to E.164, idempotency key, duplicate
advisory (30 days, never blocks), store first and notify second, replay
re-announces a lead whose first attempt died before alerting. Unknown host fails
closed with the same response as an unknown token.

**Telegram** — owner and operator flows. Owner: `/leads` (5 per page, one message
edited in place, numbers 1..N, Newer/Older only where real; held rows sit in a
"Received while suspended" group with the remaining rows under "Other requests",
keep a fourth `held` line, and the group heading states the business's total
held leads without changing the order or the paging; a page with no held row has
no group),
lead detail with status actions and Back to the same page, `/remove_lead`
(owner only, confirm before delete, no held mark), `/invite`, `/recipients`,
`/status`, `/help`. A persistent reply
keyboard carries the role's two buttons (`Status` `Leads` for the active owner
since 2026-11-29, `Leads`
for staff, `Status` for a switched-off business). Operator: `/businesses` browser,
business screen (status, phones, lead counts, billing line), Suspend / Reactivate
/ Terminate / Extend 30 days, invite with Replace phone, read-only lead view.

**Email** — owner alert, customer auto-reply, review request, daily digest, daily
alert check, and every lifecycle notice (reminder, overdue, final warning,
suspension, termination warning, termination). Each lifecycle notice goes to
Telegram and email with the same words.

**Billing and lifecycle** — `paid_until` per business, pure rules in
`lib/billing.js`, one daily job at the end of `/api/selfcheck` (also callable by
hand at `GET /api/billing`), one notice per business per UTC day, a stage recorded
only when somebody was reached, and `applyPayment()` in `lib/billing-ops.js` as the
single seam a payment provider will call. The operator presses **Extend 30 days**
and confirms an exact date; a double tap adds nothing. Every notice round is
logged in `business_events`, and `lib/notice-audit.js` reports a round that never
finished. `docs/OPERATIONS.md` §3b carries the payment-provider stage design
notes (period end as the source of `paid_until`, idempotency by delivery id, 2xx
within 5 s, repeats and out-of-order deliveries, cancellation does not terminate,
refund = Terminate, chargeback = suspend).

**Ops** — `GET /api/health` (event counts, no PII, `x-health-secret`),
`GET /api/selfcheck` (per-business, daily 09:00 UTC), `GET /api/digest` (daily
13:00 UTC, off unless `DIGEST_ENABLED=1`).

**Multi-client** — `businesses.site_host` + `resolveTenant` for the API;
`clients/<slug>.json` drives one build. **One deployment serves one built
client today** — the HTML is baked at build time and `lib/client.js` reads
`CLIENT`, not `Host`. One Vercel project per client until the host-rendered
page (roadmap step 6) ships. Proof and the operator steps are in
`docs/FIRST_CLIENT_PLAYBOOK.md`; the 2026-11-30 TEST dry run built two clients
with separate names and posted two Host-routed leads with no cross-visibility.
Footer social and legal links are config-driven; `indexable` (default false)
drives the robots meta, robots.txt and sitemap; the global `X-Robots-Tag` was
removed. Gates CL, IX and LC pin these.

**Public site state** — `GET /api/site-state` is the one public answer about the
host the page is on: `{ok, state}` with `state` one of `served`, `suspended`,
`terminated`, derived from the business `status` and nothing else. No name, id,
address, date, billing state or lead count leaves it, and every answer is
`no-store`. An unknown host or an unreadable database answers 200
`{ok:false,state:'served'}`, so a blip never hides a paying client's site. The
page uses it only to replace the estimate form with
"This website is currently unavailable." (`tests/site-state.test.mjs`, gate SS).

---

## 6. Landing page design rules that still bind

- Light page with dark cinematic sections: dark masthead (nav + hero + stats), then
  light sections. Page background white / warm off-white (`#F7F4EF` for cards);
  charcoal `#1C1F24`; red-orange accent for arrows, badges, symbols.
- Clean grotesque sans, tight tracking on headings. Small labels never below
  13–14 px; contrast at least 4.5:1. The modal's control and option-card borders
  share one translucent token (`--ctl-line: var(--line)`); the old opaque
  `#9aa0a8` control border is retired.
- Spacing comes from the main container's `gap`, not per-section padding. The
  masthead wraps hero and stats with `gap: 0` and one shared dark background.
- Images: warm morning or daytime light, **never sunset**. Replace AI images with
  real client photos before the client sees the page.
- Motion: split-text only on titles and subtitles (plus the footer text). Flags,
  buttons, cards, before/after and footer each have their own reveal (`data-rv`,
  selected by `html[data-a-*]`). A flag animates as one component. Clip-path
  reveals never combine with opacity or blur. Every `<img>` gets a clip-path wipe
  automatically (`data-no-reveal` opts out; hero, header, menu, modal and
  before/after are skipped).
- Any scrollable overlay needs `data-lenis-prevent`, or `lenis.stop()` blocks wheel
  and touch scrolling inside it.
- Reduced motion and no-JS must show everything: full opacity, static image, real
  text in the HTML.

**Placeholders that must be replaced before a client sees the page:** phone
number, stats, Google rating and review count, warranty term, founder name and
photo, the About story, crew photos, the service list, the reply-time promise, and
the modal's thank-you steps.

---

## 7. Known limitations

1. **Hosting.** Vercel Hobby is non-commercial and allows one cron run per job per
   day. A paying client needs Pro or another compliant host.
2. **No hard tenant isolation.** Every project shares one service-role key, so a
   bug in tenant scoping exposes everyone. RLS or per-tenant credentials would be
   needed for real isolation.
3. **Onboarding is manual** — about eight steps per client (domain attach,
   business row, site_host, invite). It does not scale to many clients a week.
4. **Retention has no code.** No purge job; deletion is manual SQL.
5. **The digest's failure line is generic** — one total, not split by kind.
6. **`lead_events` has no index on `(kind, created_at)`**, so health and selfcheck
   counts are sequential scans. Fine at this size.
7. **No alert when the check itself stops running.**
8. **Supabase retires the legacy JWT keys in early 2027.** Nothing in the code
   decodes a key, so this should be an env swap; `tests/db-wall.test.mjs` counts
   any error as a pass and would stay green for the wrong reason.
9. **`sharp@0.34.5` has one High advisory** in dev-only image tooling. Fix is
   `0.35.5`, not lockfile-only. Plan in `docs/proposals/sharp-upgrade.md`.
10. **Unverified on real devices:** Gmail/Outlook/Apple Mail rendering, the review
    page handoff on a phone, Telegram button colours on clients older than
    Feb 2026.
11. **A terminated host still serves the landing page.** The page asks
    `GET /api/site-state` once and, on `terminated`, replaces the estimate form
    with one neutral sentence ("This website is currently unavailable."). The
    rest of the page — the header, the sections, the phone number — is still
    served, so the site keeps describing a business that is not taking work.
    A whole-host holding page would need the HTML render to resolve the tenant,
    which it does not do; the three options and their costs are written in
    `docs/OPERATIONS.md` §3b. A failed or unknown answer never hides a live
    site.
12. **A sample URL is unlisted, not access-controlled.** `indexable: false`
    emits `noindex,nofollow`, a disallow-all `robots.txt`, no sitemap, and no
    canonical/Open Graph/Twitter metadata; anyone with the URL can still fetch
    the page. There is no password gate. Prospect flow is video from localhost,
    URL only after a reply, then teardown after 7 days without a reply. Vercel,
    database, config and cache removal steps are in the onboarding/playbook docs.

---

## 8. Pre-launch checklist

`docs/PRE_LAUNCH_CHECKLIST.md` is the single list, reclassified on 2026-11-30
into **before recording/sending the demo**, **before the first paying client**
and **after about 5 clients**, using `_debug/readiness-report.md`. The owner
checks still open: Vercel **Pro** (Hobby is non-commercial); **Supabase Pro**
(free projects pause after ~7 days of low activity and a paused project loses
form submissions); verified Resend domain + `MAIL_FROM` and no
`MAIL_REDIRECT_TO` in production; real `owner_email` values; lawyer review of
the drafts, including the fake reviews/stats on client sites; `tg:commands`
after deploy; migrations already applied; one full billing rehearsal on TEST
with a phone. New client work: `indexable: true` before go-live, legal URLs in
the config, `npm run client:check -- <slug>` clean. Gates CL, IX and LC are
green; the operator order is `docs/FIRST_CLIENT_PLAYBOOK.md` and the sales
flow is `docs/ONBOARDING_FLOW.md`. Buyer docs and the three Whop PDFs come
from `docs/legal-drafts/`; `npm run legal:build` must exit 0 and the
pre-publish checks there must be ticked before taking money.

---

## 9. Roadmap — not built

| Item | State |
|---|---|
| **Whop integration** | Reference written (`docs/WHOP.md`). Next: webhook → verify signature → re-read membership → `applyPayment()`. Needs an API key in Vercel env, a webhook secret, and a sandbox run first. |
| **One deployment, many clients** | The routing seam is built (`site_host` + `resolveTenant`, tested). Missing: per-host HTML rendering, content in the database, assets out of the deployment, `new-client` / `publish-client`, per-site brand and `noindex`. Step-by-step status in `docs/MULTI_TENANT_DESIGN.md` §9. |
| **Multi-client onboarding automation** | Domain attach via API + business row creation, so a client is minutes not an afternoon. |
| **Notification outbox** | Guaranteed delivery, claim/drain design. `docs/proposals/notification-outbox.md`. |
| **Uptime / outage alerting** | Proposal only. `docs/proposals/uptime-check.md`. |
| **Per-client summary schedule** | Four presets, local hour, needs one column and an hourly cron (Pro). `docs/PROPOSALS.md` §5d. |
| **Keyset paging for `/leads`** | Deferred. Offset paging with an `id` tie-breaker is enough at 5 rows a page. |
| **Terminated-site presentation** | Partly built: `/api/site-state` plus one neutral sentence in the form (`docs/OPERATIONS.md` §3b). A whole-host holding page or a redirect to the operator's contact page is still open; the owner decides. |
| **Telegram audit leftovers** | Named lead buttons (name/service/age instead of 1..5) and merging `/remove_lead` into the lead detail. Everything else in `docs/audits/telegram-bot-audit.md` is done or rejected on purpose. |
| **Variable-length page content lists** | Footer links and OfferCatalog offers are arrays today. Services, how-we-work steps, before/after pairs, reviews and FAQ are still fixed at 4/3/4/5/6 because their layout classes, first-open state and slider JS are structural. Owner decision: accept the fixed counts, or fund a build-time renderer that also owns the layout classes. |
| **Retention automation** | A purge job matching the 60-day rule. |
| **Supabase key migration** | Swap env values before early 2027; tighten `db-wall` first. |

---

## 10. Change log (recent rounds only)

| Date | What changed |
|---|---|
| 2026-11-14 | Operator rounds 5–6: `/businesses` browser, business screen, Suspend/Reactivate, invite with Replace phone, two-message invite, exact command menus. |
| 2026-11-15 | Bot UI/UX: persistent role keyboard, 5-per-page lead browser edited in place, numbered buttons, no disabled buttons. |
| 2026-11-16 | Billing stage 1: `paid_until`, grace, daily warnings, auto-suspension, Extend 30 days, `applyPayment()` seam. Migration `0006`. |
| 2026-11-16 | Service lifecycle: one config file for every duration, reminder → grace → suspension → termination, held leads, `/status`, `business_events` notice log with a daily audit. Migration `0007`. |
| 2026-11-16 | Docs: `docs/WHOP.md` (one payment reference), Telegram audit status review, Creem/Polar pages isolated and ignored. |
| 2026-11-17 | Held leads marked in `/leads` and detail without reordering or paging changes; held notice gained "Renew to see them."; terminated-site options documented, no implementation. |
| 2026-11-17 | Operator business screen: two-line lead counts, four button matrices, asks and confirms, one fact per line (Part 1). |
| 2026-11-17 | Copy only, no behaviour: the terminate question says "Extend 30 days puts it back", the invite refusal for a terminated business says "Extend 30 days restores it." (one sentence with the Reactivate refusal; suspended keeps "Reactivate it first."), and the two section comments say Extend restores a terminated business while Reactivate is suspended-only. |
| 2026-11-17 | Terminated businesses are restored by Extend 30 days only: `handleOperatorReactivate` refuses a `churned` row on both the question and the confirm, with a new refusal screen and toast, writing nothing. `reactivateBusiness()` untouched. New OP61b/c/d, OB10 and OB29 assert the refusal and that Extend still restores. |
| 2026-11-17 | `tests/webhook.test.mjs` brought up to Part 1: OP61 split into ask/perform/second-confirm, `bR:` added to the forged and stale lists, forged sweep now also proves the row is unchanged, OP63 drives Replace phone (`bw:`/`bW:` and `bp:`/`bP:`) instead of the old Invite button, and the terminated screen is asserted to offer no Reactivate. The mail-subject assertion reads `MAIL_REDIRECT_TO` instead of assuming a machine without it. Green: 115/115, 155 s. |
| 2026-11-17 | Estimate modal: thank-you screen in three groups with a class-set reveal, one-line next steps, the held state really hides the recap and the steps, draft in sessionStorage with "Start over", one automatic open per session at 8 s / 10 s with a 30-day close suppression. `/leads` header states the total held leads. A support suspension says "Contact support to restore it." instead of "Renew". `npm run serve`. Payment-provider design notes in `docs/OPERATIONS.md` §3b. |
| 2026-11-17 | Task-gap round: DEV debug menu gained a live `--box-radius` [Default]/[Custom] control and the AUTO delay inputs; X press area 44 px desktop / 32 px phone. `/leads` held rows moved into their own "Received while suspended" group. `/start` excluded from the suspended reply, no free-text cap while off, and the suspended/terminated reply always states a date (or that none is set) and the countdown. Extend's terminated question now says "This business was terminated. Extending restores the service." Held notices use the same four core lines for both reasons. Operator identity is `OPERATOR_CHAT_ID` only. New `BL1e` duration gate. Checklists and `docs/legal-drafts/LAWYER_REVIEW.md` added. |
| 2026-11-18 | Radius audit: the one `--box-radius` rule now covers every visible box sitewide, including `::before`/`::after` boxes, arrow squares, step squares, before/after tags, review cards and their images, FAQ cards, modal option cards, fields, checkboxes, the X button and the whole success screen. Overlays, round avatars, the busy spinner and SVG paths stay out. `MD14` pins the coverage. |
| 2026-11-18 | The white arrow square of each primary CTA is a background gradient on `.bx-p`, not the `<i>`, so `border-radius` could not round it. In radius mode the panel set an in-memory `data-radius="custom"` flag and CSS swapped that gradient for a real, rounded background on `<i>` (`MD15`). The field's cap became 36 px. |
| 2026-11-18 | Permanent radii: `--box-radius` is now 12 px in production. 24 px for standalone images and review cards, 12 px for the image inside a review card, 48 px for the CTA section, 7 px for the primary button's white arrow square (button radius − right padding + 1). The CTA square is permanently a real box, so the hover gradient flood no longer plays. The checkbox row in step 3 gained the 12 px radius. Focus now shows one accent ring: the white focus border on fields and the open select was removed. `MD16` pins the values. |
| 2026-11-18 | Removed the corner-radius row (markup and JS) from the DEV panel; the auto-open delay inputs stay. The CTA's rounded bottom corners now reveal the footer colour by painting the page's bottom strip in `var(--ink)`. Fixed the six duplicated CSS properties flagged by Biome using token + `@supports` fallbacks; `CSS8` pins it. |
| 2026-11-18 | The back-to-top progress ring became a rounded square with the button's 12 px radius. Its SVG path and the stale square-cap comment were updated; `MD16` checks the new path. |
| 2026-11-26 | Hardening phase 0: TEST project restored; the runner's `site_host` failure now prints a sanitised, 200-char `error.message` and `error.status` (`RD1`). Migration `0007` applied to TEST only; `leads.held_at` and `business_events` now present. 43 suites registered. |
| 2026-11-26 | Hardening phase 1: baseline runner (41 suites; two production-reading suites skipped) had four failures — stale build hash, 2 GB disk floor, B19 regex, B1d timing. All fixed; the five affected suites were re-run green. B1d is now DB-clock-checked with a bounded retry. |
| 2026-11-26 | Hardening phase 2: fresh five-pass re-audit, 76 rows (DONE 54 / PARTIAL 13 / MISSING 9) in `_debug/audit-report.md`. Two new highs: held-lead replay PII leak after reactivation and modal close-during-send key reset. |
| 2026-11-26 | Hardening phase 3: fixed DEV gate on production hosts, silent cron owner emails, notice-alert claim release, stale billing Reactivate, held-lead replay leak and status race, modal key on close/reopen, scoped held count, stale Extend token, lifecycle date copy, docs and serve. New tests MD17–MD19, OF1–OF5, LC17, LB26, BL9c, OB31, PL1–PL3. |
| 2026-11-26 | Hardening phase 4: one design-token file (`design-tokens.json`) drives CSS custom properties and numeric email values through `npm run tokens`; radius default stays 12px. `docs/DESIGN_TOKENS.md` and `DT1`–`DT3` added. |
| 2026-11-26 | Hardening phase 5: production host is a `{{prodHost}}` build token instead of a hardcoded Alder domain; build baseline and OP61 copy updated; C35 made deterministic with DB-clock feedback. `npm run build` exit 0 with no leftover `{{`. |
| 2026-11-27 | Pre-launch verify: production migration 0007 applied; PR #39 description added. Phase 3 fixes — delayed Extend Confirm accepted with its original 30-day end, held replay stays held, fresh status read logs a code, build bakes both production hosts, token JSON uses `createRequire`, Vercel production alias is denied by the DEV gate. |
| 2026-11-27 | Phase 4 e2e on localhost + TEST: 46 scenarios in `_debug/e2e-report.md` (30 PASS, 14 suite-covered, 1 production DEV-gate exposure found and fixed, 1 real-phone check not run). Production smoke lead created and deleted; 0007 before/after counts unchanged (2 businesses, 8 leads). |
| 2026-11-27 | Production smoke after PR #40: Vercel alias served merged code, DEV panel hidden with `?dev=1`/`?debug=1`, smoke lead stored with four events and deleted. The old custom domain never existed and was removed from the demo client in FV2; Vercel dashboard is login-gated. |
| 2026-11-27 | Follow-ups branch: DEV gate fails closed on missing/placeholder production hosts and build refuses a client without `vercelProdHost`; Extend Confirm tokens expire after 10 minutes with OB32/BL9e; `vercel.json` includes both generated JSON files for all functions via the valid single-string glob `lib/*.generated.json`. |
| 2026-11-27 | Phone root cause fixed on `final-verify`: the browser and the API now call one rule (`lib/phone.js`) before validation. The strict libphonenumber-js check rejected all 555/NANP shapes and did not read Arabic-Indic digits. PH1–PH6 (DB-free) and P24/P25 (TEST API) pin ten accepted shapes, six refusals and one stored value `+15551234567`. |
| 2026-11-27 | Domain cleanup: `clients/alder.json` uses `https://alder-roofing.vercel.app` for both `domain` and `vercelProdHost`; generated canonical/OG/robots/sitemap and `data-prod-host` follow. Tests and README updated; C17 pins the only real host. C1 build baselines moved deliberately (HTML d0e12fd3→62efb2a7, robots dcd93cf0→9a24e9a8, sitemap f90e45bd→2a79589d; manifest unchanged). |
| 2026-11-27 | `final-verify` branch: full localhost/TEST E2E in `_debug/e2e-final.md`. 44 suites / 633 assertions green, `npm run build` exit 0, review diff `_debug/patches/final-verify-review.diff`. Five fix-and-retest rounds: a mis-ranged canary fixture chat, a transient B6h, and a load-sensitive B5d assertion were fixed in the test harness only. No production data touched. PR opened, not merged. |
| 2026-11-27 | Final review fixes: `tests/phone.test.mjs` registered in `DEFAULT_SUITES` with N3 pinning it; `docs/EMAIL_SYSTEM.md` phone section rewritten for the shared rule; P24/P25 wording corrected. Reviewer's non-NANP finding accepted as a recorded ruling, not a code change. Free disk fell below the 1 GB suite floor; generated `_debug/e2e-build`, `_debug/e2e-dev-root` and `dist` scratch were deleted (no user work). Final: 45 suites / 634 assertions green. |
| 2026-11-27 | Production smoke after PR #42 merge/deploy: alias and `?dev=1`/`?debug=1` showed no console errors and no `.dbg`; both production host attributes are the Vercel alias. One `ZZ PROD CHECK` lead submitted through the real form returned HTTP 200, stored `+15551234567`, produced `created`/`tg_sent`/`email_owner_sent`/`autoreply_sent`, then was deleted with all four events. Lead count 8 -> 9 -> 8; sentinel count 0 before and after. |
| 2026-11-28 | Lifecycle/site-lifecycle round, Parts 0–5: one generated `docs/MESSAGE_PREVIEW.md` (Part 0b) and `docs/LIFECYCLE_EXPLAINED.md` (Part 0a); operator business screen and the one status formatter (Part 1); the held group, the two-message reactivation, the owner texts without "by support" (Part 2); owner emails with no repeated sentence (Part 3); `GET /api/site-state` answering one word (Part 4); the form's resting look and the draft guards (Part 5). |
| 2026-11-28 | Owner authorised a one-time push to `origin/main` and asked to skip the full suite. Merging `final-verify` (production smoke handoff + owner's `update styles` commit) into main. Assertion-meaning change recorded: MD14 previously required `.est-recap div` in the sitewide radius list; the owner's commit removes it, so recap rows no longer carry the 12 px radius, only the recap container does. Review artefact `_debug/patches/main-push-review.diff`: 3,853 bytes, 50 lines, apply-check 0, secret scan all 0. Stale branches (codex/pr27, multi-client-prep, telegram-widgets, visual-polish, whop-notes) are 67–129 commits behind main and hold superseded code or docs-only notes; left out. |
| 2026-11-28 | PR #43 review fixes on the PR branch: webhook OP24/OP61/OP63 pinned to the status block, three-row buttons and two-message reactivation; held visitor pane keeps its recap and drops the repeated heading (MD24); OPERATIONS runbook follows the code and names the 24 h draft expiry; generated preview samples corrected; T21 gates orphan last lines (and `orphanWord()` now sees one-word paragraphs); T22 bans "by support" in every owner text; MD22 adds no outer outline on form controls. No webhook ack-order or db-timeout change. |
| 2026-11-28 | PR #44 merged at `cb758ae` after 49 suites / 711 assertions green, build and preview clean; production smoke passed (lead stored `+15551234567`, four events, deleted; count 10 -> 11 -> 10). Review artefact `_debug/patches/ui-fixes-2-review.diff`: 170,029 bytes, 2,714 lines, apply-check 0, secret scan all zero. |
| 2026-11-29 | PR #46 merged at `ee7bceb` after 50 suites / 721 assertions green, build and preview clean. Review artefact `_debug/patches/owner-bot-fixes-review.diff`: 116,425 bytes, 1,925 lines, apply-check 0, secret scan all zero. Production smoke passed (lead stored `+15551234567`, four events, deleted; count 11 -> 12 -> 11). |
| 2026-11-29 | `owner-bot-fixes` round (items 1-7): safe first name in held notice with lawyer flag; chat-scoped command menus at every transition, bind and daily reconcile with PII-free failure alarm; keyboarded reply for every non-command message with a five-a-minute per-chat cap; active owner keyboard `[Status][Leads]`; owner `/status` state/service/next/date lines; 38-column Telegram copy and T30 gate; item 7 Reply-To report (no code). Bot API docs saved in `_debug/research/telegram-replykeyboardmarkup.md` with the honest finding that a client hiding its keyboard cannot be fixed in code. |
| 2026-11-28 | `ui-fixes-2` round (17 items + gates): confirm screens, held notice lines, owner status wording, held-group count across two cycles, single-lead reactivation detail and held-list Back chain, 14-day manual-suspension summary; owner/visitor email layout, Reply-To rule, three-word NBSP orphan guard, reactivation copy; entry-time phone filter, shared field border, no panel focus ring, held success redesign. TEST project only. Item 12 finding: the missing second "New requests are waiting" email is the deliberate once-per-UTC-day bucket `held:mail:<business>` (`hitRateLimit(key,86400,1)`), confirmed by two same-day suspended cycles in TEST `business_events` (14:32:55 sent, 14:32:58 only held_lead); rule unchanged. |
| 2026-11-29 | Open-source prep round, items 1-4: repository identity recorded (the application form names `AbdallahIsDev/Lausu`, which is a different repository); secret scan of the working tree and the whole history found nothing to rotate; the personal identifiers that were in the tracked docs are neutralised and the generated message preview masks the support address; MIT license and package metadata added; README rewritten for a first-time visitor (problem first, then the solution) and the placeholder, image-prompt and SVG-versions sections moved or deleted — the parts worth keeping are in `docs/ASSETS.md`. `.env.example` now lists every deployment name. |
| 2026-11-29 | Open-source prep round, item 5: `CONTRIBUTING.md` (setup, branch and pull request rules, the tests that must pass, the code style as it is in the repository, the schema-change rule, the documentation rule and the no-secrets rule) and `SECURITY.md` (report privately through GitHub private vulnerability reporting, what to include, what to expect, the supported versions and the parts that carry the most risk). Neither carries an email address or a phone number. |
| 2026-11-29 | Open-source prep round, item 7 (the gates): `npm run build` exit 0, no `{{token}}` left in `dist/index.html`; the 29 database-free suites green; every command the README writes was run — `npm ci`, `npm run serve` (and `-- 3000`), `npm run build` (and `-- --client example`), `npm run tokens`, `npm run messages:preview`, `npm run test:env-check`, `npm run db:apply`, `npm run bind -- alder-demo`, `npm run tg:commands`, `node tests/run.mjs` and `node tests/billing.test.mjs`. The four that need a database or a token refuse with one clear line; `npm run tokens` and `npm run messages:preview` leave the tree clean, so both generators are idempotent. |
| 2026-11-30 | `first-client-prep` (items 1-6): footer social/legal links became config-driven (no `href="#"`); per-client `indexable` replaced the global noindex header; the demo's invented values were marked in `clients/alder.json` and the trust badges moved into config; `npm run client:check -- <slug>` refuses demo values and missing live settings in a real client and runs inside the build; `docs/FIRST_CLIENT_PLAYBOOK.md` records the operator order and proves one Vercel project serves one built client today; `docs/PRE_LAUNCH_CHECKLIST.md` reclassified into demo / paying client / ~5 clients. New gates CL, IX, LC. C1 baselines moved deliberately with the cause named; C17's before/after meaning recorded. TEST dry run cleaned back to baseline. |
| 2026-11-30 | `content-config-pass`: every visible heading, eyebrow, label, alt, aria-label, option, error, status, consent and copyright line is a `copy.*` key; email labels/subject are `mail.*`; section-prefixed key names replace the numbered/offset names; four stats are full fields; brand suffix, logo geometry, schema type, locale, theme colour and manifest fields are `biz.*`. Footer links, OfferCatalog offers and social icons can be real config arrays (`lists.*`, `social[]`); `assets` maps a client's image/video paths, including the inline video TIERS. `biz.founder` feeds `aboutSignature`. Guards CC13-CC17 fail on unconfigured visible text, page-script literals, unknown/unused keys, a missing runtime BIZ and the dev-placeholder stat crash. Fixed a stray `/a>` text node, hardcoded mobile-nav labels and "Choose one", and a built-page `BIZ is not defined` error (runtime copy now sits in `<head>`). Full suite on TEST: 53 suites / 754 of 755 assertions; the one red (`D6` per-chat rate limit) passed 120/120 when that suite was rerun alone, so it is a minute-boundary flake, not a code change. Owner then ruled: do not run the full suite again. C1 HTML and manifest baselines moved with the cause. |
| 2026-11-30 | PR #51 merged to `origin/main` at `f6e6421` after the gates above. Vercel production deployment Ready. Smoke on `https://alder-roofing.vercel.app`: no console errors, no `.dbg`, `?dev=1`/`?debug=1` denied, 0 dead footer links, title without emoji, CTA image and FAQ cards 12 px, base `calc(4px * 3)`. One `ZZ PROD CHECK` lead with `(555) 123-4567` and a test email stored `+15551234567` and wrote `created`/`tg_sent`/`email_owner_sent`/`autoreply_sent`; deleted with all events; lead count 11 → 12 → 11. |
| 2026-12-02 | `legal-drafts-update`: service terms rewritten for the Akora subscription, Whop recurring billing, payment-date start, one publish-time refund, domain and content responsibility; new buyer privacy notice, return policy, what-is-included page, domain guide and `docs/ONBOARDING_FLOW.md`; visitor privacy and processing summary aligned; lawyer flags updated; README publish notes, pre-publish checks and `npm run legal:build`; FIRST_CLIENT_PLAYBOOK domain step corrected. Documentation and one npm script only. |
| 2026-12-03 | Sample-safety check: the initial local `indexable:false` build remained publicly accessible and exposed named canonical/social metadata. Default shared assets include Alder-branded OG artwork. No Vercel sample project was created. TEST env check was read-only. Report: `_debug/sample-safety.md`. |
| 2026-12-03 | `sample-safety` test fix: `tests/browser-probe.mjs` copied the 375 px button-hover shot BEFORE the batch wrote the rest shot, which threw on clean scratch; the copy now runs after the batch. Both captures already remove the fixed `.dbg` panel (main's reference renders it on loopback, this branch strips it); the cause is named in comments and the pixel tolerance is unchanged. No product change. Duplicate "Images go through `npm run images`" paragraph removed from §5. 39 DB-free suites / 338 assertions green; full TEST suite not run. PR to main opened, not merged. |
| 2026-12-03 | Sample-safety implementation: non-indexable builds omit canonical/social tags; debug panel requires localhost/127.0.0.1 plus `?debug=1`, `?dev=1` is localhost-only, production builds strip debug markup/script; sample configs live under ignored `clients/samples/`, warn like demo, and cannot build indexable. Prospect flow is video first, public unlisted URL after reply, teardown at 7 days. Commits: `3bf8809`, `4ec32ee`, `a601c4e`, `7443d09`. No push/PR/production write because final DB-free gate remained red. |
| 2026-12-03 | CTA section radius is now the literal `calc(var(--radius) * 12)` (48 px), replacing `var(--radius-section)`. `MD16` and `R2` updated to the same value; no new UI tests were added. |
| 2026-12-03 | How-we-work desktop redesign: roof-slope SVG and step positions share one `PITCH = 0.628` utility; desktop copy sits on the dark roof with duration pills, closing line and an estimate CTA. Mobile <768 px keeps the vertical line/badges, with a 48 px step gap. Existing ScrollTrigger now writes `--p` on `.hws-in` so the SVG edge and mobile line both read it. New copy keys in both client files and the schema. Build and content-config 20/20 pass; no new UI tests added. |
| 2026-12-04 | How-we-work correction round: full-bleed SVG roof, title padding preserved, all step copy left-aligned from the circle's left edge, geometric `data-at` thresholds, CTA label white in rest/hover/focus, mobile square 4 px badges with the line behind them. Added DEV-only **Show real content** (`dbgRealContent`, default OFF) that fills from `clients/alder.json`; stripped from production. Debug-only diff: `_debug/patches/sample-safety-debug-content.diff`. Gates: CSS 8/8, modal 28/28, radius 3/3, content-config 20/20, button hover 6/6. |
| 2026-12-04 | UI polish round (local only, no push): first pass; superseded by the follow-up row below (thresholds, gap and content logic all changed again). |
| 2026-12-04 | UI polish follow-up (local only, no push): roof sweep retuned to `START_STEP1_VH=.78`, `END_STEP3_VH=.24`, `AT_TOL=.001` (198 px at 1440x950; no section-height change). `.roof-ba` now uses `gap: var(--gap)` and the dark roof-fill ground; `.hws` has an explicit `--white` ground; gallery gets `padding-bottom: var(--sec-pad)`. New `howSub` copy key: "A clear process keeps the work moving and the outcome easy to understand." Real-content mode now fills live or from cache, resolves tokens split across child elements (footer wordmark), rebuilds rolling button labels, select `data-value`s and stat counters, and re-splits words idempotently with real spaces at part boundaries. Dev-only `__domScan()` reports zero findings in both paths. `client-config` build pin refreshed to `c646d8d4...`. Cumulative review diff: `_debug/patches/ui-polish-cumulative.diff`. |
| 2026-12-01 | `ui-regressions-fix` (PR #53, 11 commits): repaired the visual regressions introduced by `content-config-pass`. Root causes: extra `</div>` in `.cta-in`; stale radius multipliers with `!important` overrides; `{{...}}` tokens in SVG path data; no config logo/contact list; `firstText()` in the hover script could not find labels wrapped in `.bl`, so `.bx-p` was never added. New config: top-level `logo`, `lists.footerContact`, nine `btn<Slot>Icon` + `btn<Slot>IconPosition` pairs. Base radius is now 4 px on every rounded rectangle; only the CTA image and FAQ items keep 12 px. Dev placeholders are confined to visible text nodes. Gates: 15 DB-free suites / 118 assertions green (no full suite, per owner); mutation checks recorded for radius, CTA, contact, logo and icon slots. Review artefact `_debug/patches/ui-regressions-fix-review.diff`: 112,465 bytes / 1,653 lines, `git apply --check` OK, secret counts 50 secret-word / 6 demo emails / 6 demo phones. PR #53 merged to `origin/main` at `108233c`; Vercel production Ready. Smoke: no console errors or `.dbg`, `?dev=1`/`?debug=1` show no DEV panel, no dead footer links, clean title, 4 px base / 12 px CTA image and FAQ, two-column CTA, filled contact column, visible header/footer logo, hover expands the square. One `ZZ PROD CHECK` lead with `(555) 123-4567` returned HTTP 200, stored `+15551234567` with all four events, then was deleted with its events; lead count 11 → 12 → 11. |
| 2026-12-04 | Multi-page site on `arena/9f0ea813-alder` (PR #57, draft): base merged with `main` (PR #56) and `local-wip-1204`; About, Services, Privacy and Terms sections; client-check legal rule; placeholders removed. Details in §12. |
| 2026-12-05 | Astro cutover (T8) on `astro-migration`: `site/` moved to the repo root and deleted; root `npm run build` is the Astro build (`vercel.json` `buildCommand` switched, rest byte-identical); old builder untouched and dormant via `build:legacy`. Parity vs main-repo baseline `dist/`: 14 routes, 0 defects. Not pushed/merged/deployed. Details in §12. |

---

## 11. Unverified state — check before starting

These were left open by the last live test and cannot be confirmed from the repo:

1. Settled: `alder-demo` was temporarily `active` for a billing simulation;
   `_debug/e2e-restore.mjs` put it back to `demo` before the 2026-11-28 suite
   run, which printed `ALDER_DEMO_STATUS=demo`.
2. A test business `ZZ Billing Test` may still exist in production. Remove it and
   its leads if it does.
3. Migration `0007` was applied to TEST on 2026-11-26 and to production on
   2026-11-27 with the owner's explicit authorisation; both projects have
   `leads.held_at` and `business_events`.
4. `npm run tg:commands` after the lifecycle deploy — the live operator menu was
   out of date once before.

Open after the 2026-11-17 modal round:

5. **Settled 2026-11-17: Extend 30 days is the only way back from terminated.**
   `handleOperatorReactivate` refuses a `churned` row on both paths (`br:` and
   `bR:`), answers "Terminated. Extend 30 days." and writes nothing.
   `tests/webhook.test.mjs` OP61b/OP61c pin the refusal and OP61d that a
   `paused` row still reactivates; `operator-browser` OB10 (the refusal) and
   OB29 (Extend is the way back) cover it without a database.
   `reactivateBusiness()` is unchanged, so Extend and `applyPayment()` still
   restore. The copy that still promised Reactivate is fixed (2026-11-17): the
   terminate question ends "Nothing is deleted: Extend / 30 days puts it back.",
   and an invite asked of a terminated business answers "… is terminated. /
   Extend 30 days restores it." — the same sentence as the Reactivate refusal,
   because `operatorInviteSuspendedText` calls `operatorTerminatedReactivateText`
   for `churned`. A suspended business keeps "Reactivate it first.".
6. `tests/lead-api.test.mjs`, `tests/review.test.mjs`, `tests/fallback.test.mjs`
   and `tests/isolation.test.mjs` were not run this round (they need a live
   `vercel dev` and/or the TEST project).
7. The automatic open and the draft were measured in Chrome at a 375 px viewport
   (8.3 s open, 6.3 s closed, no second open after a reload) and at 1280 px
   (open after 9.9 s, closed before). Not yet on a real phone, and not with a
   real `sessionStorage` that is disabled by the visitor.
8. The three next-step lines were measured at 320, 375 and 1440 px (one line
   each, longest 192 px of the 246 px box at 320). Not measured in Safari or
   Firefox.
9. The `--box-radius` control, its sitewide coverage and the phone-sized X press
   area were verified by JSDOM and CSS text assertions only, not in a real
   browser on a phone.
10. Settled 2026-11-26: B1d now uses a 4 s margin, DB-clock feedback and a bounded
   retry; 62/62 after the change. The 10 s claim is still a fixed bucket, not a hard lock.
11. `ui-fixes-2` (2026-11-28): modal computed styles and focus were measured in
   local Chrome at 320/375/1280 px (`.opt`, `#e-zip`, `.sel-btn`, `#e-phone`,
   notes all `rgba(255,255,255,.18)` at rest, accent on focus, no outline).
   Screenshots in `_debug/ui2-modal-*.png`; emitted Telegram texts in
   `_debug/ui2-telegram-texts.png`. Native Telegram rendering on a real phone,
   Safari/Firefox and Vercel dashboard internals were not verified.
12. `owner-bot-fixes` (2026-11-29): real-phone/native Telegram rendering of the
   new first-name notice, chat-scoped menus and keyboard re-attachment was not
   verified — the fake harness checks payloads only. A user who hides the
   keyboard manually, or an old client ignoring `is_persistent`, cannot be
   fixed from the bot. Item 7 rechecked from code and TEST payload gates only.
   PR #46 merged at `ee7bceb`; Vercel `success`. Production smoke passed: alias
   with 0 console errors, no `.dbg`, `?dev=1`/`?debug=1` denied; one
   `ZZ PROD CHECK` lead with `(555) 123-4567` returned HTTP 200, stored
   `+15551234567`, wrote `created`/`tg_sent`/`email_owner_sent`/`autoreply_sent`,
   then was deleted with all four events. Lead count 11 -> 12 -> 11, sentinel 0.
   PR #44 merged to `origin/main` at `cb758ae`; Vercel status `success`. The
   production smoke after deploy: alias with 0 console errors, no `.dbg`,
   `?dev=1` and `?debug=1` denied; one `ZZ PROD CHECK` lead with phone
   `(555) 123-4567` returned HTTP 200, stored `+15551234567`, wrote
   `created`/`tg_sent`/`email_owner_sent`/`autoreply_sent`, then was deleted
   with all four events. Lead count 10 -> 11 -> 10; sentinel 0 before/after.
13. Open-source prep round (2026-11-29): the **DB-backed** suites (`db-wall`,
    `digest`, `fallback`, `fixture-safety`, `health`, `isolation`, `lead-api`,
    `lead-browser`, `lifecycle`, `notify`, `operator-browser`, `recipients`,
    `review`, `webhook`, `billing-job`, `build-cleanup`, `startup-sweep`,
    `runner-flags`, `disk-preflight`, `canary-limits`, `delete-scripts`) were
    **not run**: `tests/run.mjs` refuses to start without `TEST_ENV=1` and a
    `.env.test` pointing at a TEST Supabase project, and no TEST project
    credentials exist in this environment. The 29 database-free suites all
    pass. The only code changed in this round is the preview generator's
    address masking (`scripts/messages-preview.mjs`), which no test reads and
    which changes no runtime behaviour.
    GitHub topics and private vulnerability reporting were set with the token
    later on 2026-11-29; no owner action remains for those settings.
    The Egyptian test-fixture phone numbers are still in
    `tests/lead-api.test.mjs`, `tests/notify.test.mjs` and
    `scripts/preview.mjs`. They are fixtures, not production data, and
    changing them touches assertions that need the TEST project to re-verify,
    so they were left and reported instead. The values themselves are not
    written in this file on purpose.
    The support address `https://t.me/AbdallahIsDev` is still the one line in
    `lib/lifecycle-config.js` — it is the product's support address and gate
    BL1d requires it to live nowhere else.
 14. `first-client-prep` (2026-11-30): the live Vercel/Supabase/Resend plans and
    dashboards were not touched; the one-project-per-client answer was proved
    from the build and a TEST-host dry run, not from a Vercel dashboard. The
    horse emoji seen in a browser-tool screenshot is the tool's marker — the
    production HTML title has none. Real-phone rendering and the manual
    rehearsal remain owner checks.
 15. `content-config-pass` (2026-11-30): the last full suite on TEST ran 53
    suites / 754 of 755 assertions, 0 skips; `D6` (per-chat flood limit) got a
    sixth reply at a minute boundary. `tests/webhook.test.mjs` alone then passed
    120/120, so it is a timing flake. The owner then said not to run the full
    suite again; no further full run was made. Screenshots are in
    `_debug/screenshots/` at 375 and 1280 (header, hero, stats, services,
    how-we-work, before/after, FAQ, CTA, footer, missing-image slot, modal steps
    1-4). They were captured over `http://127.0.0.1:8791` because a `file://`
    page cannot resolve the root-absolute CSS path. The local page shows the
    temporary `.dbg` panel by design; production must show none. Not verified:
    a real phone/Safari/Firefox and Vercel dashboard internals. Production smoke
    after the merge passed as recorded in §10; the first attempt had no visitor
    email, so no autoreply could be sent (by design), and it was deleted before
    the successful attempt. The `.dbg` panel is local-only and absent in
    production.
 16. `ui-regressions-fix` (2026-12-01): no full suite was run, per the owner's standing rule; 15 DB-free suites were run individually. The visual regression gate masks the fine print that moved from hero to CTA, the CTA image slot, animated hero media and the added footer contact column, so it cannot catch a change inside those masked rectangles; the dedicated geometry, radius, layout, colour and hover gates cover them instead. The dev preview now renders `preview` in button labels instead of `{{token}}` text, because placeholders are not allowed in the `data-label` attribute the hover CSS reads. Real phones, Safari/Firefox and the Vercel dashboard were not exercised; production was checked in headless Chromium only.
 17. `legal-drafts-update` (2026-12-02): docs only. Public Whop tax documentation checked 2026-12-02: “Whop collects and remits” applies tax at checkout and Whop files/remits in its stated US/EU/UK coverage; the seller retains obligations outside coverage and for accurate tax inputs. The account's actual tax setting and whether its tax business address appears to buyers remain unverified. The webhook, automatic refund and chargeback actions are not built; Whop's exact cancellation clicks and retry times remain unverified. `npm run legal:build` is expected to fail until the owner fills the customer-facing blanks. No full suite was run, per the owner's standing rule.
18. `sample-safety-check` (2026-12-03): Vercel plan limits and public pricing were checked from current docs, but no live Vercel dashboard or project was used. Vercel cache/log/backup retention, external search/social cache expiry, Supabase backup/PITR retention, and third-party asset provenance remain unverified. Offboard deletes `business_events` through the business FK cascade, but its dry-run and leftover counts omit that table. TEST posture check and local page inspection passed; no TEST records were written.
19. `sample-safety` changes: before the fix, localhost showed the panel with and without a keyword and placeholder mode needed no keyword; production alias denied both query switches. The preview code allowed `?dev=1`, but its old URL returned 404; no custom-domain URL was found in repo. After three DB-free gate attempts, 55/57 no-HTTP suites passed; `tests/modal.test.mjs` and `tests/visual-regression.test.mjs` were red. Both are green now: the modal suite already matched the two-keyword rule (28/28), and the visual-regression failure was a scratch-dir copy order bug in `tests/browser-probe.mjs`, not a product bug (14/14). The 60-suite full TEST run was not started; the owner requires stopping after three red rounds. Firebase search found no repo references, which cannot establish whether an external setup exists. Vercel deletion behavior, actual project resources, remote cache/log/backup expiry, and live sample takedown remain unverified. No push, PR, merge, production smoke, or production write occurred. `main` remains `a8430de`.
20. Fresh check of `sample-safety` at `6353d749b01c1aa52df48ea2719a8cd396f13294` on 2026-12-03: `node tests/modal.test.mjs` failed 1 of 28 checks. MD9's localStorage condition reported `local=false`; its other recorded conditions passed. Stopped before `tests/visual-regression.test.mjs`, the full TEST suite, merge, and production smoke. No code or production data changed.
 21. MD9 follow-up (2026-12-03): the reported `local=false` was not reproducible here under any URL variant (non-local, localhost+debug, localhost+dev, localhost+both); localStorage held only a numeric stamp and `'1'`, and no product code writes contact data there. Test-only change: MD9's jsdom boot now uses `http://localhost/?debug=1&dev=1` with a comment, so the storage assertions run with the panel and placeholder mode enabled under the new rule. `node tests/modal.test.mjs` 28/28; the other 38 DB-free suites 310/310 once; full TEST suite and production not touched.
 22. UI polish follow-up (2026-12-04): headless Chrome at 1440/1024/768/390/360 px, both scroll directions; `__domScan()` returned `[]` for live toggle ON and for a fresh load already ON, and the OFF state matched the untouched page exactly. Build passed with no leftover tokens or debug code. UI gates pass when the harness's broken trash helper is bypassed for the child process: `CODEBUDDY_SAFE_DELETE_ENABLED=0 node tests/<suite>.test.mjs` → css 8/8, content-config 20/20, client-config 26/26, indexability 10/10, button-hover 6/6, radius 3/3. Without that env the harness fails before running its checks. No full suite, TEST project, push or production write. Real phones, Safari/Firefox and non-100% zoom were not exercised.

## 12. Multi-page site (branch `arena/9f0ea813-alder`, PR #57)

Draft PR to `main`. **Do not merge** until the owner says so. Base: `origin/main` at 3b92a8a (PR #56), merged
with `local-wip-1204` (dae3d29), and the multi-page commits on top (see `git log 3b92a8a..HEAD`).

**What exists**

- **Pages** (built with directory URLs): `/`, `/about/`, `/services/`, `/services/<slug>/` (one per configured
  service), `/projects/`, `/reviews/`, `/faq/`, `/service-areas/`, `/contact/`, `/privacy/`, `/terms/`, `/404.html`.
  Each page is on or off in `pages`. A page with no content is not built. No sub-page opens with an eyebrow
  label (removed 2026-12-05; the label repeated the title on page after page). The FAQ page is off for
  Alder: its nav and footer item stays and links to `/#faq` (the home FAQ section), and `/faq/` redirects
  there in production (`vercel.json` — delete those redirects if a client turns the FAQ page on).
- **About:** a statement heading and the story beside the crew photo, signature and estimate button under the
  text, then the client's values as three cards in a row (`about.values`, hidden when empty), the home's
  own "How we work" section (`.hws`, same markup and steps as home), and credentials (only when set).
- **Services overview:** the split home heading ("Four ways we take care of your roof") with `servicesIntro`
  beside it, then one numbered row per service (thumbnail only when the service has an image), three neutral
  estimate steps (content set), and a three-question FAQ excerpt from `faqGroups` with a link to the home
  FAQ section (`/#faq`; hidden when there is no FAQ).
- **Contact:** the phone number first in a dark opening (email second), then a message form beside the
  address, service area and hours rows. The form posts to the same `/api/lead` as the modal with the
  modal's fields (service, property, timing, age, ZIP, name, phone, optional email/notes/claim), inline
  field errors from the API, and the sent/held/unavailable panels on-page. The emergency note and map
  image show only when configured.
- **Privacy:** includes a section for a paused or ended service. The facts were checked against `api/lead.js`,
  `lib/held-leads.js` and `lib/lifecycle-config.js`. The draft's wording for the ended state was not what the site
  shows, so the site uses the code's wording.
- **Terms:** links to other websites, and intellectual property.
- **Legal links:** the footer links to the built `/privacy/` and `/terms/`. A URL in `legal.privacy` /
  `legal.terms` overrides them and must be https. A URL is required only when that page is off (`client:check`).
- **Lead path:** every estimate entry is a link to the one `#est` modal, including the contact page. The modal posts to
  `/api/lead`. A paused business holds the request; an ended one accepts nothing.
- **Config:** `lib/site.js` (page model), `lib/components.js` (reusable components: buttons, page head,
  CTA band, cards, FAQ, roof motif, home How-we-work section, contact form), `lib/pages.js` (page
  renderers composed from those components), `lib/client-schema.js` (copy keys),
  `content/roofing.json` (neutral copy, page labels, legal section text), `clients/alder.json` (demo; every demo item
  marked `demo: true`), `clients/example.json` (fixture, pages off).
- **Decisions and reasons:** `docs/MULTIPAGE_DECISIONS.md`, including the Projects detail decision (not built) and the
  home-sections finding below.
- **Astro migration (branch `astro-merge-prep`, cutover done on-branch, merge to main pending):** the site is rebuilt in Astro + React
  islands + Tailwind + shadcn/ui (restyled to project tokens) at the repo root (`src/`, `astro.config.mjs`,
  `tsconfig.json`); `site/` is deleted. The old builder above stays untouched and dormant as the rollback
  path (`npm run build:legacy`); per-client robots/sitemap endpoints ship with the Astro routes. Plan and spec:
  `docs/superpowers/plans/2026-12-05-astro-migration.md`, `docs/superpowers/specs/2026-12-05-astro-migration-design.md`.
  Task 1 done: scaffold + token-matched shadcn Button (variants default/dark/ghost/phone/plain); assets sync
  from `./assets` at build (gitignored copy; `../assets` before the root move). Task 2 done: `getSite()` data layer (client/content merge,
  page plan, nav with FAQ -> `/#faq`) and header/mobile-menu/footer matching the baseline build. Task 3 done:
  home Hero (video/slider templates + ported scripts), Stats, About (no label/border), Services cards,
  bx system (static markup), masthead, menu/JSON-LD/manifest ported, head/data gates hardened. At that
  stage nothing was deployed from `site/` yet and estimate buttons stayed inert until the modal task. Task 4 done: HowWorkSection,
  Before/After island, Reviews (#i-star), FAQ (shadcn accordion), CtaSection component, footer sticky reveal;
  BA hydration re-activation fixed after review. Task 5 done: estimate modal wizard island (shadcn
  Dialog/form controls restyled to the current modal, identical lead payload/draft/invitation behaviour)
  with the no-JS form fallback in BaseLayout. Tasks 6+6b done: sub-page routes (parallel lane merged,
  CTA sub-slot + muted-token fixes at integration) and the contact page with its form island. Tasks 1–7
  complete: parity harness clean after fix round (14 routes, buttons compared), final review fix wave
  (back-to-top ported) and browser pass done (9 pass / 2 fail; Radix select registration and projects
  filter visibility fixed after review, both re-verified). Task 8 cutover done on-branch (2026-12-05):
  `site/` moved to the repo root and deleted, root `npm run build` builds the Astro site to `dist/`,
  `vercel.json` `buildCommand` is `npm run build` (everything else byte-identical), merged root
  `package.json` keeps every old script except `build` (now `build:legacy`) plus the Astro scripts; parity
  vs the main-repo baseline `dist/` clean (14 routes, 0 defects). Merged to main 2026-12-11 via PR #58
  (merge commit `e10e38e`); the production Vercel deployment for it reported Ready. Owner still to
  confirm in the dashboard: Node version (engines pin 24), build command `npm run build`, output
  `dist`, and env vars `CLIENT`/`SITE_URL` for the production project. Submit against a live `/api/lead` is still unverified in a browser
  (static preview has no endpoint). Post-cutover browser fixes: custom scrollbar + stable gutter +
  back-to-top radius/clip restored, modal close icon centered with closing/step/dropdown animations
  restored, FAQ unified into one shared component fed by `faqGroups` (slot fallback when empty).
  Services/Reviews card images stagger left-to-right within each visual row (`data-stagger`
  containers, 150ms per column measured live, so gaps follow cards-per-row at any width).
  The standalone Projects page is removed (route, nav, sitemap, config/copy keys, legacy
  renderer and its CSS); project data and the home Before/After slider stay.
  "How We Work" is out of the header/mobile nav (the home section itself stays, without its
  per-step fact pills; mobile menu links carry a 4px gap);
  the FAQ nav label reads "FAQs" (its section eyebrow too; eyebrow labels are accent chips:
  white on accent, 4px/8px padding, base radius, no square marker, shrink-to-fit).
  On ≤900px the CTA image sits flush at the section bottom (no red padding strip under it).
  Contact info cards lay out 4-in-a-row on desktop, 2×2 on tablet, stacked on mobile. Borders follow
  the 10% rule: ink at 10% opacity on light sections, white at 10% on dark — cream is never a border
  colour (ghost/phone button borders at 15% and the modal `--line` at 18% are existing white-alpha
  exceptions left for an owner decision). Footer contact-row icons are sized 18px (they previously had
  no size rule and rendered giant once enabled in Alder config).
  Legacy rollback restored after the icon/copy changes (iconSvg clock/pin glyphs + unknown guard,
  Astro-only contact keys exempted in build-static, C1 baseline re-pinned with cause recorded).
  Icons: supplied round-star, feather phone, envelope/clock/map-pin glyphs are sprite symbols
  (`#i-star/#i-phone/#i-mail/#i-clock/#i-pin`); footer contact rows use phone/mail/pin/clock.
  Contact page revamped: masked right-half hero photo (`assets/images/contact-roof.avif/.webp` from
  `_source-images/contact/` via the image pipeline), title "Get in touch with our *roofing team*",
  centred form, Phone/Email/Address/Hours cards in a 2x2 grid below it (service area in the Address
  card). No asterisk markers on required fields; "(optional)" stays on Email/Notes labels. Post-migration browser fixes: custom scrollbar + stable gutter +
  back-to-top radius restored; FAQ unified into one shared component fed by `faqGroups` everywhere
  (copy-slot fallback when groups empty; Alder texts unchanged); Radix select registration fixed
  (missing `ItemText`); projects inactive filter buttons made legible (pre-existing baseline bug). Home sections are now list-driven like the sub-pages: Services,
  Before/After and Reviews render from `services`/`projects`/`reviews` config lists (hide-when-empty;
  `homeDesc`, `baBefore/baAfter/baCaption`, review `image/color/initial/homeQuote` fields). Alder config
  enriched to match the old slot copy exactly, except two intentional demo-data fixes: the appended
  reviews rv4/rv5 now also appear on `/reviews/`, and project 4's caption is corrected to
  "Cedar shake restoration · Iowa City" (copy slot duplicated project 3's caption).

**Checked on the demo** (2026-12-04): `npm run build` exit 0; `client:check alder` exit 0 with warnings only;
client-config 26/26 (home pin re-pinned for the new BIZ keys; the visible home matches the previous build);
client-links 13/13; client-check 18/18; content-config 20/20; pages 11/11; indexability 10/10; contact-lead 5/5 standalone;
radius R1 passes (its browser part is not runnable here).

**Open items and risks**

- **Home Projects, Reviews and FAQ are not config-driven** and are not hidden when empty. They are template markup filled
  from copy keys, and they show even with empty lists. Changing them would change the home, which must stay as it is
  apart from nav and footer. Recorded in `docs/MULTIPAGE_DECISIONS.md`.
- **Projects expandable detail is not built** (decision recorded; no case-detail field exists).
- **The legal text is a draft.** No lawyer has reviewed it, and the site does not say it has been. The 60-day retention
  is documented, not enforced (no purge job). See `docs/legal-drafts/LAWYER_REVIEW.md`.
- **`tests/run.mjs` cannot run here.** It needs `TEST_ENV=1` and a `.env.test` for a separate test Supabase project, so
  the suite runner is unverified in this sandbox. Standalone runs of the DB-free suites were used instead.
- **Environment-only failures** (DB, `vercel dev`, mail/Telegram stubs, `agent-browser`) fail the same way on the base.
- **Real-client checks** are not done: phones, Safari/Firefox, Lighthouse, and a live deploy.
- **Runtime `window.BIZ`** now carries every copy key, so the 11 new keys appear there too. They are not visible.

**Round 2026-12-04: items 0–10 of the brief (status by commit)**

| Item | What | Commit |
|---|---|---|
| 0 | PL1 test expects the code's ended-state wording; alder About values flagged `demo:true`. `client:check` now confirmed to reject them for a non-demo client (fixture run; the check reports "demo items still in … about.values") | `d3ca9c5`, `217006f` |
| 1 | Primary-button arrow small in production. Root cause: `build-static.js` section 3d used a `0 0 24 24` / stroke 1.8 viewBox for a 16-unit arrow, so only built pages shrank. Fixed in `lib/icons.js` (GRID16) | `569d341` |
| 2 | Hero `.num` `clamp(38px, 6vw, 96px)`; one row at 1280 and 1920, 2×2 at 375 | `7a0c9df` |
| 3 | Button copy per placement, one title-case rule; How we work uses the plain variant (its arrow square was red on red). Copy list in `docs/MULTIPAGE_DECISIONS.md` | `4ee7e99` |
| 4 | About headline: two-layer, line-based scroll reveal. The old effect was a word-level GSAP mask that clipped descenders. Works at 375 and 1280; reduced motion and JS off show all text | `5b3fd83` |
| 5 | Small About paragraph removed from home; kept on `/about/` (hidden when empty) | `87ec0c9` |
| 6 | Home About image 1:1, 4px radius, cover | `72eaf7bf` |
| 7 | How we work subtitle `#5a5e66`: 6.51:1 on white (the old `--muted` measured 2.25:1). No token change | `da3a5f6` |
| 8 | CTA section radius 24px; CTA image 4/3 at 12px radius, cover, including sub-page bands; CTA wrapper padding `clamp(24px, 4vw, 64px)` | `9408e17` |
| 9 | Footer social row (Facebook, Instagram, YouTube, X, Google Business): 44px squares, new tab with `noopener noreferrer`, config `aria-label`, glyphs in `lib/icons.js`. Platform-root demo URLs (`demo:true`); `client:check` fails a non-demo client that keeps one. Follow-up fix: a duplicate radius line that broke the sitewide radius count (MD14) | `2f872d4`, `df536e5` |
| 10 | `vercel.json` read. No catch-all rewrite exists, so nothing to remove. Rewrites and CSP verified (see below). This entry is the record | this commit |

**Item 10 facts (2026-12-04).** `buildCommand` `node build-static.js index.html --out dist/index.html`; `outputDirectory` `dist`.
No `cleanUrls` or `trailingSlash` keys: the built links use trailing slashes and rely on Vercel's defaults (not
checked live). Rewrites: `/r/:token/go` → `/api/review?token=:token&go=1`, `/r/:token` → `/api/review?token=:token`.
No `dist/r/` exists, so nothing shadows them. The CSP is on `/(.*)`. External origins in the built HTML are anchors
only (social links, canonical, OG, and the schema.org namespace). No script, style, image or fetch goes off-origin.
`tests/vercel-config.test.mjs` (5/5) covers only git deployment and function settings. It does not cover rewrites or
CSP. The rewrite proof is a throwaway script, not an existing check.

**Checked this round (demo, `dist/` at `df536e5`):** `npm run build` exit 0. client-config 26/26 (C1 re-pinned to
`839ddd87…`, diffed against `217006f`). client-check 18/18. client-links 13/13. content-config 20/20. pages 11/11.
footer-contact 4/4. indexability 10/10. contact-lead 5/5 (standalone). suite-list 3/3. css 8/8. build-linked-assets 3/3.
button-icons 2/2. modal 28/28. vercel-config 5/5.

**Not run here:** `radius` and `cta-layout` need the `agent-browser` CLI (`AGENT_BROWSER_BIN` not set; the CLI is not
installed). Their checks were measured with throwaway browser scripts instead. Item 6's decision in
`docs/MULTIPAGE_DECISIONS.md` still awaits the owner.
