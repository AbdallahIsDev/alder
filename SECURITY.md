# Security

This repository holds a website, a lead intake API, a Telegram bot and a
database. Please report a vulnerability privately rather than in public.

---

## Reporting a vulnerability

Use **GitHub's private vulnerability reporting**. The report is visible only to
the maintainers, and it becomes a private advisory you can discuss in.

1. Open the repository on GitHub.
2. Go to the **Security** tab.
3. Click **Report a vulnerability**.
4. Fill in the form: what the problem is, how to reproduce it, and what you
   think the impact is.

Please do not open a public issue for a security problem, and please do not
post the details anywhere else while it is being worked on. Both make the
problem easier to find than it needs to be.

If the **Report a vulnerability** button is not there, private vulnerability
reporting is not switched on for this repository yet, and the repository
maintainer has to switch it on (see the repository's security settings) before
the form appears.

---

## What to include

- The type of problem and the file or endpoint it is in.
- The steps to reproduce it, or a request that shows it.
- What an attacker could do with it, and what they would need in order to do
  it.
- Whether the project has already been deployed anywhere and whether real
  data is in it.

A proof of concept is welcome. Please do not take data that is not yours, do
not degrade the service for other users, and do not access data that is not
yours to see.

---

## What to expect

- An acknowledgement, and an estimate of when there will be a fix.
- A fix, and a note in the release or the change log saying what changed.
- Credit in the advisory if you want it. Say so in the report, or leave it out.

Please give the maintainers a reasonable amount of time to publish a fix
before you disclose anything publicly.

---

## Supported versions

There is no released version yet: the project is pre-launch and is deployed
from the `main` branch. Fixes land on `main`.

| Version | Supported |
|---|---|
| `main` | Yes |
| Anything older | No |

---

## The parts that carry the most risk

For context, so a report can be aimed at the part that matters:

- **The lead intake API** (`api/lead.js`). It accepts what a visitor typed and
  stores it. The server is the real gate: the browser's checks are for
  convenience only.
- **The tenant selector** (`lib/tenant.js`). The business is chosen from the
  request `Host` and nothing else. A way to make one business's request land
  on another business's row is the most serious report this project can get.
- **The Telegram webhook** (`api/tg.js`). It decides what a chat is allowed to
  do from the sender's chat id, and every read and write is scoped to it.
- **The database access.** Row level security is deny-all with no policies and
  the application uses the service role key. The key exists only in the
  server's environment and must never reach a browser or a log.
- **The secrets.** `HEALTH_SECRET` and `CRON_SECRET` are different values, and
  the endpoints that need them refuse to run when they are unset rather than
  running unprotected.
