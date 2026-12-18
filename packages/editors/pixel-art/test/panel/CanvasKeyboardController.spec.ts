// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  beforeEach,
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  isApplePlatform,
  KeyBindingSettings
} from "@jolly-pixel/controls";

// Import Internal Dependencies
import {
  CANVAS_HOVER_CHANGE_EVENT,
  CanvasKeyboardController,
  type CanvasHoverChangeDetail
} from "../../src/panel/CanvasKeyboardController.ts";
import { PIXEL_ART_KEY_BINDINGS } from "../../src/keybindings/PixelArtKeyBindings.ts";
import {
  FakeShortcuts,
  StubHost,
  press
} from "./fixtures/keyboard.ts";

// CONSTANTS
const kMod: KeyboardEventInit = isApplePlatform() ?
  { metaKey: true } :
  { ctrlKey: true };

describe("CanvasKeyboardController", () => {
  let active: FakeShortcuts | null;
  let claimed: boolean;
  let host: StubHost;
  let controller: CanvasKeyboardController;
  let steps: number[];
  let tools: string[];

  beforeEach(() => {
    active = new FakeShortcuts();
    claimed = false;
    host = new StubHost();
    steps = [];
    tools = [];
    controller = new CanvasKeyboardController(host, () => active, {
      guard: {
        blocks: () => claimed
      },
      stepPalette: (offset) => steps.push(offset) > 0,
      switchTool: (mode) => tools.push(mode) > 0,
      armPicker: () => tools.push("pick") > 0
    });
    controller.hostConnected();
    controller.hover(true);
  });

  afterEach(() => {
    controller.hostDisconnected();
    document.body.replaceChildren();
  });

  test("routes the default chords to the canvas shortcuts and the palette", () => {
    const shortcuts = active;
    assert.ok(shortcuts);

    press("keydown", { key: "z", code: "KeyZ", ...kMod });
    press("keydown", { key: "Z", code: "KeyZ", shiftKey: true, ...kMod });
    press("keydown", { key: "R", code: "KeyR", shiftKey: true });
    press("keydown", { key: "h", code: "KeyH" });
    press("keydown", { key: "Delete", code: "Delete" });
    press("keydown", { key: "]", code: "BracketRight" });
    press("keydown", { key: "[", code: "BracketLeft" });

    assert.deepEqual(shortcuts.calls, [
      "undo",
      "redo",
      "rotate:ccw",
      "flipHorizontal",
      "delete"
    ]);
    assert.deepEqual(steps, [1, -1]);
  });

  test("letters switch the tool, without repeating while held", () => {
    for (const key of ["p", "b", "i", "e", "g", "m", "u"]) {
      const code = `Key${key.toUpperCase()}`;
      press("keydown", { key, code });
      press("keydown", { key, code, repeat: true });
      press("keyup", { key, code });
    }

    assert.deepEqual(tools, [
      "move",
      "paint",
      "pick",
      "erase",
      "fill",
      "select",
      "uv"
    ]);
  });

  test("a letter chord follows the printed letter, not the key position", () => {
    const shortcuts = active;
    assert.ok(shortcuts);

    press("keydown", { key: "z", code: "KeyW", ...kMod });

    assert.deepEqual(shortcuts.calls, ["undo"]);
  });

  test("an unhandled shortcut keeps the browser default", () => {
    assert.ok(active);
    active.handles = false;

    const handled = press("keydown", { key: "c", code: "KeyC", ...kMod });
    const ignored = press("keydown", { key: "F5", code: "F5" });

    assert.equal(handled.defaultPrevented, false);
    assert.equal(ignored.defaultPrevented, false);
  });

  test("hover() reports the change on the host", () => {
    const reported: boolean[] = [];
    host.addEventListener(CANVAS_HOVER_CHANGE_EVENT, (event) => {
      if (event instanceof CustomEvent) {
        const detail: CanvasHoverChangeDetail = event.detail;
        reported.push(detail.hovering);
      }
    });

    controller.hover(false);
    controller.hover(true);

    assert.deepEqual(reported, [false, true]);
  });

  test("ignores keys while the pointer is off the canvas", () => {
    controller.hover(false);

    press("keydown", { key: "z", code: "KeyZ", ...kMod });
    press("keydown", { key: " ", code: "Space" });

    assert.ok(active);
    assert.deepEqual(active.calls, []);
    assert.equal(active.panHeld, false);
  });

  test("ignores keys claimed by an input layer", () => {
    claimed = true;

    press("keydown", { key: "z", code: "KeyZ", ...kMod });

    assert.ok(active);
    assert.deepEqual(active.calls, []);
  });

  test("ignores keys typed in a text field but not on a slider", () => {
    const text = document.createElement("input");
    const range = document.createElement("input");
    range.type = "range";
    document.body.append(text, range);

    press("keydown", { key: "z", code: "KeyZ", ...kMod }, text);
    press("keydown", { key: "z", code: "KeyZ", ...kMod }, range);

    assert.ok(active);
    assert.deepEqual(active.calls, ["undo"]);
  });

  test("Space holds the pan modifier and suppresses page scrolling", () => {
    const shortcuts = active;
    assert.ok(shortcuts);

    const keydown = press("keydown", { key: " ", code: "Space" });
    assert.equal(keydown.defaultPrevented, true);
    assert.equal(shortcuts.panHeld, true);

    controller.hover(false);
    press("keyup", { key: " ", code: "Space" });
    assert.equal(shortcuts.panHeld, false);
  });

  test("Shift holds the line modifier on the canvas that saw it pressed", () => {
    const first = active;
    assert.ok(first);

    press("keydown", { key: "Shift", code: "ShiftLeft", shiftKey: true });
    active = new FakeShortcuts();
    press("keyup", { key: "Shift", code: "ShiftLeft" });

    assert.equal(first.lineHeld, false);
    assert.deepEqual(active.calls, []);
  });

  test("Alt holds the snap bypass and the picker without reaching the browser menu", () => {
    const shortcuts = active;
    assert.ok(shortcuts);

    const keydown = press("keydown", { key: "Alt", code: "AltLeft", altKey: true });
    assert.equal(keydown.defaultPrevented, true);
    assert.equal(shortcuts.snapBypassHeld, true);
    assert.equal(shortcuts.pickHeld, true);

    const keyup = press("keyup", { key: "Alt", code: "AltLeft" });
    assert.equal(keyup.defaultPrevented, true);
    assert.equal(shortcuts.snapBypassHeld, false);
    assert.equal(shortcuts.pickHeld, false);
  });

  test("follows new key binding settings and their rebinds", () => {
    controller.keyBindings = new KeyBindingSettings({
      defaults: PIXEL_ART_KEY_BINDINGS,
      overrides: {
        undo: "Mod+u"
      }
    });
    press("keydown", { key: "z", code: "KeyZ", ...kMod });
    press("keydown", { key: "u", code: "KeyU", ...kMod });

    controller.keyBindings.assign("undo", ["Mod+j"]);
    press("keydown", { key: "u", code: "KeyU", ...kMod });
    press("keydown", { key: "j", code: "KeyJ", ...kMod });

    assert.ok(active);
    assert.deepEqual(active.calls, ["undo", "undo"]);
  });

  test("labels follow new key binding settings and refresh the host", () => {
    const before = host.updateCount;
    assert.equal(controller.labels.label("Fill", "toolFill"), "Fill (G)");

    controller.keyBindings = new KeyBindingSettings({
      defaults: PIXEL_ART_KEY_BINDINGS,
      overrides: { toolFill: "f" }
    });

    assert.equal(controller.labels.label("Fill", "toolFill"), "Fill (F)");
    assert.equal(host.updateCount, before + 1);
  });

  test("does nothing without an active canvas", () => {
    active = null;

    const event = press("keydown", { key: "z", code: "KeyZ", ...kMod });

    assert.equal(event.defaultPrevented, false);
  });

  test("stops listening and releases held modifiers on disconnect", () => {
    const shortcuts = active;
    assert.ok(shortcuts);
    press("keydown", { key: " ", code: "Space" });

    controller.hostDisconnected();
    press("keydown", { key: "z", code: "KeyZ", ...kMod });
    controller.hostConnected();

    assert.equal(shortcuts.panHeld, false);
    assert.deepEqual(shortcuts.calls, []);
  });
});
