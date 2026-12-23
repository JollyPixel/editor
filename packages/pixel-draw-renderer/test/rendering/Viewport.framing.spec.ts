// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Viewport } from "#src/rendering/Viewport.ts";
import { createViewport } from "../helpers/viewport.ts";

type Size = [number, number];

describe("Viewport framing", () => {
  test("centers a texture that fits with its padding, else anchors that axis to the start", () => {
    const cases: [string, Size, Size][] = [
      ["fits", [10, 10], [40, 30]],
      ["overflows both axes", [100, 100], [8, 8]],
      ["overflows one axis", [100, 10], [8, 30]],
      ["fits exactly with its padding", [42, 10], [8, 30]],
      ["fits only without padding", [45, 10], [8, 30]]
    ];
    for (const [name, texture, expected] of cases) {
      const { viewport, camera, changes } = createViewport(texture, [100, 80], { zoom: 2 });
      assert.deepEqual(camera(), expected, name);
      viewport.centerTexture();
      assert.equal(changes(), 1, name);
    }
  });

  test("a canvas resize keeps the frame of each axis, or starts a new one", () => {
    const cases: [string, Size, Size, Size, Size][] = [
      ["still fits", [20, 20], [100, 80], [120, 60], [50, 20]],
      ["still overflows", [200, 200], [100, 80], [120, 60], [8, 8]],
      ["overflows one axis", [200, 20], [100, 80], [120, 60], [8, 20]],
      ["starts fitting", [10, 50], [100, 40], [100, 80], [45, 15]],
      ["stops fitting", [10, 50], [100, 80], [100, 40], [45, 8]],
      ["first size", [20, 200], [0, 0], [100, 80], [40, 8]],
      ["first height", [20, 200], [100, 0], [100, 80], [40, 8]]
    ];
    for (const [name, texture, canvas, resized, expected] of cases) {
      const { viewport, camera, changes } = createViewport(texture, canvas, { zoom: 1 });
      viewport.resizeCanvas(...resized);
      assert.deepEqual(camera(), expected, name);
      assert.deepEqual([viewport.canvasWidth, viewport.canvasHeight], resized, name);
      assert.equal(changes(), 1, name);
    }
  });

  test("a canvas resize keeps a pan offset", () => {
    const { viewport, camera } = createViewport([10, 10], [100, 80], { zoom: 2 });
    viewport.applyPan(5, -5);
    viewport.resizeCanvas(120, 60);
    assert.deepEqual(camera(), [55, 15]);
  });

  test("a texture resize reframes, and reports only a moved camera", () => {
    const cases: [string, Size, Size, Size, number][] = [
      ["stops fitting", [10, 10], [100, 100], [8, 8], 1],
      ["starts fitting", [100, 100], [10, 10], [40, 40], 1],
      ["still fits", [10, 10], [20, 30], [30, 20], 1],
      ["still overflows", [100, 100], [120, 120], [8, 8], 0],
      ["same size", [10, 10], [10, 10], [40, 40], 0]
    ];
    for (const [name, texture, [x, y], expected, expectedChanges] of cases) {
      const { viewport, camera, changes } = createViewport(texture, [100, 100], { zoom: 2 });
      const size = { x, y };
      viewport.texture.resize(size);
      size.x = 999;
      assert.deepEqual(viewport.texture.size, { x, y }, name);
      assert.deepEqual(camera(), expected, name);
      assert.equal(changes(), expectedChanges, name);
    }
  });

  test("copies the texture size, and updateCanvasSize alone reports nothing", () => {
    const textureSize = { x: 8, y: 8 };
    const viewport = new Viewport({ textureSize });
    textureSize.x = 99;
    viewport.on("changed", () => assert.fail("changed"));
    viewport.updateCanvasSize(120, 120);
    assert.equal(viewport.texture.size.x, 8);
  });
});

describe("Viewport framing property", () => {
  test("reads and restores the centre and the zoom", () => {
    const { viewport, changes } = createViewport([64, 64], [200, 100]);
    viewport.centerTexture();
    const framing = { center: { x: 10.5, y: 40 }, zoom: 8 };
    viewport.framing = framing;
    assert.deepEqual(viewport.framing, framing);
    assert.deepEqual(viewport.toScreen(framing.center), { x: 100, y: 50 });
    assert.equal(changes(), 2);
  });

  test("keeps the zoom within its bounds and stops an eased zoom", () => {
    const { viewport } = createViewport([64, 64], [200, 100], { zoomMax: 16 });
    viewport.applyZoom(-100, 0, 0);
    viewport.framing = { center: { x: 32, y: 32 }, zoom: 100 };
    assert.deepEqual([viewport.zoom.value, viewport.update(16)], [16, false]);
  });
});
