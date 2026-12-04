import { Controller } from "@hotwired/stimulus";

const DEFAULT_MESSAGE = "You have unsaved changes. Leave this page?";

export default class extends Controller {
  static values = { message: String };

  connect() {
    this._dirty = false;
    this._inFlight = null;

    // The submit and Turbo listeners match on event.target, so on a wrapper
    // element nothing would ever clear the flag.
    if (this.element.tagName !== "FORM") {
      console.warn(
        "[unsaved-changes] controller element is not a <form>; submitting will not clear the unsaved-changes flag.",
      );
    }

    this._onChange = () => this.markDirty();
    // Turbo prevents every submit it takes over, so defaultPrevented can't
    // tell a Turbo save from a cancelled one. turbo:submit-start fires only
    // once Turbo actually sends the request.
    this._onSubmitStart = (event) => {
      if (event.target !== this.element) return;
      this._inFlight = {
        submission: event.detail?.formSubmission,
        wasDirty: this._dirty,
      };
      this.markClean();
    };
    // A failed save (422, 5xx, network error, aborted) keeps the edits
    // unsaved. Matching the submission ignores a superseded request's end.
    this._onSubmitEnd = (event) => {
      if (event.target !== this.element || !this._inFlight) return;
      if (this._inFlight.submission !== event.detail?.formSubmission) return;
      const { wasDirty } = this._inFlight;
      this._inFlight = null;
      if (!event.detail?.success && wasDirty) this.markDirty();
    };
    // Non-Turbo submits: a window bubble listener runs after every form and
    // document listener, so defaultPrevented is final here. Turbo stops
    // propagation of submits it takes over, so they never reach this.
    this._onWindowSubmit = (event) => {
      if (event.target === this.element && !event.defaultPrevented) {
        this.markClean();
      }
    };
    this._onBeforeUnload = (event) => {
      if (!this._dirty) return;
      event.preventDefault();
    };
    this._onBeforeVisit = (event) => {
      if (!this._dirty || event.defaultPrevented) return;
      if (!window.confirm(this.messageValue || DEFAULT_MESSAGE)) {
        event.preventDefault();
      }
    };

    this.element.addEventListener("input", this._onChange);
    this.element.addEventListener("change", this._onChange);
    this.element.addEventListener("turbo:submit-start", this._onSubmitStart);
    this.element.addEventListener("turbo:submit-end", this._onSubmitEnd);
    window.addEventListener("submit", this._onWindowSubmit);
    window.addEventListener("beforeunload", this._onBeforeUnload);
    document.addEventListener("turbo:before-visit", this._onBeforeVisit);
  }

  disconnect() {
    this.element.removeEventListener("input", this._onChange);
    this.element.removeEventListener("change", this._onChange);
    this.element.removeEventListener("turbo:submit-start", this._onSubmitStart);
    this.element.removeEventListener("turbo:submit-end", this._onSubmitEnd);
    window.removeEventListener("submit", this._onWindowSubmit);
    window.removeEventListener("beforeunload", this._onBeforeUnload);
    document.removeEventListener("turbo:before-visit", this._onBeforeVisit);
  }

  markDirty() {
    this._dirty = true;
  }

  markClean() {
    this._dirty = false;
  }
}
