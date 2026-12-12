// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Transform } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ShaderPreviewSetup } from "#src/panes/shader/ShaderPreviewSetup.ts";

describe("ShaderPreviewSetup", () => {
  test("frames the preview from the actor before the first render and after resizing", () => {
    const transform = new Transform();
    transform.local.position = { x: 2, y: 1, z: 3 };
    transform.local.orientation = { x: 0, y: 1, z: 0, w: 0 };
    const setup = ShaderPreviewSetup.default;
    const initial = setup.rescale(4).cameraPose(transform, 1);

    assert.deepEqual(initial.position, { x: 8, y: 4, z: 12 });
    assert.deepEqual(initial.quaternion, { x: 0, y: 1, z: 0, w: 0 });

    transform.local.position = { x: -8, y: 4, z: 12 };
    const resized = setup.cameraPose(transform, 4);
    assert.deepEqual(resized.position, { x: -2, y: 1, z: 3 });
  });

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
