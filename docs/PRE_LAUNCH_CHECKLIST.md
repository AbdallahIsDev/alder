# Pre-launch checklist

Three stages. Do them in order; the later ones assume the earlier ones.
Classification comes from the read-only readiness audit
(`_debug/readiness-report.md`, 2026-11-30). Each line is a check you can do in
a few minutes. General setup is in `docs/OPERATIONS.md` §§1, 6b and 7; the
operator's exact order for client one is `docs/FIRST_CLIENT_PLAYBOOK.md`.

**What the code already pins:** Gate CL (no dead links, clean title), Gate IX
(per-client `indexable`, no global noindex header) and Gate LC (no demo values
in a real client) are green. Those checks do not replace the owner/dashboard
checks below.

---

## Before recording and sending the demo

The demo page is technically clean. These are the last things that would look
wrong in a screen recording or in a cold email.

- [ ] The recording is labelled as a **demo**. The page still shows invented
      values: the 555 phone, `hello@alder-roofing.vercel.app`, the founder
      story, the 4.8 / 314 / 276 / 20 stats and the two trust badges. They are
      listed in `clients/alder.json` under `demoValues` for fast replacement.
- [ ] The title, description and OG title have no emoji (Gate CL). The horse
      seen in a browser-tool screenshot is the tool's marker, not page text.
- [ ] The footer has no dead links: no `href="#"`, no social icons and no
      Privacy/Terms links for the demo (Gate CL). Check the rendered footer.
- [ ] No console errors, broken images or horizontal overflow at 375 px and
      desktop; load `https://alder-roofing.vercel.app` and check both viewports.
- [ ] The hero video plays. The mobile file is ~10 MB and the desktop 4K file
      ~28 MB, so playback on a throttled connection is progressive, not instant.
- [ ] Outreach copy does not promise SEO to a prospect while the demo itself
      is non-indexable. A real client gets `indexable: true` before go-live.
- [ ] Support channel in `lib/lifecycle-config.js` and `OPERATOR_EMAIL` are
      inboxes a person reads; tap **Contact support** in a TEST notice.

---

## Before the first PAYING client

### Hosting, email and database (commercial readiness)

- [ ] **Vercel Pro**, not Hobby. Vercel's terms restrict Hobby to personal,
      non-commercial use. Where: dashboard → team → Settings → Billing.
      Current 2 daily crons fit either plan; domains are not the blocker.
- [ ] **Supabase Pro** (strongly advised). Supabase **pauses free projects
      after about 7 days of low activity**; a paused project does not answer,
      so `/api/lead` 500s and **form submissions are lost** — there is no local
      buffer. Paid projects do not pause and add 7-day daily backups. Where:
      dashboard → production project → Project Settings → Billing / Usage.
- [ ] **Resend domain verified** (DKIM + SPF) and `MAIL_FROM` on that domain.
      Where: Resend dashboard → Domains, then Vercel env.
- [ ] **`MAIL_REDIRECT_TO` removed from production**, then `/api/health`
      reports `mail_redirect_active: false`. While it is set, every recipient
      is redirected and the subject is prefixed `[TEST …]`.
- [ ] Resend plan matches the volume. Free is 3,000/month and **100/day**;
      a lead can send two emails, so the default cap of 40 auto-replies plus
      owner alerts approaches the daily ceiling. At the limit Resend answers
      429 and **does not queue or retry**.
- [ ] Payment provider account live and payout route confirmed on its
      dashboard: fees, payout method and the Egypt-specific options in
      `docs/WHOP.md`. There is no payment code; the operator presses
      **Extend 30 days** by hand.

### Client configuration

- [ ] `npm run client:check -- <slug>` passes with no warnings: no 555 phone,
      no placeholder email, no demo founder/stats/trust badges, `owner_email`
      present, a `legal.privacy` / `legal.terms` https URL for each page that is
      off (a page that is on needs none; any URL supplied must be https), `indexable` an
      explicit boolean, and a real domain that matches `biz.url`.
- [ ] **`indexable: true` before go-live** for the client. The build then
      writes `index,follow`, a real `robots.txt` with a sitemap line and a
      `sitemap.xml` (Gate IX). The global `X-Robots-Tag` is gone from
      `vercel.json`; a client must opt in through its own config.
- [ ] Reviewed Privacy and Terms pages are live at the URLs in `legal`, and
      the footer links point at them (Gate CL).
- [ ] `businesses.site_host` is the exact production Host. Canonical, OG and
      the fail-closed tenant lookup all use it.
- [ ] The Vercel project for this client is built with `CLIENT=<slug>`:
      one Vercel project serves **one built client** today (proof and steps in
      `docs/FIRST_CLIENT_PLAYBOOK.md`). Check `dist/index.html` carries only
      this client's name and no `{{` token.
- [ ] All copied demo content replaced: photos, hero video, phone, address,
      hours, area, Google review URL, `seoTitle`, `desc`, `keywords`,
      `rating`, `reviews`, `roofs`, `warranty`, trust badges and social URLs.

### Legal, money and people

- [ ] **Lawyer review** of `docs/legal-drafts/` before a customer signs.
      Include the **fake reviews and stats on client sites**: a rating of 4.8
      from 314 reviews, 276 roofs, a 20-year warranty, "Licensed and insured"
      and the founder story must be real for that business or removed. The
      drafts are developer-written, are not legal advice, and carry
      `[REVIEW FLAG]` blanks (`docs/legal-drafts/LAWYER_REVIEW.md`).
- [ ] The accepted terms state the same durations as
      `lib/lifecycle-config.js`: reminder 3 days, grace 5, suspended 10,
      termination at 15, data kept 60, one payment 30 days.
- [ ] The customer's privacy notice names us as the operator of the form.
- [ ] Decide the refund rule and whether to auto-renew; neither exists in code.
      Do not ship the empty bracket in `terms-of-service.md` §8.
- [ ] `OPERATOR_CHAT_ID` set; `/id` in that chat returns the same number.
- [ ] `OPERATOR_EMAIL` set to a read inbox (Reply-To of billing email,
      fallback for operator alarms).
- [ ] `npm run tg:commands` run since `/status` was added;
      `npm run tg:commands:info` says both menus are up to date.
- [ ] `SUPPORT_TELEGRAM_URL` opens the right account; tap **Contact support**.
- [ ] Business status is `active`, not `demo`; the owner's phone is connected;
      `owner_email` is the customer's real address.
- [ ] Yesterday's Vercel log has `billing_job` and `notice_audit` lines, and
      `/api/health` has `webhook_secret_set: true`, `salt_set: true`,
      `mail_redirect_active: false`, `review_links_invalid: 0`.

### Rehearsal on the TEST project, with a phone you hold

- [ ] Migrations `0006_business_billing.sql` and `0007_lifecycle.sql` applied
      to production; a `/businesses` screen ends with `Billing: not tracked`,
      `select count(*) from public.business_events` returns a number, and
      `select held_at from public.leads limit 1` does not fail.
- [ ] Every production `paid_until` is still NULL before the first payment.
- [ ] Steps 27b–27n of `docs/MANUAL_TESTING.md` run end to end: every notice
      arrives by Telegram and email with the right date; no line wraps
      mid-sentence; support link and email Reply-To work.
- [ ] While suspended: `/status` answers, `/leads` shows nothing, a form
      submission is held and the visitor is told to call.
- [ ] While terminated: the form is replaced by "This website is currently
      unavailable.", a POST to `/api/lead` answers 410 and stores nothing.
- [ ] `GET /api/site-state` answers `served`, `suspended`, `terminated` and
      `{ok:false,state:'served'}` for an unknown host, always `no-store`.
- [ ] After **Extend 30 days**: service back, held leads visible, no row
      deleted; `business_events` has an `expected` and an outcome row per
      notice.
- [ ] Replace phone end to end (steps 6a, 6b, 6c of `docs/MANUAL_TESTING.md`).
- [ ] On a demo business, expect no billing enforcement: check only the
      off-state behaviour.
- [ ] Form borders, focus ring, pointer, draft restore and auto-invitation
      checked on a real phone, not only in Chrome/JSDOM. Native Telegram
      rendering and Safari/Firefox are still unverified.

### Switching the customer on

- [ ] Press **Extend 30 days** the day the payment arrives; screen shows
      `Paid until: <date>`. Put date minus three days in your own calendar.
- [ ] Send one test lead with an inbox you control; verify the success view,
      the owner alert, the auto-reply and the single review link. Delete the
      test lead and its events afterwards.

---

## After about 5 clients

- [ ] Retention: decide with the customer, then use `npm run offboard -- <slug>
      --yes --confirm <slug> --i-know-this-is-prod` for a business terminated
      more than 60 days ago. Nothing deletes it for you; there is no purge job.
- [ ] Read `Billing today` every month and press **Extend 30 days** the same
      day a payment arrives. Contact a client yourself on `Notice not delivered`.
- [ ] Host-based page renderer, per-site email logo and per-request noindex
      (`docs/MULTI_TENANT_DESIGN.md` §7 steps 6–8) so one project can serve
      several clients without one build each.
- [ ] Automated domain attach and business-row provisioning
      (`new-client` / `publish-client`) so onboarding takes minutes, not an
      afternoon. Move the hero videos and OG image out of the deployment.
- [ ] Whop integration: sandbox webhook replay, duplicate and out-of-order
      delivery checks (`docs/WHOP.md` §§6.4, 6.7); answer 2xx within 5 s.
- [ ] Notification outbox, uptime/outage alerting, per-client summary schedule
      (needs an hourly cron on Pro), keyset paging for `/leads`.
- [ ] Export button, request-deletion workflow and a purge job matching the
      60-day promise; lawyer review of the final wording.
- [ ] Supabase legacy JWT keys swapped for `sb_publishable_` / `sb_secret_`
      values before early 2027 (tighten `db-wall` first).
- [ ] `sharp@0.34.5` dev-only High advisory fixed in `0.35.5`.
- [ ] Telegram named lead buttons and merging `/remove_lead` into the lead
      detail; revisit a library only for real sessions or sustained 429s.
- [ ] Add an index on `lead_events (kind, created_at)` if health/selfcheck
      scans become slow.
