import { getCollection } from "astro:content";
import { parseComponent } from "../utils/component.js";
import { componentMarkdown, guideMarkdown } from "../utils/markdown.js";

const INTRO = `# stimulus-snippets

> Copy-pasteable Stimulus JS controllers for Ruby on Rails. Inspired by shadcn/ui — not an installable package, just files you own.`;

export async function GET() {
  const guides = await getCollection("guides");
  const components = (await getCollection("components")).toSorted((a, b) =>
    parseComponent(a).name.localeCompare(parseComponent(b).name),
  );

  const sections = [
    INTRO,
    ...guides.map(guideMarkdown),
    ...components.map(componentMarkdown),
  ].map((section) => section.trim());

  return new Response(`${sections.join("\n\n---\n\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
