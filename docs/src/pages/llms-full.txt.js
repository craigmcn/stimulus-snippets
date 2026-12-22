import { getCollection } from "astro:content";
import { parseComponent } from "../utils/component.js";
import {
  componentMarkdown,
  guideMarkdown,
  LLMS_INTRO,
} from "../utils/markdown.js";

export async function GET() {
  const guides = await getCollection("guides");
  const components = (await getCollection("components")).toSorted((a, b) =>
    parseComponent(a).name.localeCompare(parseComponent(b).name),
  );

  const sections = [
    LLMS_INTRO,
    ...guides.map(guideMarkdown),
    ...components.map(componentMarkdown),
  ].map((section) => section.trim());

  return new Response(`${sections.join("\n\n---\n\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
