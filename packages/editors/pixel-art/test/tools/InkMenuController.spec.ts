// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { render } from "lit";

// Import Internal Dependencies
import { InkMenuController } from "../../src/tools/InkMenuController.ts";
import { FakeCanvas } from "../fixtures/canvas.ts";
import { createHost } from "../fixtures/host.ts";

describe("InkMenuController", () => {
  test("picking an ink sets the brush ink and moves the check to it", () => {
    const host = createHost();
    const canvas = new FakeCanvas();
    const controller = new InkMenuController(host);
    function shown(): (string | null | undefined)[] {
      render(controller.render(canvas.asCanvas()), host.renderRoot);

      return [
        host.renderRoot.querySelector("[part=ink-button]")?.getAttribute("aria-label"),
        ...[...host.renderRoot.querySelectorAll(
          "[part=ink-option][aria-checked=true] .ink-option-label"
        )].map((label) => label.textContent)
      ];
    }

    assert.deepEqual(shown(), ["Brush ink: Blend", "Blend"]);
    assert.deepEqual(
      [...host.renderRoot.querySelectorAll(".ink-option-label")].map((label) => label.textContent),
      ["Blend", "Replace", "Lock alpha"]
    );
    host.renderRoot
      .querySelectorAll<HTMLButtonElement>("[part=ink-option]")[2]
      .click();
    assert.equal(canvas.brush.ink, "lock-alpha");
    assert.deepEqual(shown(), ["Brush ink: Lock alpha", "Lock alpha"]);
  });
});
