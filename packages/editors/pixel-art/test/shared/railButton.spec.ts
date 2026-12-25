// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  html,
  render
} from "lit";

// Import Internal Dependencies
import {
  renderRailButton,
  type RailButtonOptions
} from "../../src/shared/railButton.ts";

function renderButton(
  options: Partial<RailButtonOptions> = {}
): HTMLButtonElement {
  const container = document.createElement("div");
  render(renderRailButton({
    part: "undo-button",
    label: "Undo",
    icon: "undo",
    onClick: () => undefined,
    ...options
  }), container);
  const button = container.querySelector("button");
  assert.ok(button);

  return button;
}

describe("renderRailButton", () => {
  test("by default uses the label as tooltip and shows no state, count or text", () => {
    const button = renderButton({ count: 0 });

    assert.equal(button.className.trim(), "rail-btn");
    assert.equal(button.getAttribute("part"), "undo-button");
    assert.equal(button.getAttribute("aria-label"), "Undo");
    assert.equal(button.hasAttribute("aria-pressed"), false);
    assert.equal(button.disabled, false);
    assert.equal(button.querySelector(".tooltip")?.textContent, "Undo");
    assert.equal(button.querySelector(".rail-count, .rail-text"), null);
  });

  test("shows a pressed state, tooltip, count and text without changing the accessible name", () => {
    const button = renderButton({
      tooltip: "Undo the last edit",
      pressed: true,
      count: 3,
      text: "90°"
    });

    assert.ok(button.classList.contains("active"));
    assert.ok(button.classList.contains("has-text"));
    assert.equal(button.getAttribute("aria-label"), "Undo");
    assert.equal(button.getAttribute("aria-pressed"), "true");
    assert.deepEqual(
      [".tooltip", ".rail-count", ".rail-text"].map(
        (selector) => button.querySelector(selector)?.textContent
      ),
      ["Undo the last edit", "3", "90°"]
    );
  });

  test("accepts a template icon and forwards clicks unless disabled", () => {
    let clicks = 0;
    function onClick(): void {
      clicks++;
    }
    const enabled = renderButton({
      icon: html`<span class="custom-icon"></span>`,
      onClick
    });

    enabled.click();
    renderButton({ disabled: true, onClick }).click();

    assert.ok(enabled.querySelector(".custom-icon"));
    assert.equal(clicks, 1);
  });
});
