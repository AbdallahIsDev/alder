# Owner's sales and onboarding flow (decision record)

Recorded 2026-12-02. This is how the owner decided to sell and onboard a
client, from first contact to changes after launch. It is a decision record,
not a promise to a buyer. The buyer-facing text lives in
`docs/legal-drafts/what-is-included.md`; the legal drafts are separate.

The `{{publishDays}}` token is filled from `docs/legal-drafts/README.md`, the
one place for owner-set values.

## Step 0 — prepare a private sample site

Build a sample website from the business's **public** Google Business Profile
information. Copy it by hand, or have an agent read the public page in a
browser. Do **not** call an API, and do **not** copy third-party photos or
reviews from Google. The site stays private and unindexed: `indexable: false`
in `clients/<slug>.json`, on a temporary address. This is a sample to show,
not a published site.

## Step 1 — explainer video

Send a short video that shows the service and states the domain requirement
plainly: the business buys, renews and owns its own domain; we only connect
it. No domain, no password request.

## Step 2 — email, then a live call

Send an email with what is included and what the business must provide. Then
hold a live call to confirm the requirements before any payment: business
name, public information, own photos if wanted, the alert email and Telegram
phones, and the domain name and registrar. Do not take payment before that
call.

## Payment

The business pays through Whop: 499 USD for each period of 30 days, billed
recurring until cancellation. The 30 days start on the payment date Whop
shows, not on the publish date.

## Publish

After payment, publish within {{publishDays}} business days on the temporary
free address with `indexable: false`. Do not put the site on the business's
domain until that domain is bought and its records are in place. If a delay
is our fault, the full-period refund rule in the terms applies.

## Connect the domain

Use the steps in `docs/legal-drafts/domain-guide-for-clients.md`. Send the
client the DNS records to add themselves. **Never ask for their registrar
password.** Once the domain works on our deployment, set `indexable: true`
and rebuild. Until then the temporary address stays unindexed.

## Changes after launch

Photos, text and other small changes are made after launch on request, within
{{includedChanges}} changes in the first 30 days. New pages, redesigns and
other languages are outside the service. Answer change requests quickly as a
target, not a promise.

## Hard rule: no demo content on a real client

A real client's site **never** ships with demo reviews, demo statistics, the
demo phone number or the founder's name and story. `npm run client:check --
<slug>` refuses demo values, 555 phones, placeholder emails and missing live
settings for a non-demo client, and the build runs it too. A clean lint is the
gate; a visual check is not a substitute.

## Edge cases and the chosen handling

| Case | Handling |
|---|---|
| Client pays, then goes silent | Publish the sample as the live site on the temporary address from public information. Send one message asking for the alert email, Telegram phone and domain name. Do not invent content or buy a domain. The normal 30-day lifecycle runs from the payment date. |
| Client wants a refund in week 1 | Only the publish-time refund is automatic. If we published in time, there is no automatic refund: use the flagged blank in `refund-and-cancellation-policy.md` and ask the owner to decide. |
| Client pays with a different email | Keep Whop's payer address separate from the business's `owner_email`. Use the `owner_email` the client confirms on the call for notices. Do not move a Telegram binding between businesses: one account belongs to one business. |
| Domain delayed or never bought | Keep the site on the temporary address with `indexable: false`; send the DNS records again when the client is ready. The domain is the business's responsibility and does not stop the publish clock. |
| Client wants edits after launch | Do them on request within the included changes for the first 30 days. New pages, redesigns and other languages are out of scope; the owner decides whether to quote them separately. |
| Client cancels, then comes back | Cancelling stops the next charge; service runs to the end of the paid period and nothing is deleted. A later payment uses the same `applyPayment()` path: **Extend 30 days** restores a terminated business, Reactivate only a suspended one. Hold leads are never thrown away. |
| Price change | Applies only to future periods, with the notice period stated in the Terms of Service. Never change a period already paid for. |
