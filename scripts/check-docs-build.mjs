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
    const {
      url,
      content,
      anchors = [],
    } = JSON.parse(text.slice(text.indexOf("{")));
    if (anchors.some(({ element }) => element === "h1"))
      problems.push(`search index: ${url} repeats the page title as a section`);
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

  problems.push(...brokenWebLinks(root, dist));

  // One line each: GitHub reads a line starting with :: as a command.
  return { problems: problems.map((problem) => problem.replace(/\s+/g, " ")) };
}

// The README or guide a built page comes from, or undefined for other pages.
function sourceOf(page) {
  const path = page.replace(/(\.md|\/index\.html)$/, "");
  if (/^guides\/[^/]+$/.test(path)) return `docs/src/content/${path}.md`;
  if (/^[^/.]+$/.test(path) && path !== "all")
    return `components/${path}/README.md`;
}

// Links and ids from real tags only. Code samples hold escaped markup, and
// comments and scripts can hold anything, so none of them may count.
const TAG = /<[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const ATTRIBUTE = /\s(href|src|id)=(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
function linksAndIds(html) {
  const links = new Set();
  const ids = new Set();
  const markup = html.replace(
    /<!--[\s\S]*?-->|(<script\b[^>]*>)[\s\S]*?<\/script>/gi,
    "$1",
  );
  for (const [tag] of markup.matchAll(TAG)) {
    for (const [, name, ...values] of tag.matchAll(ATTRIBUTE)) {
      const value = values.find((v) => v !== undefined);
      (name.toLowerCase() === "id" ? ids : links).add(value);
    }
  }
  return { links, ids };
}

// Every link on every web page: the page or file must exist, and so must the
// heading. A shared sidebar link is reported once, not once per page.
function brokenWebLinks(root, dist) {
  const pages = new Map(
    readdirSync(dist, { recursive: true })
      .filter((path) => path.endsWith(".html"))
      .sort()
      .map((path) => [
        path,
        linksAndIds(readFileSync(join(dist, path), "utf8")),
      ]),
  );

  function fault(page, link) {
    const base = `${SITE_URL}/${page.replace(/[^/]*$/, "")}`;
    const url = URL.parse(link.replaceAll("&amp;", "&"), base);
    if (!url) return "is badly formed";
    // Pagefind's own files have a clearer check of their own above.
    if (url.origin !== SITE_URL || url.pathname.startsWith("/pagefind/"))
      return;
    let path, id;
    try {
      path = decodeURIComponent(url.pathname).slice(1);
      id = decodeURIComponent(url.hash.slice(1));
    } catch {
      return "is badly formed";
    }
    const target = link.startsWith("#")
      ? page
      : [path, join(path, "index.html")].find(
          (p) => existsSync(join(dist, p)) && statSync(join(dist, p)).isFile(),
        );
    if (!target) return "doesn't exist";
    // Browsers scroll to the top for #top, with or without a matching id.
    if (!id || id.toLowerCase() === "top") return;
    if (pages.has(target) && !pages.get(target).ids.has(id))
      return "has no matching heading";
  }

  const found = new Map();
  for (const [page, { links }] of pages) {
    for (const link of links) {
      const reason = fault(page, link);
      if (!reason) continue;
      const key = `"${link}" ${reason}`;
      found.set(key, { link, on: [...(found.get(key)?.on ?? []), page] });
    }
  }
  return [...found].flatMap(([key, { link, on }]) => {
    const authored = on.filter((page) => sourceLine(root, page, link));
    if (authored.length) return authored.map((page) => `${page}: ${key}`);
    return `${on[0]}: ${key}${on.length > 1 ? ` (on ${on.length} pages)` : ""}`;
  });
}

// Where a link leads, spelled one way: a page and its Markdown version, or a
// relative and an absolute link, can name the same place differently.
function destination(page, link) {
  const base = `${SITE_URL}/${page.replace(/(\.md|\/index\.html)$/, "/")}`;
  const url = URL.parse(link.replaceAll("&amp;", "&"), base);
  if (!url) return link;
  return url.origin + url.pathname.replace(/(\.md|\/)$/, "") + url.hash;
}

// The line of a page's README or guide that has this link, or 0 when it came
// from the layout.
function sourceLine(root, page, url) {
  const file = sourceOf(page);
  if (!file || !existsSync(join(root, file))) return 0;
  const target = destination(page, url);
  let fenced = false;
  return (
    readFileSync(join(root, file), "utf8")
      .split("\n")
      .findIndex((text) => {
        if (/^\s*```/.test(text)) fenced = !fenced;
        if (fenced) return false;
        const prose = text.replace(/`[^`]*`/g, "");
        return [...prose.matchAll(LINK), ...prose.matchAll(/href="([^"]+)"/g)]
          .map(([, inline, reference]) => inline ?? reference)
          .some((link) => destination(page, link) === target);
      }) + 1
  );
}

// A GitHub annotation, on the README line at fault when there is one.
export function annotate(root, problem) {
  const message = problem
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
  const page = problem.split(": ")[0];
  const file = sourceOf(page);
  const [, url] = problem.match(/"([^"]+)"/) ?? [];
  // Without a link, only a Markdown page's problem comes from its README.
  const line = url
    ? sourceLine(root, page, url)
    : Number(page.endsWith(".md") && existsSync(join(root, file ?? "")));
  return file && line
    ? `::error file=${file},line=${line},title=Docs build::${message}`
    : `::error title=Docs build::${message}`;
}

// A page and its Markdown version report the same bad link, and GitHub shows
// only 10 errors per step, so each link is marked once.
export function annotations(root, problems) {
  const unique = new Map();
  for (const problem of problems) {
    const [, page, url, reason] = problem.match(/^(.*?): "([^"]+)" (.*)/) ?? [];
    const authored = url && sourceLine(root, page, url);
    const key = authored
      ? `${sourceOf(page)} ${destination(page, url)} ${reason}`
      : problem;
    if (!unique.has(key)) unique.set(key, annotate(root, problem));
  }
  return [...unique.values()];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(
    process.argv[2] ?? join(fileURLToPath(import.meta.url), "../.."),
  );
  const { problems } = checkDocsBuild(root);
  if (problems.length) {
    console.error(`check-docs-build: ${problems.length} problem(s)\n`);
    for (const problem of problems) console.error(`  - ${problem}`);
    if (process.env.GITHUB_ACTIONS)
      console.log(annotations(root, problems).join("\n"));
    process.exit(1);
  }
  console.log("check-docs-build: built site OK");
}
