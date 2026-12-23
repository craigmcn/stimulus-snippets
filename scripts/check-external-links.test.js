// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkLinks, findLinks } from "./check-external-links.mjs";

let root;
const write = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const respond = (statuses) => async (url) => {
  const status = statuses[url];
  if (status instanceof Error) throw status;
  return { status, ok: status < 400 };
};
const links = (...urls) => urls.map((url) => ({ url, file: "a.md", line: 1 }));

describe("findLinks", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "check-external-links-"));
    write("README.md", "# Site\n");
    write("CONTRIBUTING.md", "# Contributing\n");
    write("docs/src/content/guides/intro.md", "# Intro\n");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("finds external links with their file and line", () => {
    write("components/foo/README.md", "# Foo\n\nSee [MDN](https://mdn.dev/a).");
    expect(findLinks(root)).toEqual([
      { url: "https://mdn.dev/a", file: "components/foo/README.md", line: 3 },
    ]);
  });

  it("skips code, relative links and this site", () => {
    write(
      "components/foo/README.md",
      [
        "```html",
        "[x](https://example.com/in-a-fence)",
        "```",
        "`[x](https://example.com/inline)` [bar](../bar/)",
        "[home](https://stimulus-snippets.dev/tabs)",
      ].join("\n"),
    );
    expect(findLinks(root)).toEqual([]);
  });

  it("keeps parentheses that belong to the URL", () => {
    write("README.md", "[a](https://en.wikipedia.org/wiki/Turbo_(web))");
    expect(findLinks(root)[0].url).toBe(
      "https://en.wikipedia.org/wiki/Turbo_(web)",
    );
  });
});

describe("checkLinks", () => {
  it("reports pages that are gone, and only those", async () => {
    const result = await checkLinks(
      links("https://ok.dev", "https://gone.dev", "https://missing.dev"),
      respond({
        "https://ok.dev": 200,
        "https://gone.dev": 410,
        "https://missing.dev": 404,
      }),
    );
    expect(result.broken.map(({ url }) => url)).toEqual([
      "https://gone.dev",
      "https://missing.dev",
    ]);
    expect(result.unsure).toEqual([]);
  });

  it("doesn't call a link broken when the site blocks or fails", async () => {
    const result = await checkLinks(
      links("https://blocked.dev", "https://down.dev", "https://slow.dev"),
      respond({
        "https://blocked.dev": 403,
        "https://down.dev": 503,
        "https://slow.dev": new Error("timeout"),
      }),
    );
    expect(result.broken).toEqual([]);
    expect(result.unsure.map(({ reason }) => reason)).toEqual([
      "403",
      "503",
      "timeout",
    ]);
  });

  it("reports a domain that no longer exists", async () => {
    const error = new Error("fetch failed", { cause: { code: "ENOTFOUND" } });
    const { broken } = await checkLinks(
      links("https://no-domain.dev"),
      respond({ "https://no-domain.dev": error }),
    );
    expect(broken[0].reason).toBe("ENOTFOUND");
  });

  it("fetches a repeated URL once and reports every place it's used", async () => {
    let calls = 0;
    const { broken } = await checkLinks(
      links("https://gone.dev/a#x", "https://gone.dev/a#y"),
      async () => (calls++, { status: 404, ok: false }),
    );
    expect(calls).toBe(1);
    expect(broken).toHaveLength(2);
  });
});
