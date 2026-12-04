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
