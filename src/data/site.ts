/*
 * src/data/site.ts — the build-time page model for the Astro site.
 *
 * Port of the merge semantics in ../lib/site.js (resolveSite + planPages +
 * navPages), ../lib/pages.js applyChrome (nav/footer lists, FAQ insertion),
 * and the biz normalisation in ../build-static.js, so the Astro build emits
 * the same values the old builder baked into dist/.
 *
 * Reads (build time only):
 *   <repo>/clients/<CLIENT || 'alder'>.json   (CLIENT env var selects the slug)
 *   <repo>/content/<contentSet>.json          (the set the client names)
 * The repo root is found by walking up from cwd (the repo root itself) and
 * from this module — Astro's bundled prerender entry shifts import.meta.url.
 *
 * Deliberate divergences from build-static.js (recorded in task-2-report.md):
 *   - the template BIZ defaults object in index.html is not read; alder's
 *     biz+copy supply every template key (the old build's missing-key gate
 *     pins that), so merged values are identical for this client;
 *   - the client-schema copy gate runs in the prebuild script
 *     (scripts/check-client-build.mjs), not in this layer;
 *   - pages.*.title/description and the legal section bodies are returned
 *     token-filled (fillBiz / legal tokens), where lib/site.js keeps them raw
 *     and lib/pages.js pageMeta fills them per page.
 *
 * Gates mirrored from build-static.js (Task 3 hardening): a client-copy key
 * colliding with a biz key fails (§copy/biz clash), vercelProdHost is required,
 * the required biz values (name, brand, phone, countryCode, email) must be
 * non-empty (§248), and any {{token}} that survives token resolution in the
 * returned values fails the build instead of shipping. The template-key
 * completeness and client-schema gates run in the prebuild gate script
 * (template BIZ keys have no Astro equivalent; schema completeness over the
 * merged copy is their successor); the domain / lastmod gates belong to
 * the robots/sitemap generation, not this layer.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PAGE_IDS = ["about", "services", "projects", "reviews", "faq", "areas", "contact", "privacy", "terms"] as const;
export type PageId = (typeof PAGE_IDS)[number];

export const DEFAULT_ORDER: Record<PageId, number> = {
  about: 10, services: 20, projects: 30, reviews: 40, faq: 50, areas: 60, contact: 70, privacy: 80, terms: 90,
};
export const NAV_DEFAULT: Record<PageId, boolean> = {
  about: true, services: true, projects: true, reviews: true, faq: true, areas: false, contact: true, privacy: false, terms: false,
};
/* lib/pages.js IMPLEMENTED — every id planPages can emit here is implemented by the
   later Astro tasks; for legal URL derivation the old build filters by this set. */
const IMPLEMENTED = new Set(["home", "about", "services", "service", "projects", "reviews", "faq", "areas", "contact", "privacy", "terms", "notFound"]);
const CONTENT_SET_KEYS = ["copy", "pages", "services", "faqGroups", "privacySections", "termsSections"];
const LEGAL_FIELDS = ["businessName", "operatorName", "address", "email", "effectiveDate", "governingLaw"];
export const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const HTTPS_RE = /^https:\/\/[a-z0-9.-]+(?:\/[^\s"<>]*)?$/i;
/* Prices and numbers never appear in what affects the price (lib/site.js). */
const NUMBER_RE = /\d|[$€£%]/;

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (v === undefined || v === null ? "" : String(v)).trim();

export interface PageInfo {
  on: boolean;
  nav: boolean;
  order: number;
  label: string;
  title: string;
  description: string;
}

export interface Service {
  slug: string;
  title: string;
  summary: string;
  included: string[];
  process: { title: string; text: string; fact: string }[];
  priceFactors: string[];
  faq: { question: string; answer: string }[];
  related: string[];
  image: string;
  imageAlt: string;
  /** Home card text; absent when the client gives none (consumers fall back to summary). */
  homeDesc?: string;
  demo: boolean;
}

export interface PlanEntry {
  id: string;
  dir: string;
  path: string;
  file: string;
  nav: boolean;
  order: number;
  slug?: string;
}

export interface NavEntry {
  id: string;
  path: string;
  label: string;
}

export interface FooterContactRow {
  label: string;
  value: string;
  href: string;
  icon: string;
}

export interface SocialLink {
  platform: string;
  url: string;
  label: string;
}

export type Logo =
  | { type: "svg"; viewBox: string; svg: string }
  | { type: "image"; src: string };

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  items?: string[];
  after?: string;
}

export interface SiteData {
  /** Resolved biz values (every {{token}} filled), incl. derived tel/year/urls/robots. */
  biz: Record<string, string>;
  /** Resolved merged copy (content set first, client wins), tokens filled. */
  copy: Record<string, string>;
  indexable: boolean;
  pages: Record<PageId, PageInfo>;
  plan: PlanEntry[];
  /** Header/footer nav after applyChrome: built on-menu pages + the FAQ anchor entry. */
  nav: NavEntry[];
  footerAbout: NavEntry[];
  footerServices: { path: string; label: string }[];
  services: Service[];
  projects: {
    title: string; type: string; location: string; summary: string; image: string; imageAlt: string; demo: boolean;
    /** Before/after pair for the home slider; each absent when empty (pairs need both). */
    baBefore?: string; baAfter?: string; baBeforeAlt?: string; baAfterAlt?: string;
    /** Home caption; absent when empty (consumers fall back to title + location). */
    baCaption?: string;
  }[];
  reviews: {
    quote: string; name: string; meta: string; source: string; demo: boolean;
    /** Home photo/avatar fields; each absent when empty (no image = text-only card). */
    image?: string; imageAlt?: string; color?: string; initial?: string;
    /** Home quote override; absent when empty (consumers fall back to quote). */
    homeQuote?: string;
  }[];
  reviewRequestUrl: string;
  faqGroups: { demo: boolean; title: string; items: { question: string; answer: string }[] }[];
  serviceAreas: { name: string; text: string; demo: boolean }[];
  openingHours: { days: string; time: string }[];
  credentials: string[];
  about: { image: string; values: { title: string; text: string; demo: boolean }[] };
  contact: { emergencyNote: string; mapImage: string; mapAlt: string };
  legal: Record<string, string>;
  privacySections: LegalSection[];
  termsSections: LegalSection[];
  logo: Logo | null;
  footerContact: FooterContactRow[];
  social: SocialLink[];
  privacyUrl: string;
  termsUrl: string;
}

/* Footer social platforms in the template's anchor order (index.html .ft-social). */
export const SOCIAL_PLATFORMS = ["facebook", "instagram", "youtube", "x", "google"] as const;

function repoRoot(): string {
  /*
   * The repo root is the ancestor holding clients/ + content/. Search upward
   * from cwd (the repo root when the build runs from there) and from this
   * module's location: Astro bundles the prerender entry under
   * dist/.prerender/, so a fixed ../../../ from import.meta.url lands
   * inside the repo root in the built output.
   */
  const starts = [process.cwd(), path.dirname(fileURLToPath(import.meta.url))];
  for (const start of starts) {
    let dir = start;
    for (let i = 0; i < 8; i++) {
      if (fs.existsSync(path.join(dir, "clients")) && fs.existsSync(path.join(dir, "content"))) return dir;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  throw new Error("Could not find the repo root (no ancestor with clients/ and content/). Run the build from the repo root.");
}

function clientSlug(): string {
  const slug = String(process.env.CLIENT || "alder").trim();
  if (!/^(?:samples\/)?[a-z0-9][a-z0-9-]*$/.test(slug)) {
    throw new Error('Invalid client slug "' + slug + '". Use CLIENT=<slug> with lowercase letters, digits and hyphens.');
  }
  return slug;
}

function readJson(file: string, label: string): Record<string, unknown> {
  let data: unknown;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(label + " is not valid JSON: " + (e as Error).message);
  }
  if (!isObj(data)) throw new Error(label + " must be a JSON object.");
  return data;
}

/** Reads content/<name>.json. The name is a slug: it is a file name, nothing else. */
function loadContentSet(root: string, name: unknown): Record<string, unknown> {
  if (!SLUG_RE.test(String(name || ""))) throw new Error('contentSet "' + String(name) + '" is not a slug');
  const file = root + "/content/" + String(name) + ".json";
  if (!fs.existsSync(file)) throw new Error("content/" + String(name) + ".json not found");
  const data = readJson(file, "content/" + String(name) + ".json");
  const bad = Object.keys(data).filter((k) => k !== "name" && k !== "label" && !CONTENT_SET_KEYS.includes(k));
  if (bad.length) throw new Error("content/" + String(name) + ".json has unknown key(s): " + bad.join(", "));
  return data;
}

interface ResolvedSite {
  pages: Record<PageId, PageInfo>;
  services: Service[];
  projects: SiteData["projects"];
  reviews: SiteData["reviews"];
  reviewRequestUrl: string;
  faqGroups: SiteData["faqGroups"];
  serviceAreas: SiteData["serviceAreas"];
  openingHours: SiteData["openingHours"];
  credentials: string[];
  about: SiteData["about"];
  contact: SiteData["contact"];
  legal: Record<string, string>;
  privacySections: LegalSection[];
  termsSections: LegalSection[];
  errors: string[];
}

/** Port of lib/site.js resolveSite: merge a client file over its content set and validate. */
function resolveSite(client: Record<string, unknown>, content: Record<string, unknown> | null): ResolvedSite {
  const errors: string[] = [];
  const base: Record<string, unknown> = content || {};
  const pick = (key: string, fallback: unknown): unknown =>
    (client[key] !== undefined ? client[key] : fallback);

  /* pages: per-page flags, content set first, client overrides per key */
  const pages = {} as Record<PageId, PageInfo>;
  const setPages = isObj(base.pages) ? (base.pages as Record<string, unknown>) : {};
  const clientPages = isObj(client.pages) ? (client.pages as Record<string, unknown>) : {};
  for (const id of Object.keys(clientPages)) {
    if (!(PAGE_IDS as readonly string[]).includes(id)) errors.push("pages." + id + " is not a page id (use " + PAGE_IDS.join(", ") + ")");
  }
  for (const id of PAGE_IDS) {
    const src = Object.assign({}, isObj(setPages[id]) ? (setPages[id] as Record<string, unknown>) : {}, isObj(clientPages[id]) ? (clientPages[id] as Record<string, unknown>) : {}) as Record<string, unknown>;
    if (src.on !== undefined && typeof src.on !== "boolean") errors.push("pages." + id + ".on must be true or false");
    if (src.nav !== undefined && typeof src.nav !== "boolean") errors.push("pages." + id + ".nav must be true or false");
    if (src.order !== undefined && !Number.isFinite(Number(src.order))) errors.push("pages." + id + ".order must be a number");
    if (src.label !== undefined && typeof src.label !== "string") errors.push("pages." + id + ".label must be text");
    if (src.title !== undefined && typeof src.title !== "string") errors.push("pages." + id + ".title must be text");
    if (src.description !== undefined && typeof src.description !== "string") errors.push("pages." + id + ".description must be text");
    const label = str(src.label);
    const title = str(src.title), description = str(src.description);
    if (src.on === true && !description) errors.push("pages." + id + " is on but has no description (the search snippet uses it)");
    if (src.on === true && !label) errors.push("pages." + id + " is on but has no label (the navigation and the page title use it)");
    pages[id] = {
      on: src.on === true,
      nav: src.nav !== undefined ? src.nav === true : NAV_DEFAULT[id],
      order: src.order !== undefined ? Number(src.order) : DEFAULT_ORDER[id],
      label, title, description,
    };
  }

  const priceFactorsOf = (list: unknown[], where: string): string[] =>
    list.map((x) => {
      const t = str(x);
      if (NUMBER_RE.test(t)) errors.push(where + '.priceFactors must not contain numbers or prices: "' + t.slice(0, 40) + '"');
      return t;
    }).filter(Boolean);

  /* services: the client's list replaces the set's */
  const services: Service[] = [];
  const serviceSrc = pick("services", base.services || []);
  if (!Array.isArray(serviceSrc)) errors.push("services must be an array");
  else {
    const seen = new Set<string>();
    serviceSrc.forEach((raw, i) => {
      const s = isObj(raw) ? (raw as Record<string, unknown>) : {};
      const slug = str(s.slug), title = str(s.title), summary = str(s.summary);
      const where = "services[" + i + "]";
      if (!SLUG_RE.test(slug)) errors.push(where + " needs a slug (lowercase letters, digits, hyphens)");
      else if (seen.has(slug)) errors.push(where + ' slug "' + slug + '" is used twice');
      seen.add(slug);
      if (!title) errors.push(where + " (" + slug + ") needs a title");
      if (!summary) errors.push(where + " (" + slug + ") needs a summary (it is the page description)");
      const list = (key: string): unknown[] => {
        const v = s[key] === undefined ? [] : s[key];
        if (!Array.isArray(v)) { errors.push(where + "." + key + " must be an array"); return []; }
        return v;
      };
      const processSteps = list("process").map((st, j) => {
        const o = isObj(st) ? (st as Record<string, unknown>) : {};
        if (!isObj(st) || !str(o.title) || !str(o.text)) errors.push(where + ".process[" + j + "] needs title and text");
        return { title: str(o.title), text: str(o.text), fact: str(o.fact) };
      });
      if (processSteps.length && (processSteps.length < 2 || processSteps.length > 4)) errors.push(where + ".process needs 2 to 4 steps (the roof line has room for 4)");
      const faq = list("faq").map((q, j) => {
        const o = isObj(q) ? (q as Record<string, unknown>) : {};
        if (!isObj(q) || !str(o.question) || !str(o.answer)) errors.push(where + ".faq[" + j + "] needs question and answer");
        return { question: str(o.question), answer: str(o.answer) };
      });
      const homeDesc = str(s.homeDesc);
      services.push({
        slug, title, summary,
        included: list("included").map((x) => str(x)).filter(Boolean),
        process: processSteps,
        priceFactors: priceFactorsOf(list("priceFactors"), where),
        faq,
        related: list("related").map((x) => str(x)).filter(Boolean),
        image: str(s.image), imageAlt: str(s.imageAlt),
        ...(homeDesc ? { homeDesc } : {}),
        demo: s.demo === true,
      });
    });
    services.forEach((s) => s.related.forEach((r) => { if (!seen.has(r)) errors.push("services." + s.slug + '.related names "' + r + '", which is not a service'); }));
  }

  const projects: SiteData["projects"] = [];
  const projSrc = pick("projects", []);
  if (!Array.isArray(projSrc)) errors.push("projects must be an array");
  else projSrc.forEach((p, i) => {
    const x = isObj(p) ? (p as Record<string, unknown>) : {};
    if (!str(x.title)) errors.push("projects[" + i + "] needs a title");
    if (!str(x.type)) errors.push("projects[" + i + "] needs a type (used for the filter)");
    const baBefore = str(x.baBefore), baAfter = str(x.baAfter);
    const baBeforeAlt = str(x.baBeforeAlt), baAfterAlt = str(x.baAfterAlt), baCaption = str(x.baCaption);
    projects.push({
      title: str(x.title), type: str(x.type), location: str(x.location), summary: str(x.summary),
      image: str(x.image), imageAlt: str(x.imageAlt), demo: x.demo === true,
      ...(baBefore ? { baBefore } : {}),
      ...(baAfter ? { baAfter } : {}),
      ...(baBeforeAlt ? { baBeforeAlt } : {}),
      ...(baAfterAlt ? { baAfterAlt } : {}),
      ...(baCaption ? { baCaption } : {}),
    });
  });

  const reviews: SiteData["reviews"] = [];
  const revSrc = pick("reviews", []);
  if (!Array.isArray(revSrc)) errors.push("reviews must be an array");
  else revSrc.forEach((r, i) => {
    const x = isObj(r) ? (r as Record<string, unknown>) : {};
    if (!str(x.quote)) errors.push("reviews[" + i + "] needs a quote");
    if (!str(x.name)) errors.push("reviews[" + i + "] needs a name or initials");
    if (!str(x.source)) errors.push("reviews[" + i + "] needs a source label (where the review was written)");
    const image = str(x.image), imageAlt = str(x.imageAlt);
    const color = str(x.color), initial = str(x.initial), homeQuote = str(x.homeQuote);
    reviews.push({
      quote: str(x.quote), name: str(x.name), meta: str(x.meta), source: str(x.source), demo: x.demo === true,
      ...(image ? { image } : {}),
      ...(imageAlt ? { imageAlt } : {}),
      ...(color ? { color } : {}),
      ...(initial ? { initial } : {}),
      ...(homeQuote ? { homeQuote } : {}),
    });
  });
  const reviewRequestUrl = str(pick("reviewRequestUrl", ""));
  if (reviewRequestUrl && !HTTPS_RE.test(reviewRequestUrl)) errors.push("reviewRequestUrl must be an https:// address or empty");

  const faqGroups: SiteData["faqGroups"] = [];
  const faqSrc = pick("faqGroups", base.faqGroups || []);
  if (!Array.isArray(faqSrc)) errors.push("faqGroups must be an array");
  else faqSrc.forEach((g, i) => {
    const x = isObj(g) ? (g as Record<string, unknown>) : {};
    if (!str(x.title)) errors.push("faqGroups[" + i + "] needs a title");
    const items = Array.isArray(x.items) ? (x.items as unknown[]) : [];
    items.forEach((q, j) => {
      const o = isObj(q) ? (q as Record<string, unknown>) : {};
      if (!isObj(q) || !str(o.question) || !str(o.answer)) errors.push("faqGroups[" + i + "].items[" + j + "] needs question and answer");
    });
    faqGroups.push({
      demo: x.demo === true, title: str(x.title),
      items: items.filter((q) => isObj(q) && str((q as Record<string, unknown>).question) && str((q as Record<string, unknown>).answer))
        .map((q) => ({ question: str((q as Record<string, unknown>).question), answer: str((q as Record<string, unknown>).answer) })),
    });
  });

  const serviceAreas: SiteData["serviceAreas"] = [];
  const areaSrc = pick("serviceAreas", []);
  if (!Array.isArray(areaSrc)) errors.push("serviceAreas must be an array");
  else areaSrc.forEach((a, i) => {
    const x = isObj(a) ? (a as Record<string, unknown>) : {};
    if (!str(x.name)) errors.push("serviceAreas[" + i + "] needs a name");
    serviceAreas.push({ name: str(x.name), text: str(x.text), demo: x.demo === true });
  });

  const openingHours: SiteData["openingHours"] = [];
  const hourSrc = pick("openingHours", []);
  if (!Array.isArray(hourSrc)) errors.push("openingHours must be an array");
  else hourSrc.forEach((h, i) => {
    const x = isObj(h) ? (h as Record<string, unknown>) : {};
    if (!str(x.days) || !str(x.time)) errors.push("openingHours[" + i + "] needs days and time");
    openingHours.push({ days: str(x.days), time: str(x.time) });
  });

  const credentials: string[] = [];
  const credSrc = pick("credentials", []);
  if (!Array.isArray(credSrc)) errors.push("credentials must be an array of strings");
  else credSrc.forEach((c) => { if (str(c)) credentials.push(str(c)); });

  const aboutSrc = isObj(client.about) ? (client.about as Record<string, unknown>) : {};
  const about: SiteData["about"] = { image: str(aboutSrc.image), values: [] };
  if (about.image && !/^assets\/[\w./-]+$/.test(about.image)) errors.push("about.image must be an assets/... path or empty");
  const valuesSrc = aboutSrc.values === undefined ? [] : aboutSrc.values;
  if (!Array.isArray(valuesSrc)) errors.push("about.values must be a list");
  else {
    if (valuesSrc.length > 6) errors.push("about.values allows at most 6 items");
    valuesSrc.forEach((v, j) => {
      const o = isObj(v) ? (v as Record<string, unknown>) : {};
      if (!isObj(v) || !str(o.title) || !str(o.text)) errors.push("about.values[" + j + "] needs title and text");
      else about.values.push({ title: str(o.title), text: str(o.text), demo: o.demo === true });
    });
  }

  const contactIn = isObj(client.contact) ? (client.contact as Record<string, unknown>) : {};
  const contact: SiteData["contact"] = {
    emergencyNote: str(contactIn.emergencyNote),
    mapImage: str(contactIn.mapImage),
    mapAlt: str(contactIn.mapAlt),
  };
  if (contact.mapImage && !/^assets\/[\w./-]+$/.test(contact.mapImage)) errors.push("contact.mapImage must be an assets/... path or empty");

  const legalIn = isObj(client.legal) ? (client.legal as Record<string, unknown>) : {};
  const legal: Record<string, string> = {};
  for (const k of LEGAL_FIELDS) legal[k] = str(legalIn[k]);
  legal.privacy = str(legalIn.privacy);
  legal.terms = str(legalIn.terms);
  if (legal.privacy && !HTTPS_RE.test(legal.privacy)) errors.push("legal.privacy must be an https:// address or empty (empty uses the built-in page)");
  if (legal.terms && !HTTPS_RE.test(legal.terms)) errors.push("legal.terms must be an https:// address or empty (empty uses the built-in page)");
  if (legal.email && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(legal.email)) errors.push("legal.email is not an email address");

  const privacySections = (Array.isArray(pick("privacySections", base.privacySections)) ? pick("privacySections", base.privacySections) : []) as LegalSection[];
  const termsSections = (Array.isArray(pick("termsSections", base.termsSections)) ? pick("termsSections", base.termsSections) : []) as LegalSection[];

  /* related services default to the other services, in order, when a client gives none */
  for (const s of services) {
    if (!s.related.length) s.related = services.filter((o) => o.slug !== s.slug).slice(0, 3).map((o) => o.slug);
  }

  return { pages, services, projects, reviews, reviewRequestUrl, faqGroups, serviceAreas, openingHours, credentials, about, contact, legal, privacySections, termsSections, errors };
}

/** Port of lib/site.js planPages: home always; every other page only when on AND it has content. */
function planPages(site: ResolvedSite): PlanEntry[] {
  const out: PlanEntry[] = [{ id: "home", dir: "", path: "/", file: "index.html", nav: false, order: 0 }];
  const add = (id: PageId, dir: string, has: boolean) => {
    const p = site.pages[id];
    if (!p || !p.on || !has) return;
    out.push({ id, dir, path: "/" + (dir ? dir + "/" : ""), file: "index.html", nav: p.nav, order: p.order });
  };
  add("about", "about", true);
  add("services", "services", site.services.length > 0);
  for (const s of site.services) {
    if (!site.pages.services || !site.pages.services.on) break;
    out.push({ id: "service", dir: "services/" + s.slug, path: "/services/" + s.slug + "/", file: "index.html", nav: false, order: 0, slug: s.slug });
  }
  add("projects", "projects", site.projects.length > 0);
  add("reviews", "reviews", site.reviews.length > 0);
  add("faq", "faq", site.faqGroups.some((g) => g.items.length > 0));
  add("areas", "service-areas", site.serviceAreas.length > 0);
  add("contact", "contact", true);
  add("privacy", "privacy", true);
  add("terms", "terms", true);
  out.push({ id: "notFound", dir: "", path: "/404.html", file: "404.html", nav: false, order: 999 });
  return out;
}

/** Port of lib/pages.js applyChrome's nav list (without the home "How We Work" row, which
    components add only on the home page, exactly as applyChrome does). */
function chromeNav(plan: PlanEntry[], site: ResolvedSite): NavEntry[] {
  const nav = plan
    .filter((p) => p.nav && p.id !== "home" && p.id !== "service" && p.id !== "notFound")
    .sort((a, b) => a.order - b.order);
  /* FAQ has no page of its own in this build (switched off): its nav item stays and
     points at the FAQ section on the home page. */
  const entries: NavEntry[] = nav.map((p) => ({ id: p.id, path: p.path, label: site.pages[p.id as PageId]?.label ?? "" }));
  if (!entries.some((p) => p.id === "faq")) {
    const at = entries.findIndex((p) => p.id === "contact");
    const entry: NavEntry = { id: "faq", path: "/#faq", label: site.pages.faq.label };
    if (at >= 0) entries.splice(at, 0, entry); else entries.push(entry);
  }
  return entries;
}

const fillTokens = (text: string, lookup: Record<string, string>): string =>
  text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in lookup ? lookup[k] : m));

/** The brand mark from config (build-static.js §2b): validated svg fragment or image, else none. */
function resolveLogo(client: Record<string, unknown>, slug: string): Logo | null {
  const logo = isObj(client.logo) ? (client.logo as Record<string, unknown>) : null;
  if (!logo || !logo.type) return null;
  if (logo.type === "svg") {
    const inner = String(logo.svg || "");
    if (!inner || inner.includes("{{") || /<script|on[a-z]+\s*=|url\s*\(|<\/svg>|<foreignObject/i.test(inner)) {
      throw new Error('clients/' + slug + '.json logo.svg is not a safe inline SVG fragment.');
    }
    const allowed = /^<\/?(?:path|rect|circle|g)\b[^>]*>$/;
    const tags = inner.match(/<\/?[a-zA-Z]+[^>]*>/g) || [];
    if (!tags.length || tags.some((t) => !allowed.test(t))) {
      throw new Error('clients/' + slug + '.json logo.svg may contain only path, rect, circle and g shapes.');
    }
    const attrs = inner.match(/\s([a-zA-Z-]+)\s*=/g) || [];
    const okAttrs = new Set([" d=", " fill=", " stroke=", " stroke-width=", " x=", " y=", " width=", " height=", " rx=", " ry=", " cx=", " cy=", " r=", " transform=", " viewBox="]);
    if (attrs.some((a) => !okAttrs.has(a))) throw new Error('clients/' + slug + '.json logo.svg has a disallowed SVG attribute.');
    const viewBox = String(logo.viewBox || "").trim();
    return { type: "svg", viewBox: /^[\d.\s-]+$/.test(viewBox) ? viewBox : "0 0 512 512", svg: inner };
  }
  if (logo.type === "image") {
    const src = String(logo.src || "").trim();
    if (!/^assets\/[\w./-]+$/.test(src)) throw new Error('clients/' + slug + '.json logo.src must be an assets/... path.');
    return { type: "image", src };
  }
  throw new Error('clients/' + slug + '.json logo.type must be svg or image.');
}

const BUTTON_ICON_NAMES = ["phone", "arrow-right", "arrow-up-right", "mail", "calendar", "clock", "pin", "none"];

function resolveFooterContact(client: Record<string, unknown>, slug: string): FooterContactRow[] {
  const lists = isObj(client.lists) ? (client.lists as Record<string, unknown>) : null;
  const contact = lists ? lists.footerContact : undefined;
  if (contact === undefined) return [];
  if (!Array.isArray(contact)) throw new Error('clients/' + slug + '.json lists.footerContact must be an array.');
  return contact.map((item) => {
    if (!isObj(item)) throw new Error('clients/' + slug + '.json lists.footerContact items must be objects.');
    const o = item as Record<string, unknown>;
    const label = String(o.label || "").trim(), value = String(o.value || "").trim();
    const href = String(o.href || "").trim();
    const icon = String(o.icon || "none").trim();
    if (!label || !value) throw new Error('clients/' + slug + '.json lists.footerContact needs label and value.');
    if (href && !/^(?:tel:|mailto:|https:\/\/)/.test(href)) throw new Error('clients/' + slug + '.json lists.footerContact href must be tel:, mailto: or https://');
    if (icon && !BUTTON_ICON_NAMES.includes(icon)) throw new Error('clients/' + slug + '.json lists.footerContact has an unknown icon: ' + icon);
    return { label, value, href, icon };
  });
}

function resolveSocial(client: Record<string, unknown>, biz: Record<string, string>, copy: Record<string, string>, slug: string): SocialLink[] {
  if (client.social !== undefined) {
    if (!Array.isArray(client.social)) throw new Error('clients/' + slug + '.json social must be an array.');
    const live: SocialLink[] = [];
    for (const item of client.social) {
      if (!isObj(item)) throw new Error('clients/' + slug + '.json social items must be objects.');
      const o = item as Record<string, unknown>;
      const platform = String(o.platform || "");
      const url = String(o.url || "").trim();
      const label = String(o.label || "").trim();
      if (!(SOCIAL_PLATFORMS as readonly string[]).includes(platform)) {
        throw new Error('clients/' + slug + '.json social platform "' + platform + '" has no template glyph (use ' + SOCIAL_PLATFORMS.join(", ") + ').');
      }
      if (!url) continue;
      if (!/^https:\/\//.test(url)) throw new Error('clients/' + slug + '.json social URLs must be https.');
      if (!label) throw new Error('clients/' + slug + '.json social label is required for ' + platform + '.');
      live.push({ platform, url, label });
    }
    return live;
  }
  /* Legacy slots: the template's five anchors, in template order; an empty URL removes the icon. */
  const labelKey: Record<string, string> = {
    facebook: "socialFacebookLabel", instagram: "socialInstagramLabel", youtube: "socialYoutubeLabel", x: "socialXLabel", google: "socialGoogleLabel",
  };
  const live: SocialLink[] = [];
  for (const platform of SOCIAL_PLATFORMS) {
    const url = String(biz[platform] || "").trim();
    if (!url) continue;
    live.push({ platform, url, label: copy[labelKey[platform]] || "" });
  }
  return live;
}

let cache: SiteData | null = null;

/**
 * The merged site for this build: clients/<CLIENT||'alder'>.json over its
 * content set, with the plan, nav and resolved biz/copy the old builder
 * baked in. Memoised — every component in one build sees the same object.
 */
export function getSite(): SiteData {
  if (cache) return cache;
  const root = repoRoot();
  const slug = clientSlug();
  const clientPath = root + "/clients/" + slug + ".json";
  if (!fs.existsSync(clientPath)) {
    throw new Error("clients/" + slug + ".json not found. Set CLIENT=<slug> to a file under clients/.");
  }
  const client = readJson(clientPath, "clients/" + slug + ".json");
  if (!isObj(client.biz)) throw new Error("clients/" + slug + '.json needs a "biz" object.');

  let contentSet: Record<string, unknown> | null = null;
  if (client.contentSet !== undefined) {
    if (typeof client.contentSet !== "string") throw new Error('clients/' + slug + '.json contentSet must be a name such as "roofing".');
    try {
      contentSet = loadContentSet(root, client.contentSet);
    } catch (e) {
      throw new Error("clients/" + slug + ".json: " + (e as Error).message);
    }
  }

  /* copy merge: content set first, client wins per key (build-static.js) */
  const contentCopy = contentSet && isObj(contentSet.copy) ? (contentSet.copy as Record<string, unknown>) : {};
  const clientCopy = isObj(client.copy) ? (client.copy as Record<string, unknown>) : {};
  const mergedCopy: Record<string, unknown> = Object.assign({}, contentCopy, clientCopy);

  /* build-static.js gates: a copy key that is also a biz key would merge
     silently (copy wins) and hide which value the page meant; the Vercel
     production alias is required config, never a default. */
  const clash = Object.keys(clientCopy).filter((k) => k in (client.biz as Record<string, unknown>));
  if (clash.length) throw new Error("clients/" + slug + ".json copy key(s) collide with BIZ: " + clash.join(", ") + ".");
  if (!String(client.vercelProdHost || "").trim()) {
    throw new Error("clients/" + slug + ".json vercelProdHost is required (the Vercel production alias).");
  }

  const site = resolveSite(client, contentSet);
  if (site.errors.length) {
    throw new Error("clients/" + slug + ".json has problems in its pages or structured content:\n  " + site.errors.join("\n  "));
  }
  /* assets remap (build-static.js): a client maps demo asset paths to its own
     files. Applied to config-driven image paths here; template-fixed paths in
     components are not remapped (no current client uses a non-empty map). */
  if (isObj(client.assets) && Object.keys(client.assets).length) {
    const remap = (p: string): string => {
      let out = p;
      for (const [from, to] of Object.entries(client.assets as Record<string, unknown>).sort((a, b) => b[0].length - a[0].length)) {
        if (typeof to === "string" && (out === from || out.startsWith(from))) out = to + out.slice(from.length);
      }
      return out;
    };
    for (const s of site.services) if (s.image) s.image = remap(s.image);
    for (const p of site.projects) {
      if (p.image) p.image = remap(p.image);
      if (p.baBefore) p.baBefore = remap(p.baBefore);
      if (p.baAfter) p.baAfter = remap(p.baAfter);
    }
    for (const r of site.reviews) if (r.image) r.image = remap(r.image);
    if (site.about.image) site.about.image = remap(site.about.image);
    if (site.contact.mapImage) site.contact.mapImage = remap(site.contact.mapImage);
  }
  const plan = planPages(site);
  const nav = chromeNav(plan, site);
  const logo = resolveLogo(client, slug);
  const footerContact = resolveFooterContact(client, slug);

  /* ---- biz merge + derived values (build-static.js order, template defaults omitted) ---- */
  const bizRaw: Record<string, unknown> = Object.assign({}, client.biz as Record<string, unknown>, mergedCopy);
  const builtIds = new Set(plan.filter((p) => IMPLEMENTED.has(p.id)).map((p) => p.id));
  const privacyUrl = site.legal.privacy || (builtIds.has("privacy") ? "/privacy/" : "");
  const termsUrl = site.legal.terms || (builtIds.has("terms") ? "/terms/" : "");
  const indexable = client.indexable === true;

  const biz: Record<string, unknown> = Object.assign({}, bizRaw);
  if (client.domain) {
    try { biz.prodHost = new URL(String(client.domain)).hostname; } catch { /* surfaced by consumers as an empty host */ }
  }
  if (client.vercelProdHost) biz.prodVercelHost = String(client.vercelProdHost);
  biz.privacyUrl = privacyUrl;
  biz.termsUrl = termsUrl;
  biz.robotsContent = indexable ? "index,follow" : "noindex,nofollow";

  /* same derivation as the old runtime/build: tel link = countryCode + national digits */
  let digits = String(biz.phone || "").replace(/\D/g, "");
  const cc = String(biz.countryCode || "").replace(/\D/g, "");
  if (digits.length > 10 && cc && digits.indexOf(cc) === 0) digits = digits.slice(cc.length);
  biz.tel = String(biz.countryCode || "") + digits;
  if (!biz.year) biz.year = new Date().getFullYear();

  biz.url = String(biz.url || "").trim().replace(/\/+$/, "");
  if (biz.url) biz.url += "/";
  biz.siteRoot = biz.url;
  biz.seoTitle = String(biz.seoTitle || "").trim() ||
    (String(biz.name || "") + " | " + (String(biz.category || "").trim() ? String(biz.category).trim() + " in " : "") + String(biz.base || biz.area || ""));
  if (Array.isArray(biz.keywords)) biz.keywords = (biz.keywords as unknown[]).join(", ");
  biz.ogImage = String(biz.ogImage || "").replace(/^\/+/, "");

  /* build-static.js §248: the values the page cannot render without. Checked
     on the merged map, before token resolution, exactly as the old build did. */
  for (const k of ["name", "brand", "phone", "countryCode", "email"]) {
    if (!String(biz[k] ?? "").trim()) throw new Error("clients/" + slug + ".json BIZ." + k + " is empty. It is required.");
  }

  const resolved: Record<string, string> = {};
  for (const k of Object.keys(biz)) resolved[k] = String(biz[k]);
  /* a value may reference another one (desc mentions the area): resolve before use, 3 passes as the old build */
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const k of Object.keys(resolved)) {
      if (resolved[k].indexOf("{{") < 0) continue;
      const next = fillTokens(resolved[k], resolved);
      if (next !== resolved[k]) { resolved[k] = next; moved = true; }
    }
    if (!moved) break;
  }

  /* build-static.js THE CHECK, at this layer: an unknown {{token}} (or a
     reference cycle the passes could not settle) fails the build here rather
     than shipping as visible placeholder text. Names only, never values. */
  const unknownTokens = new Set<string>();
  const scanText = (text: string) => {
    for (const m of text.matchAll(/\{\{(\w+)\}\}/g)) unknownTokens.add(m[1]);
  };
  for (const k of Object.keys(resolved)) scanText(resolved[k]);

  const bizOut: Record<string, string> = {};
  for (const k of Object.keys(client.biz as Record<string, unknown>)) bizOut[k] = resolved[k] ?? "";
  for (const k of ["tel", "prodHost", "prodVercelHost", "privacyUrl", "termsUrl", "robotsContent", "siteRoot"]) {
    bizOut[k] = resolved[k] ?? "";
  }
  /* derived values stay in the output even when the client file did not state
     them (seoTitle's name | category in base fallback; url is siteRoot's twin) */
  bizOut.seoTitle = resolved.seoTitle ?? "";
  bizOut.url = resolved.url ?? "";
  if (!("year" in bizOut)) bizOut.year = resolved.year ?? "";
  const copyOut: Record<string, string> = {};
  for (const k of Object.keys(mergedCopy)) copyOut[k] = resolved[k] ?? "";

  /* legal tokens fill the legal bodies on every page (build-static.js per-page pb) */
  const legalLookup: Record<string, string> = Object.assign({}, resolved, {
    legalBusinessName: site.legal.businessName,
    legalOperatorName: site.legal.operatorName,
    legalAddress: site.legal.address,
    legalEmail: site.legal.email,
    legalEffectiveDate: site.legal.effectiveDate,
    legalGoverningLaw: site.legal.governingLaw,
  });
  /* heading type guard: a section without a string heading (null, a number,
     missing) coerces to text instead of crashing the token fill */
  const fillSection = (sec: LegalSection): LegalSection => ({
    heading: fillTokens(sec.heading === undefined || sec.heading === null ? "" : String(sec.heading), legalLookup),
    paragraphs: (sec.paragraphs || []).map((p) => fillTokens(p === undefined || p === null ? "" : String(p), legalLookup)),
    items: (sec.items || []).map((p) => fillTokens(p === undefined || p === null ? "" : String(p), legalLookup)),
    after: sec.after ? fillTokens(sec.after, legalLookup) : sec.after,
  });
  const privacySections = site.privacySections.map(fillSection);
  const termsSections = site.termsSections.map(fillSection);

  /* page titles/descriptions token-filled from biz, as lib/pages.js pageMeta does */
  const pages = {} as Record<PageId, PageInfo>;
  for (const id of PAGE_IDS) {
    const p = site.pages[id];
    pages[id] = {
      ...p,
      title: p.title ? fillTokens(p.title, resolved) : p.title,
      description: p.description ? fillTokens(p.description, resolved) : p.description,
    };
  }

  /* the same survivor check over everything this layer hands to components:
     filled page meta, filled legal bodies, and the structured content lists
     (returned raw, as lib/site.js keeps them — a stray {{token}} must fail) */
  for (const id of PAGE_IDS) { scanText(pages[id].title); scanText(pages[id].description); }
  for (const sec of [...privacySections, ...termsSections]) {
    scanText(sec.heading);
    (sec.paragraphs || []).forEach(scanText);
    (sec.items || []).forEach(scanText);
    if (sec.after) scanText(sec.after);
  }
  const scanList = (xs: string[]) => xs.forEach(scanText);
  for (const s of site.services) {
    scanList([s.title, s.summary, s.imageAlt, ...(s.homeDesc ? [s.homeDesc] : []), ...s.included, ...s.priceFactors]);
    s.process.forEach((p) => scanList([p.title, p.text, p.fact]));
    s.faq.forEach((f) => scanList([f.question, f.answer]));
  }
  site.projects.forEach((p) => scanList([p.title, p.summary, p.imageAlt, p.baBeforeAlt ?? "", p.baAfterAlt ?? "", p.baCaption ?? ""]));
  site.reviews.forEach((r) => scanList([r.quote, r.name, r.meta, r.imageAlt ?? "", r.homeQuote ?? ""]));
  site.faqGroups.forEach((g) => { scanText(g.title); g.items.forEach((f) => scanList([f.question, f.answer])); });
  site.serviceAreas.forEach((a) => scanList([a.name, a.text]));
  scanList(site.credentials);
  site.about.values.forEach((v) => scanList([v.title, v.text]));
  if (unknownTokens.size) {
    throw new Error(
      "clients/" + slug + ".json has unknown token(s): " +
      [...unknownTokens].map((k) => "{{" + k + "}}").join(", ") +
      ". Add them to BIZ or copy, or fix the typo."
    );
  }

  const footerServices = plan
    .filter((p) => p.id === "service")
    .map((p) => ({ path: p.path, label: site.services.find((s) => s.slug === p.slug)?.title ?? "" }));

  const data: SiteData = {
    biz: bizOut,
    copy: copyOut,
    indexable,
    pages,
    plan,
    nav,
    footerAbout: nav,
    footerServices,
    services: site.services,
    projects: site.projects,
    reviews: site.reviews,
    reviewRequestUrl: site.reviewRequestUrl,
    faqGroups: site.faqGroups,
    serviceAreas: site.serviceAreas,
    openingHours: site.openingHours,
    credentials: site.credentials,
    about: site.about,
    contact: site.contact,
    legal: site.legal,
    privacySections,
    termsSections,
    logo,
    footerContact,
    social: resolveSocial(client, resolved, copyOut, slug),
    privacyUrl,
    termsUrl,
  };
  cache = data;
  return data;
}
