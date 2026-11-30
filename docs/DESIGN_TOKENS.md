# Design tokens

One file is the source of truth: `design-tokens.json` at the repository root.

Two generated consumers are committed so the site and the emails work without a
build step:

| Consumer | File | Written by |
|---|---|---|
| Site CSS custom properties | `assets/css/tokens.generated.css` | `npm run tokens` |
| Email numeric values | `lib/design-tokens.generated.json` | `npm run tokens` |

`assets/css/styles.css` imports the generated CSS first. The landing page, the
estimate modal, the no-JS form and the API result page read `var(--radius)` and
the named radius variables. The review page and every email builder import the
generated JSON; mail clients do not support CSS custom properties, so the
multiples are resolved to px by `lib/design-tokens.js` at runtime.

## Radius: one base, every other value a multiple

`radius.base` is **4 px** and is the only px radius in the source token file.
Everything else is a multiplier of that base. CSS writes
`calc(var(--radius) * n)`; the generated JSON keeps the multipliers and
`lib/design-tokens.js` resolves them to px for email and server HTML.

| Key | Multiple | Resolved | Used for |
|---|---|---|---|
| `radius.base` | 1 | `4px` | the single base token `--radius` |
| `radius.box` | 3 | `12px` | buttons, cards, fields, modal, menu, step squares, FAQ item container, before/after tags, DEV panel |
| `radius.image` | 2 | `8px` | standalone images (About, services, before/after, reviews) |
| `radius.section` | 12 | `48px` | CTA section bottom corners |
| `radius.arrowSquare` | 1 | `4px` | white arrow square inside a primary button |
| `radius.noJs` | 1 | `4px` | no-JS form button |
| `radius.apiCard` | 2 | `8px` | API result page card |
| `radius.reviewCard` | 2.5 | `10px` | review page card |
| `radius.reviewControl` | 2 | `8px` | review page button and textarea |
| `radius.faqCard` | 3 | `12px` | FAQ item container (question + answer, cream background) |
| `radius.ctaImage` | 3 | `12px` | CTA section image (larger than other standalone images) |
| `radius.email.card` | 2.5 | `10px` | email card and header band |
| `radius.email.innerCard` | 2 | `8px` | email inner card |
| `radius.email.button` | 2 | `8px` | email buttons |
| `radius.email.note` | 1.5 | `6px` | email note box |
| `radius.email.mobileCard` | 0 | `0` | email card on a narrow screen |

Review-card inner images take the box radius (3× = 12 px) because they sit
inside the card padding. Full-viewport overlays, round-by-design avatars, the
busy spinner and SVG paths are deliberately outside the radius rule.

To change a value: edit `design-tokens.json`, run `npm run tokens`, run `npm run
build`, then update any test that pins the old multiple. `tests/design-tokens.test.mjs`
fails if a numeric `border-radius` appears in a painted file outside the token
file, and `MD14`–`MD16` check the sitewide coverage.
