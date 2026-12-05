// Copy ../assets -> site/public/assets so the built site serves
// /assets/fonts/... and /assets/images/... exactly as the old page does.
//
// - Runs as `prebuild`, so `npm run build` always syncs first.
// - Skips files already identical at the destination (same byte size;
//   tracked assets are immutable — a changed image ships under a new -v2
//   filename, per AGENTS.md, so equal size means unchanged in practice).
// - Prunes destination files that no longer exist in the source.
// - public/assets/ is gitignored (see site/.gitignore): ~124 MB that is
//   already tracked at the repo root must not be duplicated in git.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(siteRoot, "..", "assets");
const dest = join(siteRoot, "public", "assets");

if (!existsSync(src)) {
  console.error(`sync-assets: source not found: ${src}`);
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

mkdirSync(dest, { recursive: true });

const srcFiles = walk(src);
const srcRel = new Set(srcFiles.map((f) => relative(src, f)));
let copied = 0;
let skipped = 0;

for (const file of srcFiles) {
  const rel = relative(src, file);
  const target = join(dest, rel);
  if (existsSync(target) && statSync(target).size === statSync(file).size) {
    skipped += 1;
    continue;
  }
  mkdirSync(dirname(target), { recursive: true });
  cpSync(file, target);
  copied += 1;
}

// Prune stale destination files (deleted/renamed in the source).
let pruned = 0;
for (const file of walk(dest)) {
  if (!srcRel.has(relative(dest, file))) {
    rmSync(file);
    pruned += 1;
  }
}

console.log(
  `sync-assets: ${srcFiles.length} files (${copied} copied, ${skipped} unchanged, ${pruned} pruned) -> public/assets/`,
);
