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

  test("reads back what it wrote, and falls back to the default for anything else", () => {
    const setup = new ShaderPreviewSetup({ geometry: "plane", size: 16 });
    assert.ok(ShaderPreviewSetup.parse(JSON.stringify(setup)).equals(setup));

    for (const text of [
      null,
      "",
      "not json",
      "[]",
      JSON.stringify({ geometry: "teapot", size: 1 }),
      JSON.stringify({ geometry: "box", size: 3 }),
      JSON.stringify({ geometry: "box" })
    ]) {
      assert.equal(ShaderPreviewSetup.parse(text), ShaderPreviewSetup.default, String(text));
    }
  });

  test("keeps plane settings across changes of geometry, scale and saved preferences", () => {
    const legacy = ShaderPreviewSetup.parse('{"geometry":"plane","size":4}');
    assert.deepEqual(legacy.plane, {
      widthSegments: 1,
      heightSegments: 1,
      upright: false
    });
    const plane = {
      widthSegments: 1,
      heightSegments: 287,
      upright: true
    };
    const setup = legacy.configurePlane(plane);
    assert.ok(!legacy.equals(setup));
    const saved = setup.reshape("box").rescale(8).reshape("plane");
    assert.deepEqual(ShaderPreviewSetup.parse(JSON.stringify(saved)).plane, plane);
    plane.heightSegments = 2;
    assert.equal(setup.plane.heightSegments, 287);
    assert.ok(Object.isFrozen(setup.plane));
  });

  test("rejects invalid subdivisions before allocating geometry", () => {
    for (const heightSegments of [0, -1, 1.5, 513]) {
      const plane = {
        widthSegments: 1,
        heightSegments,
        upright: false
      };
      assert.throws(() => ShaderPreviewSetup.default.configurePlane(plane));
      const saved = JSON.stringify({
        geometry: "plane",
        size: 2,
        plane
      });
      assert.equal(ShaderPreviewSetup.parse(saved), ShaderPreviewSetup.default);
    }
  });

  test("reshape and rescale return new setups", () => {
    const reshaped = ShaderPreviewSetup.default.reshape("capsule");
    const rescaled = reshaped.rescale(8);

    assert.deepEqual(ShaderPreviewSetup.default.toJSON(), {
      geometry: "sphere",
      size: 1,
      plane: ShaderPreviewSetup.default.plane
    });
    assert.deepEqual(reshaped.toJSON(), {
      geometry: "capsule",
      size: 1,
      plane: ShaderPreviewSetup.default.plane
    });
    assert.deepEqual(rescaled.toJSON(), {
      geometry: "capsule",
      size: 8,
      plane: ShaderPreviewSetup.default.plane
    });
    assert.ok(Object.isFrozen(rescaled));
  });
});
