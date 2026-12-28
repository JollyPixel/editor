// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { render } from "lit";
import { Emitter } from "@openally/emitt";
import type {
  ClipboardOperationResult,
  PixelArtCanvas
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { SelectToolbarController } from "../../src/tools/SelectToolbarController.ts";
import type { TextureSetEvents } from "../../src/textures/TextureSet.ts";
import { createHost } from "../fixtures/host.ts";
import { mockWindowTimers } from "../fixtures/timers.ts";

// CONSTANTS
const kNothingSelected = [
  "Paste image"
];
const kEverything = [
  "Copy selection",
  "Paste image",
  "Rotate clockwise",
  "Flip horizontal",
  "Flip vertical",
  "Delete selection"
];

function open() {
  const calls: string[] = [];
  const copied = Promise.withResolvers<void>();
  const select = {
    hasSelection: false,
    rotate: () => calls.push("rotate"),
    flipHorizontal: () => calls.push("horizontal"),
    flipVertical: () => calls.push("vertical"),
    delete: () => calls.push("delete")
  };
  const canvas = {
    pixelsReadOnly: false,
    tools: { select },
    copySelection: () => {
      calls.push("copy");

      return copied.promise;
    },
    pasteClipboard: async() => calls.push("paste")
  };
  const session = {
    active: canvas as unknown as PixelArtCanvas | null
  };
  const host = createHost();
  const events = new Emitter<TextureSetEvents>();
  const controller = new SelectToolbarController(host, () => session.active, events);
  const container = document.createElement("div");

  function buttons(): HTMLButtonElement[] {
    render(controller.render(true), container);

    return [...container.querySelectorAll("button")];
  }

  return {
    session,
    canvas,
    select,
    calls,
    copied,
    host,
    events,
    controller,
    buttons,
    enabled: () => buttons()
      .filter((button) => !button.disabled)
      .map((button) => button.getAttribute("aria-label")),
    status(): string | null | undefined {
      buttons();

      return container.querySelector("[aria-live='polite']")?.textContent;
    }
  };
}

describe("SelectToolbarController", () => {
  test("enables each action from the selection and pixel access read at render time", () => {
    const { session, canvas, select, controller, buttons, enabled } = open();
    const container = document.createElement("div");
    render(controller.render(false), container);
    assert.equal(container.querySelector("button"), null, "outside Select mode");

    assert.deepEqual(
      buttons().map((button) => button.getAttribute("aria-label")),
      kEverything
    );
    assert.deepEqual(enabled(), kNothingSelected);

    select.hasSelection = true;
    assert.deepEqual(enabled(), kEverything);
    canvas.pixelsReadOnly = true;
    assert.deepEqual(enabled(), ["Copy selection"]);
    session.active = null;
    assert.deepEqual(enabled(), kNothingSelected);
  });

  test("dispatches actions and blocks repeated clipboard work while pending", async() => {
    const { select, calls, copied, controller, buttons, enabled } = open();
    select.hasSelection = true;

    const firstCopy = controller.copy();
    await controller.copy();
    await controller.paste();
    assert.deepEqual(calls, ["copy"]);
    assert.deepEqual(enabled(), kEverything.slice(2));
    copied.resolve();
    await firstCopy;

    for (const button of buttons().slice(1)) {
      button.click();
    }
    assert.deepEqual(calls, ["copy", "paste", "rotate", "horizontal", "vertical", "delete"]);
  });

  test("announces clipboard results, except a plain paste", (t) => {
    const { host, events, status } = open();
    t.after(() => host.disconnect());
    const results: [ClipboardOperationResult["code"], string][] = [
      ["pasted", ""],
      ["copied", "Copied"],
      ["copied-internal-only", "Copied inside JollyPixel only"],
      ["no-image", "Clipboard does not contain an image"],
      ["access-denied", "Clipboard access denied"],
      ["image-empty", "Image contains no visible pixels"],
      ["image-too-large", "Image exceeds the maximum texture size of 64×64"],
      ["decode-failed", "Could not decode the clipboard image"],
      ["paste-failed", "Could not place the pasted image"]
    ];

    for (const [code, message] of results) {
      events.emit("clipboard-result", {
        operation: "paste",
        code,
        maxSize: 64
      } as ClipboardOperationResult);
      assert.equal(status(), message, code);
    }
  });

  test("clears the status on mode exit, texture change, disconnection or after a delay", (t) => {
    const elapse = mockWindowTimers(t);
    const { host, events, status } = open();
    function announce(): void {
      events.emit("clipboard-result", {
        operation: "copy",
        code: "copied"
      });
      assert.equal(status(), "Copied");
    }

    announce();
    events.emit("mode-change", "select");
    assert.equal(status(), "Copied");
    events.emit("mode-change", "paint");
    assert.equal(status(), "");

    for (const clear of [
      () => events.emit("active-change"),
      () => host.disconnect(),
      () => {
        elapse(2_000);
        announce();
        elapse(2_999);
        assert.equal(status(), "Copied");
        elapse(1);
      }
    ]) {
      announce();
      clear();
      assert.equal(status(), "");
    }
  });
});
