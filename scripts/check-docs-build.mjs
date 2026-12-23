#!/usr/bin/env node
// Checks the built docs site, so a missing page or format fails CI rather than
// going live. Node built-ins only: the CI docs job skips the root install.
// Usage: node scripts/check-docs-build.mjs [repo-root] (after the docs build)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const SITE_URL = "https://stimulus-snippets.dev";
// Inline `](url)` and reference-style `[label]: url` links.
const LINK = /\]\(([^)\s]+)|^\[[^\]]+\]:\s*(\S+)/gm;
const LLMS_LINK = /https:\/\/stimulus-snippets\.dev\/([^\s)]*)/g;
const JSON_FIELDS = [
  "slug",
  "name",
  "description",
  "category",
  "url",
  "markdownUrl",
  "sourceUrl",
];

// What search needs on every page, and the files Pagefind loads on first use.
const SEARCH_MARKUP = [
  ["button", /<pagefind-modal-trigger[\s>]/],
  ["dialog", /<pagefind-modal[\s>]/],
  ["script", /<script [^>]*src="\/pagefind\/pagefind-component-ui\.js"/],
  ["stylesheet", /<link [^>]*href="\/pagefind\/pagefind-component-ui\.css"/],
];
const SEARCH_FILES = [
  ["pagefind-component-ui.js", /^pagefind-component-ui\.js$/],
  ["pagefind-component-ui.css", /^pagefind-component-ui\.css$/],
  ["pagefind.js", /^pagefind\.js$/],
  ["pagefind-worker.js", /^pagefind-worker\.js$/],
  ["wasm.en.pagefind", /^wasm\.en\.pagefind$/],
  ["*.pf_meta", /^pagefind\.en_[^/]+\.pf_meta$/],
  ["index/", /^index\/.+\.pf_index$/],
  ["fragment/", /^fragment\/.+\.pf_fragment$/],
];

// Layout.astro moves this element of Pagefind's; without it results are silent.
const ANNOUNCER = "data-pagefind-announcer";

const hasAlternate = (html, path) =>
  (html.match(/<link [^>]*>/g) ?? []).some(
    (tag) =>
      tag.includes('rel="alternate"') &&
      tag.includes('type="text/markdown"') &&
      tag.includes(`href="/${path}"`),
  );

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

  // Code samples may hold anything that looks like a heading or link. Only
  // column-0 backtick fences are stripped: the READMEs use no other kind.
  const withoutCode = (markdown) =>
    markdown
      .replace(/^(`{3,})[^`\n]*\n[\s\S]*?^\1`*$/gm, "")
      .replace(/`[^`\n]*`/g, "");

  // A bare folder isn't a page: the host returns 404 for it.
  const isFile = (path) =>
    existsSync(join(dist, path)) && statSync(join(dist, path)).isFile();
  const isPublished = (path) =>
    isFile(path) || isFile(`${path.replace(/\/$/, "")}/index.html`);

  const markdownPages = new Map();

  function checkMarkdown(path) {
    const markdown = read(path);
    if (!markdown) return "";
    if (!markdown.startsWith("# "))
      problems.push(`${path}: must start with a \`# \` heading`);
    for (const [, inline, reference] of withoutCode(markdown).matchAll(LINK)) {
      const url = inline ?? reference;
      if (!/^(https?:\/\/|#|mailto:)/.test(url))
        problems.push(
          `${path}: "${url}" only works on the site or in the repo`,
        );
      else if (url.startsWith(`${SITE_URL}/`)) {
        const target = url.slice(SITE_URL.length + 1).replace(/#.*$/, "");
        if (!isPublished(target))
          problems.push(`${path}: "${url}" doesn't exist`);
      }
    }
    markdownPages.set(path, markdown);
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

  const pages = [
    ...guides.map((guide) => `guides/${guide}.md`),
    ...slugs.map((slug) => `${slug}.md`),
  ];

  for (const path of pages) {
    const page = path.replace(/\.md$/, "/index.html");
    const html = read(page);
    if (html && !hasAlternate(html, path))
      problems.push(`${page}: no alternate link to /${path}`);
    if (html && !new RegExp(`<a [^>]*href="/${path}"`).test(html))
      problems.push(`${page}: no visible link to /${path}`);
  }
  if (/type="text\/markdown"/.test(read("index.html")))
    problems.push("index.html: links to a Markdown version it doesn't have");

  const searchFiles = existsSync(join(dist, "pagefind"))
    ? readdirSync(join(dist, "pagefind"), { recursive: true })
    : [];
  for (const [name, pattern] of SEARCH_FILES) {
    if (!searchFiles.some((file) => pattern.test(file)))
      problems.push(`pagefind/${name}: missing from docs/dist`);
  }
  if (
    isFile("pagefind/pagefind-component-ui.js") &&
    !read("pagefind/pagefind-component-ui.js").includes(ANNOUNCER)
  )
    problems.push(
      `pagefind-component-ui.js: no ${ANNOUNCER}, so search results may go unannounced`,
    );
  // Every component README registers its controller in a code sample. Guides
  // may name the call in prose, so they're skipped.
  for (const file of searchFiles.filter((f) => f.endsWith(".pf_fragment"))) {
    const text = gunzipSync(
      readFileSync(join(dist, "pagefind", file)),
    ).toString();
    const { url, content } = JSON.parse(text.slice(text.indexOf("{")));
    if (
      !url.startsWith("/guides/") &&
      content.includes("application.register(")
    )
      problems.push(`search index: ${url} includes its code samples`);
  }
  const entry = read("pagefind/pagefind-entry.json");
  if (entry) {
    try {
      // /all repeats every component, so indexing it would double each result.
      const count = Object.values(JSON.parse(entry).languages).reduce(
        (total, { page_count }) => total + page_count,
        0,
      );
      if (count !== pages.length)
        problems.push(
          `search index: has ${count} pages, expected ${pages.length} (one per component and guide)`,
        );
    } catch (error) {
      problems.push(
        `pagefind/pagefind-entry.json: unreadable (${error.message})`,
      );
    }
  }
  const htmlPages = pages.map((path) => path.replace(/\.md$/, "/index.html"));
  for (const page of [
    "index.html",
    "404.html",
    "all/index.html",
    ...htmlPages,
  ]) {
    if (!isFile(page)) continue;
    const html = read(page);
    for (const [part, pattern] of SEARCH_MARKUP) {
      if (!pattern.test(html)) problems.push(`${page}: no search ${part}`);
    }
    // Astro inlines small scripts and bundles larger ones, so look in both.
    const bundled = [...html.matchAll(/src="\/(_astro\/[^"]+\.js)"/g)];
    if (
      ![html, ...bundled.map(([, path]) => read(path))]
        .join()
        .includes(ANNOUNCER)
    )
      problems.push(`${page}: no search announcer script`);
  }

  const llms = read("llms.txt");
  if (llms) {
    for (const path of [...pages, "llms-full.txt", "components.json"]) {
      if (!llms.includes(`(${SITE_URL}/${path})`))
        problems.push(`llms.txt: no link to /${path}`);
    }
    for (const [, path] of llms.matchAll(LLMS_LINK)) {
      if (!isPublished(path)) problems.push(`llms.txt: /${path} doesn't exist`);
    }
  }

  const full = read("llms-full.txt");
  for (const path of full ? pages : []) {
    const markdown = markdownPages.get(path);
    if (markdown && !full.includes(markdown.trim()))
      problems.push(`llms-full.txt: missing the content of ${path}`);
  }

  const json = read("components.json");
  let items;
  try {
    items = json ? JSON.parse(json) : undefined;
  } catch (error) {
    problems.push(`components.json: not valid JSON (${error.message})`);
  }
  if (items !== undefined && !Array.isArray(items)) {
    problems.push("components.json: must be an array");
  } else if (items) {
    if (items.map((item) => item.slug).join() !== slugs.toSorted().join())
      problems.push("components.json: must list every component, by slug");
    for (const item of items) {
      for (const field of JSON_FIELDS) {
        if (typeof item[field] !== "string" || !item[field])
          problems.push(`components.json: ${item.slug} has no ${field}`);
      }
    }
  }

  problems.push(...brokenWebLinks(dist));

  return { problems };
}

// The README or guide a built page comes from, or undefined for other pages.
function sourceOf(page) {
  const path = page.replace(/(\.md|\/index\.html)$/, "");
  if (/^guides\/[^/]+$/.test(path)) return `docs/src/content/${path}.md`;
  if (/^[^/.]+$/.test(path) && path !== "all")
    return `components/${path}/README.md`;
}

// Every link on every web page: the page or file must exist, and so must the
// heading. A shared sidebar link is reported once, not once per page.
function brokenWebLinks(dist) {
  const pages = new Map(
    readdirSync(dist, { recursive: true })
      .filter((path) => path.endsWith(".html"))
      .sort((a, b) => !sourceOf(a) - !sourceOf(b) || a.localeCompare(b))
      .map((path) => [path, readFileSync(join(dist, path), "utf8")]),
  );
  const found = new Map();
  for (const [page, html] of pages) {
    const links = [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)];
    for (const link of new Set(links.map(([, url]) => url))) {
      const base = `${SITE_URL}/${page.replace(/[^/]*$/, "")}`;
      const url = URL.parse(link.replaceAll("&amp;", "&"), base);
      // Pagefind's own files have a clearer check of their own above.
      if (url?.origin !== SITE_URL || url.pathname.startsWith("/pagefind/"))
        continue;
      const path = decodeURIComponent(url.pathname).slice(1);
      const target = link.startsWith("#")
        ? page
        : [path, join(path, "index.html")].find(
            (p) =>
              existsSync(join(dist, p)) && statSync(join(dist, p)).isFile(),
          );
      const id = decodeURIComponent(url.hash.slice(1));
      let reason;
      if (!target) reason = "doesn't exist";
      else if (
        id &&
        pages.has(target) &&
        !pages.get(target).includes(`id="${id}"`)
      )
        reason = "has no matching heading";
      if (!reason) continue;
      const key = `"${link}" ${reason}`;
      found.set(key, [...(found.get(key) ?? []), page]);
    }
  }
  return [...found].map(
    ([key, on]) =>
      `${on[0]}: ${key}${on.length > 1 ? ` (on ${on.length} pages)` : ""}`,
  );
}

// A GitHub annotation, on the README line at fault when there is one.
export function annotate(root, problem) {
  const message = problem.replaceAll("%", "%25");
  const file = sourceOf(problem.split(": ")[0]);
  if (!file || !existsSync(join(root, file)))
    return `::error title=Docs build::${message}`;
  const [, url] = problem.match(/"([^"]+)"/) ?? [];
  let line = 1;
  if (url) {
    // The build rewrites links, so compare the part that survives. A link the
    // file doesn't have came from the layout.
    const name = (link) => link.replace(/(\.md|\/)$/, "").match(/[^/#]+$/)?.[0];
    const lines = readFileSync(join(root, file), "utf8").split("\n");
    line =
      lines.findIndex((text) =>
        [...text.matchAll(LINK)].some(
          ([, inline, reference]) => name(inline ?? reference) === name(url),
        ),
      ) + 1;
    if (!line) return `::error title=Docs build::${message}`;
  }
  return `::error file=${file},line=${line},title=Docs build::${message}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(fileURLToPath(import.meta.url), "../.."),
  );
  const { problems } = checkDocsBuild(root);
  if (problems.length) {
    console.error(`check-docs-build: ${problems.length} problem(s)\n`);
    for (const problem of problems) {
      console.error(`  - ${problem}`);
      if (process.env.GITHUB_ACTIONS) console.log(annotate(root, problem));
    }
    process.exit(1);
  }
  console.log("check-docs-build: built site OK");
}
