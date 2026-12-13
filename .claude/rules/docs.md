---
paths:
  - "docs/src/**"
  - "docs/public/**"
  - "docs/astro.config.mjs"
  - "docs/package*.json"
---

# Working on the docs site

- `docs/` is a **standalone npm project**: run `npm` inside it, never `yarn`. Verify with `npm run build` (the CI `docs` job). Dev server: `npm run dev` on port 3130.
- **Content isn't duplicated.** `src/content.config.js` loads `components/*/README.md` and `src/content/guides/*.md` directly. Edit a controller's docs in its README, not in `docs/`.
- **A new guide also needs a sidebar link.** The Guides links in `src/layouts/Layout.astro` are written by hand, not generated from the collection.
- **Controller file links** in READMEs are rewritten to GitHub blob URLs by the Sätteri mdast plugin (`rewriteControllerLinks`) in `astro.config.mjs`. Keep them in the exact form `./[name]_controller.js`; other link forms aren't rewritten.
- **New Markdown plugins go in `satteri({ mdastPlugins })`** in `astro.config.mjs`. Astro 7 no longer installs remark/unified by default, so `markdown.remarkPlugins` fails config validation.
- **Component categories** come from the root README's `### ` headings under `## Components` (`scripts/readme-categories.mjs`, read by `src/utils/categories.js`). The home grid and sidebar group by them; there's no separate category list to keep in sync.
- `/llms.txt` (`src/pages/llms.txt.js`) and `/all` update themselves from the components collection (not guides). JSON-LD in `Layout.astro` escapes `<`; keep that if you edit it.
- **CSS and layout changes need a real screenshot** (the `screenshot-mobile` skill) before you call them done. Static CSS reading once blamed table headers for a horizontal-scroll bug; the screenshot showed it was unbreakable inline `<code>` in a body cell.
- Deployment: Cloudflare Pages (Pages project, not a Worker). Root `docs`, command `npm ci && npm run build`, env `SKIP_DEPENDENCY_INSTALL=true` because of the root `yarn.lock`. Add custom domains in the Pages dashboard only.
