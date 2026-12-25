// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ToolSettings,
  type ToolSettingsInit
} from "../../src/tools/ToolSettings.ts";
import { FakeCanvas } from "../fixtures/canvas.ts";

// CONSTANTS
const kInit: ToolSettingsInit = {
  mode: "paint",
  brushSize: 7,
  ink: "lock-alpha",
  options: {
    pickColor: true,
    fillGlobal: true,
    fillUvClip: true,
    selectShape: true
  },
  primary: {
    hex: "#123456",
    opacity: 0.5
  },
  secondary: {
    hex: "#abcdef",
    opacity: 1
  }
};

describe("UI.ToolSettings", () => {
  test("round-trips every setting between two canvases, unaffected by later edits", () => {
    const source = new FakeCanvas();
    const target = new FakeCanvas();
    source.mode = "move";
    target.mode = "move";
    new ToolSettings(kInit).applyTo(source.asCanvas());

    const captured = ToolSettings.capture(source.asCanvas());
    source.brush.size = 12;
    source.brush.primary.set("#ff0000", 0.25);
    captured.applyTo(target.asCanvas());

    assert.deepEqual({ ...ToolSettings.capture(target.asCanvas()) }, kInit);
  });

  test("keeps the eyedropper disarmed outside Paint mode", () => {
    const canvas = new FakeCanvas();

    new ToolSettings({
      ...kInit,
      mode: "fill"
    }).applyTo(canvas.asCanvas());

    assert.equal(canvas.mode, "fill");
    assert.equal(canvas.tools.brush.pickArmed, false);
  });

  test("copies its inputs and cannot be mutated", () => {
    const init = structuredClone(kInit);
    const settings = new ToolSettings(init);

    init.options.pickColor = false;
    init.primary.hex = "#000000";
    init.secondary.hex = "#000000";

    assert.deepEqual({ ...settings }, kInit);
    for (const part of [settings, settings.options, settings.primary, settings.secondary]) {
      assert.ok(Object.isFrozen(part));
    }
  });
});
