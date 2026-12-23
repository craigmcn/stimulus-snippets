# stimulus-snippets

Copy-pasteable Stimulus JS controllers for Ruby on Rails, modeled after shadcn/ui: not an installable package, just files the user owns. The controllers live in `components/`.

- Vanilla JavaScript: no TypeScript, React or Vite, and no build output. `components/` is the deliverable.
- No CSS: behavior only. Visual state goes in `data-*` attributes for the user's CSS.
- No runtime dependencies beyond `@hotwired/stimulus`. Turbo only as a peer, for Turbo-specific controllers, stated in the README.

## Commands

```sh
yarn format          # Prettier write
yarn format:check    # Prettier check (pre-commit + CI)
yarn lint            # ESLint v9 flat config (pre-commit + CI)
yarn test:run        # Vitest single run (pre-commit + CI); `yarn test` for watch mode
yarn check:components   # every component has its files, README sections, a11y test, table row under a category (pre-commit + CI)
yarn test:hooks      # guard-main-branch.sh cases, against throwaway repos (CI)
yarn lint:prose       # Vale writing checks, warnings only (CI); needs `brew install vale`
yarn check:links      # dead links to other sites, warnings only (CI)
yarn new:component <name>   # scaffold a component; fill in its TODOs
yarn verify          # every check that can fail CI (not lint:prose or check:links); docs build only when its inputs changed
cd docs && npm run build && npm run check   # docs site build and output check (CI `docs` job)
```

Pre-commit (Husky): `yarn format:check && yarn lint && yarn check:components && yarn test:run`. CI (`.github/workflows/ci.yml`): the same checks plus `test:hooks` and the docs build, on PRs and weekly on `main`. Node version comes from `.node-version` (24).

## Structure

- `components/[name]/`: `[name]_controller.js`, `[name]_controller.test.js`, `README.md`.
- `test/axe.js`: `getA11yViolations(node)`, run against each README's usage example (`color-contrast` and `region` rules off, since jsdom has no layout or full page).
- `docs/`: Astro 7 site at [stimulus-snippets.dev](https://stimulus-snippets.dev). A **standalone npm project**: use `npm`, not `yarn`, inside it. It renders `components/*/README.md` and `docs/src/content/guides/*.md` directly.
- `docs/planning/`: planning docs, read on demand (issue assessment, Claude process plan).
- `docs/HISTORY.md`: dated narrative of past work and the reasoning behind it. Read on demand, and always before changing an existing controller's behavior: many of its quirks are deliberate and recorded only there.
- `.claude/agents/ecosystem-check.md`: Sonnet, read and web tools only; returns a covered / partly / not covered verdict with links.
- `.claude/skills/`: `verify` (run before calling anything done) and `screenshot-mobile` (real screenshots of the docs site).
- `.claude/rules/`: path-scoped rules that load only when matching files are touched. `components.md` holds the controller and test lessons from past reviews; `docs.md` covers the docs site.

## Adding or changing a component

Start with `yarn new:component <name>`. [CONTRIBUTING.md](CONTRIBUTING.md) is the single source for the steps, controller guidelines and README format; `yarn check:components` enforces the structural parts.

## Decision rules

- **Before saying anything is done, committing or opening a PR:** run the `verify` skill (`yarn verify`) and report its summary.
- **New snippet idea or issue:** assess it against the criteria in `docs/planning/issue-assessment-2026-11.md` §1 and the [well-covered-elsewhere guide](docs/src/content/guides/well-covered-elsewhere.md) before building. Delegate the research for criteria 3 and 4 to the `ecosystem-check` agent, pasting it the issue text; whether a package is mature enough to skip building stays your call. Ask only if it fails a criterion but still looks worth doing.
- **Several independent snippets at once** (an assessment batch): one worktree and PR per snippet, each started with `claude -w <snippet>` in its own terminal (lands in the gitignored `.claude/worktrees/`). Run `yarn install` there first: without it the pre-commit hook silently doesn't run. A single fix or snippet stays in the main checkout.
- **Behavior jsdom can't show** (`<dialog>` `showModal`, `DataTransfer`, layout, Turbo events): check it in Turbo's source or a real browser before calling it done. Don't infer it from passing tests.
- **PR ready for review:** run `superpowers:requesting-code-review`, but list its findings with your verdict on each and wait for Craig's go-ahead before fixing anything. Copilot is no longer a reviewer.
- **Controller PR merged:** in the same turn, offer to add its demo to `stimulus-snippets-demo` (below). Don't wait to be asked.
- **Checkpoint:** dated write-ups go to `docs/HISTORY.md`. Update this file only when a current-state fact changes.

## Demo app

[`stimulus-snippets-demo`](https://github.com/craigmcn/stimulus-snippets-demo) (`~/Web/stimulus-snippets-demo`) is a local-only Rails app showing every controller in a real browser. After a controller's PR is reviewed, add its demo there on its own branch and PR, following that repo's `CLAUDE.md` checklist. Run it with `bin/rails server -p 3140`. Demos don't block merging here.

## Tooling

- `.claude/settings.json` hooks (scripts in `.claude/hooks/`): `git commit`/`git push` are blocked on `main`/`master` and for pushes targeting them; create a branch as its own command first. The branch checked is the one where the git command runs, following `cd <dir>` and `git -C <dir>`, so commits to other repos (the demo app) are judged by their own branch. Every file Claude edits in the repo is run through Prettier; a Prettier `SyntaxError` after an edit means the edited file doesn't parse. Force-push is denied.
- Yarn 4.14.1 via Corepack, node-modules linker. Prettier defaults (`.prettierrc` is `{}`).
- ESLint: `@eslint/js` recommended + `eslint-config-prettier` + `@vitest/eslint-plugin` (tests only); `docs/**` ignored.
- Vitest 4 + jsdom, scoped to `components/**/*.test.js` and `scripts/**/*.test.js` (the docs-build check, run in `node`).
- Open work: [GitHub Project 13](https://github.com/users/craigmcn/projects/13) and roadmap issue #48.
