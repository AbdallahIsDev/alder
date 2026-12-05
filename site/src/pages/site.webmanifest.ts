/*
 * site/src/pages/site.webmanifest.ts — the generated web app manifest,
 * emitted at the dist root (/site.webmanifest) exactly as the old builder
 * generated it from BIZ (build-static.js §10, same content as the old
 * dist/site.webmanifest). An Astro endpoint so the values come from the
 * same getSite() data layer as every page; the head's runtime manifest
 * link script (BaseLayout) points at this fixed URL.
 *
 * Gates mirror build-static.js §10: name/short_name/start_url/display/icons
 * required, an "any maskable" combined purpose fails (split entries),
 * every icon needs an exact WxH size and an existing file. Unknown-token
 * failures are already impossible: getSite() throws on surviving {{tokens}}.
 * To change the icon: create -v2 files and update the URLs below; never
 * change the manifest id.
 */
import fs from "node:fs";
import path from "node:path";
import { getSite } from "../data/site";

export const prerender = true;

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

const ICONS: ManifestIcon[] = [
  { src: "assets/icons/icon-192-v1.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "assets/icons/icon-512-v1.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "assets/icons/icon-maskable-512-v1.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

export function GET(): Response {
  const { biz, copy } = getSite();
  const mf: Record<string, unknown> = {
    id: "/",
    name: biz.name ?? "",
    short_name: biz.brand ?? "",
    description: biz.desc ?? "",
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: biz.themeColor ?? "",
    theme_color: biz.themeColor ?? "",
    lang: copy.manifestLang ?? biz.manifestLang ?? "",
    categories: String(copy.manifestCategories ?? biz.manifestCategories ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    icons: ICONS,
  };

  for (const k of ["name", "short_name", "start_url", "display", "icons"]) {
    if (!mf[k] || (typeof mf[k] === "string" && !(mf[k] as string).trim())) {
      throw new Error('site.webmanifest is missing "' + k + '".');
    }
  }
  if (String(mf.short_name).length > 12) {
    console.warn("site.webmanifest short_name is " + String(mf.short_name).length + " characters; launchers clip around 12.");
  }
  for (const ic of ICONS) {
    if (ic.purpose.includes("any") && ic.purpose.includes("maskable")) {
      throw new Error('Icon "' + ic.src + '" is purpose "any maskable". Split it into two entries.');
    }
    if (!/^\d+x\d+$/.test(ic.sizes)) {
      throw new Error('Icon "' + ic.src + '" needs an exact "WxH" size, not "' + ic.sizes + '".');
    }
    const candidates = [path.join(process.cwd(), "public", ic.src), path.join(process.cwd(), "..", ic.src)];
    if (!candidates.some((c) => fs.existsSync(c))) {
      throw new Error("Manifest icon does not exist on disk: " + ic.src);
    }
  }

  return new Response(JSON.stringify(mf, null, 2) + "\n", {
    headers: { "Content-Type": "application/manifest+json" },
  });
}
