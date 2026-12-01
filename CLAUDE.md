# stimulus-snippets

Copy-pasteable Stimulus JS controllers for Ruby on Rails, modeled after shadcn/ui: not an installable package, just files the user owns. 22 controllers in `components/`.

- Vanilla JavaScript: no TypeScript, React or Vite, and no build output. `components/` is the deliverable.
- No CSS: behavior only. Visual state goes in `data-*` attributes for the user's CSS.
- No runtime dependencies beyond `@hotwired/stimulus`. Turbo only as a peer, for Turbo-specific controllers, stated in the README.

## Commands

```sh
yarn format          # Prettier write
yarn format:check    # Prettier check (pre-commit + CI)
yarn lint            # ESLint v9 flat config (pre-commit + CI)
yarn test:run        # Vitest single run (pre-commit + CI); `yarn test` for watch mode
cd docs && npm run build   # docs site build (CI `docs` job)
```

Pre-commit (Husky): `yarn format:check && yarn lint && yarn test:run`. CI (`.github/workflows/ci.yml`): the same checks plus the docs build, on PRs and weekly on `main`. Node version comes from `.node-version` (24).

## Structure

- `components/[name]/`: `[name]_controller.js`, `[name]_controller.test.js`, `README.md`.
- `test/axe.js`: `getA11yViolations(node)`, run against each README's usage example (`color-contrast` and `region` rules off, since jsdom has no layout or full page).
- `docs/`: Astro 5 site at [stimulus-snippets.dev](https://stimulus-snippets.dev). A **standalone npm project**: use `npm`, not `yarn`, inside it. It renders `components/*/README.md` and `docs/src/content/guides/*.md` directly. Dev server on port 3130. Cloudflare Pages needs `SKIP_DEPENDENCY_INSTALL=true` because of the root `yarn.lock`.
- `docs/planning/`: planning docs, read on demand (issue assessment, Claude process plan).
- `docs/HISTORY.md`: dated narrative of past work and the reasoning behind it. Read it before changing a controller's behavior; most non-obvious decisions are recorded there.

## Adding or changing a component

[CONTRIBUTING.md](CONTRIBUTING.md) is the single source for the steps, controller guidelines and README format. Also add a row to the Components table in the root [README.md](README.md).

## Decision rules

- **New snippet idea or issue:** assess it against the criteria in `docs/planning/issue-assessment-2026-11.md` §1 and the [well-covered-elsewhere guide](docs/src/content/guides/well-covered-elsewhere.md) before building. Ask only if it fails a criterion but still looks worth doing.
- **Behavior jsdom can't show** (`<dialog>` `showModal`, `DataTransfer`, layout, Turbo events): check it in Turbo's source or a real browser before calling it done. Don't infer it from passing tests.
- **Docs CSS or layout change:** take a real screenshot (the `screenshot-mobile` skill) before calling it done.
- **PR has a Copilot review:** run the `copilot-review-triage` skill.
- **Controller PR merged:** in the same turn, offer to add its demo to `stimulus-snippets-demo` (below). Don't wait to be asked.
- **Checkpoint:** dated write-ups go to `docs/HISTORY.md`. Update this file only when a current-state fact changes.

## Demo app

[`stimulus-snippets-demo`](https://github.com/craigmcn/stimulus-snippets-demo) (`~/Web/stimulus-snippets-demo`) is a local-only Rails app showing every controller in a real browser. After a controller's PR is reviewed, add its demo there on its own branch and PR, following that repo's `CLAUDE.md` checklist. Run it with `bin/rails server -p 3140`. Demos don't block merging here.

## Tooling

- Yarn 4.14.1 via Corepack, node-modules linker. Prettier defaults (`.prettierrc` is `{}`).
- ESLint: `@eslint/js` recommended + `eslint-config-prettier` + `@vitest/eslint-plugin` (tests only); `docs/**` ignored. Browser globals a controller uses (`window`, `getComputedStyle`, `setInterval`, ...) must be added to `eslint.config.js`.
- Vitest 4 + jsdom, scoped to `components/**/*.test.js`. Tests start a real Stimulus `Application`; copy the setup from an existing test file.
- Open work: [GitHub Project 13](https://github.com/users/craigmcn/projects/13) and roadmap issue #48.
