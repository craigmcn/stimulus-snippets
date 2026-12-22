# Docs Agent Output Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish every page of stimulus-snippets.dev as Markdown, with full-text and JSON indexes for agents, and return real 404s.

**Architecture:** Astro static endpoints generate each format from the existing content collections. One utility module builds the Markdown, so the per-page files and `llms-full.txt` can't differ. A dependency-free script checks the built `docs/dist/` in CI.

**Tech Stack:** Astro 7, Node 24 built-ins, Cloudflare Pages.

**Spec:** [docs-platform-design.md](docs-platform-design.md), item 1 only. Search and author feedback get their own plans.

## Global Constraints

- READMEs and guides stay the only content source; never copy content into `docs/`.
- `npm` inside `docs/`, `yarn` at the root. No new dependencies in either.
- Existing page URLs don't change. Site origin: `https://stimulus-snippets.dev`.
- Comments are 2–3 lines at most and explain why.
- Run `yarn verify` before calling the work done.

## Review Focus

1. A relative link in a README (`../form-confirm/`) should still work when an agent reads the `.md` file: checked in Task 2.
2. Controller source containing a code fence should not break out of its block: checked in Task 2.
3. A mistyped nested URL (`/guides/nope`) should show a styled 404, so its assets need root-relative paths: checked in Task 1.
4. A controller-only change now alters the site, so `yarn verify` should rebuild the docs: Task 2.
5. A failed fetch or denied clipboard should say so, not claim "Copied": checked in Task 4.

---

### Task 1: Built-site check and 404 page

**Files:**

- Create: `scripts/check-docs-build.mjs`, `docs/src/pages/404.astro`
- Modify: `docs/package.json`, `.github/workflows/ci.yml`, `scripts/verify.mjs`

**Interfaces:**

- Produces: `npm run check` in `docs/`, which prints one line per problem and exits 1 if there are any. Later tasks add assertions to this script.

- [ ] **Step 1: Write the check.** `check-docs-build.mjs` uses Node built-ins only, since the CI docs job doesn't install root dependencies. It collects all problems before exiting, like `check-components.mjs`. First assertions:
  - `docs/dist/404.html` exists and contains `Page not found`
  - every local `href` and `src` in `404.html` starts with `/`, `#` or `https://`
- [ ] **Step 2: Add the script** `"check": "node ../scripts/check-docs-build.mjs"` to `docs/package.json`.
- [ ] **Step 3: See it fail.** Run `cd docs && npm run build && npm run check`. Expected: exit 1, `404.html` missing.
- [ ] **Step 4: Create `404.astro`** using `Layout` with title `Page not found`, an `h1` with the same text, and links to `/` and `/all`.
- [ ] **Step 5: See it pass** with the same command. Expected: exit 0.
- [ ] **Step 6: Wire it in.** Add `npm run check` after the build in the CI `docs` job. In `verify.mjs`, add a `docs check` entry straight after the docs build in both places it's pushed, and add `scripts/check-docs-build.mjs` to `DOCS_INPUTS`.
- [ ] **Step 7: Commit** `fix: return a real 404 for unknown docs URLs`.

### Task 2: Markdown version of every page

**Files:**

- Create: `docs/src/utils/markdown.js`, `docs/src/pages/[slug].md.js`, `docs/src/pages/guides/[slug].md.js`
- Modify: `scripts/check-docs-build.mjs`, `scripts/verify.mjs`

**Interfaces:**

- Consumes: `parseComponent(entry)` from `docs/src/utils/component.js`.
- Produces, from `markdown.js`:
  - `SITE_URL: string` and `REPO_URL: string`
  - `guideSlug(entry): string`
  - `controllerUrl(slug): string`, the GitHub blob URL
  - `componentMarkdown(entry): string`
  - `guideMarkdown(entry): string`
  - `markdownResponse(text): Response`, typed `text/markdown; charset=utf-8`

- [ ] **Step 1: Add failing assertions.** For each directory in `components/`, `dist/<slug>.md`:
  - exists and starts with `# `
  - contains the full text of its `<slug_with_underscores>_controller.js`, trimmed
  - has no `](./` or `](../` outside code fences

  For each guide in `docs/src/content/guides/`, `dist/guides/<slug>.md` exists and starts with `# `.

- [ ] **Step 2: See it fail.** Expected: one missing-file line per component and guide.
- [ ] **Step 3: Implement `markdown.js`.** Load sources with an eager `import.meta.glob("../../../components/*/*_controller.js", { query: "?raw", import: "default" })`. `componentMarkdown` returns the README, then a `## Controller source` section holding the file in a `js` fence. The fence is one backtick longer than the longest run in the source, with a minimum of three. Rewrite `./x_controller.js` links to `controllerUrl` and `../<slug>/` links to `${SITE_URL}/<slug>.md`.
- [ ] **Step 4: Implement both endpoints** with `getStaticPaths` matching their `.astro` siblings.
- [ ] **Step 5: See it pass.** Also confirm `dist/accordion/index.html` still exists, so page URLs are unchanged.
- [ ] **Step 6: Extend `DOCS_INPUTS`** to match `components/<name>/<name>_controller.js` but not test files, and update the comment above it.
- [ ] **Step 7: Commit** `feat: publish a Markdown version of every docs page`.

### Task 3: Agent indexes

**Files:**

- Create: `docs/src/pages/llms-full.txt.js`, `docs/src/pages/components.json.js`
- Modify: `docs/src/pages/llms.txt.js`, `scripts/check-docs-build.mjs`

**Interfaces:**

- Consumes: everything Task 2 produces, and `groupComponents(entries)` from `categories.js`.
- Produces: `components.json`, an array of `{ slug, name, description, category, url, markdownUrl, sourceUrl }` sorted by slug, all URLs absolute.

- [ ] **Step 1: Add failing assertions.**
  - `components.json` parses, its slugs equal the sorted `components/` directory names, and every field is a non-empty string
  - every `https://stimulus-snippets.dev/...` link in `llms.txt` maps to a file in `dist/` (exact path, or `<path>/index.html`)
  - `llms.txt` links `/<slug>.md` for every component, `/guides/<slug>.md` for every guide, `/llms-full.txt` and `/components.json`
  - `llms-full.txt` contains the trimmed contents of every generated `.md` file
- [ ] **Step 2: See it fail.**
- [ ] **Step 3: Implement.** `llms-full.txt` is the `llms.txt` title and summary, then guides, then components by name, separated by `\n\n---\n\n`. In `llms.txt`, keep the current wording, point controller links at `.md`, add a `## Guides` section before `## Controllers`, and list the two new files under `## Source`.
- [ ] **Step 4: See it pass.**
- [ ] **Step 5: Commit** `feat: add llms-full.txt and a JSON component index`.

### Task 4: Copy as Markdown

**Files:**

- Create: `docs/src/components/MarkdownActions.astro`
- Modify: `docs/src/pages/[slug].astro`, `docs/src/pages/guides/[slug].astro`, `docs/src/layouts/Layout.astro`, `docs/src/styles/global.css`, `scripts/check-docs-build.mjs`

**Interfaces:**

- Produces: `<MarkdownActions path="/accordion.md" />`, and an optional `markdownPath` prop on `Layout` that renders `<link rel="alternate" type="text/markdown" href={markdownPath}>`.

- [ ] **Step 1: Add failing assertions.** Every component and guide `index.html` has the alternate link and an `<a>` to its own `.md` file; `dist/index.html` has neither.
- [ ] **Step 2: See it fail.**
- [ ] **Step 3: Implement.** Place a `Copy as Markdown` button and a `View as Markdown` link above the article, with a `role="status"` element beside them. Pass `ClipboardItem` a promise for the fetched text: Safari rejects a clipboard write made after an `await`. Status text is `Copied` or `Couldn't copy. Use View as Markdown instead.`; a non-OK response counts as a failure. Use existing colour variables.
- [ ] **Step 4: See it pass.**
- [ ] **Step 5: Check in a real browser** with `npm run preview`: copy works by mouse and keyboard, and blocking the `.md` request shows the failure text. Use the `screenshot-mobile` skill for light and dark at mobile width.
- [ ] **Step 6: Commit** `feat: add Copy as Markdown to docs pages`.

### Task 5: Record and release

**Files:**

- Modify: `.claude/rules/docs.md`, `docs/README.md`, `docs/HISTORY.md`, `CLAUDE.md`

- [ ] **Step 1: Update the docs.** The rules and README describe the generated formats and `npm run check`; HISTORY gets a dated entry with the soft-404 cause; CLAUDE.md gets the new command only.
- [ ] **Step 2: Run `yarn verify --docs`.** Expected: `all checks passed`.
- [ ] **Step 3: Commit** `docs: describe the generated docs formats`, then ask Craig before pushing and opening the PR.
- [ ] **Step 4: Check the Cloudflare preview deploy** with `curl -I`: `/nope` and `/guides/nope` return 404, `/accordion` still reaches its page, and `/accordion.md` returns 200 with a UTF-8 charset. Static hosting ignores the endpoint's headers, so if the charset is missing, add a `docs/public/_headers` rule for it and recheck.
- [ ] **Step 5: After merge,** repeat the same checks on `https://stimulus-snippets.dev`.
