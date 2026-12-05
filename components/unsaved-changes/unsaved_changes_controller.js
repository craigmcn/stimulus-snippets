import { Controller } from "@hotwired/stimulus";

const DEFAULT_MESSAGE = "You have unsaved changes. Leave this page?";

export default class extends Controller {
  static values = { message: String };

  connect() {
    this._dirty = false;
    this._dirtyBeforeSubmit = false;
    this._onChange = () => this.markDirty();
    this._onSubmit = (event) => {
      // Observe the submit after form and document listeners have had a
      // chance to cancel it. Turbo's prevented submits use submit-start.
      if (event.target === this.element && !event.defaultPrevented) {
        this.markClean();
      }
    };
    this._onTurboSubmitStart = (event) => {
      if (event.target !== this.element) return;
      this._dirtyBeforeSubmit = this._dirty;
      this.markClean();
    };
    this._onTurboSubmitEnd = (event) => {
      if (event.target !== this.element) return;
      if (event.detail.success === false && this._dirtyBeforeSubmit) {
        this.markDirty();
      }
      this._dirtyBeforeSubmit = false;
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
    window.addEventListener("submit", this._onSubmit);
    this.element.addEventListener(
      "turbo:submit-start",
      this._onTurboSubmitStart,
    );
    this.element.addEventListener("turbo:submit-end", this._onTurboSubmitEnd);
    window.addEventListener("beforeunload", this._onBeforeUnload);
    document.addEventListener("turbo:before-visit", this._onBeforeVisit);
  }

  disconnect() {
    this.element.removeEventListener("input", this._onChange);
    this.element.removeEventListener("change", this._onChange);
    window.removeEventListener("submit", this._onSubmit);
    this.element.removeEventListener(
      "turbo:submit-start",
      this._onTurboSubmitStart,
    );
    this.element.removeEventListener(
      "turbo:submit-end",
      this._onTurboSubmitEnd,
    );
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
