import { getCollection } from "astro:content";
import { componentMarkdown, markdownResponse } from "../utils/markdown.js";

export async function getStaticPaths() {
  const components = await getCollection("components");
  return components.map((entry) => ({
    params: { slug: entry.id.split("/")[0] },
    props: { entry },
  }));
}

export function GET({ props }) {
  return markdownResponse(componentMarkdown(props.entry));
}
