import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Application } from "@hotwired/stimulus";
import UnsavedChangesController from "./unsaved_changes_controller";
import FormConfirmController from "../form-confirm/form_confirm_controller";
import { getA11yViolations } from "../../test/axe";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const FORM_HTML = `
  <form data-controller="unsaved-changes" data-unsaved-changes-message-value="Discard your edits?">
    <label for="title">Title</label>
    <input id="title" type="text" name="title" />
    <button type="submit">Save</button>
  </form>
`;

// Mimics Turbo's document submit listener: it takes over any submit that
// isn't already cancelled, then stops it reaching window (turbo.js 2.0.23).
function simulateTurbo() {
  const listener = (event) => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    event.target.dispatchEvent(
      new CustomEvent("turbo:submit-start", {
        bubbles: true,
        detail: { formSubmission: {} },
      }),
    );
  };
  document.addEventListener("submit", listener);
  return () => document.removeEventListener("submit", listener);
}

function dispatchSubmit(form) {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

function dispatchTurbo(form, name, detail) {
  form.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
}

function dispatchBeforeUnload() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe("UnsavedChangesController", () => {
  let application;

  beforeEach(() => {
    application = Application.start();
    application.register("unsaved-changes", UnsavedChangesController);
  });

  afterEach(async () => {
    // This controller attaches listeners to window/document (not just its
    // own element), so disconnect() must actually run via the
    // MutationObserver noticing the element's removal before the
    // application is stopped — otherwise the observer is stopped first and
    // the listeners leak into the next test.
    document.body.innerHTML = "";
    await tick();
    application.stop();
  });

  async function setup(html) {
    document.body.innerHTML = html;
    await tick();
  }

  it("does not warn on unload before any change", async () => {
    await setup(FORM_HTML);

    const event = dispatchBeforeUnload();

    expect(event.defaultPrevented).toBe(false);
  });

  it("warns on unload after an input change", async () => {
    await setup(FORM_HTML);
    const input = document.getElementById("title");

    input.value = "Hello";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    const event = dispatchBeforeUnload();

    expect(event.defaultPrevented).toBe(true);
  });

  it("warns on unload after a change event", async () => {
    await setup(FORM_HTML);
    const input = document.getElementById("title");

    input.dispatchEvent(new Event("change", { bubbles: true }));

    const event = dispatchBeforeUnload();

    expect(event.defaultPrevented).toBe(true);
  });

  it("clears the dirty state on submit", async () => {
    await setup(FORM_HTML);
    const form = document.querySelector("form");
    const input = document.getElementById("title");

    input.dispatchEvent(new Event("input", { bubbles: true }));
    dispatchSubmit(form);

    const event = dispatchBeforeUnload();

    expect(event.defaultPrevented).toBe(false);
  });

  it.each(["form", "document"])(
    "does not clear the dirty state when a later %s listener cancels the submit",
    async (where) => {
      await setup(FORM_HTML);
      const form = document.querySelector("form");
      const target = where === "form" ? form : document;
      const cancel = (event) => event.preventDefault();
      target.addEventListener("submit", cancel);

      document
        .getElementById("title")
        .dispatchEvent(new Event("input", { bubbles: true }));
      dispatchSubmit(form);
      target.removeEventListener("submit", cancel);

      expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
    },
  );

  it("ignores a submit of another form", async () => {
    await setup(`${FORM_HTML}<form id="other"></form>`);
    document
      .getElementById("title")
      .dispatchEvent(new Event("input", { bubbles: true }));

    dispatchSubmit(document.getElementById("other"));

    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
  });

  describe("under Turbo", () => {
    let stopTurbo;

    beforeEach(() => {
      stopTurbo = simulateTurbo();
    });

    afterEach(() => stopTurbo());

    async function dirtyForm() {
      await setup(FORM_HTML);
      document
        .getElementById("title")
        .dispatchEvent(new Event("input", { bubbles: true }));
      return document.querySelector("form");
    }

    it("clears the dirty state on turbo:submit-start, though Turbo prevented the submit", async () => {
      const form = await dirtyForm();

      dispatchSubmit(form);

      expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
    });

    it("stays dirty when the submit never reaches turbo:submit-start (e.g. data-turbo-confirm declined)", async () => {
      await dirtyForm();
      stopTurbo();
      // Turbo prevents the submit, then its confirm is declined: no submit-start.
      document.addEventListener(
        "submit",
        (event) => {
          event.preventDefault();
          event.stopImmediatePropagation();
        },
        { once: true },
      );

      dispatchSubmit(document.querySelector("form"));

      expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
    });

    it("ignores turbo:submit-start from another form", async () => {
      await setup(`${FORM_HTML}<form id="other"></form>`);
      document
        .getElementById("title")
        .dispatchEvent(new Event("input", { bubbles: true }));

      dispatchSubmit(document.getElementById("other"));

      expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
    });

    it("re-marks the form dirty when the submission fails", async () => {
      const form = await dirtyForm();
      const formSubmission = {};
      dispatchTurbo(form, "turbo:submit-start", { formSubmission });

      dispatchTurbo(form, "turbo:submit-end", {
        formSubmission,
        success: false,
      });

      expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
    });

    it("treats a submit-end without a result (e.g. an aborted request) as failed", async () => {
      const form = await dirtyForm();
      const formSubmission = {};
      dispatchTurbo(form, "turbo:submit-start", { formSubmission });

      dispatchTurbo(form, "turbo:submit-end", { formSubmission });

      expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
    });

    it("stays clean when the submission succeeds", async () => {
      const form = await dirtyForm();
      const formSubmission = {};
      dispatchTurbo(form, "turbo:submit-start", { formSubmission });

      dispatchTurbo(form, "turbo:submit-end", {
        formSubmission,
        success: true,
      });

      expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
    });

    it("stays clean when a submission of an unchanged form fails", async () => {
      await setup(FORM_HTML);
      const form = document.querySelector("form");
      const formSubmission = {};
      dispatchTurbo(form, "turbo:submit-start", { formSubmission });

      dispatchTurbo(form, "turbo:submit-end", {
        formSubmission,
        success: false,
      });

      expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
    });

    it("ignores the end of a superseded submission", async () => {
      const form = await dirtyForm();
      const first = {};
      const second = {};
      dispatchTurbo(form, "turbo:submit-start", { formSubmission: first });
      dispatchTurbo(form, "turbo:submit-start", { formSubmission: second });

      dispatchTurbo(form, "turbo:submit-end", { formSubmission: first });

      expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
    });

    it("keeps the edits guarded when an aborted submission ends before its replacement starts and fails", async () => {
      const form = await dirtyForm();
      const first = {};
      const second = {};
      dispatchTurbo(form, "turbo:submit-start", { formSubmission: first });
      dispatchTurbo(form, "turbo:submit-end", { formSubmission: first });
      dispatchTurbo(form, "turbo:submit-start", { formSubmission: second });
      expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

      dispatchTurbo(form, "turbo:submit-end", {
        formSubmission: second,
        success: false,
      });

      expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
    });

    it("ignores a submit-end whose start it never saw (e.g. it reconnected mid-request)", async () => {
      const form = await dirtyForm();

      dispatchTurbo(form, "turbo:submit-end", {
        formSubmission: {},
        success: true,
      });

      expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
    });
  });

  // jsdom dispatches every submit from script, so this can't reproduce the
  // click/Enter ordering from #60; it checks the outcome in each layout.
  describe("with form-confirm", () => {
    const dialog = `
      <dialog data-form-confirm-target="dialog">
        <button type="button" id="proceed" data-action="click->form-confirm#proceed">Save</button>
        <button type="button" id="cancel" data-action="click->form-confirm#cancel">Cancel</button>
      </dialog>`;
    const form = (controllers, inner = "") => `
      <form data-controller="${controllers}" data-action="submit->form-confirm#intercept">
        <label for="title">Title</label>
        <input id="title" type="text" name="title" />
        <button type="submit">Save</button>
        ${inner}
      </form>`;
    const layouts = {
      wrapper: `<div data-controller="form-confirm">${form("unsaved-changes")}${dialog}</div>`,
      "form-confirm first": form("form-confirm unsaved-changes", dialog),
      "unsaved-changes first": form("unsaved-changes form-confirm", dialog),
    };

    beforeEach(() => {
      application.register("form-confirm", FormConfirmController);
    });

    describe.each([true, false])("Turbo loaded: %s", (turbo) => {
      let stopTurbo = () => {};

      beforeEach(() => {
        if (turbo) stopTurbo = simulateTurbo();
      });

      afterEach(() => stopTurbo());

      it.each(Object.keys(layouts))(
        "%s: Cancel keeps the guard, Proceed clears it",
        async (layout) => {
          await setup(layouts[layout]);
          const formEl = document.querySelector("form");
          const save = formEl.querySelector('button[type="submit"]');
          // jsdom can't navigate. Added after connect(), so it runs after
          // the controller's own window listener.
          const stopNavigation = (event) => event.preventDefault();
          window.addEventListener("submit", stopNavigation);
          document
            .getElementById("title")
            .dispatchEvent(new Event("input", { bubbles: true }));

          save.click();
          document.getElementById("cancel").click();
          expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

          save.click();
          document.getElementById("proceed").click();
          window.removeEventListener("submit", stopNavigation);
          expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
        },
      );
    });
  });

  it("warns once when the controller isn't on a <form>", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await setup(`<div data-controller="unsaved-changes"><form></form></div>`);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("[unsaved-changes]");
    warn.mockRestore();
  });

  it("doesn't warn on a <form>", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await setup(FORM_HTML);

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("confirms before a Turbo visit when dirty, allowing the visit on confirm", async () => {
    await setup(FORM_HTML);
    const input = document.getElementById("title");
    input.dispatchEvent(new Event("input", { bubbles: true }));

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const event = new Event("turbo:before-visit", { cancelable: true });
    document.dispatchEvent(event);

    expect(confirmSpy).toHaveBeenCalledWith("Discard your edits?");
    expect(event.defaultPrevented).toBe(false);

    confirmSpy.mockRestore();
  });

  it("cancels a Turbo visit when dirty and the user declines", async () => {
    await setup(FORM_HTML);
    const input = document.getElementById("title");
    input.dispatchEvent(new Event("input", { bubbles: true }));

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const event = new Event("turbo:before-visit", { cancelable: true });
    document.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);

    confirmSpy.mockRestore();
  });

  it("does not confirm a Turbo visit when not dirty", async () => {
    await setup(FORM_HTML);

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const event = new Event("turbo:before-visit", { cancelable: true });
    document.dispatchEvent(event);

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);

    confirmSpy.mockRestore();
  });

  it("does not re-prompt a second dirty instance once an earlier one already cancelled the visit", async () => {
    await setup(`
      <form data-controller="unsaved-changes" data-unsaved-changes-message-value="Discard A?">
        <input id="title-a" type="text" name="title" />
      </form>
      <form data-controller="unsaved-changes" data-unsaved-changes-message-value="Discard B?">
        <input id="title-b" type="text" name="title" />
      </form>
    `);
    document
      .getElementById("title-a")
      .dispatchEvent(new Event("input", { bubbles: true }));
    document
      .getElementById("title-b")
      .dispatchEvent(new Event("input", { bubbles: true }));

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const event = new Event("turbo:before-visit", { cancelable: true });
    document.dispatchEvent(event);

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);

    confirmSpy.mockRestore();
  });

  it("supports manually marking dirty/clean via public actions", async () => {
    await setup(FORM_HTML);
    const element = document.querySelector(
      '[data-controller="unsaved-changes"]',
    );
    const controller = application.getControllerForElementAndIdentifier(
      element,
      "unsaved-changes",
    );

    controller.markDirty();
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    controller.markClean();
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
  });

  it("removes its listeners on disconnect", async () => {
    await setup(FORM_HTML);
    const input = document.getElementById("title");
    input.dispatchEvent(new Event("input", { bubbles: true }));

    document.querySelector("form").remove();
    await tick();

    const event = dispatchBeforeUnload();
    expect(event.defaultPrevented).toBe(false);
  });

  it("removes its window submit listener on disconnect", async () => {
    await setup(FORM_HTML);
    const form = document.querySelector("form");
    const controller = application.getControllerForElementAndIdentifier(
      form,
      "unsaved-changes",
    );
    const markClean = vi.spyOn(controller, "markClean");

    // Disconnect but keep the form attached: a detached form's submit never
    // reaches window, so removing it would pass even with a leaked listener.
    form.removeAttribute("data-controller");
    await tick();
    dispatchSubmit(form);

    expect(markClean).not.toHaveBeenCalled();
  });

  describe("accessibility", () => {
    it("has no violations in the default usage example", async () => {
      await setup(FORM_HTML);

      const violations = await getA11yViolations(
        document.querySelector("form"),
      );

      expect(violations).toEqual([]);
    });

    it("has no violations after a change is made", async () => {
      await setup(FORM_HTML);
      const input = document.getElementById("title");
      input.dispatchEvent(new Event("input", { bubbles: true }));

      const violations = await getA11yViolations(
        document.querySelector("form"),
      );

      expect(violations).toEqual([]);
    });
  });
});
