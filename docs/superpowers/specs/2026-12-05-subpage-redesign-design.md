# Sub-page redesign — design

Date: 2026-12-05. Branch: `fix/subpage-redesign` (off `fix/modal-focus-ring`, which is off `origin/main`).
Approved by owner 2026-12-05: direction A (unique opening per page) + fix the repeated header on all sub-pages.

## Why

Every sub-page opens with the same block (`pageHead()` in `lib/pages.js`): dark ink band,
small eyebrow label, page title, intro line. On About the label and title are the same words
("About Alder" / "About Alder"). Every page feels like the same page. The owner wants each
page to open in its own way, inside the existing design system.

## Problems found in the current pages

1. About: eyebrow == title, word for word. Values are the same generic card grid as Services/Projects.
2. Services: service cards render big empty cream photo blocks (no service has an image in config);
   the demo intro literally reads "Demo services. Replace these with your own."
3. Contact: phone, email, address, hours all carry the same weight in one plain list;
   the main action (call) does not stand out. With no map image, the two-column grid is unbalanced.
4. All sub-pages: identical dark band + label + title + intro opening.

## Rules that do not change

- Design system (`docs/DESIGN_SYSTEM.md`): no new colours, fonts, shadows or radius values.
  Boxes 4px via tokens; pills/circles keep their geometry.
- One `<h1>` per page, then `<h2>`/`{h3}`; semantic landmarks; mobile 320/375/1280, no horizontal overflow.
- Missing image = solid cream block only when an image slot exists; never third-party photos.
- Roof-line motif at most once per page, only where content has steps.
- No invented business facts. All visible words come from existing copy keys
  (`content/roofing.json` defaults, client file wins). No new copy keys except one default
  value (`servicesIntro`) added to the content set, using an already-registered key.
- Lead modal, CTA band, header/footer chrome unchanged. Home page unchanged.
- `index.html` template untouched (sub-page markup lives in `lib/pages.js`).

## Shared change: `pageHead()`

`pageHead()` no longer renders an eyebrow label for any sub-page. Callers stop passing one.
The ink-band title+intro treatment remains for the pages that keep it (Projects, Reviews, FAQ,
Service areas, Privacy, Terms, 404, single Service). Service detail keeps its estimate button action.
Legal pages keep title + effective-date line (now the intro, no label).
The eyebrow copy keys only the sub-pages used (`contactEyebrow`, `servicesPageTitle`,
`servicesPageIntro`, `projectsEyebrow`, `areasEyebrow`, `legalEffectiveLabel`, `notFoundEyebrow`)
are removed from `lib/client-schema.js`, both client files and the content set: the build refuses
unused client copy keys and gate CC15 refuses unused schema keys, so keeping them breaks the build.
Home-only keys (`aboutEyebrow`, `servicesEyebrow`, `reviewsEyebrow`) stay, home sections use them.

## About (`/about/`)

New opening, light background, no band:
- Two-column grid (stacks on mobile). Left: `<h1>` statement heading, lead paragraphs
  (`aboutP1`, `aboutP2`), signature block, estimate button. Right: crew photo (cream block if none),
  set lower than the text column for asymmetry.
- Heading copy: `aboutHeading` value changes. Alder: "The people who sell your roof build it."
  (taken from the client's own `aboutP1`, not invented). Content default: "Who builds your roof".
- Values: three cards in a row (owner correction 2026-12-05, replacing the numbered-rows plan).
- Then, unchanged: credentials check-list, CTA band. The How we work section is the home's own
  `.hws` section (owner correction 2026-12-05), not the simplified roof-line motif.

## Services (`/services/`)

New opening, light background, no band:
- Split head like the home services section: left `<h1>` from existing keys
  `servicesTitleA` + highlighted `servicesTitleB` (`.hl`) + `servicesTitleC`
  ("Four ways we take care of your roof" on Alder); right column `servicesIntro` text.
  Add a neutral `servicesIntro` default to `content/roofing.json`; fix Alder's demo
  `servicesPageIntro` placeholder text (no longer used on the page, but must not ship as-is).
- Service list: numbered rows (01, 02, …) — number, `<h2>` title, summary, arrow square link.
  Whole row is the link to the service page. Hairline rules between rows.
  A thumbnail shows only when the service has an image in config (fixes empty cream blocks).
- Then, unchanged: estimate-steps roof motif, FAQ excerpt, CTA band.

## Contact (`/contact/`)

New opening, dark ink (deliberately different from the light About/Services openings):
- `<h1>` keeps `contactTitleA` + highlighted `contactTitleB` (`.hl`).
- Phone first, big: small muted label above a large phone number link with arrow square,
  hidden when no phone is configured. Email second, medium, hidden when empty.
- Below, on light: remaining details (address, service area, hours) as quiet rows;
  emergency note as its own block; map figure only when configured.
- CTA band stays at the bottom (existing estimate-modal path, covered by contact-lead tests).

## Tests

- `tests/pages.test.mjs`: add PG12 (no eyebrow label in any built sub-page head; About h1 is the
  new statement, not a repeat of a label), PG13 (Services page: one row per service, numbered,
  linking to each service page, no empty photo block in a row without an image),
  PG14 (Contact page: phone link appears in the opening block before the details list).
- Existing PG gates (one h1, unique titles/descriptions, no dead links) must keep passing.
- Mutation check: temporarily restore an eyebrow on About -> PG12 fails; revert -> passes.
- Run targeted suites only: `pages`, `content-config`, `modal`. Full suite not run.

## Verification

- Build demo client (`npm run build`) and check `/dist/services/`, `/dist/about/`, `/dist/contact/`
  through the local server; owner reviews visually on the live server.
- One review artefact: `_debug/patches/fix-subpage-redesign-review.diff` with apply-check
  against fresh `origin/main` and a secret scan (counts only). Push is dry-run only;
  `main` is never pushed to.

## Out of scope

- Home page sections, single-service page body (beyond losing the eyebrow), Projects/Reviews/FAQ/Areas
  bodies (only the eyebrow goes), new images or copy facts, new colours/fonts/radius, modal changes.
