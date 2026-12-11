/*
 * src/pages/sitemap.xml.ts — per-client /sitemap.xml endpoint.
 *
 * Byte-for-byte port of the old builder (build-static.js §robots): only
 * indexable clients emit a sitemap at all — the old build wrote no file for
 * a client kept off the index, so this endpoint answers 404 (emits no
 * sitemap) when getSite().indexable is false. An indexable build lists
 * every planned page except the 404 and the FAQ (planPages already
 * includes a page only when it is on AND has content; FAQ is excluded
 * even when on — there is no /faq/ page, production redirects /faq to
 * the home /#faq anchor, and a sitemap must list only final 200 URLs),
 * loc = domain + page path (the per-page canonical URL form the old
 * builder emitted), lastmod = the client file's `lastmod` on every entry,
 * CRLF throughout.
 *
 * domain/lastmod gates mirror the old builder and are read from
 * clients/<CLIENT>.json here because getSite() does not expose them (see
 * robots.txt.ts header; helper duplicated there deliberately).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSite } from "../data/site";

export const prerender = true;

function repoRoot(): string {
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

/** Old builder gates (build-static.js): domain https://<host>, lastmod YYYY-MM-DD. */
function clientSeo(): { domain: string; lastmod: string } {
  const root = repoRoot();
  const slug = clientSlug();
  const file = root + "/clients/" + slug + ".json";
  let client: Record<string, unknown>;
  try {
    client = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch (e) {
    throw new Error("clients/" + slug + ".json is not valid JSON: " + (e as Error).message);
  }
  const domain = String(client.domain || "").replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(domain)) {
    throw new Error("clients/" + slug + ".json domain must be https://<host> with no trailing slash.");
  }
  const lastmod = String(client.lastmod || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastmod)) {
    throw new Error("clients/" + slug + ".json lastmod must be YYYY-MM-DD.");
  }
  return { domain, lastmod };
}

export function GET(): Response {
  const site = getSite();
  const { domain, lastmod } = clientSeo();
  // Mirrors the old builder: a client kept off the index has no sitemap at all.
  if (!site.indexable) return new Response(null, { status: 404 });
  const listed = site.plan.filter((p) => p.id !== "notFound" && p.id !== "faq");
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\r\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\r\n'
    + listed
      .map(
        (p) =>
          "  <url>\r\n    <loc>" + domain + p.path + "</loc>\r\n    <lastmod>" + lastmod + "</lastmod>\r\n  </url>\r\n"
      )
      .join("")
    + "</urlset>\r\n";
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
