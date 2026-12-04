# DRAFT FOR LAWYER REVIEW

Internal index of review flags and proposed clauses. Not legal advice. Not for
customers. A lawyer who knows the law of the place where the owner and the
customers do business must review and adapt this before any customer signs.

Use it with `terms-of-service.md`, `service-privacy-notice.md`,
`refund-and-cancellation-policy.md`, `what-is-included.md`,
`domain-guide-for-clients.md`, `privacy-notice.md` and
`data-processing-summary.md` in this folder. Those drafts say what the code
does; this file marks what the code does not decide. Every **[REVIEW FLAG]**
is a blank for the owner and the lawyer, not a promise already made.

Facts below come from `docs/OPERATIONS.md` (sections 2, 3, 3b and 8),
`docs/WHOP.md`, `SESSION_HANDOFF.md` section 7, and the constants in
`lib/lifecycle-config.js`. No secret values and no lead data appear here.

## 1. Leads captured while a service is suspended

**Fact.** "Suspended" can be triggered by late payment or by the operator. The
website form still accepts requests. Each request is stored in full and marked
with `leads.held_at`. The visitor is told it was saved and is asked to call;
no confirmation email is sent. The owner gets one short Telegram notice per
held lead (at most 20 an hour) naming only the visitor's sanitised FIRST name
— one whitespace token, at most 20 characters, or a neutral "a new customer"
sentence when the token is unusable; no surname, phone, email or message is
ever sent. The daily owner email still carries the count only, with no name.
The operator's own screens show counts only.
On Reactivate or on **Extend 30 days**, every held lead becomes an ordinary
lead, the owner's `/leads` list shows it, and the notice says how many were
released. Nothing is deleted at any step.

**Proposed clause.** "If your service is suspended, our form still accepts
requests. We save each request but hide its details from you until the service
is active again. The Telegram notice names only the visitor's first name;
the daily email tells you only how many arrived. We never send a surname,
phone number or notes while the service is suspended. Visitors are told to
call you instead of waiting for a reply. When the service is restored, every
held request appears in your request list."

**[REVIEW FLAG]** Is saving a request with no reply acceptable, and for how
long? What happens to held leads if the service is never restored? Does the
visitor notice say enough about the delay? **[REVIEW FLAG — 2026-11-29]**
Showing the visitor's first name in a Telegram notice while the service is
suspended is a change from the old no-data-at-all rule: is that disclosure
acceptable under the applicable privacy law and the privacy notice, and must
it be described to the visitor before they submit? Is the count-only email
enough for the business, or must it get the contact details at once?

## 2. What a suspended or terminated site shows

**Fact.** The whole landing page is still served in both states; what changes
is the estimate form. While suspended, the form holds the request (section 1).
When terminated, the page asks `/api/site-state` once and that endpoint answers
one word about the host (`served`, `suspended` or `terminated`, with nothing
about the business). On `terminated` the form is replaced by one sentence —
"This business isn't accepting requests through this form right now. Please call them directly." — under the heading
"This form is not available." — with no form, no progress, no close button and no navigation; the form endpoint also answers 410 and stores
nothing. A failed, unknown or unreadable answer changes nothing: the site stays
as it was. `docs/OPERATIONS.md` section 3b lists three options: (1) one neutral
sentence in the form, which is what is built today; (2) a neutral holding page
for the whole host, which is **not built** — the page is static and its state
arrives after paint; (3) redirect the host to the operator's contact page,
which loses the client's SEO. `SESSION_HANDOFF.md` section 7, fact 11, records
the same limitation.

**Proposed clause.** "While your service is suspended, your website stays
online and the form still accepts requests, which we hold. If your service is
terminated, your website stays online, the form is replaced by the sentence
'This website is currently unavailable.', and it accepts and stores no new
requests. We do not take your website down and we do not redirect its address
without asking you."

**[REVIEW FLAG]** The owner must choose one of the three options before the
first customer pays; the clause above states option 1. Is a site whose header,
sections and phone number still describe a business that is not taking work
misleading, even with the form replaced? If option 2 or 3 is chosen later, who
builds it, and how much notice is the business given?

## 3. Retention and export after termination

**Fact.** The retention period is 60 days (`RETENTION_DAYS`). Nothing in the
code deletes a business, its phones or its leads: termination is a status
change, not a deletion. The 60 days are a promise kept by hand. There is no
purge job. A copy is a database query a person runs by hand — there is no
export button. Deleting a business after the period is a manual run of the
offboard script; deleting one lead is a separate manual script.

**Proposed clause.** "We keep your data for 60 days after your service ends.
During that time you can ask us for a copy or ask us to delete it, and we do
this by hand. After 60 days we may delete it. We do not delete anything
automatically."

**[REVIEW FLAG]** "May delete" or "will delete"? What does the copy contain,
in what format, and within how many days of the request? Does asking for
deletion before 60 days end the service as well? Is a manual-only service
acceptable to promise in a customer contract?

## 4. Refund and chargeback (recurring Whop billing)

**Fact.** The service is sold as a 499 USD subscription for each period of 30
days through Whop. The owner decided that the 30 days start on the payment
date Whop shows, and that there is one automatic refund: a full refund of the
period if we do not publish the website in time because of us. No amount,
refund rule or chargeback rule exists in the code. There is no Whop webhook
yet: a payment is still recorded by hand with **Extend 30 days**. `docs/WHOP.md`
section 4 says the seller, not Whop, decides refunds and chargebacks and bears
the 15 USD chargeback fee; Whop is merchant of record for card-network rules
and settlement only. `docs/OPERATIONS.md` section 3b has unbuilt design notes:
a refund would mean Terminate, and a chargeback would mean suspension until
resolved. The public drafts carry the publish-time refund and a flagged blank
for every other case.

**Proposed clause.** "If we do not publish your website within the stated time
because of us, you get a full refund of that period. If you cancel after a
paid period has started, the part already used is not refunded. Any other
refund is decided by us in writing. A disputed charge follows Whop's process;
the seller bears Whop's chargeback fee."

**[REVIEW FLAG]** Owner and lawyer decision. Decide the formula for other
refunds, what "because of us" means, who pays the chargeback fee (the owner's
decision today follows `docs/WHOP.md`), and whether a disputed payment
suspends access. **[TO VERIFY AFTER WEBHOOK TEST]** Neither an automatic
refund nor an automatic chargeback action exists in the code today. Do not
publish the drafts until the flagged blank is filled.

## 5. The paid period starts on the Whop payment date

**Fact.** The owner decided that the 30 days start on the payment date shown
by Whop, even though the website is published afterwards. The grace period
after the due date is part of what gives the days back: the service keeps
working for those days, so a payment made inside grace does not take them
away. The code still records money by hand: `applyPayment()` sets the new
`paid_until` to `max(paid_until, now) + 30 days`, from the old end date when
still paid and from now when overdue. A second tap answers "Already extended."
and changes nothing. **[CHANGES WHEN WEBHOOK IS BUILT]** The webhook is
designed to take the period end from Whop rather than from the moment the
delivery arrives.

**Proposed clause.** "Each period of 30 days starts on the payment date shown
by Whop. The service is published after payment. The grace days after the due
date are days you have already received: if you pay inside that window, the
new 30 days still start on Whop's payment date and the grace days are not
taken away from you."

**[REVIEW FLAG]** "Payment date shown by Whop" is not necessarily the day the
customer sent the money. Is that wording fair, and should a bank delay count?
Dates in the system are UTC — does the contract need to say so? How are
part-months and short or long months handled?

## 6. Automatic renewal and cancellation disclosure

**Fact.** The service is sold with automatic recurring Whop billing: Whop
charges every 30 days until the buyer cancels. `docs/WHOP.md` section 6.6 says
Whop retries a failed renewal for five days and may then cancel the
membership; access during that window depends on the seller's checkout
setting; the exact retry times are not documented. The code does not charge
and does not renew: there is no provider code, and a payment is a date the
operator enters with **Extend 30 days**. **[CHANGES WHEN WEBHOOK IS BUILT]**
Payment dates and membership status will come from Whop. Today a cancellation
by message is handled by a person in Whop; there is no API call. Our own
grace, suspension and termination still follow `lib/lifecycle-config.js`
(grace 5 days, suspension at 5 days, termination at 15 days after the due
date), independent of Whop's retry schedule.

**Proposed clause.** "You are charged every 30 days until you cancel. You can
cancel in Whop or by writing to us. Cancelling stops the next charge; the
service runs to the end of the paid period. A failed payment is retried by
Whop on its own schedule; our own grace and suspension periods run from the
due date as set out in the terms."

**[REVIEW FLAG]** Owner and lawyer decision: what disclosure is legally
required for automatic renewal, how much notice of a renewal or price change
is needed, whether a cancellation by message is enough, and how the two
clocks (Whop's retries and our grace) must be described so a buyer is not
misled. **[TO VERIFY AFTER WEBHOOK TEST]** Exact Whop cancellation clicks,
retry times and access behaviour during a failed renewal.

## 7. Payment-date start of the period (decision record)

**[REVIEW FLAG]** The owner decided on 2026-12-02 that the 30 days start on
the payment date shown by Whop, not on the publish date. Decide whether the
buyer must be told this before paying and where the statement must appear.
`what-is-included.md` and `terms-of-service.md` both state it.

## 8. Publish-time refund (decision record)

**[REVIEW FLAG]** The owner decided on 2026-12-02 that a full refund of the
period is automatic if we do not publish within the stated time because of
us. Decide what counts as "because of us" (for example a missing domain from
the business is not), how the refund is issued, and who checks the clock.
All other refund cases remain a blank in `refund-and-cancellation-policy.md`.

## 9. Domain responsibility (decision record)

**[REVIEW FLAG]** The owner decided on 2026-12-02 that the business buys,
renews and owns its own domain at a registrar of its choice, that we only
connect it, and that we never buy or renew a domain for a business. If the
domain expires, is moved or its DNS changes, the site on it stops and that is
the business's responsibility. Decide whether this need is prominent enough
in `what-is-included.md` and `domain-guide-for-clients.md`.

## 10. Content and claims responsibility (decision record)

**[REVIEW FLAG]** The owner decided on 2026-12-02 that the business must own
or have the right to use the photos, logo, name and reviews it gives us, and
that statements such as "licensed" or "insured" must be true. We do not
publish invented reviews or numbers on a client's website. Decide whether a
written confirmation from the business is needed before launch.

## 11. Automatic renewal disclosure (separate from section 6)

**[REVIEW FLAG]** The owner decided on 2026-12-02 to sell a recurring
subscription rather than a one-off payment. Section 6 records the code and
payment facts; this item is the open disclosure decision: wording, timing,
where the buyer sees it, and what happens if the buyer misses the renewal
notice. Do not reuse the old sentence "the service does not renew itself":
it is false for this sale.

## 12. Governing law with an owner and customers in different countries

**[REVIEW FLAG]** The owner is in one country and buyers may be in others.
The governing-law blank in `terms-of-service.md` must be filled with a real
choice by the owner and checked by the lawyer. Decide the court or forum and
whether a local consumer law overrides the choice for any buyer. No law is
named in these drafts on purpose.

## 13. No lawyer has reviewed anything yet (recorded decision and standing risk)

**Fact.** On 2026-12-02 the owner decided to wait for lawyer review until
about 5 clients. This is a recorded owner decision, not advice. The standing
risk is that every document in this folder is unreviewed while it is used
with real buyers, and that a lawyer may later require changes to text already
shown to those buyers. Keep this item open until a lawyer has reviewed the
documents; do not delete it because the first sale went well.

## What is fact / what is a decision

| Topic | Code-backed fact | Blank for owner / lawyer |
|---|---|---|
| Held leads | form stores with `held_at`; Telegram notice names a sanitised first name only, daily email is count-only; released on Reactivate or Extend | [REVIEW FLAG] first-name disclosure while suspended; how long leads may be held; what if never restored |
| Site when off | full landing page still served; form holds when suspended; when terminated the form is replaced by one neutral sentence (from `/api/site-state`) and stores nothing; whole-host holding page not built | which of the three site options applies; misleading-advertising risk of the rest of the page; notice before a change |
| Retention and export | 60 days; no purge job; export is a manual database query; deletion is a manual script | "may" vs "will" delete; export format and deadline; manual-only promise |
| Refund and chargeback | no amounts or refund rules in code; no webhook; Whop fee 15 USD per chargeback per `docs/WHOP.md` | publish-time refund details; other refund formula; dispute action; who pays fee |
| Start of period | code uses `max(paid_until, now) + 30 days` when Extend is pressed; owner decided Whop's payment date starts the period | "payment date" wording, UTC vs local dates, part-months |
| Auto-renewal and cancellation | sold as recurring Whop subscription; code does not charge; no webhook; Whop retries 5 days, exact schedule unconfirmed | disclosure text, cancellation route, notice period, two-clock explanation |
| Domain | business buys and owns it; we only connect it; client guide gives DNS records, never asks for a password | how prominent the responsibility must be |
| Content and claims | site starts from template plus public information; no invented reviews or numbers | written confirmation before launch |
| Governing law | no law named in any draft | owner's choice of law and forum; local consumer law |
| Legal review | none; owner decided to wait until about 5 clients | standing risk until a lawyer reviews |

## Client-website Privacy and Terms (updated 2026-12-04)

**No lawyer has reviewed the client-website Privacy Policy or Terms of Use.** The site pages say nothing about review,
and nobody may describe them as legally reviewed.

What the code does (facts, from the code): the business is the controller of visitor data; the operator (the
party that runs the software) is the processor. The browser stores these items and no others: a session-only estimate
draft (`<prefix>-est-draft-v1`, restored for up to 24 hours), a 30-day suppression of the estimate invitation after the
visitor closes it (`<prefix>-est-closed-until-v1`), a "never again" flag after a send (`<prefix>-est-sent-v1`), and a
once-per-tab-session invitation flag (`<prefix>-est-invited-v1`). No cookies are set. The estimate form sends name, phone,
email, ZIP, service, home type, timing, age band, notes and a claim checkbox to `/api/lead`.

What the pages now say (drafted from the code, not reviewed):
- **Privacy, paused or ended service.** A paused business holds the request: it is saved, the business gets a short
  message with no personal data, its owner email carries only a count (at most once a day), and the visitor gets no
  confirmation email. An ended business accepts nothing and stores nothing; the form shows "This form is not available."
  Checked against `api/lead.js`, `lib/held-leads.js` and `lib/lifecycle-config.js` on 2026-12-04. The draft's own
  wording for the ended state was not what the site shows, so the site uses the code's wording.
- **Privacy, retention.** "Requests are kept for up to 60 days and then deleted by hand." Matches the code (no purge job).
- **Terms, links to other websites.** A review page or social profile may lead elsewhere; the business does not control
  it and is not responsible for its content or privacy practices.
- **Terms, intellectual property.** The site's text and layout belong to the business or are used with permission.
- **Legal links.** The footer links to the built Privacy and Terms pages unless `legal.privacy` / `legal.terms` gives an
  https address. A URL is required only when that page is off (`client:check`).

Open questions for the lawyer:
- **Governing law and forum.** `legal.governingLaw` is blank in the draft; the owner chooses it, and local consumer law applies.
- **Retention wording.** Whether the page should say "may" or "will" delete, and the period. The code keeps leads for 60 days with no purge job.
- **Paused service.** Whether saving a request with no reply is acceptable, for how long, and what happens if the service
  is never restored. Whether the owner email with a count, and the short message to the business, are enough notice.
- **First-name disclosure while suspended.** Whether the held-lead notice may name the visitor's first name (section 1).
- **Links and intellectual property.** Whether the links and IP wording are enough for the business's own content and
  any third-party links it adds.
- **Children.** Whether the site may be used by under-18s, and what the page should say.
- **Cookies and storage.** Whether the list of browser-stored items above is complete and whether any consent wording is needed.
- **Accessibility statement.** Whether a statement is required or expected, and what it promises.
