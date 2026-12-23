export const SITE_URL = "https://stimulus-snippets.dev";
export const REPO_URL = "https://github.com/craigmcn/stimulus-snippets";
// Shared by llms.txt and llms-full.txt, which agents may compare.
export const LLMS_INTRO = `# stimulus-snippets

> Copy-pasteable Stimulus JS controllers for Ruby on Rails. Inspired by shadcn/ui — not an installable package, just files you own.`;

const sources = import.meta.glob("../../../components/*/*_controller.js", {
  query: "?raw",
  import: "default",
  eager: true,
});

export function guideSlug(entry) {
  return entry.id.replace(/\.md$/, "");
}

function controllerFile(slug) {
  return `${slug.replaceAll("-", "_")}_controller.js`;
}

export function controllerUrl(slug) {
  return `${REPO_URL}/blob/main/components/${slug}/${controllerFile(slug)}`;
}

// The README, plus the controller source so one request has everything needed
// to use it. README links are relative to the repo, so they're made absolute.
export function componentMarkdown(entry) {
  const slug = entry.id.split("/")[0];
  const file = controllerFile(slug);
  const source = sources[`../../../components/${slug}/${file}`].trim();
  const readme = entry.body
    .trim()
    .replaceAll(`](./${file})`, `](${controllerUrl(slug)})`)
    .replace(
      /\]\(\.\.\/([a-z0-9-]+)\/?(#[^)\s]*)?\)/g,
      `](${SITE_URL}/$1.md$2)`,
    );

  // Longer than any backtick run in the source, so a code sample in a comment
  // can't close the block early.
  const runs = source.match(/`+/g) ?? [];
  const fence = "`".repeat(Math.max(3, ...runs.map((run) => run.length + 1)));

  return `${readme}\n\n## Controller source\n\n${fence}js\n${source}\n${fence}\n`;
}

export function guideMarkdown(entry) {
  return `${entry.body.trim()}\n`;
}

export function markdownResponse(text) {
  return new Response(text, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
