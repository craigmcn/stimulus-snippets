#!/usr/bin/env node
// Checks the built docs site, so a missing page or format fails CI rather than
// going live. Node built-ins only: the CI docs job skips the root install.
// Usage: node scripts/check-docs-build.mjs [repo-root] (after the docs build)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function checkDocsBuild(root) {
  const problems = [];
  const dist = join(root, "docs/dist");

  // Returns "" for a missing file, after reporting it.
  function read(path) {
    if (existsSync(join(dist, path)))
      return readFileSync(join(dist, path), "utf8");
    problems.push(`${path}: missing from docs/dist`);
    return "";
  }

  // The host serves 404.html at any depth, so a relative URL in it would break.
  const notFound = read("404.html");
  if (notFound && !notFound.includes("Page not found"))
    problems.push('404.html: must say "Page not found"');
  for (const [, url] of notFound.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    if (!/^(\/|#|https:\/\/)/.test(url))
      problems.push(`404.html: "${url}" is a relative URL`);
  }

  const slugs = readdirSync(join(root, "components"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const guides = readdirSync(join(root, "docs/src/content/guides"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => name.replace(/\.md$/, ""));

  // Code samples may hold anything that looks like a heading or link.
  const withoutCode = (markdown) =>
    markdown.replace(/^(`{3,})[^`\n]*\n[\s\S]*?^\1`*$/gm, "");

  function checkMarkdown(path) {
    const markdown = read(path);
    if (!markdown) return "";
    if (!markdown.startsWith("# "))
      problems.push(`${path}: must start with a \`# \` heading`);
    if (/\]\(\.{1,2}\//.test(withoutCode(markdown)))
      problems.push(`${path}: has a relative link`);
    return markdown;
  }

  for (const slug of slugs) {
    const markdown = checkMarkdown(`${slug}.md`);
    const file = `${slug.replaceAll("-", "_")}_controller.js`;
    const source = readFileSync(join(root, "components", slug, file), "utf8");
    if (markdown && !markdown.includes(source.trim()))
      problems.push(`${slug}.md: missing the source of ${file}`);
  }
  for (const guide of guides) checkMarkdown(`guides/${guide}.md`);

  return { problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(fileURLToPath(import.meta.url), "../.."),
  );
  const { problems } = checkDocsBuild(root);
  if (problems.length) {
    console.error(`check-docs-build: ${problems.length} problem(s)\n`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log("check-docs-build: built site OK");
}
