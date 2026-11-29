# Assets

Every image, font, icon and video the website ships, how it is produced, and the
rules that keep it correct. This file is the reference the README links to; the
source of truth for the sizes is `scripts/images.config.json`.

---

## 1. Where things live

| Path | What it holds |
|---|---|
| `assets/images/` | Photography: hero stills, services, projects, reviews, the CTA image, the OG card |
| `assets/images/hero/` | The hero stills, their posters and the hero video files |
| `assets/fonts/` | `geist-var.woff2` (display) and `inter-var.woff2` (body) |
| `assets/icons/` | `favicon.svg`, `favicon-32x32.png`, `apple-touch-icon-v1.png`, `icon-192-v1.png`, `icon-512-v1.png`, `icon-maskable-512-v1.png` |
| `assets/email/` | `logo-on-dark.png` and `logo-on-light.png`, the logos the emails attach |
| `assets/js/vendor/` | GSAP, ScrollTrigger and Lenis, vendored so the page has no third-party request |
| `assets/css/` | `styles.css` and the generated `tokens.generated.css` |
| `_source-assets/` | The full-resolution originals. **Not in the repository** (gitignored): they are large, and the encoded outputs are the only copies that ship. |

---

## 2. The image pipeline

One command produces every encoded image:

```bash
npm run images          # encode what changed
npm run images:force    # re-encode everything
```

It reads `scripts/images.config.json`. For each target folder it resizes the
source to the exact target size, encodes AVIF and WebP, then raises the
encoder quality until the result clears an **SSIM floor of 0.985** against the
lossless resize, and finally tries one quality step lower and keeps it only if
it still clears the floor. The comparison is against the resized original, not
the source, so the floor measures codec loss only.

The run is **idempotent**: a file whose outputs already exist and are newer
than the source is skipped, so re-running costs nothing.

| Flag | Effect |
|---|---|
| `--force` | Re-encode every file, even when the outputs are current |
| `--only=<target>` | Only the named target from the config |

### Targets and sizes

| Target | Source folder | Output folder | Size | Formats |
|---|---|---|---|---|
| `services` | `_source-images/services` | `assets/images/services` | 960 × 640 | AVIF + WebP |
| `before-after` | `_source-images/before-after` | `assets/images/before-after` | 1000 × 667 | AVIF + WebP |
| `reviews` | `_source-images/reviews` | `assets/images/reviews` | 930 × 620 | AVIF + WebP |
| `cta` | `_source-images/cta` | `assets/images` | 940 (fit `inside`) | AVIF + WebP |

Some files have a pinned quality in the config (`pin`), where the automatic
search picks a result that is too soft. Raise or lower the pin rather than the
global floor when a single image looks wrong.

---

## 3. The files that ship

| File | Size | Format |
|---|---|---|
| `hero-1.webp` / `.avif` | 1672 × 941 | AVIF + WebP |
| `hero-1-m.webp` / `.avif` | 900 × 1125 (phone) | AVIF + WebP |
| `hero-2`, `hero-3` | same family, one desktop and one phone size each | AVIF + WebP |
| `hero-poster` | 1920 × 1080 | AVIF + WebP |
| `hero-poster-mobile` | 864 × 1080 | AVIF + WebP |
| `hero-1080.h264.mp4` | 22.8 MB | H.264, 1080p |
| `hero-1080.av1.mp4` | 17.7 MB | AV1, 1080p |
| `hero-m.h264.mp4` / `hero-m.hevc.mp4` | 10.1 MB / 10.0 MB | Phone size |
| `hero-4k.h264.mp4` / `hero-4k.av1.mp4` | 28.0 MB / 27.7 MB | 4K |
| `cta-roof` | 940 × 564 | AVIF + WebP |
| `about-crew` | 840 × 1050 | AVIF + WebP |
| `og-image.jpg` | 1200 × 630 | JPEG (Open Graph needs it) |

**The hero video is not re-encoded.** It is the largest asset in the repository
and the measured cost of the hero is already accepted; changing a frame means
re-running the whole pipeline and re-checking the page. Do not resize it,
replace it or add a slider without an explicit instruction.

---

## 4. Naming rules

- **A changed image needs a new file name.** Browsers and crawlers cache an
  image by its URL, so replacing `hero-1.webp` in place leaves many visitors
  with the old picture. Use `hero-1-v2.webp` and point the markup at the new
  name.
- One base name per picture, one file per format: `name.webp` and `name.avif`
  sit next to each other, and the markup picks one with `<picture>`.
- The service and review sets are named by position (`service-replacement`,
  `review-1`), because the markup addresses them by position.

---

## 5. Alt text

Every `<img>` carries an `alt`. When a picture changes, the `alt` changes with
it and describes **the picture that is actually there**, not the brief it was
made from. A description of the visible subject ("a roofer kneeling on a new
shingle roof beside a nail gun") is what a screen reader needs and what a
search engine indexes.

The images are licensed stock, not commissioned photography. Before a client
sees the page, swap in real photographs of their own work and rewrite the
`alt` and the captions to match.

---

## 6. The preloader drawing

The preloader is an inline SVG in `index.html`: a front elevation of a house
with a 6:12 gable roof, drawn with 20 paths in one tween. It is versioned
inside the page rather than as a separate file, and the current version is
final. Do not add paths to it: two earlier drafts were rejected because, at
the real preloader size, most of their extra detail rendered under 4 px while
tripling the file size.

---

## 7. Fonts and icons

- `geist-var.woff2` is the display face, `inter-var.woff2` the body face. Both
  are variable fonts, self-hosted: the page makes no third-party request.
- Icons are regenerated with `npm run icons`, which rasterises every size
  from the master vector `assets/icons/favicon.svg` at 2048 px and downsamples
  it. The `-v1` suffix on the icon file names is the same "new name for a new
  file" rule as the images.
- The email logos are produced by `node scripts/sync-brand.mjs`, which also runs
  as part of `npm run build`: it reads the brand tokens out of the page and
  writes `lib/brand.generated.json` plus the two PNGs in `assets/email/`. The
  mailer attaches the PNG as an inline `cid:` image, so it never depends on an
  external URL.
- `npm run og` is the fallback social-card generator: it writes a **new**
  versioned name (`og-image-v1.jpg`, `-v2`, …) and never overwrites the
  client art the site ships.
