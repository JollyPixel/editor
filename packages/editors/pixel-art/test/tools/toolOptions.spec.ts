// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  applyToolOption,
  readToolOptions,
  switchTool
} from "../../src/tools/toolOptions.ts";
import { makeToolCanvas } from "./fixtures/toolCanvas.ts";

describe("UI.toolOptions", () => {
  test("an option switches to the mode it belongs to", () => {
    const { state, canvas } = makeToolCanvas("move");

    applyToolOption(canvas, {
      name: "fillUvClip",
      value: true
    });

    assert.equal(state.mode, "fill");
    assert.deepEqual(readToolOptions(canvas), {
      pickColor: false,
      fillGlobal: false,
      fillUvClip: true,
      selectShape: false
    });
  });

  test("arming the eyedropper switches to Paint mode", () => {
    const { state, canvas } = makeToolCanvas("select");

    applyToolOption(canvas, {
      name: "pickColor",
      value: true
    });

    assert.equal(state.mode, "paint");
    assert.equal(state.tools.brush.pickArmed, true);
  });

  for (const [mode, option] of [
    ["fill", "fillGlobal"],
    ["select", "selectShape"]
  ] as const) {
    test(`switchTool() enters ${mode} first, then cycles ${option}`, () => {
      const { state, canvas } = makeToolCanvas("paint");

      const variants = [1, 2, 3].map(() => {
        switchTool(canvas, mode);

        return readToolOptions(canvas)[option];
      });

      assert.equal(state.mode, mode);
      assert.deepEqual(variants, [false, true, false]);
    });
  }

  test("switchTool() on the active Paint tool disarms the eyedropper", () => {
    const { state, canvas } = makeToolCanvas("paint");
    applyToolOption(canvas, {
      name: "pickColor",
      value: true
    });

    switchTool(canvas, "paint");
    assert.equal(state.tools.brush.pickArmed, false);

    switchTool(canvas, "paint");

    assert.equal(state.tools.brush.pickArmed, false);
  });
});
