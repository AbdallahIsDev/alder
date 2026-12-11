# Sub-page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give About, Services and Contact openings that do not look like each other, and remove the repeated eyebrow+title band from every sub-page.

**Architecture:** All sub-page markup is generated in `lib/pages.js` from `clients/<slug>.json` merged over `content/roofing.json`; styling lives in the sub-page block at the end of `assets/css/styles.css` (tokens only). Home `index.html` is untouched. Each named page gets its own opening section built from existing copy keys and config data; `pageHead()` loses its eyebrow for every remaining page.

**Tech Stack:** Node 24, `build-static.js`, plain CSS tokens, JSDOM file tests (`tests/pages.test.mjs` gates PG).

**Spec:** `docs/superpowers/specs/2026-12-05-subpage-redesign-design.md`

> **Owner ruling 2026-12-05:** no new unit tests. Task 1 (PG12–PG14) is cancelled; verification is
> existing suites + build + live visual check only. Tasks 2–6 otherwise unchanged.

## Global Constraints

- No new colours, fonts, shadows or radius values. Boxes use `--box-radius` (4px); circles/pills keep their geometry.
- One `<h1>` per page; semantic landmarks; no horizontal overflow at 320/375/1280.
- No invented business facts; visible words only from existing copy keys / client config. No new copy keys; `servicesIntro` + `servicesTitleA/B/C` defaults may be added to `content/roofing.json` (already-registered keys).
- Missing image = cream block only where an image slot is rendered; a service row without an image renders no photo block at all.
- Roof motif at most once per page. Modal, header/footer chrome, CTA band and home page unchanged.
- `index.html` is never rewritten wholesale; this plan does not touch it.
- Targeted tests only (`pages`, `content-config`, `modal`). Full suite is not run.

## Review Focus

- Client with no phone/email set: Contact opening renders title+intro only, no empty `tel:`/`mailto:` links. Pinned in Task 5 by the existing empty-guard pattern plus PG14 asserting every `tel:` href has a number.
- Service with an image vs without: thumb renders only with an image (PG13 pins the no-image demo case; image branch is the same conditional used by `card()` today).
- About with no values configured: values section omitted entirely (existing `values.length` guard preserved, Task 3).
- Client missing `servicesTitleA/B/C`: content-set defaults added in Task 4 so the Services `<h1>` never leaks `{{tokens}}` (build fails on leftovers; PG3/PG4 catch it).
- Mobile widths: every new grid stacks under 900px and rows use flexible columns only; owner visual check on the live server is the final gate (recorded as not machine-verified).

---

### Task 1: Failing gates PG12–PG14

**Files:**
- Test: `tests/pages.test.mjs`

**Interfaces:**
- Consumes: built demo pages map `pages[dir+url].html` already loaded in the suite; helper `strip()`.
- Produces: gate IDs `PG12`, `PG13`, `PG14` used by later tasks' verification steps and the mutation check.

- [ ] **Step 1: Add header comment lines** for PG12/PG13/PG14 next to PG1–PG11.
- [ ] **Step 2: Write the gates**

PG12: for every demo sub-page (all URLs except `/` and `/404.html` itself is included — every built page), the stripped HTML contains no `class="label"` inside the first `<section>`; and the About page `<h1>` text equals the `aboutHeading` copy value from the merged Alder copy and contains none of `{{`.
PG13: Services page contains exactly one `data-svc-row` per configured Alder service (4), each row's link `href` is that service's `/services/<slug>/`, rows are numbered `01`–`04` in order, and no row contains `class="ph` (no image configured).
PG14: Contact page opening contains `href="tel:` with a non-empty number before the first `contact-list`, and the page contains no `href="tel:"` / `href="mailto:"` with an empty value.

- [ ] **Step 3: Run and verify red**

Run: `node tests/pages.test.mjs`
Expected: PG12 and PG13 FAIL (eyebrow present, no `data-svc-row`), PG14 FAIL (no phone link in opening), PG1–PG11 PASS.

- [ ] **Step 4: Commit**

```bash
git add tests/pages.test.mjs docs/superpowers/specs/2026-12-05-subpage-redesign-design.md docs/superpowers/plans/2026-12-05-subpage-redesign.md
git commit -m "test: PG12-PG14 pin the sub-page openings before the redesign"
```

### Task 2: `pageHead()` loses the eyebrow everywhere

**Files:**
- Modify: `lib/pages.js` (`pageHead` at ~line 55; callers in `renderService`, `renderProjects`, `renderReviews`, `renderFaq`, `renderAreas`, `renderPrivacy`, `renderTerms`, `renderNotFound`)
- Modify: `assets/css/styles.css` (remove the now-dead `.page-head .label` rule in the sub-page block)

**Interfaces:**
- Consumes: nothing new.
- Produces: `pageHead({ title, intro, actions = '' })` — no `eyebrow` parameter; all callers updated in this task.

- [ ] **Step 1: Change `pageHead`** to render only title, optional intro, optional actions.
- [ ] **Step 2: Update every caller** in the files above to stop passing `eyebrow`. Legal pages pass only title + effective-date intro. Service detail keeps its estimate-button `actions`.
- [ ] **Step 3: Delete the dead CSS rule** `.page-head .label { color: var(--muted) }` and fix the §5127 comment to say the band remains for these pages.
- [ ] **Step 4: Run** `node tests/pages.test.mjs` — PG12's label half and PG1–PG11 PASS; PG13/PG14 still FAIL (expected, Tasks 4–5).

### Task 3: About opening + numbered values

**Files:**
- Modify: `lib/pages.js` `renderAbout` (~line 136)
- Modify: `assets/css/styles.css` (sub-page block: `.about-open`, `.about-open-grid`, `.val-rows`, `.val-row`, `.val-no`)
- Modify: `clients/alder.json` (`copy.aboutHeading` -> "The people who sell your roof build it.")
- Modify: `content/roofing.json` (`copy.aboutHeading` -> "Who builds your roof")

**Interfaces:**
- Consumes: `pageHead` new signature is NOT used here; `estimateButton()` (existing, line ~64); `roofMotif(HOW_STEPS, …)` unchanged; CSS tokens `--ink/--white/--muted/--accent/--box-radius/--gap/--pad`.
- Produces: opening markup `<section class="wrap about-open"><div class="about-open-grid"><div>` with `<h1>`, `aboutP1`, `aboutP2`, `.sign`, estimate actions; photo `<figure class="photo">` second column. Values render as `<ol class="val-rows">` with `<li class="val-row"><span class="val-no">01</span><div><h3>…</h3><p>…</p></div></li>`, still guarded by `values.length`.

- [ ] **Step 1: Rewrite the top of `renderAbout`** — drop `pageHead`, emit the grid above. Photo column `margin-top` offset only at `min-width: 900px`.
- [ ] **Step 2: Replace the values card grid** with `val-rows` list; keep `{{aboutValuesTitle}}` as the `<h2>`.
- [ ] **Step 3: Add CSS** in the sub-page block: grid `1fr` mobile / `1.1fr .9fr` at ≥900px, `gap: var(--gap)`-scale spacing from existing tokens, `.val-no` accent square with white number (existing step-square geometry via `--box-radius`, no literal radius).
- [ ] **Step 4: Change the two `aboutHeading` copy values** listed above.
- [ ] **Step 5: Run** `node tests/pages.test.mjs` — PG12 PASS now; PG13/PG14 still FAIL (expected).

### Task 4: Services opening + numbered rows

**Files:**
- Modify: `lib/pages.js` `renderServices` (~line 158)
- Modify: `assets/css/styles.css` (sub-page block: `.svc-open`, `.svc-index`, `.svc-row`, `.svc-no`, `.svc-thumb`, `.svc-arrow`)
- Modify: `content/roofing.json` (add defaults: `servicesIntro`, `servicesTitleA` "Four ways we ", `servicesTitleB` "take care", `servicesTitleC` " of your roof")
- Modify: `clients/alder.json` (`copy.servicesPageIntro` placeholder -> the `servicesIntro` sentence)

**Interfaces:**
- Consumes: `.sec-head.split` / `.sh-l` / `.sh-r` home classes; `.hl`; `faqItems`, `roofMotif(ESTIMATE_STEPS,…)`, `ctaBand()` unchanged.
- Produces: opening `<section class="wrap svc-open"><div class="sec-head split"><div class="sh-l"><h1>{{servicesTitleA}}<span class="hl">{{servicesTitleB}}</span>{{servicesTitleC}}</h1></div><div class="sh-r"><p class="intro">{{servicesIntro}}</p></div></div></section>`; list `<ol class="svc-index">` of `<li><a class="svc-row" data-svc-row href="/services/<slug>/"><span class="svc-no">01</span><span class="svc-row-main"><h2>title</h2><p>summary</p></span>[thumb]<span class="svc-arrow">→svg</span></a></li>`. Thumb only when `s.image` is non-empty; number is `padStart(2)` of index+1.

- [ ] **Step 1: Rewrite `renderServices` head + list** per Interfaces; delete the `card()` grid and the old `pageHead` call. Keep FAQ excerpt + motif + CTA sections as they are today.
- [ ] **Step 2: Add CSS**: rows are full-width grid `auto 1fr auto` (thumb slot `auto` when present), hairline top border from `--border-hairline`/`--cream` as existing lists do, last row bottom border; hover only recolors the arrow square to accent (existing button-square colours) — no new shadows/radius.
- [ ] **Step 3: Copy defaults/fixes** listed above.
- [ ] **Step 4: Run** `node tests/pages.test.mjs` — PG13 PASS; PG14 still FAIL (expected). Also run `node tests/content-config.test.mjs` — PASS (new content keys are registered keys).

### Task 5: Contact opening

**Files:**
- Modify: `lib/pages.js` `renderContact` (~line 252)
- Modify: `assets/css/styles.css` (sub-page block: `.contact-open`, `.contact-action`, `.contact-k`, `.contact-phone-link`, `.contact-mail-link`)

**Interfaces:**
- Consumes: `biz.phone/biz.tel/biz.email`, `site.openingHours`, `site.contact.emergencyNote/mapImage` — same config reads as today; `.hl`, `.page-title`, `.sub2` home classes.
- Produces: `<section class="contact-open"><div class="wrap"><h1 class="page-title">{{contactTitleA}}<span class="hl">{{contactTitleB}}</span></h1><p class="sub2">{{contactIntro}}</p>[phone action][mail action]</div></section>` then the light details section. Phone action: `<p class="contact-action"><span class="contact-k">{{contactPhoneLabel}}</span><a class="contact-phone-link" href="tel:…">number <span class="svc-arrow">→svg</span></a></p>`, rendered only when `biz.phone`. Details `<dl class="contact-list">` keeps only address/area/hours rows (phone/email move to the opening); emergency aside and map figure keep today's guards.

- [ ] **Step 1: Rewrite `renderContact`** per Interfaces.
- [ ] **Step 2: Add CSS**: `.contact-open` reuses the `.page-head` ink colours/padding values (declare once, do not restate different values); phone link `font-size: clamp(28px, 4vw, 44px)`, white, arrow square accent; mail link 20px-scale via `--fs` multiples already used nearby; `.contact-k` small muted label.
- [ ] **Step 3: Run** `node tests/pages.test.mjs` — PG14 PASS, all PG PASS. Run `node tests/contact-lead.test.mjs` — PASS (modal path untouched).

### Task 6: Docs, mutation check, build, artefact

**Files:**
- Modify: `docs/DESIGN_SYSTEM.md` (§3 row for section heading + §5/§6 note: sub-page openings are per-page; no eyebrow band)
- Modify: `SESSION_HANDOFF.md` (one fact line: sub-page openings are per-page, no eyebrow; gates PG12–PG14)

- [ ] **Step 1: Doc edits** above.
- [ ] **Step 2: Full targeted verification**

Run: `node tests/pages.test.mjs`, `node tests/content-config.test.mjs`, `node tests/modal.test.mjs`
Expected: all PASS. Record counts.

- [ ] **Step 3: Mutation check** — temporarily re-add an eyebrow to the About opening in `lib/pages.js`, run `node tests/pages.test.mjs`, expect PG12 FAIL; revert exactly; re-run, expect PASS.
- [ ] **Step 4: Build and serve check** — `npm run build`, then curl `/dist/about/`, `/dist/services/`, `/dist/contact/` on the running local server (200s, no `{{` leftovers).
- [ ] **Step 5: Commits** — one commit per task above (`git commit` steps in Tasks 1–5 style; Task 6 docs with the task it documents is acceptable if squashed by the executor — keep messages `feat:`/`docs:` style used in this repo). Never commit `_debug/`.
- [ ] **Step 6: Review artefact** — `git diff origin/main...HEAD > _debug/patches/fix-subpage-redesign-review.diff`; report bytes/lines, `git apply --check` in a fresh `origin/main` worktree, secret-scan match count (0 expected), `git push --dry-run origin fix/subpage-redesign`. Do not push, do not touch `main`.
