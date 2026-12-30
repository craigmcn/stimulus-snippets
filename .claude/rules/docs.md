---
paths:
  - "docs/src/**"
  - "docs/public/**"
  - "docs/astro.config.mjs"
  - "docs/package*.json"
---

# Working on the docs site

- `docs/` is a **standalone npm project**: run `npm` inside it, never `yarn`. Verify with `npm run build && npm run check` (the CI `docs` job). Dev server: `npm run dev` on port 3130.
- **Content isn't duplicated.** `src/content.config.js` loads `components/*/README.md` and `src/content/guides/*.md` directly. Edit a controller's docs in its README, not in `docs/`.
- **A new guide also needs a sidebar link.** The Guides links in `src/layouts/Layout.astro` are written by hand, not generated from the collection.
- **Controller file links** in READMEs are rewritten to GitHub blob URLs by the Sätteri mdast plugin (`rewriteControllerLinks`) in `astro.config.mjs`. Keep them in the exact form `./[name]_controller.js`; other link forms aren't rewritten.
- **New Markdown plugins go in `satteri({ mdastPlugins })`** in `astro.config.mjs`. Astro 7 no longer installs remark/unified by default, so `markdown.remarkPlugins` fails config validation.
- **`docsMarkdown` wraps the Sätteri processor** to strip the generated `id` from each page's `h1`, since heading IDs are added after every plugin runs. That keeps Pagefind from listing a page as a section of itself, and keeps `/all` section IDs unique. Astro's cache doesn't notice changes to plugin code, so `npm run build` runs `scripts/clear-stale-docs-cache.mjs` first. It clears `node_modules/.astro/` and `dist/` when any top-level `docs/*.mjs` or `package-lock.json` changed since the last build. Use `npm run build`, not `npx astro build`, or the clear is skipped.
- **Component categories** come from the root README's `### ` headings under `## Components` (`scripts/readme-categories.mjs`, read by `src/utils/categories.js`). The home grid and sidebar group by them; there's no separate category list to keep in sync.
- **Generated formats** update themselves from the collections: `/<slug>.md`, `/guides/<slug>.md`, `/llms.txt`, `/llms-full.txt` and `/components.json`. The Markdown is built only in `src/utils/markdown.js`, which appends the controller source and makes README links absolute. It rewrites `./[name]_controller.js` and `../<slug>/` links (with or without a `#heading`); any other relative or broken site link fails `npm run check`.
- **`npm run check`** (`scripts/check-docs-build.mjs`) checks `docs/dist/`, so build first. Add an assertion there for any new page type or format.
- **Search** is Pagefind, run by `npm run build` on the built site, so it doesn't exist under `npm run dev`: use `npm run preview`. Only articles marked `data-pagefind-body` are indexed. Leave `/all` out (it repeats every component) and keep `--exclude-selectors pre`: Pagefind falls back to shorter matches, so with HTML samples indexed, "phone" matched every `<p>`.
- **Keep the script in `Layout.astro` that moves `[data-pagefind-announcer]` into the search dialog.** Without it, screen readers don't hear result counts. Check announcements in the accessibility tree, not the DOM.
- **Links:** `npm run check` fails on any broken link or heading anchor on the built pages. Dead links to other sites and Vale's writing checks (`.vale/styles/Docs`) only warn. Fix or drop a warning rather than leave it: GitHub shows 10 per step, so old ones hide new ones.
- **Code themes** in `astro.config.mjs` are the high-contrast ones on purpose: the standard GitHub themes fail 4.5:1 on the site's backgrounds.
- **Search colours** are the `--pf-*` variables on `body` in `global.css`, mapped to the site's own.
- **Keep `src/pages/404.astro`.** Without a `404.html`, Cloudflare Pages serves the home page with status 200 for every unknown URL.
- `/all` updates itself from the components collection (not guides). JSON-LD in `Layout.astro` escapes `<`; keep that if you edit it.
- **CSS and layout changes need a real screenshot** (the `screenshot-mobile` skill) before you call them done. Static CSS reading once blamed table headers for a horizontal-scroll bug; the screenshot showed it was unbreakable inline `<code>` in a body cell.
- Deployment: Cloudflare Pages (Pages project, not a Worker). Root `docs`, command `npm ci && npm run build`, env `SKIP_DEPENDENCY_INSTALL=true` because of the root `yarn.lock`. Add custom domains in the Pages dashboard only.
