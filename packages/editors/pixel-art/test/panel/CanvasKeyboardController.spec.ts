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
import type { CanvasShortcuts } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  CANVAS_HOVER_CHANGE_EVENT,
  CanvasKeyboardController
} from "../../src/panel/CanvasKeyboardController.ts";
import { PIXEL_ART_KEY_BINDINGS } from "../../src/keybindings/PixelArtKeyBindings.ts";
import {
  createHost,
  type TestHost
} from "../fixtures/host.ts";

// CONSTANTS
const kMod: KeyboardEventInit = isApplePlatform() ?
  { metaKey: true } :
  { ctrlKey: true };

class FakeShortcuts implements CanvasShortcuts {
  readonly calls: string[] = [];
  handles = true;
  panHeld = false;
  lineHeld = false;
  snapBypassHeld = false;
  pickHeld = false;
  readonly selectAll = () => this.#record("selectAll");
  readonly copy = () => this.#record("copy");
  readonly paste = () => this.#record("paste");
  readonly delete = () => this.#record("delete");
  readonly undo = () => this.#record("undo");
  readonly redo = () => this.#record("redo");
  readonly rotate = (direction: string) => this.#record(`rotate:${direction}`);
  readonly flipHorizontal = () => this.#record("flipHorizontal");
  readonly flipVertical = () => this.#record("flipVertical");

  #record(
    name: string
  ): boolean {
    this.calls.push(name);

    return this.handles;
  }
}

function send(
  type: "keydown" | "keyup",
  key: string,
  init: KeyboardEventInit = {},
  target: EventTarget = document
): KeyboardEvent {
  const event = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    key,
    code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key,
    ...init
  });
  target.dispatchEvent(event);

  return event;
}

describe("CanvasKeyboardController", () => {
  let shortcuts: FakeShortcuts;
  let active: FakeShortcuts | null;
  let claimed: boolean;
  let host: TestHost;
  let controller: CanvasKeyboardController;
  let actions: (string | number)[];

  beforeEach(() => {
    shortcuts = new FakeShortcuts();
    active = shortcuts;
    claimed = false;
    host = createHost();
    actions = [];
    controller = new CanvasKeyboardController(host, () => active, {
      guard: {
        blocks: () => claimed
      },
      stepPalette: (offset) => actions.push(offset) > 0,
      switchTool: (mode) => actions.push(mode) > 0,
      armPicker: () => actions.push("pick") > 0
    });
    host.connect();
    controller.hover(true);
  });

  afterEach(() => {
    host.disconnect();
    document.body.replaceChildren();
  });

  test("routes the default chords to the canvas shortcuts and the palette", () => {
    const chords: [string, KeyboardEventInit][] = [
      ["a", kMod],
      ["c", kMod],
      ["v", kMod],
      ["z", kMod],
      ["Z", { shiftKey: true, ...kMod }],
      ["R", { shiftKey: true }],
      ["r", {}],
      ["h", {}],
      ["v", {}],
      ["Delete", {}],
      ["]", { code: "BracketRight" }],
      ["[", { code: "BracketLeft" }]
    ];
    for (const [key, init] of chords) {
      assert.equal(send("keydown", key, init).defaultPrevented, true, key);
    }

    assert.deepEqual(shortcuts.calls, [
      "selectAll",
      "copy",
      "paste",
      "undo",
      "redo",
      "rotate:ccw",
      "rotate:cw",
      "flipHorizontal",
      "flipVertical",
      "delete"
    ]);
    assert.deepEqual(actions, [1, -1]);
  });

  test("letters switch the tool, without repeating while held", () => {
    for (const key of ["p", "b", "i", "e", "g", "m", "u"]) {
      send("keydown", key);
      send("keydown", key, { repeat: true });
      send("keyup", key);
    }

    assert.deepEqual(actions, ["move", "paint", "pick", "erase", "fill", "select", "uv"]);
  });

  test("a letter chord follows the printed letter, not the key position", () => {
    send("keydown", "z", { code: "KeyW", ...kMod });

    assert.deepEqual(shortcuts.calls, ["undo"]);
  });

  test("a key nothing handles keeps the browser default", () => {
    shortcuts.handles = false;

    assert.equal(send("keydown", "c", kMod).defaultPrevented, false);
    assert.equal(send("keydown", "F5").defaultPrevented, false);
    active = null;
    for (const key of ["a", "c", "v", "z"]) {
      assert.equal(send("keydown", key, kMod).defaultPrevented, false, key);
    }
    assert.deepEqual(shortcuts.calls, ["copy"]);
  });

  test("reports hover changes on the host and ignores keys off the canvas", () => {
    const reported: boolean[] = [];
    host.addEventListener(CANVAS_HOVER_CHANGE_EVENT, (event) => {
      if (event instanceof CustomEvent) {
        reported.push(event.detail.hovering);
      }
    });

    controller.hover(false);
    send("keydown", "z", kMod);
    send("keydown", " ", { code: "Space" });
    assert.equal(shortcuts.panHeld, false);
    assert.deepEqual(shortcuts.calls, []);

    controller.hover(true);
    assert.deepEqual(reported, [false, true]);
  });

  test("ignores keys claimed by an input layer or typed in a text field, not on a slider", () => {
    const text = document.createElement("input");
    const range = document.createElement("input");
    range.type = "range";
    document.body.append(text, range);

    send("keydown", "z", kMod, text);
    claimed = true;
    send("keydown", "z", kMod);
    assert.deepEqual(shortcuts.calls, []);

    claimed = false;
    send("keydown", "z", kMod, range);
    assert.deepEqual(shortcuts.calls, ["undo"]);
  });

  test("Space and Alt hold their modifiers without reaching the browser, even once off the canvas", () => {
    function held(): boolean[] {
      return [shortcuts.panHeld, shortcuts.snapBypassHeld, shortcuts.pickHeld];
    }

    assert.equal(send("keydown", " ", { code: "Space" }).defaultPrevented, true);
    assert.deepEqual(held(), [true, false, false]);
    controller.hover(false);
    send("keyup", " ", { code: "Space" });
    assert.deepEqual(held(), [false, false, false]);

    controller.hover(true);
    assert.equal(send("keydown", "Alt", { code: "AltLeft", altKey: true }).defaultPrevented, true);
    assert.deepEqual(held(), [false, true, true]);
    assert.equal(send("keyup", "Alt", { code: "AltLeft" }).defaultPrevented, true);
    assert.deepEqual(held(), [false, false, false]);
  });

  test("Shift holds the line modifier on the canvas that saw it pressed", () => {
    send("keydown", "Shift", { code: "ShiftLeft", shiftKey: true });
    assert.equal(shortcuts.lineHeld, true);

    active = new FakeShortcuts();
    send("keyup", "Shift", { code: "ShiftLeft" });
    assert.equal(shortcuts.lineHeld, false);
    assert.deepEqual(active.calls, []);
  });

  test("follows new key binding settings, their rebinds and their labels", () => {
    const before = host.updateCount;
    assert.equal(controller.labels.label("Fill", "toolFill"), "Fill (G)");

    controller.keyBindings = new KeyBindingSettings({
      defaults: PIXEL_ART_KEY_BINDINGS,
      overrides: {
        undo: "Mod+u",
        toolFill: "f"
      }
    });
    assert.equal(controller.labels.label("Fill", "toolFill"), "Fill (F)");
    assert.equal(host.updateCount, before + 1);

    send("keydown", "z", kMod);
    assert.deepEqual(shortcuts.calls, []);
    send("keydown", "u", kMod);
    controller.keyBindings.assign("undo", ["Mod+j"]);
    send("keydown", "u", kMod);
    assert.deepEqual(shortcuts.calls, ["undo"]);
    send("keydown", "j", kMod);
    assert.deepEqual(shortcuts.calls, ["undo", "undo"]);
  });

  test("stops listening and releases held modifiers on disconnect", () => {
    send("keydown", " ", { code: "Space" });
    assert.equal(shortcuts.panHeld, true);

    host.disconnect();
    send("keydown", "z", kMod);

    assert.equal(shortcuts.panHeld, false);
    assert.deepEqual(shortcuts.calls, []);
  });
});
