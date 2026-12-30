#!/usr/bin/env node
// Runs before every docs build (`prebuild` in docs/package.json). Astro's
// cache digest drops functions from the config, so a Markdown plugin or
// renderer change would otherwise reuse pages rendered by the old code.
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const docsDir = join(fileURLToPath(import.meta.url), "../../docs");
const stamp = join(docsDir, "node_modules", ".docs-build-config");

// Every top-level .mjs, so a plugin moved out of astro.config.mjs is still
// covered; the lockfile catches renderer and plugin upgrades.
function configHash() {
  const hash = createHash("sha256");
  const files = readdirSync(docsDir)
    .filter((file) => file.endsWith(".mjs"))
    .sort()
    .concat("package-lock.json");
  for (const file of files) {
    const path = join(docsDir, file);
    if (existsSync(path)) hash.update(file).update(readFileSync(path));
  }
  return hash.digest("hex");
}

if (existsSync(join(docsDir, "node_modules"))) {
  const current = configHash();
  const previous = existsSync(stamp) ? readFileSync(stamp, "utf8") : null;
  if (previous !== current) {
    console.log(
      previous === null
        ? "docs: no record of the last build's config; clearing the build cache"
        : "docs: config changed since the last build; clearing the build cache",
    );
    // Not .astro/: the build doesn't read it, and a running dev server does.
    for (const dir of ["node_modules/.astro", "dist"]) {
      rmSync(join(docsDir, dir), { recursive: true, force: true });
    }
    writeFileSync(stamp, current);
  }
}
