# Docs author feedback: plan

**Goal:** Tell authors about broken links and unclear writing on the pull request, before a person
reviews it.

**Spec:** [docs-platform-design.md](docs-platform-design.md), item 3.

## Decisions

- **Broken links within the site fail the build.** `check-docs-build` follows every link and heading
  anchor on the built pages. In CI it annotates the README line at fault.
- **Dead links to other sites only warn.** Another site's outage shouldn't block a PR, and only a 404,
  410 or missing domain counts as dead, since many sites block automated requests.
- **Writing checks only warn.** Vale runs with a few rules written for these docs, not a published
  style guide, so nearly every warning is worth acting on. A sentence-case heading rule was tried and
  dropped: all 23 hits were wrong.
- **The docs start with no warnings.** GitHub shows 10 warnings per step, so old ones would hide new.
- **No third-party actions or tokens.** Vale is a pinned, checksum-verified download, and annotations
  are printed text, so the checks also run on pull requests from forks.
- **Not in the pre-commit hook or `yarn verify`:** Vale is a separate install, and link checks need
  the network.

## Tasks

- [x] Links and anchors on built pages, with annotations
- [x] Links to other sites (`yarn check:links`)
- [x] Vale rules and CI job (`yarn lint:prose`); fix the existing warnings
- [x] Wide tables scroll by keyboard (left over from the contrast fix)
- [x] Docs
