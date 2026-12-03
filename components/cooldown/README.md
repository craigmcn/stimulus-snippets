# Cooldown

Keeps a button unavailable for a number of seconds, with a visible countdown, such as a "Resend code" button after each send.

## Usage

Copy [`cooldown_controller.js`](./cooldown_controller.js) to `app/javascript/controllers/` and register it:

```js
// app/javascript/controllers/index.js
import CooldownController from "./cooldown_controller";
application.register("cooldown", CooldownController);
```

## HTML

Render the seconds left from the server, so a reload doesn't reset the wait. `submit->cooldown#start` starts a new cooldown each time the form is sent.

```html
<form
  action="/verification/resend"
  method="post"
  data-controller="cooldown"
  data-cooldown-seconds-value="30"
  data-cooldown-duration-value="30"
  data-cooldown-ready-message-value="You can request a new code now."
  data-action="submit->cooldown#start"
>
  <button data-cooldown-target="button">
    Resend code
    <span data-cooldown-target="countdown" hidden></span>
  </button>
  <p data-cooldown-target="status" role="status"></p>
</form>
```

In Rails, compute the seconds from when the last code was sent:

```erb
data-cooldown-seconds-value="<%= [(@user.code_sent_at + 30.seconds - Time.current).ceil, 0].max %>"
```

Style the waiting button with `[aria-disabled="true"]`, not `:disabled`.

### With Turbo

- `submit->cooldown#start` starts the cooldown even if another controller cancels the submit (e.g. Cancel in [`form-confirm`](../form-confirm/)). Use `turbo:submit-start->cooldown#start` instead: it fires only when Turbo actually sends the request.
- While the request runs, Turbo sets `disabled` on the submit button. If you set `Turbo.config.forms.submitter = "aria-disabled"`, Turbo removes `aria-disabled` when the request ends, so the button looks available during the cooldown (clicks are still blocked). Keep Turbo's default with this controller.

## API

### Targets

| Target      | Description                                                                                                                |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| `button`    | The button to hold back. Gets `aria-disabled="true"` during the cooldown, and clicks on it are blocked.                    |
| `countdown` | Optional. Shows the seconds left using `format`; hidden when the button is available.                                      |
| `status`    | Optional. Receives `readyMessage` when a countdown ends. Gets `role="status"` unless it already has `role` or `aria-live`. |

### Values

| Value          | Type   | Default          | Description                                                                                                                                                 |
| -------------- | ------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `seconds`      | Number | `0`              | Seconds left when the page renders. `0`, negative or non-numeric means available now. A new value (e.g. from a Turbo morph) restarts the countdown from it. |
| `duration`     | Number | `0`              | Length of the cooldown that `start` begins. `0` uses `seconds`, so set it whenever `seconds` is the time remaining.                                         |
| `format`       | String | `"({seconds}s)"` | Countdown text; `{seconds}` is replaced with the seconds left.                                                                                              |
| `readyMessage` | String | `""`             | Text put in the `status` target when a countdown ends. Not announced on page load.                                                                          |

### Actions

| Action  | Description                                                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `start` | Starts (or restarts) a cooldown of `duration` seconds and clears the status message. Warns if there's no positive length. |

## Accessibility

- The button gets `aria-disabled="true"` rather than `disabled`, and the controller blocks clicks, Enter and Space on it until the cooldown ends. Screen readers announce it as unavailable. It stays focusable, so focus stays on it when `start` runs from a button that doesn't submit a form through Turbo (e.g. one that sends with `fetch`). Turbo disables a form's submit button while the request runs, which moves focus off it, even when the response is a morph refresh.
- The per-second countdown is not a live region: announcing every tick would be noise. Because it sits inside the button, it's part of the button's accessible name, so a screen reader user who moves to the button hears the time left.
- Set `readyMessage` and add a `status` target to announce once, politely, when the button is available again. The message is cleared on `start`, so the next one is announced too.
