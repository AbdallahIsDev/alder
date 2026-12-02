# Terms of service (DRAFT, not reviewed by a lawyer)

Seller brand: **Akora**. This agreement is between [your legal name] ("we",
"us") and the business that buys the subscription ("you").

These terms are written once for every kind of business we serve. They are
separate from the legal pages on your own website: those are your documents,
not these terms.

## 1. The service

We sell a hosted service: a website we prepare for you from our template using
information about your business that is already public, the request form on
that website, and alerts that send each request to the Telegram chats and the
email address you connect. You can list requests, mark them and remove them in
Telegram.

You buy the service, not the code and not the website as property. You receive
no source code and you do not own the website we host for you.

## 2. Price and payment

- The price is 499 USD for each period of 30 days.
- You pay through Whop. Billing is automatic and recurring: Whop charges you
  every 30 days until you cancel.
- The 30 days start on the payment date shown by Whop, not on the day we
  publish your website.
- The grace days after the due date are time you have already received. If you
  pay inside that window, the new 30 days still start on Whop's payment date,
  and the grace days are not taken away from you.

## 3. If a payment is late

All times are counted from the end of your paid period (the "due date").

| When | What happens |
|---|---|
| 3 days before the due date | We send you a reminder. |
| On the due date | We tell you the payment is overdue. The service keeps working. |
| 4 days after the due date | We send a final notice. The service keeps working. |
| 5 days after the due date | **The service is suspended.** |
| 10 days after the due date | We warn you that the service will be terminated. |
| 15 days after the due date | **The service is terminated.** |

We send each notice to every Telegram chat you connected and to your email
address. A notice can arrive up to one day after the moment in the table,
never before it, except a reminder or a warning, which can arrive up to one
hour early.

Whop retries a failed renewal on its own schedule for up to five days and may
then cancel the membership. Our clock is separate: the grace, suspension and
termination above run from the due date. With the values in force today,
Whop's five retry days and our five grace days end together; suspension comes
at 5 days and termination at 15 days after the due date. **[TO VERIFY AFTER
WEBHOOK TEST]** The exact retry times, what Whop does to access during the
retry window, and how a membership change reaches our system are not confirmed.

**[CHANGES WHEN WEBHOOK IS BUILT]** Today a payment is recorded by hand: the
operator presses "Extend 30 days" after seeing the money. When the Whop
webhook is built, the payment date and the period end will come from Whop
instead.

## 4. What "suspended" means

- Your Telegram chats show your service status and nothing else.
- Your website form still accepts requests. We store them. You do not see
  them while the service is suspended. We tell you that a request arrived,
  without its details.
- A visitor who sends the form is told that the request was saved and that
  calling you is faster. The visitor gets no confirmation email.
- When you pay, the service is switched on again and you see every request
  that arrived meanwhile.

## 5. What "terminated" means

- Your Telegram chats show your service status and nothing else.
- Your website form accepts no requests: it is replaced by the sentence
  "This website is currently unavailable." and nothing a visitor types is
  stored. The rest of your website stays online as it was.
- Your data is not deleted at termination. See section 6.
- If you pay within the retention period, we switch the service on again
  with all your data.

## 6. Your data after termination

- We keep your data for 60 days after termination.
- During that time you can ask us for a copy, or pay and continue.
- After that time we may delete your data. Deletion is permanent, and is done
  by hand: there is no automatic purge.
- You can ask us to delete your data earlier, in writing.

## 7. Suspension or termination by us for other reasons

We can suspend or terminate the service if you use it against the law, send
unwanted messages through it, or put the service or other customers at risk.
We tell you when we do. Sections 4, 5 and 6 apply in the same way.

## 8. What is included and what is not

Included:

- a website prepared from our template with your business's public
  information;
- the request form, alerts to the Telegram chats and email address you
  connect, and a request list you can manage in Telegram;
- {{includedChanges}} small changes after launch in the first 30 days, made
  on request. We aim to answer change requests quickly; that is a target, not
  a promise.

Not included: new pages, redesigns, other languages, buying or renewing your
domain, writing new marketing text or taking new photographs, and any promise
that every alert is delivered.

## 9. Publishing and the temporary address

We prepare your website before payment from public information about your
business. After payment we publish it within {{publishDays}} business days on
a temporary free address. Your own domain is connected later, after you buy
it and give us what we need to connect it. If we do not publish within that
time because of us, you get a full refund of that period. That is the only
automatic refund rule; see section 13.

## 10. Your domain

You buy, renew and own your own domain at a registrar of your choice. Domains
usually cost around 10 to 20 USD a year (an estimate, not a price we charge).
You pay the registrar, not us. We only connect the domain to the website we
host. We never buy or renew a domain for a business.

If your domain expires, is moved, or its DNS records change, the website on
that domain stops working. That is your responsibility. The short steps are
in `domain-guide-for-clients.md`.

## 11. Your content and your claims

Your website starts from our template filled with information about your
business that is public. Photos, text and other changes are made after launch
on request, inside what section 8 includes.

You are responsible for everything your website says. You must own the
photos, logo, name and reviews you give us, or have the right to use them.
Statements such as "licensed" or "insured" must be true. We do not publish
invented reviews or invented numbers on your website.

## 12. Automatic renewal, cancellation and stopping

Whop charges you every 30 days until you cancel. To cancel in Whop, open your
membership in your Whop account and use Whop's cancel control. **[TO VERIFY
AFTER WEBHOOK TEST]** The exact clicks depend on Whop's current interface.

You can also cancel by message: write to [support Telegram account] or
[support email address]. We treat that as your cancellation notice and stop
the next charge. **[CHANGES WHEN WEBHOOK IS BUILT]** Today this is a manual
step in Whop, not an automatic API call.

Cancelling stops the next charge. The service runs to the end of the paid
period you already have; after that the timeline in section 3 applies. We do
not delete anything when you cancel.

## 13. Refunds

The one automatic refund is the publishing-time refund in section 9: if we do
not publish your website within the stated time because of us, you get a full
refund of that period.

**[REVIEW FLAG]** Every other refund case is for the owner and the lawyer to
decide. Proposed text: "If you cancel after a paid period has started, the
part of the period already used is not refunded. Any other refund is decided
by us in writing." Nothing else is automatic.

If a payment is charged back, the fee charged by Whop is borne by us, the
seller (docs/WHOP.md lists 15 USD per chargeback). The short public policy is
`refund-and-cancellation-policy.md`.

## 14. Payment provider

Whop takes the payment. We do not store your card details. Whop is the
merchant of record for card-network rules and payment settlement only.
**[TO VERIFY BEFORE SELLING]** docs/WHOP.md says tax is the seller's unless
the Whop tax service is switched on, and that Whop collects and remits tax
only in supported places. Confirm which mode is enabled before making any
statement about tax to a buyer.

## 15. What we do not promise

- We send each request to Telegram and to email. We cannot promise that
  Telegram or your email provider delivers it, and there is no guaranteed
  delivery queue today. Check your request list regularly.
- We do not promise uninterrupted service or a fixed repair time.
- **[REVIEW FLAG]** Limits of liability, exclusions and any service credit:
  proposed text needed from the lawyer.

None of this takes away rights you have under the law that applies to you.

## 16. Support

Telegram: [support Telegram account]. Email: [support email address].

## 17. Changes to these terms

We tell you at least [number] days before a change takes effect.

## 18. Law and place

**[REVIEW FLAG]** Governing law and courts: [governing law and courts]. The
owner and customers may be in different countries, so the lawyer must decide
which law applies and where a dispute is heard.
