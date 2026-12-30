---
name: verify
description: Use when about to say a change in stimulus-snippets is done, fixed or ready, and before committing, pushing or opening a PR. Runs the same checks as CI (format, lint, component structure, tests, docs build) and reports pass or fail for each.
---

# Verify

"Done" in this repo means `yarn verify` passed in this turn, on the current working tree.

## Steps

1. Run `yarn verify` from the repo root. It runs format, lint, `check:components` and the tests, plus the docs build when the docs site's inputs changed (`docs/src`, `docs/public`, docs config, any `components/*/README.md`, the root `README.md`, `scripts/readme-categories.mjs`, or `.node-version`). Add `--docs` to force the build. When `docs/astro.config.mjs` or `docs/package-lock.json` changed since its last docs build, it first clears `docs/.astro`, `docs/node_modules/.astro` and `docs/dist`, since Astro's render cache otherwise serves HTML from the old Markdown processor. Stop the docs dev server first (or restart it after): building while `astro dev` runs can corrupt its `docs/.astro` cache.
2. If anything fails or is skipped, fix it and run `yarn verify` again. `yarn format` fixes format failures. A docs SKIP means `docs/node_modules` is missing: run `npm ci` in `docs/`.
3. Report it with the summary block exactly as printed, for example:

   ```
   verify:
     PASS  format
     PASS  lint
     PASS  components
     PASS  tests
     --    docs build (no docs inputs changed; --docs to force)
   ```

   Quote failing output only for checks you couldn't fix. `--` means not needed, not a failure.

## What a pass doesn't prove

Say which of these applies, rather than calling the work done on the strength of `verify` alone:

- **Browser or Turbo behavior** (`<dialog>` `showModal`, `DataTransfer`, layout, focus, Turbo events): jsdom can't show it. Check Turbo's source or a real browser (the `stimulus-snippets-demo` app).
- **Docs CSS or layout:** take real screenshots with the `screenshot-mobile` skill.
