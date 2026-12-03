import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Application } from "@hotwired/stimulus";
import CooldownController from "./cooldown_controller";
import { getA11yViolations } from "../../test/axe";

describe("CooldownController", () => {
  let application;

  beforeEach(() => {
    vi.useFakeTimers();
    application = Application.start();
    application.register("cooldown", CooldownController);
  });

  afterEach(async () => {
    document.body.innerHTML = "";
    if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
    application.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function setup(html) {
    document.body.innerHTML = html;
    await vi.advanceTimersByTimeAsync(0);
  }

  const fixture = (attrs = "") => `
    <div data-controller="cooldown" ${attrs}>
      <button type="button" data-cooldown-target="button" data-action="click->cooldown#start">
        Resend code <span data-cooldown-target="countdown" hidden></span>
      </button>
      <p data-cooldown-target="status"></p>
    </div>
  `;

  const button = () => document.querySelector("button");
  const countdown = () => document.querySelector("span");
  const status = () => document.querySelector("p");

  it("starts available when seconds is 0 or missing", async () => {
    await setup(fixture());
    expect(button().hasAttribute("aria-disabled")).toBe(false);
    expect(countdown().hidden).toBe(true);
    expect(countdown().textContent).toBe("");
  });

  it("counts down from a server-rendered seconds value, then becomes available", async () => {
    await setup(fixture(`data-cooldown-seconds-value="3"`));
    expect(button().getAttribute("aria-disabled")).toBe("true");
    expect(countdown().hidden).toBe(false);
    expect(countdown().textContent).toBe("(3s)");

    await vi.advanceTimersByTimeAsync(1000);
    expect(countdown().textContent).toBe("(2s)");

    await vi.advanceTimersByTimeAsync(2000);
    expect(button().hasAttribute("aria-disabled")).toBe(false);
    expect(countdown().hidden).toBe(true);
    expect(countdown().textContent).toBe("");
  });

  it("rounds fractional seconds up", async () => {
    await setup(fixture(`data-cooldown-seconds-value="2.5"`));
    expect(countdown().textContent).toBe("(3s)");
    await vi.advanceTimersByTimeAsync(2500);
    expect(button().hasAttribute("aria-disabled")).toBe(false);
  });

  it("uses the format value for the countdown text", async () => {
    await setup(
      fixture(
        `data-cooldown-seconds-value="5" data-cooldown-format-value="in {seconds} seconds"`,
      ),
    );
    expect(countdown().textContent).toBe("in 5 seconds");
  });

  it("ends on time even when interval ticks are delayed", async () => {
    await setup(fixture(`data-cooldown-seconds-value="10"`));
    // A throttled background tab: the clock moves on without the ticks.
    vi.setSystemTime(Date.now() + 9500);
    await vi.advanceTimersByTimeAsync(1000);
    expect(button().hasAttribute("aria-disabled")).toBe(false);
  });

  it("treats negative or non-numeric seconds as available", async () => {
    await setup(fixture(`data-cooldown-seconds-value="-4"`));
    expect(button().hasAttribute("aria-disabled")).toBe(false);

    document.body.innerHTML = "";
    await setup(fixture(`data-cooldown-seconds-value="soon"`));
    expect(button().hasAttribute("aria-disabled")).toBe(false);
    expect(countdown().hidden).toBe(true);
  });

  describe("start", () => {
    it("starts a cooldown of duration seconds, synchronously", async () => {
      await setup(fixture(`data-cooldown-duration-value="30"`));
      button().click();
      expect(button().getAttribute("aria-disabled")).toBe("true");
      expect(countdown().textContent).toBe("(30s)");
    });

    it("falls back to the seconds value when there's no duration", async () => {
      await setup(fixture(`data-cooldown-seconds-value="2"`));
      await vi.advanceTimersByTimeAsync(2000);
      button().click();
      expect(countdown().textContent).toBe("(2s)");
    });

    it("warns and does nothing with no positive duration or seconds", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      await setup(fixture());
      button().click();
      expect(warn).toHaveBeenCalledOnce();
      expect(button().hasAttribute("aria-disabled")).toBe(false);
    });

    it("restarts a running countdown from the full duration", async () => {
      await setup(fixture(`data-cooldown-duration-value="5"`));
      button().click();
      await vi.advanceTimersByTimeAsync(3000);
      expect(countdown().textContent).toBe("(2s)");

      application
        .getControllerForElementAndIdentifier(
          document.querySelector("[data-controller]"),
          "cooldown",
        )
        .start();
      expect(countdown().textContent).toBe("(5s)");
    });
  });

  describe("clicks during the cooldown", () => {
    it("are blocked before they reach the button's actions or a form", async () => {
      await setup(`
        <form data-controller="cooldown" data-cooldown-seconds-value="5">
          <button data-cooldown-target="button" data-action="click->cooldown#start">
            Resend code <span data-cooldown-target="countdown" hidden></span>
          </button>
        </form>
      `);
      const submit = vi.fn((event) => event.preventDefault());
      document.querySelector("form").addEventListener("submit", submit);

      await vi.advanceTimersByTimeAsync(2000);
      button().querySelector("span").click();
      expect(submit).not.toHaveBeenCalled();
      // start didn't run, so the countdown wasn't reset to 5.
      expect(countdown().textContent).toBe("(3s)");

      await vi.advanceTimersByTimeAsync(3000);
      button().click();
      expect(submit).toHaveBeenCalledOnce();
    });

    it("leave clicks elsewhere in the controller alone", async () => {
      await setup(`
        <div data-controller="cooldown" data-cooldown-seconds-value="5">
          <button data-cooldown-target="button">Resend code</button>
          <a href="#help">Help</a>
        </div>
      `);
      const link = document.querySelector("a");
      const clicked = vi.fn();
      link.addEventListener("click", clicked);
      link.click();
      expect(clicked).toHaveBeenCalledOnce();
    });
  });

  describe("status", () => {
    it("announces the ready message when a countdown ends, not on connect", async () => {
      await setup(
        fixture(
          `data-cooldown-seconds-value="0" data-cooldown-ready-message-value="You can request a new code now."`,
        ),
      );
      expect(status().textContent).toBe("");

      document.body.innerHTML = "";
      await setup(
        fixture(
          `data-cooldown-seconds-value="1" data-cooldown-ready-message-value="You can request a new code now."`,
        ),
      );
      expect(status().textContent).toBe("");
      await vi.advanceTimersByTimeAsync(1000);
      expect(status().textContent).toBe("You can request a new code now.");
    });

    it("clears the message on start, so the next one is announced again", async () => {
      await setup(
        fixture(
          `data-cooldown-seconds-value="1" data-cooldown-ready-message-value="Ready."`,
        ),
      );
      await vi.advanceTimersByTimeAsync(1000);
      button().click();
      expect(status().textContent).toBe("");
    });

    it("adds role=status only when the author set neither role nor aria-live", async () => {
      await setup(fixture());
      expect(status().getAttribute("role")).toBe("status");

      document.body.innerHTML = "";
      await setup(`
        <div data-controller="cooldown">
          <p data-cooldown-target="status" aria-live="assertive"></p>
        </div>
      `);
      expect(status().hasAttribute("role")).toBe(false);
    });
  });

  describe("lifecycle", () => {
    it("restarts from a new server-rendered value, as after a Turbo morph", async () => {
      await setup(fixture(`data-cooldown-seconds-value="10"`));
      document
        .querySelector("[data-controller]")
        .setAttribute("data-cooldown-seconds-value", "4");
      await vi.advanceTimersByTimeAsync(0);
      expect(countdown().textContent).toBe("(4s)");
    });

    it("resumes when the element is moved mid-countdown", async () => {
      await setup(
        fixture(`data-cooldown-seconds-value="3"`) +
          `<div id="elsewhere"></div>`,
      );
      await vi.advanceTimersByTimeAsync(1000);

      document
        .getElementById("elsewhere")
        .append(document.querySelector("[data-controller]"));
      await vi.advanceTimersByTimeAsync(0);
      expect(countdown().textContent).toBe("(2s)");
      expect(vi.getTimerCount()).toBe(1);

      await vi.advanceTimersByTimeAsync(2000);
      expect(button().hasAttribute("aria-disabled")).toBe(false);
      expect(countdown().hidden).toBe(true);
    });

    it("clears a ready message left over when a new value restarts it", async () => {
      await setup(
        fixture(
          `data-cooldown-seconds-value="1" data-cooldown-ready-message-value="Ready."`,
        ),
      );
      await vi.advanceTimersByTimeAsync(1000);
      expect(status().textContent).toBe("Ready.");

      document
        .querySelector("[data-controller]")
        .setAttribute("data-cooldown-seconds-value", "5");
      await vi.advanceTimersByTimeAsync(0);
      expect(status().textContent).toBe("");
    });

    it("leaves an aria-disabled the author set when there's no cooldown", async () => {
      await setup(`
        <div data-controller="cooldown">
          <button data-cooldown-target="button" aria-disabled="true">Resend code</button>
        </div>
      `);
      expect(button().getAttribute("aria-disabled")).toBe("true");
    });

    it("clears its timer on disconnect", async () => {
      await setup(fixture(`data-cooldown-seconds-value="10"`));
      document.body.innerHTML = "";
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("keeps working without optional targets", async () => {
      await setup(`
        <div data-controller="cooldown" data-cooldown-seconds-value="1">
          <button data-cooldown-target="button">Resend code</button>
        </div>
      `);
      expect(button().getAttribute("aria-disabled")).toBe("true");
      await vi.advanceTimersByTimeAsync(1000);
      expect(button().hasAttribute("aria-disabled")).toBe(false);
    });
  });

  describe("accessibility", () => {
    // Keep the fixture inside the wrapper identical to the README's HTML example.
    const example = `
      <div id="example">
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
      </div>
    `;

    it("has no detectable accessibility violations during the cooldown", async () => {
      await setup(example);
      expect(button().getAttribute("aria-disabled")).toBe("true");
      vi.useRealTimers();
      expect(
        await getA11yViolations(document.getElementById("example")),
      ).toEqual([]);
    });

    it("has no detectable accessibility violations once available", async () => {
      await setup(example);
      await vi.advanceTimersByTimeAsync(30000);
      expect(status().textContent).toBe("You can request a new code now.");
      vi.useRealTimers();
      expect(
        await getA11yViolations(document.getElementById("example")),
      ).toEqual([]);
    });
  });
});
