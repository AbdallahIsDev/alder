/*
 * site/src/pages/robots.txt.ts — per-client /robots.txt endpoint, replacing
 * the static site/public/robots.txt (the alder disallow-all copy that every
 * client shipped verbatim).
 *
 * Byte-for-byte port of the old builder (build-static.js §robots): CRLF
 * bodies, validated from the client file's own `domain` (and `lastmod`,
 * validated unconditionally exactly as the old builder did before writing
 * either file). Indexable clients get Allow + the Sitemap line; everyone
 * else gets the disallow-all body. `indexable` comes from getSite(), the
 * same data layer as every page.
 *
 * The domain/lastmod gates belong to this generation layer, not getSite()
 * (site/src/data/site.ts header), so this endpoint reads clients/<CLIENT>.json
 * itself, mirroring repoRoot()/clientSlug() there. Duplicated in
 * sitemap.xml.ts; lift into the data layer if a third consumer appears.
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
  throw new Error("Could not find the repo root (no ancestor with clients/ and content/). Run the build from site/.");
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
  const { indexable } = getSite();
  const { domain } = clientSeo();
  const body = indexable
    ? "User-agent: *\r\nAllow: /\r\n\r\nSitemap: " + domain + "/sitemap.xml\r\n"
    : "User-agent: *\r\nDisallow: /\r\n";
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
