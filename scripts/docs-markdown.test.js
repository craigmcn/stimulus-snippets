import { describe, expect, it } from "vitest";
import { componentMarkdown } from "../docs/src/utils/markdown.js";

describe("componentMarkdown", () => {
  it("makes links to other components absolute, keeping the heading", () => {
    const body = "# Tabs\n\n[a](../accordion/) [b](../accordion/#usage)";
    const markdown = componentMarkdown({ id: "tabs/README", body });
    expect(markdown).toContain(
      "[a](https://stimulus-snippets.dev/accordion.md) [b](https://stimulus-snippets.dev/accordion.md#usage)",
    );
  });
});
