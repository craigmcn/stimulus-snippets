// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkDocsBuild } from "./check-docs-build.mjs";

const SITE = "https://stimulus-snippets.dev";
const SOURCE = "export default class extends Controller {}\n";

const SEARCH = [
  '<link rel="stylesheet" href="/pagefind/pagefind-component-ui.css">',
  '<script type="module" src="/pagefind/pagefind-component-ui.js"></script>',
  "<pagefind-modal-trigger></pagefind-modal-trigger>",
  "<pagefind-modal></pagefind-modal>",
].join("");
const SEARCH_FILES = [
  "pagefind-component-ui.js",
  "pagefind-component-ui.css",
  "pagefind.js",
  "pagefind-worker.js",
  "wasm.en.pagefind",
  "pagefind.en_1.pf_meta",
  "index/en_1.pf_index",
  "fragment/en_1.pf_fragment",
];

let root;
const write = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const page = (md) =>
  `<link rel="alternate" type="text/markdown" href="/${md}"><a href="/${md}">View</a>${SEARCH}`;
const fooMarkdown = (extra = "") =>
  `# Foo\n\n${extra}\n\n\`\`\`js\n${SOURCE}\`\`\`\n`;

const writeIndex = (page_count) =>
  write(
    "docs/dist/pagefind/pagefind-entry.json",
    JSON.stringify({ languages: { en: { page_count } } }),
  );

// The smallest built site that passes, with one component and one guide.
function buildSite(extra) {
  write("components/foo/foo_controller.js", SOURCE);
  write("docs/src/content/guides/intro.md", "# Intro\n");
  write("docs/dist/404.html", `<a href="/">Page not found</a>${SEARCH}`);
  write("docs/dist/index.html", `<h1>Home</h1>${SEARCH}`);
  write("docs/dist/all/index.html", SEARCH);
  for (const file of SEARCH_FILES) write(`docs/dist/pagefind/${file}`, "x");
  writeIndex(2);
  write("docs/dist/foo.md", fooMarkdown(extra));
  write("docs/dist/guides/intro.md", "# Intro\n");
  write("docs/dist/foo/index.html", page("foo.md"));
  write("docs/dist/guides/intro/index.html", page("guides/intro.md"));
  write("docs/dist/guides/.keep", "");
  write(
    "docs/dist/llms.txt",
    ["guides/intro.md", "foo.md", "llms-full.txt", "components.json"]
      .map((path) => `- [x](${SITE}/${path})`)
      .join("\n"),
  );
  write("docs/dist/llms-full.txt", `${fooMarkdown(extra)}\n# Intro\n`);
  const item = {
    slug: "foo",
    name: "Foo",
    description: "Does foo",
    category: "Misc",
    url: `${SITE}/foo`,
    markdownUrl: `${SITE}/foo.md`,
    sourceUrl: "https://github.com/x",
  };
  write("docs/dist/components.json", JSON.stringify([item]));
}

describe("checkDocsBuild", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "check-docs-build-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("passes a complete site", () => {
    buildSite(`[Bar](${SITE}/foo/)`);
    expect(checkDocsBuild(root).problems).toEqual([]);
  });

  it("reports a link to a folder that has no index page", () => {
    buildSite(`[Guides](${SITE}/guides) and [Also](${SITE}/guides/)`);
    expect(checkDocsBuild(root).problems).toEqual(
      expect.arrayContaining([
        `foo.md: "${SITE}/guides" doesn't exist`,
        `foo.md: "${SITE}/guides/" doesn't exist`,
      ]),
    );
  });

  it("reports invalid components.json instead of throwing", () => {
    buildSite();
    write("docs/dist/components.json", "{ not json");
    const { problems } = checkDocsBuild(root);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^components\.json: not valid JSON/);
  });

  it("reports a missing search index", () => {
    buildSite();
    rmSync(join(root, "docs/dist/pagefind"), { recursive: true });
    expect(checkDocsBuild(root).problems).toContain(
      "pagefind/pagefind-entry.json: missing from docs/dist",
    );
  });

  it("reports pages indexed twice or left out", () => {
    buildSite();
    writeIndex(3);
    expect(checkDocsBuild(root).problems).toEqual([
      "search index: has 3 pages, expected 2 (one per component and guide)",
    ]);
  });

  it.each([
    ["button", "<pagefind-modal-trigger></pagefind-modal-trigger>"],
    ["dialog", "<pagefind-modal></pagefind-modal>"],
    ["script", /<script.*?<\/script>/],
    ["stylesheet", /<link[^>]*>/],
  ])("reports a page with no search %s", (part, markup) => {
    buildSite();
    write("docs/dist/all/index.html", SEARCH.replace(markup, ""));
    expect(checkDocsBuild(root).problems).toEqual([
      `all/index.html: no search ${part}`,
    ]);
  });

  it.each(SEARCH_FILES)("reports a search build without %s", (file) => {
    buildSite();
    rmSync(join(root, "docs/dist/pagefind", file));
    expect(checkDocsBuild(root).problems).toHaveLength(1);
  });

  it.each(["{ not json", "{}"])(
    "reports an unreadable search index: %s",
    (text) => {
      buildSite();
      write("docs/dist/pagefind/pagefind-entry.json", text);
      const { problems } = checkDocsBuild(root);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(
        /^pagefind\/pagefind-entry\.json: unreadable/,
      );
    },
  );

  it("reports a missing Markdown page once", () => {
    buildSite();
    rmSync(join(root, "docs/dist/guides/intro.md"));
    const missing = checkDocsBuild(root).problems.filter((problem) =>
      problem.startsWith("guides/intro.md: missing"),
    );
    expect(missing).toHaveLength(1);
  });
});
