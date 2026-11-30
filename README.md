# Alder

Premium websites and a complete lead system for local businesses, starting with
local roofers and roofing companies.

---

## The problem

Most local roofers and roofing companies have no website, or an old one that
was never built to earn trust and never built to convert. No address on the
first screen, no proof the work is good, no way to ask for an estimate without
picking up a phone in the middle of the working day. When somebody does want a
roof looked at, the request goes into a voicemail box or a notebook, and it is
lost. The roofer finds out about the job two days later, if at all.

A website alone does not fix that. The missing part is the other end: something
that takes the request, puts it in front of the roofer while it is still warm,
and lets the roofer work through the list without leaving the phone.

## The solution

Alder gives a local roofing company two things that belong together:

1. **A premium, conversion-focused website.** One design system, one page
   template, and the business's own name, photographs, copy, phone number,
   service area and reviews baked into it. It is built to look established on a
   phone, because that is where the customer is.
2. **A full lead ecosystem around it.** A guided request form that asks for
   what a roofer actually needs. An instant Telegram alert to the owner's phone
   and an email to the owner's inbox the moment a request comes in. Lead
   management inside Telegram itself: browse the requests, mark one as
   contacted, mark one as completed, review what came in while the service was
   paused. A subscription lifecycle that starts when the customer pays and
   ends when it does not, without anyone having to remember to switch things
   off.

The path runs end to end: a visitor's first click, a request that arrives, a
roofer who sees it in seconds and follows up, a job that gets done.

---

## What this project is, and who it is for

**Alder is the system behind those websites and that lead pipeline.** It is a
Node.js serverless application on Vercel, a Postgres database on Supabase, a
Telegram bot, and an email sender.

It is for **local service businesses** — today roofing companies, and the
trades next to roofing. It is for the business owner who wants requests to
arrive somewhere reliable, and for the person who builds and maintains those
websites.

It is not a website builder for the general public, and it is not a CRM. It
knows one job: take a request from a local customer's website and put it in
front of the contractor, fast, with everything they need to act on it.

---

## What it does

**One deployment, many businesses.** The business is resolved from the request
`Host` and nothing else — not the body, not a query string, not a cookie, not
a forwarded header (`lib/tenant.js`). One API, one database, one deployment
serves every client, and a request can never be written against the wrong
business. The API and the data are multi-tenant today; the website itself is
still built one client at a time, and per-host rendering is on the roadmap —
see [The multi-client model](#the-multi-client-model).

**One website template, one business each.** Every client value — name, brand,
founder, phone, country code, email, address, opening hours, service area,
reply promise, rating, review count, jobs completed, warranty term, the whole
copy set — is **data**, in `clients/<slug>.json`. The build bakes it into the
same page. Same interface, same design tokens, same components; different
business. There is no `if (client === ...)` anywhere in the shared code.

**A guided request form.** The estimate form asks for the service, the type of
home, the timing, the roof's age, the ZIP code, the phone number, the name, the
email and any notes. The server is the real gate: a honeypot field, a timing
check, per-IP and per-business rate limits, phone numbers normalised to one
shared rule, an idempotency key so a double tap cannot create two requests,
and a duplicate advisory that never blocks a submission. The store happens
first and the notification second, so a request is never lost because a
notification failed.

**Instant alerts, by Telegram and by email.** The owner's phone gets a Telegram
message with the request and the buttons to act on it. The owner's inbox gets
an email. The visitor gets an automatic reply saying what happens next. Alerts
are best-effort by design, and the daily summary tells the owner what did not
get through.

**Lead management in Telegram, for the owner.** `/leads` lists the recent
requests, five to a page, one message edited in place. Each one opens a detail
view: **mark contacted**, **mark completed**, remove the request, or ask for a
Google review. `/status` says where the business stands. `/invite` connects a
second phone — staff, who can read the requests and nothing else. One Telegram
account belongs to exactly one business, enforced by the database.

**An operator bot, in one private chat.** The operator browses the businesses
and, for each one, suspends it, reactivates it, terminates it, extends it by 30
days, invites a phone, or reads its requests. Every transition is confirmed
before it is written, and every notice round is written to an audit log.

**A subscription lifecycle with a hold mode.** Each business carries one date:
the day its paid period ends. A daily job sends the renewal reminder, the
overdue notice, the final warning, the suspension notice, the termination
warning and the termination notice — one notice per business per day, and only
when it was actually delivered. A **suspended** business does not lose
requests: the form keeps saving them, the owner is told how many are waiting
without being told who they are, and the requests come back when the service
comes back. A **terminated** business's form answers `410` and stores nothing.
Extending by 30 days restores a terminated business; nothing is ever deleted by
the code.

**Design tokens.** One file, `design-tokens.json`, holds the radii, borders,
colours, fonts, sizes and spacing. It generates the CSS custom properties for
the site and the numeric values the emails need, because mail clients do not
support CSS variables. One number changed in one place changes everywhere.

---

## How it works

```mermaid
flowchart LR
    V[Visitor] -->|browses| W[Website]
    W -->|POST /api/lead| API[Serverless API<br/>api/lead.js]
    API -->|service role only| DB[(Supabase Postgres)]
    API -->|instant alert| TG[Telegram Bot API]
    API -->|owner email, visitor auto-reply| RS[Resend]
    OWNER[Owner's phone] -->|bot commands| WH[api/tg.js]
    OP[Operator] -->|bot commands| WH
    WH --> DB
    WH --> RS
    CRON[Vercel cron, 09:00 UTC] --> JOB[api/selfcheck.js]
    JOB --> DB
    JOB --> TG
    JOB --> RS
```

- **The browser** holds the website and the request form. The form's checks
  are for convenience; the server is the gate.
- **The serverless API** (`api/lead.js`, `api/tg.js`, `api/review.js`,
  `api/health.js`, `api/selfcheck.js`, `api/digest.js`, `api/billing.js`,
  `api/site-state.js`) runs on Vercel. It talks to the database with the
  service role key, which exists only in the server's environment and never
  reaches the browser.
- **Supabase Postgres** holds the businesses, the chat bindings, the requests,
  the events and the billing state. Row level security is deny-all with no
  policies: the application is the only reader.
- **Telegram** is the channel the owner works in. One shared bot serves every
  business, and the business is derived from the sender's chat id on every
  update.
- **Resend** delivers the owner alerts, the visitor auto-reply, the review
  request and every lifecycle notice. Email is the universal fallback when
  Telegram is not reachable.

---

## The subscription lifecycle, in one table

`D` is the day the paid period ends. One payment buys 30 days.

| State | From | What the customer gets | What the owner gets |
|---|---|---|---|
| **Paid** | until D − 3 days | Everything | — |
| **Due soon** | D − 3 days | Everything | The renewal reminder |
| **Grace** | D | Everything | The overdue notice, then the final warning |
| **Suspended** | D + 5 days | The form keeps saving requests (hold mode) | The suspension notice; the count of waiting requests, no details |
| **Terminated** | D + 15 days | The form answers `410` and stores nothing | The termination notice; **Extend 30 days** restores the business |

The full explanation, in plain English and with every date worked out, is in
[`docs/LIFECYCLE_EXPLAINED.md`](docs/LIFECYCLE_EXPLAINED.md). Every word the
bot and the emails can send is in
[`docs/MESSAGE_PREVIEW.md`](docs/MESSAGE_PREVIEW.md).

---

## Quickstart

### Prerequisites

- **Node.js 24** (`npm` 10 or newer). This is the version the deployment runs.
- A Supabase project, a Telegram bot and a Resend account are needed for the
  **API**. The website itself needs none of them.

### Install

```bash
npm ci
```

### Run the website locally

```bash
npm run serve
# → http://127.0.0.1:8791/index.html
```

`npm run serve` is a dependency-free static server for the repository root. It
binds to `127.0.0.1` only, serves GET and HEAD, and refuses any path that
resolves outside the folder. To use another port:

```bash
npm run serve -- 3000
```

Open the page over a server rather than as a `file://` URL: the page needs a
real origin for `sessionStorage`, `fetch` and viewport hints.

### Build the website

```bash
npm run build
# → dist/index.html, dist/robots.txt, dist/sitemap.xml, dist/site.webmanifest
```

The build bakes the client values into the page, generates `robots.txt` and
`sitemap.xml` from that client's domain, and **fails** if any `{{token}}`
survives anywhere in the output. A second client builds the same way:

```bash
npm run build -- --client example --out dist/example/index.html
```

### Other commands

| Command | What it does |
|---|---|
| `npm run tokens` | Regenerate the CSS custom properties and the email token JSON from `design-tokens.json` |
| `npm run messages:preview` | Regenerate `docs/MESSAGE_PREVIEW.md` from the message builders |
| `npm run test:env-check` | Report which environment names the TEST setup is missing |
| `npm run db:apply` | Apply the migrations and the seed to the database `DATABASE_URL` points at |
| `npm run bind -- <slug>` | Mint a single-use Telegram bind code for a business |
| `npm run tg:commands` | Publish the Telegram command menus for every business |

`db:apply`, `bind` and `tg:commands` need a database or a bot token; they are
documented in [`docs/OPERATIONS.md`](docs/OPERATIONS.md) and
[`docs/ONBOARDING.md`](docs/ONBOARDING.md).

---

## Configuration

Nothing secret is in this repository. Every value comes from the environment.

| File | What it holds |
|---|---|
| `.env.example` | The names only, for the deployment. Copy it to `.env` and fill it in. |
| `.env.test.example` | The names only, for a **dedicated TEST** Supabase project. |

The names the API reads are:

```
SUPABASE_URL  SUPABASE_ANON_KEY  SUPABASE_SERVICE_ROLE_KEY  DATABASE_URL
IP_HASH_SALT  TELEGRAM_BOT_TOKEN  TELEGRAM_CHAT_ID  TELEGRAM_WEBHOOK_SECRET
RESEND_API_KEY  MAIL_FROM  MAIL_REDIRECT_TO  MAIL_REDIRECT_PREFIX  SITE_URL
HEALTH_SECRET  CRON_SECRET  OPERATOR_CHAT_ID  OPERATOR_EMAIL
AUTOREPLY_DAILY_CAP  DIGEST_ENABLED  DIGEST_UNTOUCHED_DAYS
RECIPIENTS_MAX  INVITES_MAX  TELEGRAM_BOT_USERNAME  TENANT_HOST_MAP
```

One loader reads them: `process.env` first, then `.env.test` (only when
`TEST_ENV=1`), then `.env.local`, then `.env`. `.env*` is gitignored, and the
two `.example` files carry names with empty values.

---

## The multi-client model

Every client is one JSON file: `clients/<slug>.json`.

```jsonc
{
  "slug": "example-demo",
  "biz": { "name": "…", "phone": "…", "address": "…", /* every key the page defines */ },
  "copy": { "heroSubtitle": "…", "servicesEyebrow": "…", /* the visible text, by section */ },
  "domain": "https://…",
  "vercelProdHost": "…",
  "lastmod": "YYYY-MM-DD"
}
```

- The slug is the file name: lowercase letters, digits and hyphens.
- `biz` holds the values the page template defines. A missing key or a key the
  template does not know is a **build error**, so one client can never inherit
  another client's value by accident.
- `copy` holds the visible text. A copy key no token uses is a build error too.
- `domain` is the public address, and `robots.txt` and `sitemap.xml` are
  generated from it, so no client inherits another's address.
- The build picks the client with `--client <slug>` or `CLIENT=<slug>`; the
  default is `alder`.

`clients/example.json` is a sample with fake values, so a second client can be
built without touching the first. The API side is already multi-tenant: the
business comes from the request `Host` through `lib/tenant.js`. The status of
the rest — per-host rendering, content in the database, assets out of the
deployment — is tracked in
[`docs/MULTI_TENANT_DESIGN.md`](docs/MULTI_TENANT_DESIGN.md).

---

## Tests

The suite is a plain Node runner. There is no test framework to install.

```bash
node tests/run.mjs                 # every registered suite
node tests/run.mjs tests/billing.test.mjs   # one suite
```

**A suite run needs a dedicated TEST Supabase project.** The runner refuses to
start unless `TEST_ENV=1` is set and `.env.test` points at a project that is
not the production one; there is no override, and it refuses to run against
production. `docs/TEST_PROJECT.md` is the step-by-step.

**The suites that need no database** run on their own, one file at a time:

```bash
node tests/billing.test.mjs
```

| Suite | What it covers |
|---|---|
| `billing` | The billing rules: the decision table, the notice round, Extend 30 days |
| `bot-text` | Every Telegram text: line length, no orphan tail, no "by support" |
| `brand` | The design tokens as they are painted: contrast, radii, focus |
| `phone` | The one phone rule, shared by the browser and the server |
| `modal` | The request form: the fields, the radius, the focus ring, the success screen |
| `email-layout` | The email template: the structure, the line height, the logo |
| `owner-email` | The owner alert: the layout, the Reply-To rule |
| `owner-mail-failure` | What happens when the owner cannot be reached |
| `site-state` | The one public answer about the host the page is on |
| `migrations` | The migration list covers the directory |
| `test-env-check` | The environment readiness report |
| `client-config` | The client file: the keys, the build, the baseline hashes |
| `client-links` | The optional social and legal footer links, and a clean title |
| `indexability` | Per-client robots meta, robots.txt and sitemap; no global noindex header |
| `client-check` | The demo-value lint, the clean/dirty fixtures and the build refusal |
| `command-menu` | The Telegram command menus, per business state |
| `css`, `design-tokens` | The stylesheet and the token file |
| `tenant`, `replay-policy`, `network-guard`, `outbound` | The tenant rules, the replay rule, the outbound guard |
| `housekeeping`, `prelaunch-consistency`, `runner-diagnostic`, `suite-list`, `skip-summary` | The housekeeping, the launch checklist and the runner itself |
| `build-linked-assets`, `build-test-probe`, `dev-root-removal`, `db-wall-guard`, `vercel-config` | The build, the dev root, the RLS guard and the deployment config |

A few of them read environment names, so give them a `SUPABASE_URL` (any
`https://<ref>.supabase.co` value is enough) and the loopback base overrides
the runner normally provides. No database connection is opened.

**These suites need the TEST project**: `db-wall`, `digest`, `fallback`,
`fixture-safety`, `health`, `isolation`, `lead-api`, `lead-browser`,
`lifecycle`, `notify`, `operator-browser`, `recipients`, `review`, `webhook`,
`billing-job`, `build-cleanup`, `startup-sweep`, `runner-flags`,
`disk-preflight`, `canary-limits`, `delete-scripts`.

Never point the suite at production. The runner checks the URL, plants a
canary row and deletes it again, and refuses to continue if the canary landed
anywhere else.

---

## Deployment

The deployment target is **Vercel** (the `vercel.json` in the repository root
holds the build command, the output directory, the rewrites, the headers and
the two cron schedules) and **Supabase Postgres** for the database.

1. Create the Supabase project and run the schema against it:

   ```bash
   # DATABASE_URL points at the project; the apply refuses to run against a
   # database that already has the businesses table, and never drops anything.
   npm run db:apply
   ```

   The migrations live in `supabase/migrations/`, are numbered and additive, and
   are applied in the order listed in `lib/migrations.js`, together with
   `supabase/seed.sql`. A test proves the list covers the directory, so a file
   cannot be added and silently skipped.

2. Import the repository into Vercel. The build command is
   `node build-static.js index.html --out dist/index.html` and the output
   directory is `dist`. `vercel.json` disables the deployment on every branch
   except `main`.

3. Set the environment variables in the Vercel project. The names are in
   `.env.example`; the values never go in the repository.

4. Register the Telegram webhook on the deployed `/api/tg` endpoint and publish
   the command menus with `npm run tg:commands`.

5. Check the deployment: `GET /api/health` answers with the operational counts
   (it needs the `HEALTH_SECRET` header and answers `503` when that secret is
   not set), and the page loads.

`docs/PRE_LAUNCH_CHECKLIST.md` is the list of what must be true before the
first paying customer, and `docs/OPERATIONS.md` is the runbook.

---

## Project status

**This project is pre-launch.** It is not serving paying customers yet, and
the repository makes no claim about how many people use it. The pre-launch
checklist in `docs/PRE_LAUNCH_CHECKLIST.md` is the honest list of what is
still open — among them the commercial terms of the hosting plan, the real
values behind the placeholders in the demo client file, and a lawyer's review
of the retention window and the privacy text in `docs/legal-drafts/`.

### Roadmap — PLANNED, not built

Everything in this list is a plan. None of it exists in the repository yet.

- **An owner dashboard.** A roofing company that manages its own leads and its
  own website, instead of working through a Telegram chat. PLANNED.
- **Additional website pages.** The site is one page today. Services, projects,
  service areas and a contact page will follow. PLANNED.
- **A payment-provider webhook.** The seam that receives a payment and calls
  `applyPayment()` exists; the provider integration does not. The reference
  design is in `docs/WHOP.md`. PLANNED.
- **An accessibility pass** over the whole site. PLANNED.
- **Expansion beyond roofing** to the other local service trades — plumbing,
  remodeling and the rest — on the same platform. PLANNED.

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md). Report a vulnerability privately through
GitHub's private vulnerability reporting; do not open a public issue for it.

## License

[MIT](LICENSE) — © 2026 Abdallah Saad.

---

## Repository map

| Path | What it is |
|---|---|
| `index.html` | The website: one page, with the stylesheet linked and the client values as `{{tokens}}` |
| `clients/*.json` | One file per business: the values and the copy |
| `build-static.js` | Bakes a client file into a finished page, and generates `robots.txt` and `sitemap.xml` |
| `api/` | The serverless functions |
| `lib/` | The business logic: tenant, intake, notifications, billing, lifecycle, content |
| `supabase/migrations/` | The numbered, additive schema migrations |
| `tests/` | The suites and the runner |
| `design-tokens.json` | The one source of truth for the design |
| `docs/` | The documentation, one file per topic — see [`docs/README.md`](docs/README.md) |
| `SESSION_HANDOFF.md` | The state of the project: the decisions, the invariants, the roadmap |
| `AGENTS.md` | The rules any agent working in this repository follows |
