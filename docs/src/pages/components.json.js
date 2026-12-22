import { getCollection } from "astro:content";
import { groupComponents } from "../utils/categories.js";
import { plainDescription } from "../utils/component.js";
import { controllerUrl, SITE_URL } from "../utils/markdown.js";

export async function GET() {
  const items = groupComponents(await getCollection("components"))
    .flatMap(({ name: category, items }) =>
      items.map(({ slug, name, description }) => ({
        slug,
        name,
        description: plainDescription(description),
        category,
        url: `${SITE_URL}/${slug}`,
        markdownUrl: `${SITE_URL}/${slug}.md`,
        sourceUrl: controllerUrl(slug),
      })),
    )
    .sort((a, b) => a.slug.localeCompare(b.slug));

  return new Response(`${JSON.stringify(items, null, 2)}\n`, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
