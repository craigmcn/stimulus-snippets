import readme from "../../../README.md?raw";
import { readmeCategories } from "../../../scripts/readme-categories.mjs";
import { parseComponent } from "./component.js";

// Groups components by the root README's categories, sorted by slug within each, like the README.
// check-components guarantees every component has one, but anything missing
// still shows under "Other" rather than vanishing from the site.
export function groupComponents(entries) {
  const items = entries
    .map(parseComponent)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  const groups = readmeCategories(readme)
    .filter(({ name }) => name)
    .map(({ name, slugs }) => ({
      name,
      items: items.filter((item) => slugs.includes(item.slug)),
    }));
  const placed = new Set(groups.flatMap((g) => g.items.map((i) => i.slug)));
  const other = items.filter((item) => !placed.has(item.slug));
  if (other.length) groups.push({ name: "Other", items: other });
  return groups;
}
