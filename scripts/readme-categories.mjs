// The root README's `### ` headings under `## Components` are the one source
// of component categories: check-components and the docs site both read them.

export function readmeCategories(readme) {
  const start = readme.indexOf("\n## Components\n");
  if (start === -1) return [];
  const next = readme.indexOf("\n## ", start + 1);
  const section = readme.slice(start, next === -1 ? undefined : next);

  const categories = [];
  for (const line of section.split("\n")) {
    const heading = line.match(/^### (.+)$/);
    if (heading) categories.push({ name: heading[1].trim(), slugs: [] });
    const row = line.match(/^\| \[[^\]]+\]\(components\/([^/)]+)\/\)/);
    if (row) {
      // A row above the first heading gets a nameless category, which the
      // check reports.
      if (!categories.length) categories.push({ name: "", slugs: [] });
      categories.at(-1).slugs.push(row[1]);
    }
  }
  return categories;
}
