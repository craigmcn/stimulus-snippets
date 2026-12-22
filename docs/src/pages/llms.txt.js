import { getCollection } from "astro:content";
import { parseComponent } from "../utils/component.js";
import { guideSlug, REPO_URL, SITE_URL } from "../utils/markdown.js";

export async function GET() {
  const guides = await getCollection("guides");
  const components = await getCollection("components");
  const items = components
    .map(parseComponent)
    .sort((a, b) => a.name.localeCompare(b.name));

  const lines = [
    "# stimulus-snippets",
    "",
    "> Copy-pasteable Stimulus JS controllers for Ruby on Rails. Inspired by shadcn/ui — not an installable package, just files you own.",
    "",
    "## What this is",
    "",
    "stimulus-snippets provides standalone, zero-dependency Stimulus JS controllers that Rails developers can copy directly into their app/javascript/controllers/ directory. Each controller is a single file with no build step required.",
    "",
    "## Guides",
    "",
    ...guides.map(
      (entry) =>
        `- [${parseComponent(entry).name}](${SITE_URL}/guides/${guideSlug(entry)}.md)`,
    ),
    "",
    "## Controllers",
    "",
    ...items.map(
      ({ slug, name, description }) =>
        `- [${name} Controller](${SITE_URL}/${slug}.md): ${description}`,
    ),
    "",
    "## Source",
    "",
    `- GitHub: ${REPO_URL}`,
    `- All controllers: ${SITE_URL}/all`,
    `- [Everything above in one file](${SITE_URL}/llms-full.txt)`,
    `- [Controller index as JSON](${SITE_URL}/components.json)`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
