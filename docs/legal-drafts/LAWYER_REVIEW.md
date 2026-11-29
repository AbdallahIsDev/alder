# DRAFT FOR LAWYER REVIEW

Internal index of review flags and proposed clauses. Not legal advice. Not for
customers. A lawyer who knows the law of the place where the owner and the
customers do business must review and adapt this before any customer signs.

Use it with `terms-of-service.md`, `privacy-notice.md` and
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
"This website is currently unavailable." — with no form, no progress, no close
button and no navigation; the form endpoint also answers 410 and stores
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

## 4. Refund and chargeback

**Fact.** There is no payment integration and no amount stored anywhere in
the code. A refund rule is therefore a blank, not a behaviour. `WHOP.md`
section 4 says the seller, not Whop, decides refunds and chargebacks and bears
the $15 chargeback fee. `docs/OPERATIONS.md` section 3b has unbuilt design
notes only: a refund would mean termination, and a chargeback would mean
suspension until resolved. `terms-of-service.md` section 8 still carries an
empty refund bracket.

**Proposed clause.** "If you stop the service before the end of a paid period,
[refund rule for the unused days: for the owner and lawyer]. If a payment is
charged back, we may suspend the service while the matter is resolved
[decision needed]. Fees charged by the payment provider are [who bears them]."

**[REVIEW FLAG]** Owner and lawyer decision. Do not promise an automatic
refund or an automatic chargeback action: neither exists in the code. Decide
the formula, who pays the chargeback fee, and whether a contested payment
suspends access. Align this clause with the section 8 bracket in
`terms-of-service.md`.

## 5. A late payment starts a fresh 30 days

**Fact.** Recording a payment calls `applyPayment()`. The new `paid_until` is
`max(paid_until, now) + 30 days`: from the old end date if the business is
still paid, from the current date if it is overdue or has never been billed.
A paid period is never shortened. A second tap answers "Already extended."
and changes nothing. The operator records each payment by hand.

**Proposed clause.** "If you pay after the due date, a new 30-day period
starts on the day we record your payment. If you pay before your current
period ends, the new period starts when the current one ends, so you lose no
days. We never shorten a period you have already paid for."

**[REVIEW FLAG]** "The day we record" is not the day the customer sent the
money; is that wording fair, and should a bank delay count? Dates in the
system are UTC — does the contract need to say so? How are part-months and
short/long months handled?

## 6. Auto-renewal and cancellation disclosure

**Fact.** The code does not auto-charge and does not renew anything. There is
no payment-provider code; a payment is a date the operator enters with
**Extend 30 days**. A provider is only a roadmap item (`SESSION_HANDOFF.md`
section 9). `terms-of-service.md` section 2 says the customer pays in advance,
and section 8 says the customer can stop by telling us in writing.

**Proposed clause.** "The service does not renew itself and does not charge
you automatically. Each 30-day period is paid in advance. You can end the
service at any time by telling us in writing. [If automatic renewal is
introduced, the disclosure, the renewal date and the cancellation steps go
here, before the first live payment.]"

**[REVIEW FLAG]** Owner and lawyer decision: whether to turn on auto-renewal
at all, and if so what disclosure is legally required, how the customer
cancels, and how much notice is needed. The clause above must not survive a
decision to auto-charge; the wording would then be false.

## What is fact / what is a decision

| Topic | Code-backed fact | Blank for owner / lawyer |
|---|---|---|
| Held leads | form stores with `held_at`; Telegram notice names a sanitised first name only, daily email is count-only; released on Reactivate or Extend | [REVIEW FLAG] first-name disclosure while suspended; how long leads may be held; what if never restored |
| Site when off | full landing page still served; form holds when suspended; when terminated the form is replaced by one neutral sentence (from `/api/site-state`) and stores nothing; whole-host holding page not built | which of the three site options applies; misleading-advertising risk of the rest of the page; notice before a change |
| Retention and export | 60 days; no purge job; export is a manual database query; deletion is a manual script | "may" vs "will" delete; export format and deadline; manual-only promise |
| Refund and chargeback | no payments and no amounts in code | refund formula; chargeback action and who pays the fee |
| Late payment | `max(paid_until, now) + 30 days`; a paid period never shortens | "recorded" vs "paid" day; UTC vs local date; part-months |
| Auto-renewal and cancellation | no auto-charge, no provider code | whether to auto-renew; disclosure text; cancellation route and notice |
