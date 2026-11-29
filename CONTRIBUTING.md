# Contributing

Thanks for taking the time. This file is short on purpose: setup, the rules for
a pull request, and how to run the tests.

---

## 1. Setup

You need **Node.js 24** and npm. That is the version the deployment runs.

```bash
npm ci
npm run serve
# → http://127.0.0.1:8791/index.html
```

`npm run build` bakes the client file into `dist/` and fails if anything is
left unresolved, so run it before you push anything that touches the page.

Nothing secret belongs in the repository. The two example files carry names
only, with empty values:

| File | Copy it to | For |
|---|---|---|
| `.env.example` | `.env` | The deployment. `.env` is gitignored. |
| `.env.test.example` | `.env.test` | A **dedicated TEST** Supabase project. Also gitignored. |

---

## 2. Branches and pull requests

- Work on a branch, never on `main`. Branch from `main` and keep it current.
- One topic per branch. A branch that fixes a bug and changes the styling is
  two pull requests.
- Never force-push a branch someone else is working on, and never rebase
  `main`.
- Open the pull request against `main` and say what changed and how you checked
  it. If a test proves a behaviour, say which test and what it would do
  without the change.
- Keep the diff small. A change that touches many files for one reason is
  usually two changes.

---

## 3. Tests must pass

Every pull request runs the suites that cover what it touched, and the full
suite before it is merged.

**The suites that need no database** run on their own:

```bash
node tests/billing.test.mjs
node tests/bot-text.test.mjs
node tests/modal.test.mjs
```

The README lists the full set of the database-free suites and what each one
covers.

**The whole suite** needs a dedicated TEST Supabase project:

```bash
npm run test:env-check          # what is still missing
node tests/run.mjs              # every registered suite
node tests/run.mjs tests/webhook.test.mjs   # one suite
```

The runner refuses to start unless `TEST_ENV=1` is set and `.env.test` points
at a project that is not the production one. There is no override, and the
runner checks its own canary before it goes on. **Never point the suite at
production**, and never use a real customer's data in a test.

If you change a behaviour, add the test that pins it. If you change an
assertion, say in the pull request what it meant before and what it means now.

---

## 4. Code style

Match the code around your change. This repository has no linter config, so
the style is the existing code:

- ES modules (`import` / `export`), two-space indentation, single quotes,
  semicolons.
- One file, one job, and a comment at the top of the file saying what it is
  for and what it must never do.
- Named exports for the things other modules use; a default export only for a
  handler.
- No new dependency without a reason that fits in the pull request. The
  runtime dependencies are kept to two on purpose.
- Fail closed. An unknown host, an unknown token or a missing configuration
  must refuse, not guess.
- Never log a name, a phone number, an email address, a note, a raw IP, a
  token, a chat id or a URL from the API. Failures are codes.

---

## 5. Schema changes

A schema change is a new numbered file, `supabase/migrations/000N_name.sql`,
and it is registered in `lib/migrations.js` in the same pull request. The
migrations are additive and idempotent, and a test proves the list covers the
directory. Apply it to the TEST project; the owner applies it to production.

---

## 6. Documentation

- The code is the source of truth; the documentation explains it. When the two
  disagree, the code is right and the documentation is out of date.
- A change in behaviour, a command, a duration, a limit or a decision updates
  `SESSION_HANDOFF.md` in the same pull request. `AGENTS.md` explains the rule
  and where each kind of change belongs.
- `docs/` holds one file per topic. `docs/README.md` is the index; a new
  document goes in there.

---

## 7. Secrets

Never commit a secret, a token, a chat id, a bind code, a lead or a
`.env` file. `.env*` is gitignored, and `.env.example` and `.env.test.example`
carry names only. If you ever paste a real credential into a file, a commit or
a message, say so immediately so it can be rotated — a deleted commit is not
enough, the value has to change.
