---
paths:
  - "components/**"
  - "test/**"
---

# Writing controllers and tests

Lessons from past reviews (details and PR numbers in `docs/HISTORY.md`). CONTRIBUTING.md has the basic rules; these are the ones reviews kept catching.

**Before changing an existing controller's behavior,** grep `docs/HISTORY.md` for its name. Many of its quirks are deliberate. Examples: `number-format`'s locale affects display only, `match-validator` treats empty/empty as a match, and `responsive-disable` ignores `visibility: hidden`.

## Controllers

- **Survive reconnects.** Turbo morphs reconnect controllers mid-session. Keep state that must persist in the DOM (a Stimulus value, like `slug`'s `lockedValue`). Don't reformat an input that is `document.activeElement` (`number-format`). Cache anything `connect()` reads before `render()` overwrites it (`relative-time`).
- **Don't trust stored indexes.** Turbo Streams can remove targets without a reconnect. Check a stored index against the current `*Targets.length` before using it (`row-select`).
- **Use native positions, not target-array positions.** `*Targets` skips elements without the target attribute, so read things like `th.cellIndex` from the DOM (`table-sort`).
- **New code uses `event.currentTarget`,** not `event.target`, in action methods. Don't change existing controllers for this alone.
- **Bad `data-*` config degrades, it doesn't crash.** Wrap `Intl.*`/`RegExp` construction in try/catch. Check enum-like values against an allow-list and fall back to the default (`table-sort`).
- **Warn, don't fail silently, on misconfiguration:** `console.warn` once in `connect()` when the controller isn't inside a `<form>` it needs (`checkbox-required`, `match-validator`), or when its fallback element can't be disabled (`responsive-disable`).
- **Respect author markup.** Add `aria-live` and similar only when `!el.hasAttribute(...)`.
- **Release what you hold.** Clear timers, `window`/`document` listeners and object URLs in `disconnect()`. Drop per-item state when the item finishes, not just on disconnect (`direct-upload-progress`'s Map).
- **Update the UI synchronously from action methods.** Call a private method like `_activate()` directly; value-changed callbacks run async via MutationObserver (`tabs`).
- **Intercepting a submit to replay it later:** keep `event.submitter` and replay with `requestSubmit(submitter)`. Plain `requestSubmit()` loses which button was clicked (`form-confirm`).
- **Shared `submit` listeners:** another listener may `preventDefault()` after yours, and Turbo's `document` listener prevents every submit it takes over, so `defaultPrevented` doesn't mean cancelled. A `queueMicrotask` check (`unsaved-changes`) runs before later listeners on a user's click or Enter, but after all of them, Turbo's included, on a scripted `requestSubmit()` or `dispatchEvent()`, as in every jsdom test (#58, #60). On Turbo forms, act on `turbo:submit-start` instead; for other forms, check `defaultPrevented` in a bubble-phase `window` listener, which runs after every form and `document` listener. Check both paths in a browser.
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
- **jsdom gaps:** no `HTMLDialogElement.showModal()`, no `DataTransfer`, no layout.
  - Prefer feature-detecting in the controller with a fallback, and test the fallback. Don't stub the missing API, or the test can't tell whether the fallback works (`form-confirm` falls back to `setAttribute("open")`).
  - For file inputs, set `input.files` with `Object.defineProperty` (`file-preview`).
  - Check the real behavior in a browser (the demo app) before calling it done.
- **Works under Vitest:** `URL.createObjectURL` is spyable (it comes from Node's `URL`, not jsdom), and a dispatched `click` on a checkbox _does_ toggle it.
- Import axe-core's default export (`import axe from "axe-core"`), not named exports. It's CJS-only.
