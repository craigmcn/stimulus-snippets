---
paths:
  - "components/**"
  - "test/**"
---

# Writing controllers and tests

Lessons from past reviews (details and PR numbers in `docs/HISTORY.md`). CONTRIBUTING.md has the basic rules; these are the ones reviews kept catching.

## Controllers

- **Survive reconnects.** Turbo morphs reconnect controllers mid-session. Keep state that must persist in the DOM (a Stimulus value, like `slug`'s `lockedValue`). Don't reformat an input that is `document.activeElement` (`number-format`). Cache anything `connect()` reads before `render()` overwrites it (`relative-time`).
- **Don't trust stored indexes.** Turbo Streams can remove targets without a reconnect. Check a stored index against the current `*Targets.length` before using it (`row-select`).
- **Use `event.currentTarget`,** not `event.target`, in action methods.
- **Bad `data-*` config degrades, it doesn't crash.** Wrap `Intl.*`/`RegExp` construction in try/catch. Check enum-like values against an allow-list and fall back to the default (`table-sort`).
- **Warn, don't fail silently, on misconfiguration** (outside a `<form>`, missing target, a target that can't be disabled): `console.warn` once in `connect()` (`checkbox-required`, `responsive-disable`).
- **Respect author markup.** Add `aria-live` and similar only when `!el.hasAttribute(...)`.
- **Clean up everything in `disconnect()`:** timers, `window`/`document` listeners, object URLs, Map entries (also at terminal events, as in `direct-upload-progress`).
- **Update the UI synchronously from action methods.** Call a private method like `_activate()` directly; value-changed callbacks run async via MutationObserver (`tabs`, `accordion`).
- **Shared `submit` listeners:** another controller may `preventDefault()` after yours runs. Check `event.defaultPrevented` in a `queueMicrotask` (`unsaved-changes`).
- **Never name an action `initialize`.** It overrides Stimulus's lifecycle callback (`direct-upload-progress` uses `add`).
- **Targets must be descendants** of the `data-controller` element, or lookups fail silently (`row-select`'s wrapper div).
- **Generated markup needs no CSS to read correctly,** e.g. a text separator between spans (`file-preview`).
- **New browser globals** (`window`, `getComputedStyle`, `setInterval`, ...) go in `eslint.config.js`.

## Tests

- Start a real Stimulus `Application` per suite; copy the `tick()` setup from an existing test file.
- **Accessibility block:** build the fixture from the README's usage example, not the minimal functional fixtures, and assert `getA11yViolations(el)` is `[]`. Add a second check after an interaction when ARIA changes (open, selected, error shown).
- **Controllers with `window`/`document` listeners:** in `afterEach`, clear `document.body.innerHTML` and `await tick()` _before_ `application.stop()`. Otherwise `disconnect()` never runs and listeners leak between tests (`unsaved-changes`).
- **Fake timers and axe:** call `vi.useRealTimers()` before `getA11yViolations` (axe hangs under fake timers), and guard `afterEach` timer calls with `vi.isFakeTimers()` (`relative-time`).
- **Don't hardcode `Intl` output.** Build expected strings with the same `Intl` formatter, since output changes across ICU versions (`datetime-local`).
- **jsdom gaps:** no `HTMLDialogElement.showModal()`, no `DataTransfer`, no layout. Stub them, and check the real behavior in a browser (the demo app) before calling it done. `URL.createObjectURL` is spyable, and a dispatched `click` on a checkbox _does_ toggle it.
- Import axe-core's default export (`import axe from "axe-core"`), not named exports. It's CJS-only.
