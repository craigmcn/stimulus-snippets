# Docs platform: design

Approved 2026-12-22.

## Intent

Make stimulus-snippets.dev a small but complete docs platform for three audiences: people reading,
authors contributing, and AI agents fetching content. It also shows working docs-platform
engineering: docs-as-code, multi-format output, search and author feedback.

## Constraints

- Component READMEs and `docs/src/content/guides/*.md` stay the only source of content. Every other
  format is generated at build time.
- Extends the current Astro site on Cloudflare Pages. `docs/` stays a standalone npm project.
- Existing page URLs don't change.

## Approaches

| Approach                             | Trade-off                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| **Extend the current site (chosen)** | Keeps working pages and the single content source; search and agent output are added by hand |
| Move to Astro Starlight              | Search and navigation come built in, but working pages are rebuilt                           |
| New standalone docs site             | Free choice of tools, but invented content and another repo to maintain                      |

## Work, one PR each

1. **Agent output**
   - A 404 page. Without one, Cloudflare Pages serves the home page with status 200 for unknown URLs.
   - `/<slug>.md` for every component, including the controller source, and `/guides/<slug>.md` for
     every guide.
   - `llms-full.txt` and `components.json`. `llms.txt` links to the `.md` files and lists the guides.
   - A "Copy as Markdown" button and a link to the `.md` version on each component and guide page.
2. **Search:** Pagefind in the sidebar, indexed after the Astro build, usable by keyboard.
3. **Author feedback:** CI checks links and prose (Vale, small rule set) and annotates the PR.
   Broken links fail the build; prose only warns at first.

## Testing

CI checks the built site: every component has a `.md` file, every `llms.txt` link resolves, and
`404.html` exists. After deploy, confirm that unknown URLs return a real 404.

## Not included

Versioned docs, an MCP server, PDF or ePub output, and a visual redesign.
