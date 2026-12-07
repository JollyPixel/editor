// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ShaderPreviewSetup } from "#src/panes/shader/ShaderPreviewSetup.ts";

describe("ShaderPreviewSetup", () => {
  test("parses a stored setup", () => {
    const setup = ShaderPreviewSetup.parse(JSON.stringify({
      geometry: "torus",
      size: 4
    }));

    assert.equal(setup.geometry, "torus");
    assert.equal(setup.size, 4);
  });

  test("round-trips through JSON", () => {
    const setup = new ShaderPreviewSetup({
      geometry: "plane",
      size: 16
    });

    assert.ok(ShaderPreviewSetup.parse(JSON.stringify(setup)).equals(setup));
  });

  for (const text of [
    null,
    "",
    "not json",
    "[]",
    JSON.stringify({ geometry: "teapot", size: 1 }),
    JSON.stringify({ geometry: "box", size: 3 }),
    JSON.stringify({ geometry: "box" })
  ]) {
    test(`falls back to the default for ${JSON.stringify(text)}`, () => {
      assert.equal(ShaderPreviewSetup.parse(text), ShaderPreviewSetup.default);
    });
  }

  test("reshape and rescale return new setups", () => {
    const setup = ShaderPreviewSetup.default;
    const reshaped = setup.reshape("capsule");
    const rescaled = reshaped.rescale(8);

    assert.deepEqual(setup.toJSON(), { geometry: "sphere", size: 1 });
    assert.deepEqual(reshaped.toJSON(), { geometry: "capsule", size: 1 });
    assert.deepEqual(rescaled.toJSON(), { geometry: "capsule", size: 8 });
    assert.ok(Object.isFrozen(rescaled));
  });
});
