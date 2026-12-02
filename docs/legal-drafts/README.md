# Legal drafts

**These are drafts written by a developer. They are not legal advice and no
lawyer has reviewed them. Do not give them to a customer as they are.** The
owner decided on 2026-12-02 to wait for a lawyer until about 5 clients; that
is a decision and a standing risk, recorded in `LAWYER_REVIEW.md` §13.

What they are for: they state, in plain words, what the software actually
does, so that the lawyer starts from facts and the final documents do not
promise something the system does not do.

The service is sold by **Akora** as a monthly subscription for 499 USD per
period of 30 days, paid through Whop. The buyer buys a hosted service — a
website, a request form and Telegram and email alerts — not the code and not
the site as property. These documents are written for every niche, not just
one trade: do not put any single industry into the terms or policies.

## The two separate document sets

The terms for the service and the legal pages of a client's own website are
**two different sets of documents**. Do not mix them.

- Service documents (sold to the business that pays us): `terms-of-service.md`,
  `service-privacy-notice.md`, `refund-and-cancellation-policy.md`, plus the
  buyer pages `what-is-included.md` and `domain-guide-for-clients.md`.
- Client website documents (shown to the people who fill in a client's form):
  `privacy-notice.md` and the client's own terms page, which the client
  provides.
- Internal: `data-processing-summary.md` and `LAWYER_REVIEW.md`. Never send
  either to a customer.

| File | For whom | What it covers |
|---|---|---|
| `terms-of-service.md` | the business that buys the service | service, price, recurring billing, lifecycle, refund rule, domain, content, support |
| `service-privacy-notice.md` | the business that buys the service | what we store about the business, what Whop stores, who sees it, retention |
| `refund-and-cancellation-policy.md` | the buyer, Whop's Return policy document | cancel anytime, the one automatic refund, other refunds, chargebacks |
| `what-is-included.md` | the buyer, before paying | what you get, what you provide, publishing, alerts, stopping, cancel |
| `domain-guide-for-clients.md` | the business owner, non-technical | buy your own domain and send us the records, never your password |
| `privacy-notice.md` | people who fill in a client's website form | what is stored, who sees it, how long it is kept |
| `data-processing-summary.md` | the business, and its lawyer | who decides about the data, who only stores it, where it is stored |
| `LAWYER_REVIEW.md` | the lawyer, and the owner | review flags, decisions and proposed clauses — not for customers |

## Keep them equal to the code

Every number below is a constant in `lib/lifecycle-config.js`:

| In the drafts | Constant | Value today |
|---|---|---|
| reminder before the due date | `RENEWAL_REMINDER_DAYS` | 3 days |
| grace period | `GRACE_DAYS` | 5 days |
| suspended period | `SUSPENDED_DAYS` | 10 days |
| termination after the due date | `TERMINATE_AFTER_DAYS` | 15 days |
| data kept after termination | `RETENTION_DAYS` | 60 days |
| one paid period | `EXTEND_DAYS` | 30 days |

If you change a constant, change the drafts. If the lawyer changes a number,
change the constant. A customer must never read one number and get another.

Owner-set values are **not** code constants. This is the one place they are
written; the drafts use the token from the first column and `npm run
legal:build` fills it in:

| Token | Value today | How it is set |
|---|---|---|
| `publishDays` | 3 | business days after payment; owner-set 2026-12-02 |
| `includedChanges` | [number] | small changes in the first 30 days; owner-set blank |

## What the software does not do (say so, or build it)

- It does not take payments: Whop does. There is no Whop webhook yet, so money
  is recorded by hand with **Extend 30 days**. A cancellation by message is
  also handled by hand in Whop.
- It does not charge automatically or renew anything by itself, even though
  the subscription sold on Whop is recurring. Whop retries failed renewals on
  its own schedule.
- It does not issue refunds or act on chargebacks. There is no amount stored
  in the code.
- It does not buy or renew a domain. The business buys its own domain; we only
  connect it.
- It does not delete data on a schedule. Deletion after the retention period
  is done by hand with the offboard script.
- It has no export button. An export is a database query done by hand.
- It does not delete one person's data on request by itself. That is the
  `delete:lead` script, run by hand.
- It has no guaranteed delivery queue for alerts. Delivery to Telegram and
  email is best effort.
- No lawyer has reviewed any of these documents.

Text in [square brackets] is a blank to fill in. `**[REVIEW FLAG]**` marks a
decision that is still open. Neither may reach a customer.

## Publishing to Whop

Whop's **Settings → Terms and tax → Policy documents** takes three PDFs:

| Markdown source | PDF name in Whop | Purpose |
|---|---|---|
| `terms-of-service.md` | Terms of Service | the service terms |
| `service-privacy-notice.md` | Privacy policy | notice for the business buying the service |
| `refund-and-cancellation-policy.md` | Return policy | the short refund and cancellation page |

A EULA is **not needed** for this service. In the same settings, switch on
**Require terms and conditions acceptance** so the buyer must accept the
Terms of Service at checkout.

`npm run legal:build` renders those three PDFs from the markdown into
`_debug/legal-pdf/` (gitignored). It also checks the other customer-facing
pages (`what-is-included.md`, `domain-guide-for-clients.md` and
`privacy-notice.md`) for the same problems. It exits 1 and prints every
offending line while any customer-facing text contains a `[square-bracket]`
blank, a `REVIEW FLAG`, an unresolved `{{token}}`, a `TO VERIFY AFTER WEBHOOK
TEST` note or a `CHANGES WHEN WEBHOOK IS BUILT` note. No PDF is written until
they are all gone. Internal documents may keep their flags; they are not
rendered.

## Checks before you publish

- [ ] Every number in the customer text matches the table above (3 reminder,
      5 grace, 10 suspended, 15 termination, 60 retention, 30 per period). No
      other duration is written into a draft.
- [ ] `npm run legal:build` exits 0: no `[square-bracket]` blanks, no
      `REVIEW FLAG`, no `TO VERIFY AFTER WEBHOOK TEST`, no `CHANGES WHEN
      WEBHOOK IS BUILT` and no unresolved `{{token}}` in customer-facing text.
      PDFs are in `_debug/legal-pdf/`.
- [ ] The three PDFs are uploaded to Whop's **Settings → Terms and tax →
      Policy documents**: Terms of Service, Privacy policy, Return policy.
- [ ] **Require terms and conditions acceptance** is switched on in Whop.
- [ ] Open the checkout as a buyer: check whether the support address in the
      owner's Whop details is visible to buyers. Those details currently show
      a home address. If buyers can see it and that is not intended, replace
      it in Whop before taking money.
- [ ] The product page and FAQ use the same words as `what-is-included.md`
      and link to the same documents as the PDFs. No second, older copy of
      the policies is reachable.
