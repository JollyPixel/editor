// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  applyToolOption,
  DEFAULT_TOOL_OPTIONS,
  readToolOptions,
  switchTool,
  toolOptionsChanged
} from "../../src/tools/toolOptions.ts";
import { FakeCanvas } from "../fixtures/canvas.ts";

describe("UI.toolOptions", () => {
  test("an option switches to the mode it belongs to and changes nothing else", () => {
    for (const [name, mode] of [
      ["pickColor", "paint"],
      ["fillGlobal", "fill"],
      ["fillUvClip", "fill"],
      ["selectShape", "select"]
    ] as const) {
      const canvas = new FakeCanvas();
      canvas.mode = "move";

      applyToolOption(canvas.asCanvas(), { name, value: true });

      const options = readToolOptions(canvas.asCanvas());
      assert.equal(canvas.mode, mode, name);
      assert.deepEqual(options, { ...DEFAULT_TOOL_OPTIONS, [name]: true }, name);
      assert.ok(toolOptionsChanged(options, DEFAULT_TOOL_OPTIONS), name);
      assert.ok(toolOptionsChanged(options, undefined), name);
      assert.ok(!toolOptionsChanged(options, { ...options }), name);
    }
  });

  test("switchTool() enters a tool first, then cycles its variant, and only disarms the eyedropper", () => {
    for (const [mode, option, variants] of [
      ["fill", "fillGlobal", [false, true, false]],
      ["select", "selectShape", [false, true, false]],
      ["paint", "pickColor", [false, false, false]]
    ] as const) {
      const canvas = new FakeCanvas();
      canvas.mode = mode === "paint" ? "paint" : "move";
      canvas.tools.brush.pickArmed = mode === "paint";

      const cycled = variants.map(() => {
        switchTool(canvas.asCanvas(), mode);

        return readToolOptions(canvas.asCanvas())[option];
      });

      assert.equal(canvas.mode, mode);
      assert.deepEqual(cycled, variants, mode);
    }
  });
});
