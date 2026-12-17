# Claude process: making this repo the pilot

Written 2026-11-30. A plan to make Claude work in this repo cheaper (fewer always-loaded tokens), more reliable (rules enforced, not just written down) and less dependent on Craig's attention (Claude checks its own work). It applies the background notes in `~/Downloads/Archive/claude-ai-best-practices-background.md`. Those notes come from practitioner posts and are mostly unmeasured, so every change here gets measured against a baseline, and changes that don't help are reverted.

Changes start in this repo. Section 4 lists the global (`~/.claude/`) changes to roll out once the pilot shows they work.

## 1. Principles applied

From the background notes, in the order they matter here:

1. **Keep always-loaded text short.** CLAUDE.md holds commands, constraints and decisions Claude can't infer from the code, and nothing else.
2. **Put procedures in skills, and scope rules to paths.** A skill's body loads only when it's used, and a path rule loads only when matching files are touched.
3. **Enforce with hooks and permissions.** A sentence in CLAUDE.md doesn't enforce anything.
4. **Script deterministic work.** Scripts gather, scaffold and verify. The model makes the judgment calls.
5. **Give Claude a way to check itself.** A `verify` step with a clear pass or fail.
6. **Write decision rules as "when X, do Y, ask only if Z"**, so Claude doesn't have to stop and ask.
7. **Record decisions in files, not chat**, because compaction can drop them.
8. **Measure before and after.** The cited METR result (developers 19% slower while believing they were 20% faster) is the reason.

## 2. Current state (audit)

| Finding                                               | Evidence                                                                                                                                                                                                                                                                                                  | Principle |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| CLAUDE.md is large and mostly history                 | 228 lines, **61 KB (about 15k tokens) every session**. Lines 90–228 (about 70%) are the dated "Progress / Key decisions" narrative.                                                                                                                                                                       | 1, 7      |
| CLAUDE.md is stale                                    | Says "11 controllers shipped" (22 exist). Lists PR #27 as open (merged).                                                                                                                                                                                                                                  | 1         |
| The global instructions load in every repo            | `~/.claude/active_projects.md` is 19 KB (about 5k tokens), mostly about other repos.                                                                                                                                                                                                                      | 1         |
| Duplicate guidance                                    | "Adding a component", controller guidelines and README format appear in both CLAUDE.md and CONTRIBUTING.md.                                                                                                                                                                                               | 1         |
| Stale memory                                          | `project_next_task.md` lists shipped controllers (`tabs`, `accordion`, ...) as next, and DNS work that's done.                                                                                                                                                                                            | 1         |
| Nothing is enforced                                   | `.claude/settings.json` has an `allow` list only: no `deny`, no hooks. "Never commit to main" is prose. GitHub's ruleset blocks the push, but not the local commit.                                                                                                                                       | 3         |
| The repo skill is hard to find                        | `screenshot-mobile` lives in `docs/.claude/skills/`, so it's offered only when working on files under `docs/`.                                                                                                                                                                                            | 2         |
| The "adding a component" checklist is checked by hand | Nothing verifies that a component has its 3 files, a README table row, the 5 README sections and an accessibility test.                                                                                                                                                                                   | 4, 5      |
| Overlapping global commands and skills                | `review-pr` wraps a review skill that `/code-review` replaces. `checkpoint` writes progress into CLAUDE.md, which contradicts the global HISTORY.md rule. About 9 Cloudflare skills, plus `grilling`, `grill-with-docs` and `superpowers:brainstorming`, add descriptions to every session in every repo. | 1, 2      |

## 3. Repo changes, in rollout order

Each phase is one small PR, so it can be measured and reverted on its own.

**Status:** Phases 0–1 done (PR #51). Phase 2 done (PR #52). Phase 3 done (PR #53). Phase 4 done (PR #54). Phase 5 done (PR #55): `verify` and the `screenshot-mobile` move shipped; `new-snippet` dropped after a baseline showed no gap (below). Phase 6 done (PR #56): `ecosystem-check` agent and the worktree rule. #41 built on the new setup (PR #57); section 5 first scoring done 2026-12-15. Local review (`gt review`) tested and dropped for now (section 5). Next: section 4a (trim `active_projects.md`).

### Phase 0: baseline

Recorded 2026-12-01, before Phase 1. All snippet work waits until the process changes are in, so the review baseline comes from the last 11 controller PRs instead of a new one built the old way.

**Always-loaded text in this repo** (bytes; roughly 4 bytes per token):

| File                           | Before | After Phase 1 |
| ------------------------------ | -----: | ------------: |
| `CLAUDE.md` (repo)             | 61,028 |         4,083 |
| `~/.claude/CLAUDE.md`          |  1,314 |         1,314 |
| `~/.claude/active_projects.md` | 19,224 |        19,224 |
| `MEMORY.md` (repo memory)      |    761 |           455 |
| **Total**                      | 82,327 |  about 25,000 |

That's about 20k → 6k tokens per session. `active_projects.md` is now the largest item; it's handled in section 4.

**Controller PRs #14–#30** (11 PRs: #14, #15, #17, #19, #22–#27, #30):

| Measure                                      | Total | Per PR |
| -------------------------------------------- | ----: | -----: |
| Commits                                      |    33 |    3.0 |
| Copilot inline comments                      |    25 |    2.3 |
| PRs where review found a real bug or doc gap |    10 |      — |

Nearly every PR had at least one fix commit after the first push. Most of the bugs came from behavior jsdom can't show or from conventions that weren't checked (README rows, accessibility labels, `currentTarget` vs `target`). Phases 2–5 target exactly those. HISTORY.md has the details.

**Not measurable by Claude:** the `/context` breakdown at session start and the number of permission prompts per PR. Craig, if you want these, run `/context` in a fresh session now and after Phase 3, and note prompts on the first snippet PR afterwards.

### Phase 1: trim instructions

- Move "Progress — 2026-06-19" and everything below it to a new `docs/HISTORY.md`, unchanged. The global "CLAUDE.md hygiene" rule's trigger is met: there's a checkpoint coming and many dated sections.
- Trim CLAUDE.md to **under 80 lines**: what this is, commands, structure, links to CONTRIBUTING.md (it stays the single source for component rules), docs site and demo app facts, and a steering note that dated write-ups go to HISTORY.md.
- Add a **Decision rules** section:
  - When a new snippet idea or issue comes up, assess it against the criteria in `docs/planning/issue-assessment-2026-11.md` §1 before building. Ask only if it fails a criterion and still looks worth doing.
  - When a PR has a Copilot review, run `copilot-review-triage`.
  - When a controller PR merges, raise the `stimulus-snippets-demo` follow-up (this replaces the memory file).
  - When `docs/` CSS or layout changes, take a real screenshot before calling it done.
  - When a fix depends on Turbo or browser behavior, check it in source or in a real browser, not just in jsdom (the `form-confirm` and mobile-nav lessons).
- Replace the stale `project_next_task.md` memory with a pointer to this repo's GitHub Project and the assessment doc.

**Target:** always-loaded text in this repo drops by about 12k tokens.

### Phase 2: path-scoped rules

- `.claude/rules/components.md` (`paths: components/**`): what Claude needs while writing a controller or test, taken from the Key decisions in HISTORY.md. The Stimulus `Application` test pattern; the accessibility block built from the README example; clearing `innerHTML` and waiting a tick before `application.stop()` when a controller adds `window`/`document` listeners; switching to real timers before `axe.run()`; and the jsdom gaps (no `showModal`, no `DataTransfer`).
- `.claude/rules/docs.md` (`paths: docs/**`): use npm, not yarn; content comes from `components/*/README.md` and `src/content/guides/`; Cloudflare Pages settings.

Lessons that are now buried in the history get loaded exactly when they matter, and not otherwise.

### Phase 3: enforcement (settings and hooks)

In `.claude/settings.json`:

- **PreToolUse hook (Bash):** block `git commit` and `git push` while on `main` or `master` (exit code 2, with a message telling Claude to create a branch). This turns the global branch rule into something enforced.
- **PostToolUse hook (Edit/Write):** run `prettier --write` on the edited file, so `format:check` failures stop reaching the pre-commit hook.
- **`deny`:** `git push --force*` and `git push -f*`.
- **`allow`:** read-only `gh issue view/list`, `gh pr view/list/diff` and `gh api repos/*/pulls/*/comments`; `npm run build` in `docs/`. Seed the rest by running `/fewer-permission-prompts` on real transcripts rather than guessing.

### Phase 4: scripts

- `scripts/new-component.mjs <name>`: scaffolds `components/<name>/` with the controller, a test file that already has the Application setup and the accessibility describe block, and a README with the 5 required sections. It also adds a row to the root README's Components table.
- `scripts/check-components.mjs`: fails if any component is missing a file, a README table row, a README section, or an `accessibility` describe block. Add it as a `check:components` script, and to the pre-commit hook and the CI `check` job.

The "Adding a component" checklist then gets checked on every commit, and Claude doesn't spend tokens re-reading it.

### Phase 5: skills (`.claude/skills/`)

- **`verify`:** runs `yarn format:check`, `yarn lint`, `yarn test:run`, `yarn check:components`, and `npm run build` in `docs/` when `docs/` changed (implemented as: when the build's inputs changed). Reports pass or fail for each, with the failing output. "Done" means `verify` passed.
- **`new-snippet`:** issue → check against the assessment criteria → plan mode (approved once) → `new-component.mjs` → test first → implement → `verify` → open the PR → demo follow-up reminder. Pilot it on **#41 cooldown** (small and self-contained) before relying on it, and compare against the Phase 0 numbers.
- **Result (2026-12-03):** two fresh sessions planning #41 without a `new-snippet` skill already planned every step above from the existing CLAUDE.md, rules and scripts (plan mode included, since they ran in it). Writing the skill would have added text without changing behavior, so it wasn't built. #41 is still the first snippet on the new setup, and the measurement in section 5 starts there.
- **Move `screenshot-mobile`** from `docs/.claude/skills/` to `.claude/skills/`, so it's offered from the repo root too.

### Phase 6: agents and parallel work

- **`.claude/agents/ecosystem-check.md`:** Sonnet, with read and web tools only. Given a pattern, it checks stimulus-components, stimulus-use, Turbo and native HTML/CSS, then returns a short verdict (covered, partly covered or not covered) with links. This makes criteria 3 and 4 cheap to check, and the search results stay out of the main context.
- **Worktrees for batches:** run independent snippets (Batch B in the assessment) in parallel worktrees, one PR each. Not worth it for single fixes.
- **Result (2026-12-03):** tested on three patterns the assessment hadn't covered, with known answers. Exclusive accordion → covered (`<details name>` plus this repo's `accordion`). Infinite scroll → partly covered (Turbo lazy frames; gap is root-margin prefetch and non-Turbo use). Hover/focus tooltip → partly covered (`interestfor` is Chromium only). All three verdicts were right, and each report listed what it couldn't confirm. Cost about $0.30–0.40 and 75–110 seconds a check, all outside the main context. Release dates lacked years until the prompt pointed at the full npm registry document. A rerun of infinite scroll after that fix said covered rather than partly covered, naming the same small gap (prefetch distance, non-Turbo use): on borderline patterns, weigh the "gap" line, not the label. The worktree rule is a CLAUDE.md decision rule. Review found three things it needed first, fixed in the same PR: the branch guard read `CLAUDE_PROJECT_DIR` (always the main checkout) instead of the hook input's `cwd`; `.claude/worktrees/` wasn't ignored, so a worktree's files failed the main checkout's lint and format checks; and a fresh worktree has no `node_modules`, so its pre-commit hook silently doesn't run. The verdict rules were also tightened so the label follows from the gap line, which should stop the covered/partly flip.

### Artifact chain (kept light)

For snippet work the chain is: **issue** (intent and spec) → **plan-mode approval** → **PR** (diff plus the `verify` result) → **review record** (the reviewer's findings and Craig's verdict on each, before any fix). Don't add separate spec files for S or M snippets. The full intent → spec → plan → diff → review chain is too heavy for work this small.

## 4. Global changes (roll out after the pilot)

Apply these in `~/.claude/` only after phases 1–5 show results here:

1. **Trim `active_projects.md`** from 21 KB to about 5 KB. The detailed plan is in section 4a below.
2. **Convert `~/.claude/commands/` to skills**, and retire `review-pr` in favor of `/code-review`.
3. **Fix `checkpoint`** so it writes dated narrative to `docs/HISTORY.md` and updates only current-state facts in CLAUDE.md, matching the global hygiene rule.
4. **Cut skill overlap.** Disable the Cloudflare skills except in Cloudflare-deployed repos. Keep one of `grilling`, `grill-with-docs` and `superpowers:brainstorming`.
5. **Move the global branch rule into a user-level PreToolUse hook**, the same hook as Phase 3, so every repo gets it.
6. **Schedule a monthly instructions review** (`/schedule`): list instruction sizes, stale lines and unused skills, and propose deletions. Don't apply anything automatically.

## 4a. Plan: trimming `active_projects.md`

Measured 2026-12-15. `~/.claude/CLAUDE.md` imports it with `@active_projects.md`, so all 21,141 bytes (about 5k tokens) load in every session in every repo. That's three quarters of this repo's always-loaded text. Most of it applies only to one repo, or to one kind of task.

**Where each section goes** (sizes in bytes):

| Section                              |  Size | Goes to                                                                                                                                      |
| ------------------------------------ | ----: | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Repo lists (3 groups)                | 3,176 | **Stays**, cut to one line per repo (name and what it is). Status notes ("feature complete", PR numbers) go.                                 |
| Standard stack table and exceptions  | 4,138 | **Stays**, tightened. The layer table is what Claude needs in any React/TS repo. Exceptions also go into each excepted repo's own CLAUDE.md. |
| Commit and branch prefix types       |   908 | **Stays**, as one line listing the types.                                                                                                    |
| Dev server ports                     | 1,292 | `~/.claude/reference/ports.md`. Each repo's port is already in its Vite config. The table is needed only to pick a port for a new repo.      |
| Font Awesome decision                | 1,854 | Path-scoped rule: icon files and `package.json`.                                                                                             |
| GitHub Actions decision              | 1,396 | Path-scoped rule: `.github/workflows/**` and `.github/dependabot.yml`.                                                                       |
| Netlify security headers             | 2,687 | Path-scoped rule: `netlify.toml` and `index.html`.                                                                                           |
| Repo metadata (description, website) |   916 | A `new-repo` skill: the setup checklist (stack, ruleset, CODEOWNERS, metadata, Netlify proxy rule, `gh-meta.sh`, port).                      |
| CLAUDE.md hygiene (HISTORY.md split) | 1,427 | The `checkpoint` skill, which section 4 item 3 rewrites anyway.                                                                              |
| Open TODOs / GitHub Projects table   | 2,754 | `~/.claude/reference/projects.md`. Most of it is the history of the July migration. Each repo's CLAUDE.md can name its own board.            |
| pnpm decision                        |   569 | `~/.claude/reference/decisions.md`, with the other one-off "considered and rejected" notes.                                                  |

The trimmed file ends with a short index: one line per reference file, saying when to read it ("picking a port for a new repo: read `reference/ports.md`").

**Things to check first:**

- **User-level path rules.** Repo-level `.claude/rules/` with `paths:` works here (Phase 2). Check that `~/.claude/rules/` with `paths:` also loads in any repo before relying on it. If it doesn't, those three sections become reference files with index lines instead.
- **Stale entries to fix while moving:** the sappers and wordwright port clashes, and repos missing from the lists.

**Rollout.** One change in `~/.claude/` (not a git repo, so back up the current file first). Repo-level additions (exceptions, project board) go into each repo's next PR, not a sweep of PRs.

**Measure.** Before and after: bytes loaded at startup in this repo and in one React repo. Then run the Phase 5 style test: fresh headless sessions given tasks that need moved facts ("add an icon in colours", "pick a port for a new repo", "add a CSP directive in queen-bee", "edit the CI workflow in order"). Each must find the right rule or reference file without being told. Restore a section to the main file if a session misses it.

## 5. Measuring and reviewing

After 2–3 snippet PRs on the new setup, compare against Phase 0: always-loaded tokens, permission prompts per PR, review rounds, and issues found after "done". Keep what helped and revert what didn't, then record the result here. Re-check the setup when the model changes. The notes expect it to need rebuilding as models change.

### First scoring (2026-12-15): #57 and #67

Only two controller PRs exist on the new setup: #57 (`cooldown`, a new controller) and #67 (a rewrite of `unsaved-changes` for #60). #68 (hook) and #69 (docs site) aren't controller work, so they're left out. Two PRs is too few to call a trend; treat this as a first reading.

| Measure                                      | Baseline (per PR) |                                                 #57 |                                                                                   #67 |
| -------------------------------------------- | ----------------: | --------------------------------------------------: | ------------------------------------------------------------------------------------: |
| Commits                                      |               3.0 |                                                   4 |                                                                                     2 |
| Fix commits after the first push             |      about 2 of 3 |                          3 (1 code fix, 2 doc-only) |                                                                  1 (tests and README) |
| Copilot inline comments                      |               2.3 |                            none (no Copilot review) |                                                              none (no Copilot review) |
| Review found a real bug or doc gap           |          10 of 11 | yes: a moved element stayed `aria-disabled` forever | yes: the disconnect test detached the form first, so it passed with a leaked listener |
| Problems found in the controller after merge |                 — |                                                none |                                                                                  none |
| PR open to merge                             |                 — |                                              43 min |                                                                                13 min |

**What changed.**

- **Fewer fix rounds, and the fixes came before merge, from Claude's own checks.** #57's three follow-up commits were one review fix plus two doc corrections from browser checks, all in the PR's first 35 minutes. #67 needed one round. The baseline's fixes mostly came from Copilot comments after the PR was up.
- **The browser-check rule worked.** Both PRs checked behavior jsdom can't show in headless Chrome against real Turbo before merge, and #57's check narrowed a README claim that the tests passed. In the baseline that kind of gap reached Copilot or a later issue.
- **Review still finds something every time** (2 of 2, against 10 of 11). Self-review catches the bugs; the setup hasn't removed the need for it.
- **A path-scoped rule taught a wrong lesson.** `.claude/rules/components.md` said a `queueMicrotask` `defaultPrevented` check sees every listener on a submit. The browser check during #57 showed that's true only for scripted submits (#58, fixed in #59), and the same mistake was the root cause of #60. Rules copied from history load automatically, so a wrong one spreads; correct a rule as soon as a browser check contradicts it.
- **Always-loaded text** is 28.7 KB (about 7k tokens), against 82.3 KB before Phase 1. Repo CLAUDE.md grew from 4.1 to 5.8 KB with the decision rules and hook notes; `active_projects.md` grew from 19.2 to 21.1 KB and is now three quarters of the total, which section 4 item 1 addresses.

**Not measured:** permission prompts per PR (no counts were kept) and time spent, since there's no baseline for either.

**Reviewer change.** Copilot is no longer used as a reviewer. Review now happens in the session with `superpowers:requesting-code-review` once a PR is ready, but that skill applies its fixes straight away. From now on the reviewer's findings are shown to Craig first, and fixes are applied only after he approves them. **Local review first, if it's good enough.** Craig prefers local resources where they do the job. A `qwen3.5:9b` review through Ollama (`gt review`, not built yet) runs alongside `superpowers:requesting-code-review` on the next three controller PRs, and both sets of findings go through the same triage. For each PR, record each reviewer's real findings, false positives, and what only one of them caught. Then decide:

- **Local review caught the real bugs the Claude review did, with tolerable noise:** `gt review` becomes the default reviewer. The Claude review then runs only for large or Turbo- and browser-dependent changes, or when Craig asks for it.
- **It caught some but missed real bugs:** keep both, local review first as a cheap pre-pass.
- **It found nothing the Claude review missed, and missed bugs itself:** drop it, or try a larger local model.

**Result (2026-12-16): local review dropped for now.** `gt review` (`~/bin/git-pr-review`) was built and tested before any live PR, on #67's first push (`1316774...55e23d8`), where the answer is known: the Claude review found a disconnect test that passed with a leaked listener, because it detached the form first. Each model got the diff with new-file line numbers, `CONTRIBUTING.md` and the matching `.claude/rules` file (about 14k prompt tokens), and was asked for JSON findings.

| Model                      |                                                  Time | Found the real bug | False findings                                                                                               |
| -------------------------- | ----------------------------------------------------: | ------------------ | ------------------------------------------------------------------------------------------------------------ |
| `qwen3.5:9b`, thinking off | 46 min; free memory 7–9%, swap about 30 GB throughout | no                 | 3, all from one wrong premise: that Turbo fires `turbo:submit-start` for a submit another listener cancelled |
| `qwen2.5-coder:7b`         |                                               2.6 min | no                 | 1: quoted the listener rule, said the code followed it, then suggested breaking it                           |

`qwen3.5:9b` with thinking on wasn't run on the diff: a five-word reply timed out after 4 minutes. On a 16 GB M1 Pro the model that runs fast can't apply the repo's rules, and the larger one is too slow and still wrong, so the Claude review stays, findings first. The local models keep commit messages (`gt c`) and PR descriptions (`gt pr`), where a miss costs little.

Setup notes, in case this is retried: Homebrew's Ollama 0.40.16 runs `qwen3.5` on its MLX runner without structured-output support ("xgrammar library not found"), so the script asks for JSON in the prompt instead of passing a schema. It unloads the model as soon as a review ends (`keep_alive: 0`), since a resident 9B model pushes this machine into swap. **Retry** on a machine with more memory, or when a small model is released that's built for code review; rerun the same #67 test first, and adopt it only if it finds the leaked-listener test.

**Next scoring:** after the next 2–3 controller PRs from #48, to include the triage-first review.
