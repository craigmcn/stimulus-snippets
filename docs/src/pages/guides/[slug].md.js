import { getCollection } from "astro:content";
import {
  guideMarkdown,
  guideSlug,
  markdownResponse,
} from "../../utils/markdown.js";

export async function getStaticPaths() {
  const guides = await getCollection("guides");
  return guides.map((entry) => ({
    params: { slug: guideSlug(entry) },
    props: { entry },
  }));
}

export function GET({ props }) {
  return markdownResponse(guideMarkdown(props.entry));
}
