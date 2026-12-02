# Privacy notice for the business buying the service (DRAFT, not reviewed by a lawyer)

This notice is for the business that buys the Akora subscription. It is not the
privacy notice for people who fill in a form on your website: that one is
`privacy-notice.md`. The two notices cover different data and have different
readers.

## Who is responsible

[your legal name] ("we") runs the service and decides what is done with the
data described here. **[REVIEW FLAG]** For some data we act for the business
and for some we act for ourselves. The owner and lawyer must decide which
role applies to which table before this notice is published.

## What we store

| Data | Why we have it | Where it lives |
|---|---|---|
| The owner's email address | service notices, billing messages and invitations | `businesses` table |
| Telegram chat ids of the connected phones | to deliver alerts; one Telegram account belongs to one business | `business_chats` table |
| Business name, website address and website information | to prepare and run the hosted website | `businesses` table and the client file |
| Billing status and dates, including the paid-until date | to run the 30-day subscription and its notices | `businesses` table |
| Which notice was sent, by which channel, when, and whether it arrived | to check that notices went out and to answer support questions | `business_events` table; no message text, no address, no chat id |
| Requests sent through your website | to deliver them to you and to keep your request list | `leads` table, on your behalf |

We do not store card numbers. Whop handles the payment separately: it collects
payment details in its own checkout and holds the membership and payment
status. **[TO VERIFY AFTER WEBHOOK TEST]** Which Whop fields we receive and
how long Whop keeps payment data are not confirmed in this repository; Whop's
own privacy terms govern that data.

## Who sees it

- The business's connected Telegram phones see requests, their own status and
  the request list. Staff phones see requests but not invites or billing.
- Our operator screens show a business's status, phone counts and lead counts.
  They do not show a visitor's name, phone, email or note.
- We use Supabase (database, `us-east-1`), Vercel (hosting), Resend (email),
  Telegram (alerts) and Whop (payment) to carry or store this data.
- A person on our side with database access can see all of it. **[REVIEW FLAG]**
  Who that is, and how that access is protected, must be named before this
  notice is sent to a customer.

## How long we keep it

- While your service is active, we keep the data needed to run it.
- After termination we keep it for 60 days. Deletion is manual: there is no
  purge job and nothing is deleted automatically.
- You can ask us earlier to show you, correct or delete your business data. We
  do this by hand.

## Your rights and how to contact us

Write to [support Telegram account] or [support email address] to ask for a
copy, a correction or deletion, or to ask a question about this notice.
**[REVIEW FLAG]** Rights that apply under the law where you are, and how we
handle a request, are for the owner and lawyer to fill in.
