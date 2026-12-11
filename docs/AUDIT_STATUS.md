# Audit status — fixed vs still open

Source: backend/Telegram audit merged report
(`D:/alder-scratch/audit/AUDIT_REPORT.md`, full per-finding text in
`D:/alder-scratch/audit/review.md`). This file records the MVP decision:
the items below marked STILL OPEN are not fixed on purpose yet. Each open
item keeps the audit's exact ID and one-line text, plus the risk and the
trigger that would make it worth fixing.

## FIXED

- A1 — Telegram invite-cancel always throws after succeeding (missing
  `BOT_INVITE_CANCELLED` import; fixed in the Astro merge-prep branch).
- E1, E2, E3 — Astro merge-prep gates (build/config/deploy gates fixed
  before the Astro cutover, PR #58).
- D1/E4 — Email brand/token JSON goes stale (fixed: `prebuild` regenerates
  `lib/*.generated.json` via the design-tokens/brand sync scripts).
- D2/E7 — `vercel-config` gate pinned to the legacy build (fixed: gate
  updated for the Astro `buildCommand` in merge-prep).
- E5 — `SITE_URL` silently falls back to localhost in production (fixed
  here, item 2 below; `/api/health` now reports `site_url_ok`).
- Dev-root review harness fix (PR #60) — `vercel dev` Astro framework
  server hijacked the `/r/:token` rewrite in tests; dev root now builds
  the legacy page and serves functions + rewrites like production.
- B5 (this change) — Owner-email Resend payload deterministic per lead:
  `Received` derives from the stored lead timestamp, so retries under the
  fixed idempotency key are byte-identical.
- B9/E5/B10 (this change) — Review-request links built from the tenant's
  `businesses.site_host` when known (else `SITE_URL`); health reports
  `site_url_ok` (production) and `mail_redirect_production_warning`.
- A9/C12 (this change) — Suspended gate in `api/tg.js` fails closed when
  the binding's business status is missing/null/unrecognised.
- C1 wording (this change) — Shipped privacy copy and the privacy draft
  no longer promise 60-day deletion; enforcement remains open below.

## STILL OPEN (MVP decision — not fixed on purpose)

- A2 — No `update_id` dedupe; mint/send handlers not idempotent under Telegram redelivery or double-tap (`api/tg.js`). Risk: duplicate alerts/invites on redelivery. Trigger: when there is more than one real client, or the first duplicate-alert report.
- A3/C5 — `/start <code>` bind path bypasses the bind-try throttles that pasted codes must obey (`api/tg.js`, `lib/db.js`). Risk: invite-code guessing via `/start`. Trigger: when invite codes are in real customers' hands.
- A5/C6 — Phone/invite caps enforced only at mint time (check-then-mint), never rechecked at redemption; caps can be exceeded. Risk: cap overrun under race/abuse. Trigger: when there are more than a few clients or the first cap breach is seen.
- A4 — Fixed-window `rate_limits` buckets used as mutexes are not exclusive across a bucket edge; replace-phone race can leave a business phoneless with no live invite. Risk: rare phoneless window during phone replacement. Trigger: when a client with several phones replaces one, or more than a few clients.
- A6 — Recognised commands and suspended-state replies have no per-chat rate limit (flood surface). Risk: bot spam/cost from one chat. Trigger: before the bot handles real-client traffic at any volume.
- A7 — Telegram 429/`retry_after` never handled; most send results ignored, failures invisible. Risk: silently lost alerts during Telegram throttling. Trigger: the first 429 seen in logs, or more than one real client.
- A8 — Command-path errors silent to the user; one callback path never answers; DB failure misreported as "bad code". Risk: owner confusion and support load. Trigger: the first real-client confusion report, or before multi-client support.
- B1/B2 — No Origin/CORS check on either public POST; honeypot + elapsed-time bot checks are client-controlled, and the urlencoded (no-JS) path disables the timing check entirely. Risk: spam/fake leads from any website. Trigger: before accepting untrusted public traffic beyond the first client, or the first spam-lead wave.
- B3 — No-JS submissions get a fresh server-minted idempotency key per POST, so retries/duplicates are stored and announced. Risk: duplicate leads from refresh/retry on the no-JS path. Trigger: when real visitors use the no-JS path, or the first duplicate complaint.
- B4 — Reusing an idempotency key with a different payload silently drops the new payload and replies "ok". Risk: a changed lead vanishes while the visitor sees success. Trigger: when retry collisions are observed, or more than a few clients.
- B6 — No durable retry/outbox for owner notifications; failed alerts are lost while the visitor is still told "sent". Risk: a real lead never reaches the owner. Trigger: the first lost owner alert that mattered, or before more than one real client depends on alerts.
- B7/B8/C4 — Review tokens never expire/rotate and are stored as plaintext bearer secrets (bind codes likewise); ratings are replaceable, enabling repeated low-rating alerts; the review page contradicts its own "no gating" rule. Risk: leaked/forever links, rating manipulation, repeat low-rating alerts. Trigger: when review links go to real customers beyond the demo, and before any token-leak incident response is needed.
- C2 — Tracked TEST-project schema copy stops at migration 0004; no guard test compares it to `supabase/migrations/` (rebuilt TEST DB would 404 on tenant resolution). Risk: a rebuilt test DB silently lacks post-0004 schema. Trigger: before rebuilding the TEST DB from the tracked copy, or with the next migration.
- C3 — Recorded payments (`applyPayment`) leave no durable audit trail: no business/date/amount/actor/delivery-id persisted. Risk: unreconciled payments and dispute exposure. Trigger: before accepting online payments.
- C1 (enforcement) — 60-day retention is promised in shipped copy but enforced nowhere; no code deletes, lists, or dates the retention deadline for terminated businesses, and there is no `status_changed_at` due-date alarm (wording softened in this change; internal docs still describe the 60-day intent). Risk: lead PII kept indefinitely past the stated period. Trigger: before deleting any lead data, on the first deletion request, or at lawyer review.
- E6 — Database calls have no timeout anywhere; Vercel function durations are uncodified except lead's 30s. Risk: hung functions burn duration and delay alerts on a sick DB. Trigger: the first slow-DB incident, or more than a few clients.
- P3 — 45 P3 entries were reported (A:5, B:13, C:11, D:6, E:10 headings; ~38 distinct clusters after de-duplication; full text preserved in `review.md`). Risk: low-severity polish/debt, individually small. Trigger: opportunistically when touching the area, or before multi-client scale hardening.

## Decisions taken while fixing (one line each)

- B5: a lead without a stored timestamp falls back to now() (fixtures only; stored leads always carry `created_at`) — keeps fixture emails sensible while real payloads stay deterministic.
- B9: brand asset URLs in emails stay on `SITE_URL` (deployment assets, not tenant links); only the review-request link moved to the tenant host. Health `ok` stays true; the new booleans are the failing/warning signal, matching the existing flag style.
- A9/C12: fail-closed is scoped to the binding gate (`bindingSuspended`); the global `isSuspendedStatus` semantics for row-based billing/operator checks are unchanged.
- C1: only the shipped visitor copy and the privacy draft changed; internal runbooks still describe the 60-day intent until enforcement exists.
