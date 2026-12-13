// The root README's `### ` headings under `## Components` are the one source
// of component categories: check-components and the docs site both read them.

export function readmeCategories(readme) {
  const lines = readme.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === "## Components");
  if (start === -1) return [];
  const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  const section = lines.slice(start + 1, end === -1 ? undefined : end);

  const categories = [];
  for (const line of section) {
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
