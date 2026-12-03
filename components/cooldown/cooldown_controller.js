import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static targets = ["button", "countdown", "status"];
  static values = {
    seconds: Number,
    duration: Number,
    format: { type: String, default: "({seconds}s)" },
    readyMessage: String,
  };

  connect() {
    if (
      this.hasStatusTarget &&
      !this.statusTarget.hasAttribute("role") &&
      !this.statusTarget.hasAttribute("aria-live")
    ) {
      this.statusTarget.setAttribute("role", "status");
    }

    // Capture phase on the controller element runs before any listener on the
    // button, so a click during the cooldown never reaches its actions or form.
    this._guard = (event) => {
      if (!this._deadline || !this.hasButtonTarget) return;
      if (!this.buttonTarget.contains(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    this.element.addEventListener("click", this._guard, true);

    // A moved element reconnects without a value change, so resume from the
    // deadline that disconnect() kept.
    if (this._deadline && !this._timer) this._tick();
  }

  disconnect() {
    this.element.removeEventListener("click", this._guard, true);
    clearTimeout(this._timer);
    this._timer = null;
  }

  // Runs before the first connect and whenever the server-rendered value
  // changes (e.g. a Turbo morph), so the page's remaining time wins.
  secondsValueChanged(seconds) {
    this._run(seconds);
  }

  start() {
    const seconds = this.durationValue || this.secondsValue;
    if (!(seconds > 0)) {
      console.warn(
        "cooldown: start needs data-cooldown-duration-value or data-cooldown-seconds-value above 0",
      );
      return;
    }
    this._run(seconds);
  }

  _run(seconds) {
    this._stop();
    if (!Number.isFinite(seconds) || seconds <= 0) {
      this._render(0);
      return;
    }

    // Cleared at every start, so the next ready message is announced again.
    if (this.hasStatusTarget) this.statusTarget.textContent = "";
    // Count down to a fixed deadline, so a throttled background tab still
    // ends on time instead of one tick per second.
    this._deadline = Date.now() + seconds * 1000;
    this._tick();
  }

  _tick() {
    const remaining = Math.ceil((this._deadline - Date.now()) / 1000);
    if (remaining > 0) {
      this._render(remaining);
      // Wake at the next whole second before the deadline, so fractional
      // seconds don't end late.
      const delay = (this._deadline - Date.now()) % 1000 || 1000;
      this._timer = setTimeout(() => this._tick(), delay);
      return;
    }

    this._stop();
    this._render(0);
    if (this.hasStatusTarget && this.readyMessageValue) {
      this.statusTarget.textContent = this.readyMessageValue;
    }
  }

  _stop() {
    clearTimeout(this._timer);
    this._timer = null;
    this._deadline = null;
  }

  _render(remaining) {
    if (this.hasButtonTarget) {
      // aria-disabled, not disabled, so a button that had focus keeps it.
      // Only undo an aria-disabled this controller set, not the author's.
      if (remaining > 0) {
        this.buttonTarget.setAttribute("aria-disabled", "true");
        this._setDisabled = true;
      } else if (this._setDisabled) {
        this.buttonTarget.removeAttribute("aria-disabled");
        this._setDisabled = false;
      }
    }
    if (this.hasCountdownTarget) {
      this.countdownTarget.hidden = remaining <= 0;
      this.countdownTarget.textContent =
        remaining > 0
          ? this.formatValue.replaceAll("{seconds}", remaining)
          : "";
    }
  }
}
