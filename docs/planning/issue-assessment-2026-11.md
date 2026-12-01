# Issue assessment: Turbo/Stimulus migration snippets (#32–#48)

Assessed 2026-11-30. Covers the 16 issues opened on 2026-10-13 from a Rails app's move from React to Turbo/Stimulus, plus the roadmap issue #48. Each issue is checked against this repo's goals and against the [well-covered elsewhere](../src/content/guides/well-covered-elsewhere.md) guide.

Claims marked **(verify)** come from memory of Turbo, browser and package behavior and haven't been checked against current source or docs. Check them before building.

## 1. Criteria

A snippet belongs in this repo when it:

1. **Has no runtime dependency** beyond `@hotwired/stimulus`. Turbo is allowed as a peer only for Turbo-specific snippets, and the README must say so.
2. **Does one job.** If it does two, split it.
3. **Can't be done natively.** Plain HTML/CSS or Turbo can't already do it.
4. **Isn't well-covered elsewhere.** No mature package listed in the guide already does it.
5. **Is generic.** Most Rails apps could use it as is, not just the app it came from.

Criterion 4 has always been a judgment call. Several shipped controllers overlap stimulus-components packages: `clipboard`, `character-count`, `password-reveal`, `form-confirm` (vs. confirmation) and `relative-time` (vs. timeago). They were kept because this repo's versions are dependency-free, accessible and tested. The guide lists only the patterns where the existing package is clearly good enough. Going forward, a pattern goes on the list when we choose not to build it, as with #38 below.

## 2. Summary

P1 = next, P2 = soon, P3 = later. Effort: S = under half a day, M = about a day, L = several days.

| #       | Snippet                                | Verdict                          | Priority | Effort |
| ------- | -------------------------------------- | -------------------------------- | -------- | ------ |
| 45      | row-select: skip disabled rows         | **Fix**                          | P1       | S      |
| 47      | unsaved-changes: compare initial state | **Build**                        | P1       | M      |
| 46      | dismiss: auto-dismiss timeout          | **Build, carefully**             | P2       | S      |
| 32      | stream-catch-up                        | **Build**                        | P1       | M      |
| 33 + 36 | busy-state (absorbs submit-once)       | **Build #33, merge #36 into it** | P1       | M      |
| 34      | save-shortcut                          | **Build (small)**                | P2       | S      |
| 42      | clearable-input                        | **Build (small)**                | P2       | S      |
| 41      | cooldown                               | **Build (small)**                | P2       | S      |
| 37      | drop-zone                              | **Build, trimmed**               | P2       | L      |
| 43      | iframe-resize                          | **Build, low priority**          | P3       | M      |
| 40      | frame-dialog                           | **Build later**                  | P3       | M      |
| 39      | morph-preserve                         | **Verify first**                 | P3       | S–M    |
| 38      | auto-submit                            | **Close: well-covered**          | —        | —      |
| 35      | sticky-actions                         | **Recipe, not a component**      | —        | S      |
| 44      | fill-viewport                          | **Recipe, not a component**      | —        | S      |

Net result: 3 changes to existing controllers, 9 new controllers (2 of them conditional on verification), 2 recipes, and 2 issues closed (#38 as well-covered, #36 merged into #33).

## 3. Per-issue notes

### Changes to existing controllers

**#45 row-select: skip disabled rows.** Confirmed in the code. `toggleAll()` sets `checked` on every row target, the shift-range loop does the same, and `_refresh()` counts disabled rows in `total`, so a table with a disabled row can never show "all" as checked without that row being checked. Fix as proposed: filter to enabled rows in all three places, and disable `all` when no row is enabled. Watch out for a row that becomes disabled while it's checked (e.g. after a Turbo Stream replace). Recommendation: leave it checked but don't count it in the "all" state, and document that.

**#47 unsaved-changes: compare against the initial state.** Confirmed in the code. Any `input`/`change` sets `_dirty = true` and nothing compares state, so undoing an edit still warns. The submit-clear part of the issue is already done (`_onSubmit` with `queueMicrotask`, see CLAUDE.md). Design points to settle before building:

- `new URLSearchParams(new FormData(form))` turns `File` entries into `"[object File]"`. Serialize files by name, size and `lastModified` instead.
- `markDirty()` exists for rich-text editors that don't fire normal events. A manual mark must stay dirty until `markClean()`, even if the serialized form matches the baseline.
- Take a new baseline on `markClean()` and after a successful submit.
- A Turbo morph that reconnects the controller mid-edit would take a new baseline from the user's unsaved values and silently clear the dirty state. Recommendation: take the baseline only on the first connect, keyed on the element (or a `baseline` value written to the DOM, like `slug`'s `lockedValue`).

**#46 dismiss: auto-dismiss timeout.** Fits, but WCAG 2.2.1 (Timing Adjustable) is a real risk. Requirements: pause while the element is hovered or contains focus, and resume after. The README should recommend it only for success or status messages, never for errors or anything with an action in it, and show `role="status"` in the example. Clear the timer on `disconnect()` and on a manual dismiss, as the issue says.

### New controllers: build

**#32 stream-catch-up.** The strongest candidate. It fixes a real Turbo Streams race (a broadcast is lost before the subscription is confirmed), and no known package covers it. One change from the issue: avoid importing Turbo. Either insert the fetched response so its `<turbo-stream>` elements run themselves when connected **(verify)**, or call `window.Turbo?.renderStreamMessage` and warn if Turbo is missing. Both keep the file dependency-free. The merging logic (one fetch in flight, at most one queued) is where the bugs will be, so test it with a stubbed `fetch` that resolves on demand.

**#33 busy-state, absorbing #36 submit-once.** Turbo already handles most of the form side **(verify against the Turbo version in use)**: it sets `aria-busy` on a form while it submits, disables the submitter, and supports `data-turbo-submits-with` for the button label. What's left is links (slow downloads or full-page navigations), non-Turbo forms, and resetting on bfcache `pageshow`. That's one job, "mark it pending and ignore repeats", so #36's extra behavior fits inside #33 and doesn't need its own controller. Keep the `setTimeout(0)` before disabling a link, so the click still navigates. The README should explain what Turbo already does, so people don't add this to Turbo forms that don't need it.

**#34 save-shortcut.** Small but worth having. Stimulus 3.2's key filters handle the binding without custom code (`keydown.meta+s@document->save-shortcut#save keydown.ctrl+s@document->save-shortcut#save`), so the controller only chooses the form and calls `requestSubmit(submitter)`. That's different enough from stimulus-hotkeys (general key binding) to stand alone. Replace the "already submitting" check that depends on submit-once with a check of the form's `aria-busy`, which both Turbo and busy-state set. Document the TinyMCE/iframe limitation, as the issue says.

**#42 clearable-input.** Small, and fits. A native `type="search"` field has a clear button only in Chromium and WebKit, and it can't be styled consistently. Firefox has none. Chrome and Safari already clear a search field on Escape and fire `input` **(verify)**, so `clear` must not run twice or steal Escape from an open dialog when the field is already empty. The README should show the `::-webkit-search-cancel-button` CSS to hide the native button when using this one. Works with `search-filter` already, since it dispatches `input`.

**#41 cooldown.** Small, no known package, and the server-rendered `seconds` value survives a reload. The issue's accessibility notes are right: no live region for each tick, but one polite message when the button becomes available again. Use `setInterval` and clear it on `disconnect()`. The `relative-time` test file shows how to combine fake timers with the axe check.

**#37 drop-zone.** Worth building, but cut the scope. Without a dependency it's distinct from stimulus-dropzone, which wraps Dropzone.js and uploads over XHR. Cut the clipboard heuristics (prefer text over a PNG when spreadsheet cells are copied, read file names from Finder text). They're specific to the source app and make up most of the complexity. Keep: accept and size validation, the dragging class with the `relatedTarget` check, `preventNavigation`, the live `status` target, and the keyboard-reachable choose button. After assigning `input.files`, dispatch a `change` event so `file-preview` re-renders on the same input. jsdom has no `DataTransfer` (found when building `file-preview`), so the tests will need a stub, and the real check belongs in the demo app in a real browser.

**#43 iframe-resize.** Fits, low priority. iframe-resizer is the mature option, but its current version isn't MIT-licensed **(verify)**, so a small MIT version is useful. Tighten the security parts of the issue:

- Make `event.source === this.element.contentWindow` **required**, not optional.
- Use exact origin matching against the allowlist, with no prefix or wildcard.
- Reject non-finite heights and heights of 0 or less, and support an optional `max` value.

Include the ResizeObserver snippet for the embedded page, as the issue suggests.

**#40 frame-dialog.** Fits, but only for Turbo users, so P3. It overlaps the guide's "Modal / dialog" row, but none of those packages handles the Turbo Frame lifecycle (load → open, successful submit → close, reset on close). It needs no dependency once rewritten on the native `<dialog>`. jsdom has no `showModal()` (the `form-confirm` precedent), so stub it and check the real thing in the demo app. Separately, the guide's Modal link points to `stimulus-modal-component`; check whether it should now point to `@stimulus-components/dialog` **(verify)**.

**#39 morph-preserve.** Verify first. Newer Turbo/idiomorph versions may already keep the focused field's value during a morph **(verify)**. If they do, narrow this to the `preserve` selector, or close it. If they don't, it's small and fits, and the tests can dispatch the `turbo:before-morph-*` events directly.

### Close or turn into a recipe

**#38 auto-submit: close as well-covered.** `stimulus-auto-submit` is already in the guide. What the issue adds (resetting fields to `data-default`, a sort param written into a hidden field) is specific to the source app and would make a "one job" controller do three. Optionally, add a line to `search-filter`'s README: "Filtering on the server instead? Use stimulus-auto-submit."

**#35 sticky-actions: recipe.** `position: sticky; bottom: 0` keeps a Save/Cancel bar in view in most layouts with no JS. Styling the bar only while it's stuck can be done with scroll-state container queries, but browser support is still limited **(verify)**. The IntersectionObserver version is fine, but it doesn't add enough over CSS to justify a controller now. Revisit if a real case needs it.

**#44 fill-viewport: recipe.** A flex column on a `100dvh` container, with `flex: 1; min-height: 0; overflow: auto` on the grid, puts the footer at the bottom of the window whatever the height of the content above. The issue itself suggests a recipe. A controller is only needed when the page's layout can't be changed, which isn't the generic case.

## 4. Proposed guide: "No controller needed"

A new guide at `docs/src/content/guides/no-controller-needed.md`, linked in the sidebar like the other guides. It keeps the well-covered guide about _packages_ and this one about _platform features_:

- **Sticky action bar** (#35): `position: sticky`, plus an optional note on scroll-state queries.
- **Fill the viewport** (#44): flex column with `dvh` and `min-height: 0`.
- **Open a dialog** (dialog-opener, already skipped in #48): the Invoker Commands API, `commandfor` with `command="show-modal"`.
- **Auto-growing textarea**: `field-sizing: content`. This moves the note from the well-covered guide, which keeps a link to it.

This is also the place to point people to when a future issue turns out to be CSS-only.

## 5. Suggested order

1. **Batch A, existing controllers:** #45, #47, #46. Small, contained, and they fix things users hit today.
2. **Batch B, core new snippets:** #32, #33 (with #36), #34, #42, #41. They don't depend on each other, so they could run in parallel worktrees (see the process doc). #34 is easiest after #33, since it relies on `aria-busy`.
3. **Batch C, larger or conditional:** #37, #43, #40, then #39 if the check shows Turbo doesn't already cover it.
4. **Docs:** the "No controller needed" guide (#35, #44), and the `search-filter` README line for #38.

Each new controller still gets its demo in `stimulus-snippets-demo` after review, as usual.

## 6. Proposed GitHub follow-ups

These change the issues, so none of them are done yet. They need Craig's go-ahead:

- Comment on each issue with its verdict and the scope changes above.
- Close #38 (well-covered elsewhere) and #36 (merged into #33), each with a one-line reason.
- Retitle #35 and #44 as recipes for the new guide.
- Update #48's checklist to match sections 2 and 5.
