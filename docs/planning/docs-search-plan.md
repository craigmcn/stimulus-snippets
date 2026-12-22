# Docs search: plan

**Goal:** Search every component and guide from any page, by keyboard or touch.

**Spec:** [docs-platform-design.md](docs-platform-design.md), item 2.

**Approach:** [Pagefind](https://pagefind.app) indexes `docs/dist/` after the Astro build, so search
needs no server or outside service. Its ready-made dialog handles focus, keyboard and screen reader
announcements, which would otherwise be ours to write and test. The sidebar holds the button; results
open in a dialog because the sidebar is too narrow to read them in.

## Decisions

- `pagefind` is an exact dev dependency of `docs/`. `npm run build` runs it, so Cloudflare needs no
  settings change.
- Only component and guide articles are indexed (`data-pagefind-body`). `/all` repeats every
  component, so indexing it would double each result.
- Code blocks aren't indexed. Pagefind falls back to shorter matches, so "phone" matched every `<p>`
  in the HTML samples.
- The button sits outside the collapsible menu, so phones show it without opening the menu.
- Colours come from the site's own variables, so the theme toggle applies to search too.
- Search doesn't exist under `npm run dev`: the index is made from the built site.

## Tasks

- [x] **Index.** `check-docs-build` fails unless `pagefind/pagefind-entry.json` counts exactly one page
      per component and guide, and Pagefind's script and stylesheet exist. Tests cover a missing
      index and a wrong count.
- [x] **Search button and dialog.** `check-docs-build` fails if any page lacks the button. Style with
      site variables.
- [x] **Browser check.** Open by click, touch and Ctrl/Cmd+K; choose a result with the arrow keys and
      Enter; Escape returns focus to the button; no results is announced; no overflow at 375px; axe
      clean with the dialog open, in light and dark.
- [x] **Docs.** Rules, `docs/README.md` and `HISTORY.md`.
