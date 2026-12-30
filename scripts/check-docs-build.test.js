// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { annotate, annotations, checkDocsBuild } from "./check-docs-build.mjs";

const SITE = "https://stimulus-snippets.dev";
const SOURCE = "export default class extends Controller {}\n";

const SEARCH = [
  '<link rel="stylesheet" href="/pagefind/pagefind-component-ui.css">',
  '<script type="module" src="/pagefind/pagefind-component-ui.js"></script>',
  "<pagefind-modal-trigger></pagefind-modal-trigger>",
  "<pagefind-modal></pagefind-modal>",
  '<script type="module">move("[data-pagefind-announcer]")</script>',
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

const writeFragment = (url, content, anchors = []) =>
  write(
    "docs/dist/pagefind/fragment/en_1.pf_fragment",
    gzipSync(`pagefind_dcd${JSON.stringify({ url, content, anchors })}`),
  );

// The smallest built site that passes, with one component and one guide.
function buildSite(extra) {
  write("components/foo/foo_controller.js", SOURCE);
  write("docs/src/content/guides/intro.md", "# Intro\n");
  write("docs/dist/404.html", `<a href="/">Page not found</a>${SEARCH}`);
  write("docs/dist/index.html", `<h1>Home</h1>${SEARCH}`);
  write("docs/dist/all/index.html", SEARCH);
  for (const file of SEARCH_FILES) write(`docs/dist/pagefind/${file}`, "x");
  write(
    "docs/dist/pagefind/pagefind-component-ui.js",
    'el.setAttribute("data-pagefind-announcer", "")',
  );
  writeFragment("/foo/", "Foo. Does foo.");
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
    ["script", /<script type="module" src.*?<\/script>/],
    ["announcer script", /<script type="module">.*?<\/script>/],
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

  it("accepts the announcer script in a bundled file", () => {
    buildSite();
    const bundled = '<script type="module" src="/_astro/a.js"></script>';
    write(
      "docs/dist/all/index.html",
      SEARCH.replace(/<script type="module">.*?<\/script>/, bundled),
    );
    write("docs/dist/_astro/a.js", 'move("[data-pagefind-announcer]")');
    expect(checkDocsBuild(root).problems).toEqual([]);
  });

  it("reports a Pagefind release that renames its announcer", () => {
    buildSite();
    write("docs/dist/pagefind/pagefind-component-ui.js", "renamed");
    expect(checkDocsBuild(root).problems).toEqual([
      "pagefind-component-ui.js: no data-pagefind-announcer, so search results may go unannounced",
    ]);
  });

  it("reports a page title indexed as a section of its own page", () => {
    buildSite();
    writeFragment("/foo/", "Foo. Usage.", [
      { element: "h1", id: "foo", text: "Foo" },
    ]);
    expect(checkDocsBuild(root).problems).toEqual([
      "search index: /foo/ repeats the page title as a section",
    ]);
  });

  it("allows section links below the page title", () => {
    buildSite();
    writeFragment("/foo/", "Foo. Usage.", [
      { element: "h2", id: "usage", text: "Usage" },
    ]);
    expect(checkDocsBuild(root).problems).toEqual([]);
  });

  it("reports code samples in a component's search text", () => {
    buildSite();
    writeFragment("/foo/", "Usage. application.register('foo', Foo)");
    expect(checkDocsBuild(root).problems).toEqual([
      "search index: /foo/ includes its code samples",
    ]);
  });

  it("allows a guide to mention application.register in prose", () => {
    buildSite();
    writeFragment("/guides/intro/", "Call application.register() once.");
    expect(checkDocsBuild(root).problems).toEqual([]);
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

  it("reports a broken link on a web page once, however many pages have it", () => {
    buildSite();
    for (const path of ["index.html", "all/index.html"])
      write(`docs/dist/${path}`, `${SEARCH}<a href="/nope">x</a>`);
    expect(checkDocsBuild(root).problems).toEqual([
      'all/index.html: "/nope" doesn\'t exist (on 2 pages)',
    ]);
  });

  it("reports a link to a heading that isn't there", () => {
    buildSite();
    write(
      "docs/dist/all/index.html",
      `${SEARCH}<h2 id="here">Here</h2><a href="#here">a</a><a href="#gone">b</a><a href="/foo/#gone">c</a>`,
    );
    expect(checkDocsBuild(root).problems).toEqual([
      'all/index.html: "#gone" has no matching heading',
      'all/index.html: "/foo/#gone" has no matching heading',
    ]);
  });

  const onAllPage = (html) => {
    buildSite();
    write("docs/dist/all/index.html", `${SEARCH}${html}`);
    return checkDocsBuild(root).problems;
  };

  it("ignores links shown in code samples", () => {
    expect(
      onAllPage(
        '<code>&lt;a href="/nope"></code><pre>&#x3C;img src="/no.png"></pre><script>let a = \'<a href="/x">\'</script>',
      ),
    ).toEqual([]);
  });

  it("checks links in tags with other quoting and awkward attributes", () => {
    expect(
      onAllPage(`<a data-action="click->x#y" href='/a'>1</a><a href=/b>2</a>`),
    ).toEqual([
      'all/index.html: "/a" doesn\'t exist',
      'all/index.html: "/b" doesn\'t exist',
    ]);
  });

  it("doesn't take data-id for a heading", () => {
    expect(onAllPage('<p data-id="x"></p><a href="#x">x</a>')).toEqual([
      'all/index.html: "#x" has no matching heading',
    ]);
  });

  it("reports a badly formed link instead of crashing", () => {
    expect(onAllPage('<a href="/50%-off">a</a><a href="#50%zz">b</a>')).toEqual(
      [
        'all/index.html: "/50%-off" is badly formed',
        'all/index.html: "#50%zz" is badly formed',
      ],
    );
  });

  it("allows #top, which browsers handle without an id", () => {
    expect(onAllPage('<a href="#top">a</a><a href="/foo/#top">b</a>')).toEqual(
      [],
    );
  });

  it("ignores links in comments, but not the links after one", () => {
    expect(
      onAllPage(
        '<!-- <a href="/no">a</a> <script> --><a href="/b">b</a><script></script>',
      ),
    ).toEqual(['all/index.html: "/b" doesn\'t exist']);
  });

  it("keeps a link with line breaks on one line", () => {
    const [problem] = onAllPage('<a href="/x\n::warning::hi">a</a>');
    expect(problem).not.toMatch(/[\r\n]/);
  });

  it("reports the same broken link in every file that has it", () => {
    buildSite();
    const link = `<a href="#gone">x</a>`;
    write("components/foo/README.md", "[x](#gone)");
    write("docs/src/content/guides/intro.md", "[x](#gone)");
    write("docs/dist/foo/index.html", page("foo.md") + link);
    write("docs/dist/guides/intro/index.html", page("guides/intro.md") + link);
    write("docs/dist/all/index.html", SEARCH + link);
    expect(checkDocsBuild(root).problems).toEqual([
      'foo/index.html: "#gone" has no matching heading',
      'guides/intro/index.html: "#gone" has no matching heading',
    ]);
  });

  it("reports a missing Markdown page once", () => {
    buildSite();
    rmSync(join(root, "docs/dist/guides/intro.md"));
    const missing = checkDocsBuild(root).problems.filter((problem) =>
      problem.startsWith("guides/intro.md: missing"),
    );
    expect(missing).toHaveLength(1);
  });
});

describe("annotate", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "check-docs-build-"));
    write("components/foo/README.md", "# Foo\n\n[Bar](../nope/) and 100%\n");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("points at the README line with the broken link", () => {
    expect(annotate(root, `foo.md: "${SITE}/nope.md" doesn't exist`)).toBe(
      `::error file=components/foo/README.md,line=3,title=Docs build::foo.md: "${SITE}/nope.md" doesn't exist`,
    );
  });

  it("doesn't blame a README for a link that comes from the layout", () => {
    expect(annotate(root, `foo/index.html: "/ba" doesn't exist`)).toBe(
      `::error title=Docs build::foo/index.html: "/ba" doesn't exist`,
    );
  });

  it("skips code samples and other sites when finding the line", () => {
    write(
      "components/foo/README.md",
      "[a](https://mdn.dev/tabs)\n```md\n[b](../tabs/)\n```\n[c](../tabs/)\n",
    );
    expect(
      annotate(root, `foo/index.html: "../tabs/" doesn't exist`),
    ).toContain("file=components/foo/README.md,line=5,");
  });

  it("marks the broken link, not another that ends the same way", () => {
    write(
      "components/foo/README.md",
      "[a](#usage)\n[b](../bar/#usage)\n[c](../nope/#usage)\n",
    );
    const line = (url) =>
      annotate(root, `foo/index.html: "${url}" doesn't exist`).match(
        /line=(\d)/,
      )?.[1];
    expect(line("../nope/#usage")).toBe("3");
    expect(line(`${SITE}/nope.md#usage`)).toBe("3");
    expect(line("/old/bar/#usage")).toBeUndefined();
  });

  it("marks a link once when the page and its Markdown both have it", () => {
    write("components/foo/README.md", "[a](../nope/) [b](../gone/)\n");
    expect(
      annotations(root, [
        `foo.md: "${SITE}/nope.md" doesn't exist`,
        `foo/index.html: "../nope/" doesn't exist`,
        `foo/index.html: "../gone/" doesn't exist`,
        "foo/index.html: no search button",
        "foo/index.html: no search dialog",
      ]),
    ).toHaveLength(4);
  });

  it("doesn't blame a README for a fault in the page layout", () => {
    expect(annotate(root, "foo/index.html: no search button")).toBe(
      "::error title=Docs build::foo/index.html: no search button",
    );
  });

  it("escapes line breaks", () => {
    expect(annotate(root, "a\r\n::warning::b")).toBe(
      "::error title=Docs build::a%0D%0A::warning::b",
    );
  });

  it("leaves out the file when the problem isn't in one", () => {
    expect(annotate(root, "search index: 100% wrong")).toBe(
      "::error title=Docs build::search index: 100%25 wrong",
    );
  });
});
