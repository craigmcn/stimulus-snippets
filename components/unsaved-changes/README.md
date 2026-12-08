# Unsaved Changes

Warns the user before they navigate away from a form with unsaved edits.

## Usage

Copy [`unsaved_changes_controller.js`](./unsaved_changes_controller.js) to `app/javascript/controllers/` and register it:

```js
// app/javascript/controllers/index.js
import UnsavedChangesController from "./unsaved_changes_controller";
application.register("unsaved-changes", UnsavedChangesController);
```

## HTML

```html
<form
  data-controller="unsaved-changes"
  data-unsaved-changes-message-value="Discard your edits?"
>
  <label for="post_title">Title</label>
  <input id="post_title" type="text" name="post[title]" />

  <button type="submit">Save</button>
</form>
```

Put `data-controller="unsaved-changes"` directly on the `<form>`; on any other element it logs a `console.warn`, since submitting would never clear the flag. The controller listens for `input`/`change` anywhere inside it to mark the form dirty, with no per-field `data-action` wiring required. It marks the form clean again when the submission actually goes ahead:

- **Turbo forms:** on `turbo:submit-start`, which Turbo fires only once it sends the request. If the request fails (a 4xx/5xx response, including a `422` Turbo Stream that leaves the form in place, or a network error), `turbo:submit-end` marks the form dirty again. You don't need your own `turbo:submit-end` listener calling `markClean`; one would undo that.
- **Other forms** (`data-turbo="false"`, or no Turbo on the page): on a `submit` that no listener cancelled, seen from a `window` listener. A submit that another script cancels to send itself (rails-ujs `data-remote`, for example), or whose propagation is stopped before it reaches `window`, leaves the form dirty: call `markClean` once that save succeeds, e.g. `data-action="ajax:success->unsaved-changes#markClean"`.

When the form is dirty, leaving the page is guarded two ways:

- **Full page unload** (closing the tab, typing a new URL, a non-Turbo link) — the browser's native `beforeunload` confirmation dialog appears. Browsers ignore custom `beforeunload` text for security reasons, so `messageValue` has no effect here.
- **Turbo Drive visit** (`turbo:before-visit`, e.g. clicking a Turbo-managed link) — a `window.confirm()` dialog appears using `messageValue` (or a generic default), and the visit is cancelled if the user declines.

> **Note:** If a failed Turbo submission re-renders the page (e.g. a `422` with validation errors), the new form connects a fresh, clean controller, so the page is no longer guarded even though the edits weren't saved. Call `markDirty` from the re-rendered page if that gap matters. A non-Turbo submit clears the flag as the browser leaves the page, so a failure there reloads the page clean anyway.

> **Note:** `turbo:before-visit` only fires for navigations Turbo Drive manages. If you save the form's data some other way than submitting it (e.g. `fetch` from your own code), call the `markClean` action yourself after the save succeeds.

> **Note:** Combining this controller with [form-confirm](../form-confirm/) works in any layout: form-confirm on a wrapper, or both on the `<form>` in either order. Cancel in form-confirm's dialog keeps the guard; Proceed saves without an unsaved-changes prompt. The same goes for Turbo's own `data-turbo-confirm`.

> **Note:** If a page has multiple `unsaved-changes`-controlled forms, declining one Turbo Drive visit confirmation prevents a second dirty form from also prompting for the same already-cancelled visit. Each _separate_ navigation attempt is still guarded independently per dirty form.

## API

### Values

| Value     | Type   | Default                                        | Description                                                                                        |
| --------- | ------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `message` | String | `"You have unsaved changes. Leave this page?"` | Confirmation text shown on a Turbo Drive visit. Has no effect on the native `beforeunload` dialog. |

### Actions

| Action      | Description                                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markDirty` | Marks the form as having unsaved changes. Called automatically on `input`/`change`; exposed for manual use (e.g. a rich-text editor that fires a custom change event instead).         |
| `markClean` | Marks the form as saved/unguarded. Called automatically when a submission goes ahead; exposed for manual use (e.g. a "discard changes" button, or after saving with your own `fetch`). |

## Accessibility

This controller has no visual UI of its own — it relies on the browser's native `beforeunload` dialog and `window.confirm()`, both of which are handled accessibly by the browser/OS. No additional ARIA is required; ensure the form's own fields have visible `<label>` elements as usual.
