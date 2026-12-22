// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkDocsBuild } from "./check-docs-build.mjs";

const SITE = "https://stimulus-snippets.dev";
const SOURCE = "export default class extends Controller {}\n";

let root;
const write = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const page = (md) =>
  `<link rel="alternate" type="text/markdown" href="/${md}"><a href="/${md}">View</a>`;
const fooMarkdown = (extra = "") =>
  `# Foo\n\n${extra}\n\n\`\`\`js\n${SOURCE}\`\`\`\n`;

// The smallest built site that passes, with one component and one guide.
function buildSite(extra) {
  write("components/foo/foo_controller.js", SOURCE);
  write("docs/src/content/guides/intro.md", "# Intro\n");
  write("docs/dist/404.html", '<a href="/">Page not found</a>');
  write("docs/dist/index.html", "<h1>Home</h1>");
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

  it("reports a missing Markdown page once", () => {
    buildSite();
    rmSync(join(root, "docs/dist/guides/intro.md"));
    const missing = checkDocsBuild(root).problems.filter((problem) =>
      problem.startsWith("guides/intro.md: missing"),
    );
    expect(missing).toHaveLength(1);
  });
});
