export function parseComponent(entry) {
  const body = entry.body ?? "";
  const slug = entry.id.split("/")[0];
  const nameMatch = body.match(/^#\s+(.+)/m);
  const name = nameMatch ? nameMatch[1].trim() : slug;
  const description =
    body
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith("#")) ?? "";
  return { slug, name, description };
}

// Descriptions are Markdown; split out `code` spans so pages render them as
// <code> without set:html, keeping README text escaped.
export function descriptionParts(description) {
  return description
    .split(/(`[^`]+`)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith("`") && part.endsWith("`") && part.length > 1
        ? { code: true, text: part.slice(1, -1) }
        : { code: false, text: part },
    );
}

export function plainDescription(description) {
  return description.replace(/`([^`]+)`/g, "$1");
}
