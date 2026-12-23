#!/usr/bin/env node
// Warns about dead links to other sites. Always exits 0: another site's outage
// shouldn't block a PR. Links within this site are check-docs-build's job.
// Usage: node scripts/check-external-links.mjs [repo-root]
import { globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCES = [
  "README.md",
  "CONTRIBUTING.md",
  "components/*/README.md",
  "docs/src/content/guides/*.md",
];
// Allows one level of parentheses, as in Wikipedia URLs.
const LINK = /\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)/g;
const SITE_URL = "https://stimulus-snippets.dev";
const TIMEOUT = 10_000;

export function findLinks(root) {
  return globSync(SOURCES, { cwd: root })
    .sort()
    .flatMap((file) => {
      let fenced = false;
      return readFileSync(join(root, file), "utf8")
        .split("\n")
        .flatMap((text, index) => {
          if (/^\s*```/.test(text)) fenced = !fenced;
          if (fenced) return [];
          // Keep link text that is itself code, such as [`fetch`](https://...).
          const prose = text.replace(/`[^`]*`/g, "");
          return [...prose.matchAll(LINK)].map(([, url]) => ({
            url,
            file,
            line: index + 1,
          }));
        })
        .filter(({ url }) => !url.startsWith(SITE_URL));
    });
}

// Only a missing page or domain counts as broken. Many sites block or limit
// automated requests, and calling those links broken would teach people to
// ignore the warnings.
export async function checkLinks(links, fetchUrl) {
  const pages = new Map();
  for (const { url } of links) {
    const page = url.replace(/#.*$/, "");
    if (pages.has(page)) continue;
    pages.set(
      page,
      fetchUrl(page).then(
        ({ ok, status }) => ({
          ok,
          gone: status === 404 || status === 410,
          reason: String(status),
        }),
        (error) => ({
          ok: false,
          gone: error.cause?.code === "ENOTFOUND",
          reason: error.cause?.code ?? error.message,
        }),
      ),
    );
  }

  const broken = [];
  const unsure = [];
  for (const link of links) {
    const { ok, gone, reason } = await pages.get(link.url.replace(/#.*$/, ""));
    if (!ok) (gone ? broken : unsure).push({ ...link, reason });
  }
  return { broken, unsure };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(fileURLToPath(import.meta.url), "../.."),
  );
  const links = findLinks(root);
  const { broken, unsure } = await checkLinks(links, (url) =>
    fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; docs-link-check)" },
      signal: AbortSignal.timeout(TIMEOUT),
    }),
  );
  for (const { url, file, line, reason } of broken) {
    console.log(
      process.env.GITHUB_ACTIONS
        ? `::warning file=${file},line=${line},title=Broken link::${url.replaceAll("%", "%25")} (${reason})`
        : `  - ${file}:${line} ${url} (${reason})`,
    );
  }
  for (const { url, file, line, reason } of unsure)
    console.log(`  ? ${file}:${line} ${url} couldn't be checked (${reason})`);
  console.log(
    `check-external-links: ${links.length} links, ${broken.length} broken, ${unsure.length} not checked`,
  );
}
