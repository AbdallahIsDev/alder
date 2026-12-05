// Parity check: baseline old-builder dist/ vs Astro site/dist/.
//
// Verification harness only (not a test suite; not wired into any runner).
// Per route it extracts, from both builds:
//   - visible text (excluding script/style/svg internals, .sr spans,
//     <noscript>, [hidden] and aria-hidden="true" subtrees other than
//     pre-split heading/paragraph spans (.sw), whose .wi words ARE the
//     visible text. That covers the closed-at-rest overlays: the mobile
//     menu (identical both sides), the estimate modal (baseline
//     serialises its closed markup; Radix renders a closed dialog as
//     nothing server-side) and the preloader (.pre is display:none and
//     unported per controller ruling — see progress.md). Behaviour
//     parity for overlays is covered by the T5 harness and the owed
//     browser pass, not by rest-state text.)
//   - heading sequence (level + visible text)
//   - links (href + visible text)
//   - media (img/source/video: effective src/srcset/poster + alt)
//   - title, meta description, meta robots
//   - JSON-LD parsed equality
// plus a byte compare of site.webmanifest.
//
// Diffs are classified against the sanctioned whitelist (see report):
//   bx static markup, pre-split heading spans, Radix FAQ structure,
//   Astro serialization, absent data-page-node-id, estimate anchors
//   (#estimate-form vs baseline mailto rewrite), HOME CTA direct media,
//   React SSR attribute casing (normalised here by lower-casing attr
//   names during parsing), .sr spans (excluded above; their text is
//   checked against baseline visible text separately).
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

function isSkippedSubtree(node) {
  if (node.tag === "script" || node.tag === "style" || node.tag === "svg" ||
      node.tag === "noscript" || node.tag === "template") return true;
  if ("hidden" in node.attrs) return true;
  // aria-hidden subtrees are not visible-at-rest text (closed modal/menu,
  // dead preloader, decorative layers) — except pre-split .sw spans, whose
  // .wi words are the rendered heading/paragraph text.
  if (node.attrs["aria-hidden"] === "true" && !hasClass(node, "sw")) return true;
  return false;
}

// visible text segments of a subtree; .sr spans excluded (checked separately)
function visibleSegments(node, out = []) {
  if (isSkippedSubtree(node)) return out;
  for (const child of node.children) {
    if (child.text !== undefined) { out.push(child.text); continue; }
    if (hasClass(child, "sr")) continue;
    visibleSegments(child, out);
  }
  return out;
}
const visibleTextOf = (node) => normText(visibleSegments(node).join(" "));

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
  const media = [];
  const srs = [];
  let title = null, metaDesc = null, metaRobots = null;
  const jsonLd = [];

  let hasPreloader = false, hasEstModal = false;
  walkAll(doc, (node) => {
    if (hasClass(node, "pre")) hasPreloader = true;
    if (hasClass(node, "est")) hasEstModal = true;
    if (hasClass(node, "sr")) srs.push(normText(visibleSegments(node).join(" ")));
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
    if (node.tag === "img") {
      const held = !("src" in node.attrs) && "data-src" in node.attrs;
      media.push({
        kind: "img",
        src: normPath(node.attrs.src ?? node.attrs["data-src"] ?? null),
        srcset: node.attrs.srcset ?? node.attrs["data-srcset"] ?? null,
        alt: node.attrs.alt ?? null,
        held,
        rawSrc: node.attrs.src ?? node.attrs["data-src"] ?? null,
      });
    }
    if (node.tag === "source") {
      const held = !("srcset" in node.attrs) && "data-srcset" in node.attrs;
      media.push({
        kind: "source",
        src: normPath(node.attrs.src ?? node.attrs["data-src"] ?? null),
        srcset: (node.attrs.srcset ?? node.attrs["data-srcset"] ?? null)?.split(",").map((p) => normPath(p.trim().split(/\s+/)[0])).join(",") ?? null,
        alt: null,
        type: node.attrs.type ?? null,
        held,
        rawSrc: node.attrs.srcset ?? node.attrs["data-srcset"] ?? null,
      });
    }
    if (node.tag === "video") {
      const held = !("src" in node.attrs) && "data-src" in node.attrs;
      media.push({
        kind: "video",
        src: normPath(node.attrs.src ?? node.attrs["data-src"] ?? null),
        srcset: null,
        alt: null,
        poster: normPath(node.attrs.poster ?? node.attrs["data-poster"] ?? null),
        held,
        rawSrc: node.attrs.src ?? node.attrs["data-src"] ?? null,
      });
    }
  });

  return {
    doc, bodyText, headings, links, media, srs, hasPreloader, hasEstModal,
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
// data-open-estimate), new build uses #estimate-form. Canonicalise both
// data-open-estimate hrefs to #estimate-form for comparison.
const canonHref = (l) => (l.openEstimate ? "#estimate-form" : l.href);

function compareRoute(route, base, neu) {
  const defects = [];
  const whitelist = [];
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

  // .sr text checked against baseline visible text
  for (const s of neu.srs) {
    if (s && !base.bodyText.includes(s)) {
      defects.push(`.sr text not found in baseline visible text: "${s.slice(0, 120)}"`);
    }
  }
  if (neu.srs.length) whitelist.push(`.sr spans excluded from visible text: ${neu.srs.length} (each checked against baseline visible text)`);
  if (base.hasPreloader && !neu.hasPreloader) {
    whitelist.push("preloader unported (controller ruling): baseline .pre is display:none / dead markup (aria-hidden, nothing drives it); absent in new build");
  }
  if (base.hasEstModal && !neu.hasEstModal) {
    whitelist.push("closed estimate modal overlay serialized only in baseline (closed Radix dialog renders nothing SSR): excluded from rest visible text/headings/links");
  }

  // headings
  const stripFaq = (hs) => hs.filter((h) => !h.contents);
  const baseH = base.headings.map((h) => `${h.level} ${h.text}`);
  const newH = stripFaq(neu.headings).map((h) => `${h.level} ${h.text}`);
  const faqExtra = neu.headings.filter((h) => h.contents);
  if (faqExtra.length) {
    whitelist.push(`Radix FAQ h3.contents wrapper headings: ${faqExtra.length} extra heading(s) (${faqExtra.map((h) => h.text).join(" | ").slice(0, 140)})`);
  }
  if (JSON.stringify(baseH) !== JSON.stringify(newH)) {
    const d = wordDiff(baseH.join(" \u00a6 "), newH.join(" \u00a6 "));
    defects.push(`heading sequence differs (${baseH.length} baseline vs ${newH.length} new)`);
    defects.push(`headings baseline: ${baseH.join(" | ").slice(0, 600)}`);
    defects.push(`headings new:      ${newH.join(" | ").slice(0, 600)}`);
    if (d.missing.length || d.extra.length) {
      defects.push(`heading words missing [${d.missing.slice(0, 12).join(", ")}] extra [${d.extra.slice(0, 12).join(", ")}]`);
    }
  }

  // links
  const baseL = base.links.map((l) => ({ href: canonHref(l), text: l.text, mailtoRewrite: l.openEstimate && l.href?.startsWith("mailto:") }));
  const newL = neu.links.map((l) => ({ href: canonHref(l), text: l.text }));
  const estRewrites = base.links.filter((l) => l.openEstimate && l.href?.startsWith("mailto:")).length;
  if (estRewrites) whitelist.push(`estimate anchors href="#estimate-form" vs baseline mailto rewrite: ${estRewrites} link(s) canonicalised`);
  const key = (l) => `${l.text}\u00a6${l.href}`;
  const countKeys = (ls) => { const m = new Map(); for (const l of ls) m.set(key(l), (m.get(key(l)) || 0) + 1); return m; };
  const bm = countKeys(baseL), nm = countKeys(newL);
  for (const [k, c] of bm) {
    const d = c - (nm.get(k) || 0);
    if (d > 0) defects.push(`links missing x${d}: ${k.slice(0, 160)}`);
  }
  for (const [k, c] of nm) {
    const d = c - (bm.get(k) || 0);
    if (d > 0) defects.push(`links extra x${d}: ${k.slice(0, 160)}`);
  }
  if (bm.size === nm.size && defects.length === 0 && JSON.stringify(baseL.map(key)) !== JSON.stringify(newL.map(key))) {
    defects.push("links: same set, different order");
  }
  if (neu.bxAnchors) whitelist.push(`bx static markup (bx-p/bx-ph, .bx-l, twin svg.bx-2): ${neu.bxAnchors} anchor(s) in new build (runtime-injected in baseline; visible text unchanged)`);
  if (neu.astroIslands) whitelist.push(`Astro serialization: ${neu.astroIslands} astro-island marker(s) in new build`);
  if (base.pageNodeIds && !neu.pageNodeIds) whitelist.push(`data-page-node-id attributes absent: ${base.pageNodeIds} in baseline, 0 in new`);

  // media
  const mkey = (m) => `${m.kind}\u00a6${m.src ?? ""}\u00a6${m.srcset ?? ""}\u00a6${m.alt ?? ""}\u00a6${m.type ?? ""}\u00a6${m.poster ?? ""}`;
  if (base.media.length !== neu.media.length) {
    defects.push(`media count differs: ${base.media.length} baseline vs ${neu.media.length} new`);
  }
  const mediaPairs = Math.min(base.media.length, neu.media.length);
  let ctaFormDiffs = 0;
  for (let k = 0; k < mediaPairs; k++) {
    const b = base.media[k], n = neu.media[k];
    if (mkey(b) === mkey(n)) {
      if (b.held !== n.held) {
        const cta = `${b.src ?? ""} ${b.srcset ?? ""}`.includes("cta-roof") && `${n.src ?? ""} ${n.srcset ?? ""}`.includes("cta-roof");
        if (isHome && cta) ctaFormDiffs++;
        else defects.push(`media[${k}] held-back form differs (${b.kind} ${n.src ?? n.srcset}): baseline held=${b.held} new held=${n.held}`);
      }
      continue;
    }
    if (isHome && `${b.src ?? ""} ${b.srcset ?? ""}`.includes("cta-roof") && `${n.src ?? ""} ${n.srcset ?? ""}`.includes("cta-roof") && b.alt === n.alt && b.kind === n.kind) {
      ctaFormDiffs++;
      continue;
    }
    defects.push(`media[${k}] differs: baseline {${mkey(b).slice(0, 200)}} new {${mkey(n).slice(0, 200)}}`);
  }
  if (ctaFormDiffs) whitelist.push(`CTA image direct src/picture vs baseline held-back attrs on HOME: ${ctaFormDiffs} media entr${ctaFormDiffs === 1 ? "y" : "ies"}`);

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

  return { defects, whitelist };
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
  if (!baseRoutes.includes(r)) console.log(`DEFECT route only in new build: ${r}`);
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
  const { defects, whitelist } = compareRoute(route, base, neu);
  for (const w of whitelist) console.log(`WHITELISTED ${w}`);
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
