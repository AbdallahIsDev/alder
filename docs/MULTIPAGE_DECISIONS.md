# Multi-page decisions

Each decision: what was chosen, and the one-line reason. Ambiguity was resolved with the
safest choice; nothing here needed a question to the owner.

## Branch and scope

- **Branch stays `arena/9f0ea813-alder`.** The session rules fix this session to its branch; the
  `multipage-site` name in the brief cannot be used. Base is `origin/main` at a8430de (the
  `local-wip-1204` branch is absent and `sample-safety` is not on origin/main).
- **Out of scope (not built):** blog, store or checkout, login, owner dashboard, any database-backed
  page. Reason: the brief lists them as out of scope.

## Build and config

- **Pages are off by default.** A client gets only the home page until `pages.<id>.on` is true.
  Reason: a page that is not configured must never appear empty.
- **A page with no content is never built, even if on.** Projects, reviews, FAQ, service areas
  and services each need at least one item. Reason: "hidden when empty".
- **Content set = defaults, client file = override.** `contentSet` names `content/<name>.json`;
  copy from both is merged, the client wins per key. Reason: plumbing set can be replaced without code.
- **Fact-bearing copy is never in a content set.** Business facts (about text, service descriptions,
  review quotes, FAQ answers, stats, captions) come only from the client file or structured config.
  Reason: "never invent facts"; a neutral default must not assert a fact.
- **Page labels come from the content set** (`pages.<id>.label`), so navigation words are configurable.
- **Home stays the template.** `index.html` is still the home page and the output of the build for
  it is unchanged except for one key in the runtime `window.BIZ` object (`siteRoot`). Reason: the
  home must look the same; the C1 baseline moved deliberately (dated comment in the test).
- **`{{siteRoot}}` is the shared origin** (og:image, JSON-LD url). `{{url}}` is the page's own
  canonical URL. Reason: sub-pages need the page URL for canonical but the same image origin.
- **Sitemap lists every built page except 404, and only for indexable clients.** Reason: the demo
  client is non-indexable and must not publish a sitemap.
- **Robots and sitemap for non-indexable clients: no sitemap file at all** (unchanged behaviour).

## Robots, meta and structured data

- **404 is always non-indexable** (noindex, no canonical, no OG/Twitter, not in the sitemap).
- **For a non-indexable client (the demo), every sub-page is also non-indexable in the same way.**
  Reason: the brief's rule applies to non-indexable pages; the home keeps its existing tags
  because its output must not change.
- **Sub-pages do not repeat the home's business JSON-LD.** Each sub-page emits only the structured
  data its own content supports (Service, FAQPage). Reason: "JSON-LD only where data exists"; the home
  block includes demo ratings that must not be copied across pages.

## Legal

- **Legal links default to the built pages.** `legal.privacy` / `legal.terms` accept an external
  https URL override. An off page removes its footer link. Reason: no link to a missing page.
- **Legal text comes from the content set's section plan, filled from `legal.*` and code facts.**
  No lawyer has reviewed it; the pages say so only in the LAWYER_REVIEW document, never on the site.

## Visual

- **Radius:** base 4px token; only FAQ items and the CTA image at 12px (token multiplier 3).
- **Missing image = solid cream block, no text.** Reason: never third-party photos, no placeholder copy.
- **Motif on at most two sections per page**, and only where the content has a natural shape
  (process steps, a timeline, before/after, stats or a CTA band).

## Test baselines and harnesses (2026-12-04)

- **Home pin moved (C1).** The home now differs from the origin/main build only by the nav and footer links that
  come from config, and by the `.ba` guard for sub-pages. Reason: the spec requires those links to be config-driven.
  Checked by diffing the home against a build of a8430de: 24 lines, all of them in the expected places.
- **CL1 changed meaning.** The demo footer now links to `/privacy/` and `/terms/` (the built pages), where it used to
  show no legal link. Reason: legal links default to the real pages.
- **Clean client:check fixture (LC1).** The fixture now carries complete `legal.*` fields and drops the demo flag
  from its structured items. Reason: a real client has those values, and the check must pass on a clean client.
- **Dev root links `content/`.** `tests/dev-root.mjs` links the content set into the dev root. Reason: the build
  reads `content/<name>.json`; without the link B2 failed.
- **Radius R1 scans the new page code.** `lib/pages.js` and `lib/site.js` join the raw-radius scan. Reason: the
  sub-pages' markup is generated there. R2 needs an external browser tool and is not runnable here (logged in the handoff).
- **Environment-only failures on base too.** Suites that need a database, `vercel dev`, a mail or Telegram stub, or the
  `agent-browser` CLI fail identically on a8430de. They are not caused by this branch and are listed in SESSION_HANDOFF.md.
- **Home head follows the indexable rule (C1 re-pinned again, C17 meaning changed).** A non-indexable client's home
  now drops canonical and OG tags, like every other page. Reason: the spec says non-indexable pages carry none.
  The body is unchanged. C17 now asserts "no canonical" and still checks the production-host attributes.
- **Contact lead path (tests/contact-lead.test.mjs).** The modal is opened from the contact page, and the delivery
  is run in jsdom against a fake /api/lead on loopback. Not covered: stepping through the wizard by clicks (it
  animates and waits on timers). Reason: a step-by-step jsdom drive is brittle; the wiring and the request are tested.
- **Static page suite (tests/pages.test.mjs)** builds with assets copied, so the link check sees the real files.
- **Demo sample copy is visible on the demo site.** The demo's FAQ answers (timing, insurance, warranty wording),
  service and project text, review quotes, stats (rating, years, warranty) and footer trust lines are sample text
  from the original home and the demo file. They are marked `demo: true` in `clients/alder.json`, and
  `npm run client:check` fails any non-demo client that still has them. Reason: the demo must show every page;
  the client file replaces them, and no sample text is ever shipped to a real client.

## Projects detail (decided 2026-12-04, not built)

- **Projects expandable detail is not built.** Each project card shows its title, type, location,
  summary and image only (`lib/site.js` `projects`). A project has no detail page and no expandable
  panel. Reason: the client file has no field for case detail (challenge, work done, photos, dates),
  so a panel would need a schema change and client-supplied text that no client has written yet.
  Revisit when a client has case detail to show; it would then be a new optional field per project,
  hidden when empty, with its own decision entry.
- **Project filter stays.** The Projects page filters cards by `type` (a small script that only hides
  cards). No project data is invented to fill it; with no project, the page is not built.

## Home sections: config-driven? (checked 2026-12-04)

- **Home Projects, Reviews and FAQ are not config-driven and not hidden when empty.** They are template
  markup in `index.html`, filled from copy keys (`project1Caption`..`project4Caption`, four fixed review cards
  with bundled images, `faq1`..`faq6`). A build with `projects`, `reviews` and `faqGroups` set to `[]` still
  renders all three sections (checked with a throwaway client, removed afterwards).
- **Not changed here.** The instruction keeps the home the same except for nav and footer links, and these
  sections carry the owner's UI polish. Making them read the config (and hide when empty) is a separate change
  with its own visual check. The sub-pages (`/projects/`, `/reviews/`, `/faq/`) are config-driven and are not
  built when their lists are empty.

## Button copy and variants (2026-12-04)

Every button label has its own copy key and default text in `content/roofing.json`. A client file (`clients/*.json`) may override any of them. Labels use Title Case, the same as the header button, across the whole site. Form-control labels (Back, Close, Continue, Send My Request, Start Over) follow the same rule.

| Placement | Copy key | Default text | Icon slot | Variant |
|---|---|---|---|---|
| Header bar and mobile menu | `btnEstimate` | Get a Free Estimate | `estimate` | arrow square (right) |
| Home hero | `btnHero` | Request a Free Estimate | `hero` | arrow square (right) |
| About | `btnAbout` | Ask About Your Roof | `about` | plain (no square) |
| How we work | `howCtaLabel` | Get a Free Estimate | `how` | plain (no square) |
| Final CTA band | `btnCta` | Get My Free Estimate | `cta` | arrow square (right) |
| Sub-page CTA bands | `btnSub` | Get a Free Estimate | `sub` | arrow square (right) |
| Services section | `btnInspection` | Get a Free Inspection | `inspection` | arrow square (right) |
| Projects (ghost) | `btnProjects` | See Our Recent Roofs | `projects` | no icon |

Each placement's icon name and position are config keys (`btn<Slot>Icon`, `btn<Slot>IconPosition`). The plain variant is `none`. A plain button has no `<i>` square, so the hover script does not tag it as a primary button.

Root cause of the How we work arrow square being invisible: the hover script paints the arrow square as a gradient in `--bx-fill`. On that button `--bx-fill` is the accent red, the same as the button, so the square was red on red. The plain variant removes the square on that button. The arrow squares on red or dark placements are white (`--white`), so they stay visible.

The first step copy changed to start with the first call, so it fits the closing line "From first call to final shingle, we handle it all.": step 1 title "Start with your first call". The step 1 description now opens by talking through the roof.
