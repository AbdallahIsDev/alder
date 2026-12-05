// Parity check: baseline old-builder dist/ vs Astro site/dist/.
//
// Verification harness only (not a test suite; not wired into any runner).
// Per route it extracts, from both builds:
//   - visible text (excluding script/style/svg internals, .sr spans,
//     <noscript>, [hidden], and three NAMED overlays only: the estimate
//     modal root (.est), the preloader root (.pre) and the mobile menu
//     (#menu, compared separately below). Generic aria-hidden content is
//     NOT skipped. The modal is asymmetric SSR (baseline serialises its
//     closed markup; a closed Radix dialog renders nothing server-side),
//     so its content is listed as UNVERIFIED by this harness — behaviour
//     parity is covered by the T5 harness and the owed browser pass.
//     The preloader is dead in baseline (.pre{display:none}, nothing
//     drives it) and unported per controller ruling (progress.md).)
//   - heading sequence (level + visible text)
//   - buttons (<button>: aria-label + visible text + sorted class tokens +
//     type + aria-expanded), same scopes as links/media: main scope excludes
//     the named overlays below, and menu buttons are compared inside the
//     menu subtree. This exists because an aria-labelled, text-less button
//     (the back-to-top .tot) was invisible to text/link extraction and
//     shipped missing on every route before the final whole-branch review.
//   - links (href + visible text)
//   - media (img/source/video: effective src/srcset/poster + alt)
//   - title, meta description, meta robots
//   - JSON-LD parsed equality
// plus a byte compare of site.webmanifest.
//
// Diffs are classified against the sanctioned whitelist (see report):
//   bx static markup, pre-split heading spans, Radix FAQ structure,
//   Astro serialization, absent data-page-node-id, estimate anchors.
//   Buttons are NOT whitelisted: the main- and menu-scope button sets must
//   match exactly (aria-label/text/class/type/aria-expanded, in order), so
//   the .tot back-to-top button matches rather than being excused away.
//   Buttons inside the estimate modal fall under the modal exclusion above.
//   (#estimate-form vs baseline mailto rewrite), HOME CTA direct media,
//   React SSR attribute casing (normalised here by lower-casing attr
//   names during parsing), .sr spans (excluded above; counted two-way
//   against the other build's .sr set + visible text, plus a structural
//   check that every split target keeps its .sr twin).
// Everything else is reported as a defect. Exit 1 if any defect remains.
//
// Usage:
//   node site/scripts/parity-check.mjs [--baseline <dir>] [--site <dir>]
// Defaults: baseline $PARITY_BASELINE or ../../Roofing-2/dist relative to
// the repo root; site dir = site/dist next to this script's parent.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const siteRoot = join(scriptDir, "..");
const repoRoot = join(siteRoot, "..");

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

const baselineDir =
  argValue("--baseline") ||
  process.env.PARITY_BASELINE ||
  [
    join(repoRoot, "..", "..", "Roofing-2", "dist"),
    join(repoRoot, "..", "Roofing-2", "dist"),
    join(repoRoot, "dist"),
  ].find((p) => existsSync(p)) ||
  join(repoRoot, "..", "..", "Roofing-2", "dist");
const siteDir = argValue("--site") || join(siteRoot, "dist");

// ---------------------------------------------------------------- entities
const NAMED = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  nbsp: "\u00a0", copy: "©", reg: "®", trade: "™",
  hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  laquo: "«", raquo: "»", middot: "·", deg: "°",
  plusmn: "±", times: "×", divide: "÷", cent: "¢",
  pound: "£", yen: "¥", euro: "€", sect: "§", para: "¶",
};
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (m, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X"
        ? parseInt(body.slice(2), 16)
        : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED[body] ?? m;
  });
}
const normText = (s) =>
  decodeEntities(s)
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?%])/g, "$1")
    .trim();
const normPath = (s) => (s == null ? null : decodeEntities(s).trim().replace(/^\//, ""));

// ------------------------------------------------------------------- parser
const VOID = new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
const RAW = new Set(["script", "style", "title", "textarea"]);

function parseHtml(html) {
  const root = { tag: "#root", attrs: {}, children: [] };
  const stack = [root];
  let i = 0;
  const pushText = (t) => { if (t) stack[stack.length - 1].children.push({ text: decodeEntities(t) }); };
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) { pushText(html.slice(i)); break; }
    if (lt > i) pushText(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
      const end = html.indexOf(">", lt);
      i = end === -1 ? html.length : end + 1;
      continue;
    }
    if (html.startsWith("</", lt)) {
      const end = html.indexOf(">", lt);
      const name = html.slice(lt + 2, end).trim().toLowerCase();
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === name) { stack.length = k; break; }
      }
      i = end === -1 ? html.length : end + 1;
      continue;
    }
    const m = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(lt, lt + 64));
    if (!m) { pushText("<"); i = lt + 1; continue; }
    const tag = m[1].toLowerCase();
    let j = lt + m[0].length;
    const attrs = {};
    let selfClose = false;
    while (j < html.length) {
      while (j < html.length && /\s/.test(html[j])) j++;
      if (html.startsWith("/>", j)) { selfClose = true; j += 2; break; }
      if (html[j] === ">") { j++; break; }
      const am = /^[^\s=/>]+/.exec(html.slice(j));
      if (!am) { j++; continue; }
      const aname = am[0].toLowerCase();
      j += am[0].length;
      while (j < html.length && /\s/.test(html[j])) j++;
      let avalue = "";
      if (html[j] === "=") {
        j++;
        while (j < html.length && /\s/.test(html[j])) j++;
        const q = html[j];
        if (q === '"' || q === "'") {
          const end = html.indexOf(q, j + 1);
          avalue = html.slice(j + 1, end === -1 ? html.length : end);
          j = end === -1 ? html.length : end + 1;
        } else {
          const vm = /^[^\s>]*/.exec(html.slice(j));
          avalue = vm[0];
          j += vm[0].length;
        }
      }
      attrs[aname] = decodeEntities(avalue);
    }
    const node = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (RAW.has(tag) && !selfClose) {
      const close = `</${tag}`;
      const ci = html.toLowerCase().indexOf(close, j);
      const rawEnd = ci === -1 ? html.length : ci;
      // script/style kept raw (JSON-LD + code); title/textarea decoded later
      node.children.push({ text: tag === "script" || tag === "style" ? html.slice(j, rawEnd) : decodeEntities(html.slice(j, rawEnd)) });
      const gt = html.indexOf(">", rawEnd);
      i = gt === -1 ? html.length : gt + 1;
      continue;
    }
    if (!VOID.has(tag) && !selfClose) stack.push(node);
    i = j;
  }
  return root;
}

// --------------------------------------------------------------- tree walks
const hasClass = (node, cls) => (node.attrs.class || "").split(/\s+/).includes(cls);

const isMenuRoot = (node) =>
  node.attrs.id === "menu" || (hasClass(node, "menu") && node.attrs.role === "dialog");

function isSkippedSubtree(node) {
  if (node.tag === "script" || node.tag === "style" || node.tag === "svg" ||
      node.tag === "noscript" || node.tag === "template") return true;
  if ("hidden" in node.attrs) return true;
  // Named overlays only (never generic aria-hidden):
  if (hasClass(node, "est")) return true;   // estimate modal root (unverified, see header)
  if (hasClass(node, "pre")) return true;   // preloader root (dead in baseline)
  if (isMenuRoot(node)) return true;        // mobile menu (compared separately)
  return false;
}
// Inside the menu subtree the menu root's own aria-hidden must not skip
// everything; only hard-invisible mechanisms apply there.
function isMenuSkipped(node) {
  return node.tag === "script" || node.tag === "style" || node.tag === "svg" ||
    node.tag === "noscript" || node.tag === "template" || "hidden" in node.attrs;
}

// visible text segments of a subtree; .sr spans excluded (checked separately)
function segmentsWithin(node, skipFn, out = []) {
  if (skipFn(node)) return out;
  for (const child of node.children) {
    if (child.text !== undefined) { out.push(child.text); continue; }
    if (hasClass(child, "sr")) continue;
    segmentsWithin(child, skipFn, out);
  }
  return out;
}
const visibleSegments = (node, out) => segmentsWithin(node, isSkippedSubtree, out);
const visibleTextOf = (node) => normText(visibleSegments(node).join(" "));
const menuTextOf = (node) => normText(segmentsWithin(node, isMenuSkipped).join(" "));

// Full srcset compare: normalised path per candidate, descriptors preserved.
const normSrcset = (s) =>
  s == null ? null : s.split(",").map((part) => {
    const t = part.trim().split(/\s+/).filter(Boolean);
    return t.length ? [normPath(t[0]), ...t.slice(1)].join(" ") : "";
  }).join(", ");

function mediaEntry(node) {
  if (node.tag === "img") {
    const held = !("src" in node.attrs) && "data-src" in node.attrs;
    return { kind: "img", src: normPath(node.attrs.src ?? node.attrs["data-src"] ?? null),
      srcset: normSrcset(node.attrs.srcset ?? node.attrs["data-srcset"] ?? null),
      alt: node.attrs.alt ?? null, held,
      rawSrc: node.attrs.src ?? node.attrs["data-src"] ?? null };
  }
  if (node.tag === "source") {
    const held = !("srcset" in node.attrs) && "data-srcset" in node.attrs;
    return { kind: "source", src: normPath(node.attrs.src ?? node.attrs["data-src"] ?? null),
      srcset: normSrcset(node.attrs.srcset ?? node.attrs["data-srcset"] ?? null),
      alt: null, type: node.attrs.type ?? null, held,
      rawSrc: node.attrs.srcset ?? node.attrs["data-srcset"] ?? null };
  }
  if (node.tag === "video") {
    const held = !("src" in node.attrs) && "data-src" in node.attrs;
    return { kind: "video", src: normPath(node.attrs.src ?? node.attrs["data-src"] ?? null),
      srcset: null, alt: null,
      poster: normPath(node.attrs.poster ?? node.attrs["data-poster"] ?? null), held,
      rawSrc: node.attrs.src ?? node.attrs["data-src"] ?? null };
  }
  return null;
}

// class essentials: sorted class tokens (order-insensitive, duplicates
// collapsed). In this codebase button classes are hand-authored identity
// classes (tot, q, menu-btn, btn ghost/dark, ...), so a sorted-token compare
// catches a missing/renamed class without depending on attribute order.
function buttonEntry(node, textOf) {
  const cls = [...new Set((node.attrs.class || "").split(/\s+/).filter(Boolean))].sort().join(" ");
  return {
    ariaLabel: "aria-label" in node.attrs ? normText(node.attrs["aria-label"]) : null,
    text: textOf(node),
    cls,
    type: node.attrs.type ?? null,
    expanded: node.attrs["aria-expanded"] ?? null,
  };
}
const buttonKey = (b) =>
  `${b.ariaLabel ?? ""}\u00a6${b.text}\u00a6${b.cls}\u00a6${b.type ?? ""}\u00a6${b.expanded ?? ""}`;

function extractMenu(doc) {
  let root = null;
  walkAll(doc, (node) => { if (!root && isMenuRoot(node)) root = node; });
  if (!root) return null;
  const menu = { text: menuTextOf(root), headings: [], links: [], buttons: [], media: [], srs: [] };
  const rec = (node) => {
    for (const child of node.children || []) {
      if (child.text !== undefined) continue;
      if (isMenuSkipped(child)) continue;
      if (hasClass(child, "sr")) {
        menu.srs.push(normText(segmentsWithin(child, isMenuSkipped).join(" ")));
        continue;
      }
      if (/^h[1-6]$/.test(child.tag)) menu.headings.push({ level: child.tag, text: menuTextOf(child) });
      if (child.tag === "a") {
        menu.links.push({ href: child.attrs.href ?? null, text: menuTextOf(child),
          openEstimate: "data-open-estimate" in child.attrs,
          bx: hasClass(child, "bx-p") || hasClass(child, "bx-ph") });
      }
      if (child.tag === "button") menu.buttons.push(buttonEntry(child, menuTextOf));
      const m = mediaEntry(child);
      if (m) menu.media.push(m);
      rec(child);
    }
  };
  rec(root);
  return menu;
}

function walk(node, fn,skipClosed = true) {
  if (node.tag !== "#root") fn(node);
  for (const child of node.children || []) {
    if (child.text !== undefined) continue;
    if (skipClosed && isSkippedSubtree(child)) continue;
    walk(child, fn, skipClosed);
  }
}
function walkAll(node, fn) { // include skipped subtrees (for .sr / raw extraction)
  if (node.tag !== "#root") fn(node);
  for (const child of node.children || []) {
    if (child.text !== undefined) continue;
    walkAll(child, fn);
  }
}
const rawTextOf = (node) => (node.children || []).filter((c) => c.text !== undefined).map((c) => c.text).join("");

// ---------------------------------------------------------------- extraction
function extract(html) {
  const doc = parseHtml(html);
  const bodyText = normText(visibleSegments(doc).join(" "));
  const headings = [];
  const links = [];
  const buttons = [];
  const media = [];
  const srs = [];
  let title = null, metaDesc = null, metaRobots = null;
  const jsonLd = [];

  let hasPreloader = false, hasEstModal = false;
  walkAll(doc, (node) => {
    if (hasClass(node, "pre")) hasPreloader = true;
    if (hasClass(node, "est")) hasEstModal = true;
    if (node.tag === "title") title = normText(rawTextOf(node));
    if (node.tag === "meta") {
      if (node.attrs.name === "description") metaDesc = node.attrs.content ?? null;
      if (node.attrs.name === "robots") metaRobots = node.attrs.content ?? null;
    }
    if (node.tag === "script" && node.attrs.type === "application/ld+json") {
      try { jsonLd.push(JSON.parse(rawTextOf(node))); }
      catch { jsonLd.push({ __parseError: rawTextOf(node).slice(0, 200) }); }
    }
  });

  // .sr collection + split-target structure, main scope only (named
  // overlays/menu excluded by isSkippedSubtree; menu .sr handled in menu).
  const splitIssues = [];
  const visitMain = (node) => {
    const kids = (node.children || []).filter((c) => c.text === undefined);
    const srKids = kids.filter((k) => hasClass(k, "sr"));
    const srTexts = srKids.map((k) => normText(visibleSegments(k).join(" ")));
    for (const t of srTexts) srs.push({ text: t, parentTag: node.tag });
    const swKids = kids.filter((k) => hasClass(k, "sw"));
    const isSplitTag = /^h[1-6]$/.test(node.tag) || node.tag === "p";
    if (srKids.length) {
      const joined = normText(srTexts.join(" "));
      const vis = visibleTextOf(node);
      if (joined !== vis) {
        splitIssues.push(`sr parent <${node.tag}>: sr text "${joined.slice(0, 80)}" != visible text "${vis.slice(0, 80)}"`);
      }
    } else if (isSplitTag && swKids.length) {
      splitIssues.push(`split <${node.tag}> has .sw words but no .sr twin: "${visibleTextOf(node).slice(0, 80)}"`);
    }
    for (const k of kids) if (!isSkippedSubtree(k)) visitMain(k);
  };
  visitMain(doc);

  walk(doc, (node) => {
    if (/^h[1-6]$/.test(node.tag)) {
      headings.push({ level: node.tag, text: visibleTextOf(node), contents: hasClass(node, "contents") });
    }
    if (node.tag === "a") {
      links.push({
        href: node.attrs.href ?? null,
        text: visibleTextOf(node),
        openEstimate: "data-open-estimate" in node.attrs,
        bx: hasClass(node, "bx-p") || hasClass(node, "bx-ph"),
      });
    }
    if (node.tag === "button") buttons.push(buttonEntry(node, visibleTextOf));
    const m = mediaEntry(node);
    if (m) media.push(m);
  });

  return {
    doc, bodyText, headings, links, buttons, media, srs, splitIssues, hasPreloader, hasEstModal,
    menu: extractMenu(doc),
    title, metaDesc, metaRobots, jsonLd,
    astroIslands: html.split("astro-island").length - 1,
    pageNodeIds: (html.match(/data-page-node-id/g) || []).length,
    bxAnchors: links.filter((l) => l.bx).length,
  };
}

// -------------------------------------------------------------------- diffs
function wordDiff(aText, bText) {
  const aw = aText ? aText.split(" ").filter(Boolean) : [];
  const bw = bText ? bText.split(" ").filter(Boolean) : [];
  const count = (ws) => { const m = new Map(); for (const w of ws) m.set(w, (m.get(w) || 0) + 1); return m; };
  const am = count(aw), bm = count(bw);
  const missing = [], extra = [];
  for (const [w, c] of am) { const d = c - (bm.get(w) || 0); if (d > 0) missing.push(`${w}×${d}`); }
  for (const [w, c] of bm) { const d = c - (am.get(w) || 0); if (d > 0) extra.push(`${w}×${d}`); }
  let first = -1;
  for (let k = 0; k < Math.max(aw.length, bw.length); k++) {
    if (aw[k] !== bw[k]) { first = k; break; }
  }
  const ctx = (ws, p) => (p < 0 ? "" : ws.slice(Math.max(0, p - 6), p + 8).join(" "));
  return { missing, extra, first,
    baseCtx: first >= 0 ? ctx(aw, first) : "",
    newCtx: first >= 0 ? ctx(bw, first) : "", onlyOrder: missing.length === 0 && extra.length === 0 };
}

function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]));
  }
  return v;
}
function jsonDiffPaths(a, b, path = "", out = []) {
  if (out.length >= 20) return out;
  if (JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))) return out;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    out.push(`${path}: baseline=${JSON.stringify(a)} new=${JSON.stringify(b)}`);
    return out;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    out.push(`${path}: type differs`);
    return out;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) jsonDiffPaths(a?.[k], b?.[k], path ? `${path}.${k}` : k, out);
  return out;
}

// estimate anchors: baseline static build rewrites href to mailto (with
// data-open-estimate); new build must use exactly #estimate-form.
// Only the baseline mailto form is canonicalised; any other new href on a
// data-open-estimate anchor is a defect.
const canonBaselineHref = (l) =>
  l.openEstimate && l.href?.startsWith("mailto:") ? "#estimate-form" : l.href;

const countOf = (items, keyFn) => {
  const m = new Map();
  for (const it of items) { const k = keyFn(it); m.set(k, (m.get(k) || 0) + 1); }
  return m;
};
const occurrencesIn = (haystack, needle) =>
  !needle ? 0 : haystack.split(needle).length - 1;

function compareLinks(baseLinks, newLinks, label) {
  const defects = [];
  for (const l of newLinks) {
    if (l.openEstimate && l.href !== "#estimate-form") {
      defects.push(`${label}: new estimate anchor href is ${JSON.stringify(l.href)}, expected "#estimate-form" (text "${l.text.slice(0, 60)}")`);
    }
  }
  const estRewrites = baseLinks.filter((l) => l.openEstimate && l.href?.startsWith("mailto:")).length;
  const baseL = baseLinks.map((l) => ({ href: canonBaselineHref(l), text: l.text }));
  const newL = newLinks.map((l) => ({ href: l.href, text: l.text }));
  const key = (l) => `${l.text}\u00a6${l.href}`;
  const bm = countOf(baseL, key), nm = countOf(newL, key);
  let multisetDiffs = 0;
  for (const [k, c] of bm) {
    const d = c - (nm.get(k) || 0);
    if (d > 0) { defects.push(`${label} links missing x${d}: ${k.slice(0, 160)}`); multisetDiffs++; }
  }
  for (const [k, c] of nm) {
    const d = c - (bm.get(k) || 0);
    if (d > 0) { defects.push(`${label} links extra x${d}: ${k.slice(0, 160)}`); multisetDiffs++; }
  }
  if (!multisetDiffs && JSON.stringify(baseL.map(key)) !== JSON.stringify(newL.map(key))) {
    defects.push(`${label} links: same set, different order`);
  }
  return { defects, estRewrites };
}

// No whitelist inside this compare: a button present on one side only (the
// pre-fix .tot on all 14 routes) is a defect, as are order changes.
function compareButtons(baseButtons, newButtons, label) {
  const defects = [];
  const bm = countOf(baseButtons, buttonKey), nm = countOf(newButtons, buttonKey);
  let diffs = 0;
  for (const [k, c] of bm) {
    const d = c - (nm.get(k) || 0);
    if (d > 0) { defects.push(`${label} missing x${d}: ${k.slice(0, 180)}`); diffs++; }
  }
  for (const [k, c] of nm) {
    const d = c - (bm.get(k) || 0);
    if (d > 0) { defects.push(`${label} extra x${d}: ${k.slice(0, 180)}`); diffs++; }
  }
  if (!diffs && JSON.stringify(baseButtons.map(buttonKey)) !== JSON.stringify(newButtons.map(buttonKey))) {
    defects.push(`${label}: same set, different order`);
  }
  return defects;
}

const mediaKey = (m) => `${m.kind}\u00a6${m.src ?? ""}\u00a6${m.srcset ?? ""}\u00a6${m.alt ?? ""}\u00a6${m.type ?? ""}\u00a6${m.poster ?? ""}`;

function compareMediaList(baseMedia, newMedia, { allowCtaHome = false, label = "media" } = {}) {
  const defects = [];
  let ctaFormDiffs = 0;
  if (baseMedia.length !== newMedia.length) {
    defects.push(`${label} count differs: ${baseMedia.length} baseline vs ${newMedia.length} new`);
  }
  const pairs = Math.min(baseMedia.length, newMedia.length);
  for (let k = 0; k < pairs; k++) {
    const b = baseMedia[k], n = newMedia[k];
    if (mediaKey(b) !== mediaKey(n)) {
      defects.push(`${label}[${k}] differs: baseline {${mediaKey(b).slice(0, 200)}} new {${mediaKey(n).slice(0, 200)}}`);
      continue;
    }
    if (b.held !== n.held) {
      const isCta = `${b.src ?? ""} ${b.srcset ?? ""}`.includes("cta-roof");
      if (allowCtaHome && isCta) ctaFormDiffs++;
      else defects.push(`${label}[${k}] held-back form differs (${b.kind} ${n.src ?? n.srcset}): baseline held=${b.held} new held=${n.held}`);
    }
  }
  return { defects, ctaFormDiffs };
}

function compareRoute(route, base, neu) {
  const defects = [];
  const whitelist = [];
  const unverified = [];
  const isHome = route === "index.html";

  // visible text
  if (base.bodyText !== neu.bodyText) {
    const d = wordDiff(base.bodyText, neu.bodyText);
    if (d.onlyOrder) {
      defects.push(`visible text: same words, different order (first divergence at word ${d.first})`);
    } else {
      defects.push(`visible text: missing [${d.missing.slice(0, 12).join(", ")}] extra [${d.extra.slice(0, 12).join(", ")}]`);
    }
    defects.push(`visible text context baseline: …${d.baseCtx}…`);
    defects.push(`visible text context new:      …${d.newCtx}…`);
  }

  // .sr spans: counted two-way comparison + structural twin check.
  // Baseline .sr texts must survive in new .sr set (counts); new .sr texts
  // must be accounted for by baseline .sr counts + baseline visible-text
  // occurrences (split headings/paragraphs are plain text in baseline).
  {
    const bSr = countOf(base.srs, (s) => s.text);
    const nSr = countOf(neu.srs, (s) => s.text);
    for (const [t, c] of bSr) {
      const nc = nSr.get(t) || 0;
      if (c > nc) defects.push(`.sr text short in new build x${c - nc}: "${t.slice(0, 100)}" (baseline ${c}, new ${nc})`);
    }
    for (const [t, c] of nSr) {
      const occ = occurrencesIn(base.bodyText, t);
      const allowed = (bSr.get(t) || 0) + occ;
      if (c > allowed) {
        defects.push(`.sr text not accounted in baseline x${c - allowed}: "${t.slice(0, 100)}" (new ${c}, baseline sr ${bSr.get(t) || 0}, baseline visible occurrences ${occ})`);
      }
    }
    for (const issue of neu.splitIssues) defects.push(`.sr structure: ${issue}`);
    whitelist.push(`.sr spans (main scope): baseline ${base.srs.length}, new ${neu.srs.length}; two-way counted comparison + split-twin structure`);
  }
  if (base.hasPreloader && !neu.hasPreloader) {
    whitelist.push("preloader unported (controller ruling): baseline .pre is display:none / dead markup (nothing drives it); absent in new build");
  }
  if (base.hasEstModal && !neu.hasEstModal) {
    unverified.push("estimate modal content: baseline serialises closed .est markup, new closed Radix dialog renders nothing SSR — modal text/headings/links/buttons are NOT compared by this harness (T5 harness + owed browser pass cover behaviour)");
  }

  // headings — Radix FAQ h3.contents wrappers stripped only under strict
  // assertion: home route, exactly 6, all h3, every text present in
  // baseline visible text (baseline questions are .q buttons, not headings).
  const faqExtra = neu.headings.filter((h) => h.contents);
  let faqStripOk = false;
  if (faqExtra.length) {
    if (!isHome) {
      defects.push(`h3.contents headings outside home: ${faqExtra.length} (${faqExtra.map((h) => `${h.level} ${h.text}`).join(" | ").slice(0, 140)})`);
    } else {
      const nonH3 = faqExtra.filter((h) => h.level !== "h3");
      if (nonH3.length) defects.push(`Radix FAQ contents headings must all be h3: ${nonH3.map((h) => h.level).join(",")}`);
      if (faqExtra.length !== 6) defects.push(`Radix FAQ h3.contents headings: expected exactly 6 on home, found ${faqExtra.length}`);
      let textsOk = true;
      for (const h of faqExtra) {
        if (!occurrencesIn(base.bodyText, h.text)) {
          defects.push(`Radix FAQ contents heading text not in baseline visible text: "${h.text.slice(0, 100)}"`);
          textsOk = false;
        }
      }
      faqStripOk = !nonH3.length && faqExtra.length === 6 && textsOk;
      if (faqStripOk) {
        whitelist.push(`Radix FAQ h3.contents wrapper headings: 6 extra h3(s) on home, texts matched baseline question text (${faqExtra.map((h) => h.text).join(" | ").slice(0, 140)})`);
      }
    }
  }
  const baseH = base.headings.map((h) => `${h.level} ${h.text}`);
  const newH = neu.headings
    .filter((h) => !(faqStripOk && h.contents))
    .map((h) => `${h.level} ${h.text}`);
  if (JSON.stringify(baseH) !== JSON.stringify(newH)) {
    const d = wordDiff(baseH.join(" \u00a6 "), newH.join(" \u00a6 "));
    defects.push(`heading sequence differs (${baseH.length} baseline vs ${newH.length} new)`);
    defects.push(`headings baseline: ${baseH.join(" | ").slice(0, 600)}`);
    defects.push(`headings new:      ${newH.join(" | ").slice(0, 600)}`);
    if (d.missing.length || d.extra.length) {
      defects.push(`heading words missing [${d.missing.slice(0, 12).join(", ")}] extra [${d.extra.slice(0, 12).join(", ")}]`);
    }
  }

  // links (main scope, menu excluded — compared separately below)
  {
    const r = compareLinks(base.links, neu.links, "links");
    defects.push(...r.defects);
    if (r.estRewrites) whitelist.push(`estimate anchors href="#estimate-form" vs baseline mailto rewrite: ${r.estRewrites} link(s) canonicalised (new side asserted == #estimate-form)`);
  }
  // buttons (main scope): exact set + order, no whitelist (see header).
  {
    defects.push(...compareButtons(base.buttons, neu.buttons, "buttons"));
    whitelist.push(`buttons compared (aria-label/text/class/type/aria-expanded, in order): baseline ${base.buttons.length}, new ${neu.buttons.length} in main scope`);
  }
  if (neu.bxAnchors) whitelist.push(`bx static markup (bx-p/bx-ph, .bx-l, twin svg.bx-2): ${neu.bxAnchors} anchor(s) in new build (runtime-injected in baseline; visible text unchanged)`);
  if (neu.astroIslands) whitelist.push(`Astro serialization: ${neu.astroIslands} astro-island marker(s) in new build`);
  if (base.pageNodeIds && !neu.pageNodeIds) whitelist.push(`data-page-node-id attributes absent: ${base.pageNodeIds} in baseline, 0 in new`);

  // media (main scope)
  {
    const r = compareMediaList(base.media, neu.media, { allowCtaHome: isHome, label: "media" });
    defects.push(...r.defects);
    if (r.ctaFormDiffs) whitelist.push(`CTA image direct src/picture vs baseline held-back attrs on HOME: ${r.ctaFormDiffs} media entr${r.ctaFormDiffs === 1 ? "y" : "ies"} (effective src/srcset exactly equal)`);
  }

  // mobile menu subtree (separate compare: text/headings/links/media/.sr)
  {
    if (!base.menu !== !neu.menu) {
      defects.push(`mobile menu presence differs: baseline ${base.menu ? "present" : "absent"}, new ${neu.menu ? "present" : "absent"}`);
    } else if (base.menu && neu.menu) {
      whitelist.push(`mobile menu (#menu) compared separately: present both sides (text/headings/links/buttons/media/.sr)`);
      if (base.menu.text !== neu.menu.text) {
        const d = wordDiff(base.menu.text, neu.menu.text);
        defects.push(`menu text differs: missing [${d.missing.slice(0, 12).join(", ")}] extra [${d.extra.slice(0, 12).join(", ")}]`);
        defects.push(`menu text baseline: …${d.baseCtx}…`);
        defects.push(`menu text new:      …${d.newCtx}…`);
      }
      const bh = base.menu.headings.map((h) => `${h.level} ${h.text}`);
      const nh = neu.menu.headings.map((h) => `${h.level} ${h.text}`);
      if (JSON.stringify(bh) !== JSON.stringify(nh)) {
        defects.push(`menu headings differ: baseline [${bh.join(" | ")}] new [${nh.join(" | ")}]`);
      }
      defects.push(...compareLinks(base.menu.links, neu.menu.links, "menu").defects);
      defects.push(...compareButtons(base.menu.buttons, neu.menu.buttons, "menu buttons"));
      defects.push(...compareMediaList(base.menu.media, neu.menu.media, { label: "menu media" }).defects);
      const bSr = countOf(base.menu.srs, (t) => t), nSr = countOf(neu.menu.srs, (t) => t);
      for (const [t, c] of bSr) if (c !== (nSr.get(t) || 0)) defects.push(`menu .sr count differs for "${t.slice(0, 80)}": baseline ${c}, new ${nSr.get(t) || 0}`);
      for (const [t, c] of nSr) if (c !== (bSr.get(t) || 0)) defects.push(`menu .sr count differs for "${t.slice(0, 80)}": baseline ${bSr.get(t) || 0}, new ${c}`);
    }
  }

  // title / meta
  if (base.title !== neu.title) defects.push(`title differs: baseline "${base.title}" new "${neu.title}"`);
  if ((base.metaDesc ?? null) !== (neu.metaDesc ?? null)) defects.push(`meta description differs: baseline "${base.metaDesc}" new "${neu.metaDesc}"`);
  if ((base.metaRobots ?? null) !== (neu.metaRobots ?? null)) defects.push(`meta robots differs: baseline "${base.metaRobots}" new "${neu.metaRobots}"`);

  // JSON-LD
  if (base.jsonLd.length !== neu.jsonLd.length) {
    defects.push(`JSON-LD block count differs: ${base.jsonLd.length} baseline vs ${neu.jsonLd.length} new`);
  } else {
    for (let k = 0; k < base.jsonLd.length; k++) {
      const paths = jsonDiffPaths(base.jsonLd[k], neu.jsonLd[k], `ld[${k}]`);
      for (const p of paths.slice(0, 10)) defects.push(`JSON-LD differs at ${p.slice(0, 300)}`);
    }
  }

  return { defects, whitelist, unverified };
}

// --------------------------------------------------------------------- main
function listRoutes(dir) {
  const out = [];
  const walkDir = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name);
      if (e.isDirectory()) walkDir(full);
      else if (e.name === "index.html" || (d === dir && e.name === "404.html")) {
        out.push(relative(dir, full).replace(/\\/g, "/"));
      }
    }
  };
  walkDir(dir);
  return out.sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b)));
}

if (!existsSync(baselineDir)) { console.error(`parity: baseline dir not found: ${baselineDir}`); process.exit(2); }
if (!existsSync(siteDir)) { console.error(`parity: site dist not found: ${siteDir}`); process.exit(2); }

const baseRoutes = listRoutes(baselineDir);
const newRoutes = listRoutes(siteDir);
console.log(`parity baseline: ${baselineDir} (${baseRoutes.length} routes)`);
console.log(`parity site:     ${siteDir} (${newRoutes.length} routes)`);

let totalDefects = 0;
for (const r of newRoutes) {
  if (!baseRoutes.includes(r)) {
    console.log(`DEFECT route only in new build: ${r}`);
    totalDefects++;
  }
}
for (const route of baseRoutes) {
  const baseFile = join(baselineDir, route);
  const newFile = join(siteDir, route);
  console.log(`\n=== /${route.replace(/index\.html$/, "").replace(/\/$/, route === "index.html" ? "" : "/")} (${route}) ===`);
  if (!existsSync(newFile)) {
    console.log("DEFECT missing in new build");
    totalDefects++;
    continue;
  }
  const base = extract(readFileSync(baseFile, "utf8"));
  const neu = extract(readFileSync(newFile, "utf8"));
  const { defects, whitelist, unverified } = compareRoute(route, base, neu);
  for (const w of whitelist) console.log(`WHITELISTED ${w}`);
  for (const u of unverified) console.log(`UNVERIFIED ${u}`);
  for (const d of defects) console.log(`DEFECT ${d}`);
  if (!defects.length) console.log("OK no defects");
  totalDefects += defects.length;
}

// site.webmanifest byte compare
{
  const bPath = join(baselineDir, "site.webmanifest");
  const nPath = join(siteDir, "site.webmanifest");
  console.log(`\n=== /site.webmanifest ===`);
  if (!existsSync(bPath) || !existsSync(nPath)) {
    console.log(`DEFECT site.webmanifest missing (baseline ${existsSync(bPath)}, new ${existsSync(nPath)})`);
    totalDefects++;
  } else {
    const bb = readFileSync(bPath), nn = readFileSync(nPath);
    if (bb.equals(nn)) console.log(`OK byte-identical (${bb.length} bytes)`);
    else {
      console.log(`DEFECT site.webmanifest bytes differ: baseline ${bb.length}B new ${nn.length}B`);
      totalDefects++;
    }
  }
}

console.log(`\nparity summary: ${baseRoutes.length} routes, ${totalDefects} defect(s)`);
process.exit(totalDefects ? 1 : 0);
