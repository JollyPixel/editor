// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Viewport } from "#src/rendering/Viewport.ts";
import type { Vec2 } from "#src/types.ts";
import { createViewport } from "../helpers/viewport.ts";

// CONSTANTS
const kBounds = {
  left: 40,
  top: 25
} as DOMRect;

test("forwards the zoom options to its Zoom", () => {
  const { zoom } = new Viewport({
    textureSize: { x: 16, y: 16 },
    zoom: 6,
    zoomMin: 2,
    zoomMax: 12,
    zoomSensitivity: 0.5,
    zoomSmoothing: 0
  });
  assert.deepEqual([zoom.value, zoom.min, zoom.max, zoom.sensitivity, zoom.smoothing], [6, 2, 12, 0.5, 0]);
});

describe("Viewport coordinates", () => {
  test("visibleCenter is the texture pixel under the canvas middle, clamped", () => {
    const { viewport } = createViewport([10, 10], [100, 80], { zoom: 2 });
    for (const [pan, expected] of [
      [[0, 0], { x: 5, y: 5 }],
      [[6, 0], { x: 2, y: 5 }],
      [[1000, -1000], { x: 0, y: 9 }]
    ] as const) {
      viewport.applyPan(pan[0], pan[1]);
      assert.deepEqual(viewport.visibleCenter(), expected);
    }
  });

  test("a client position converts to a texture pixel, null outside only when limited", () => {
    const { viewport } = createViewport([16, 8], [200, 200], { zoom: 4 });
    const { x, y } = viewport.camera;
    for (const [px, py, inside] of [
      [0, 0, true],
      [15, 7, true],
      [-1, 0, false],
      [0, -1, false],
      [16, 0, false],
      [0, 8, false]
    ] as const) {
      const at = [40 + x + (px * 4), 25 + y + (py * 4)] as const;
      const pixel = { x: px, y: py };
      assert.deepEqual(viewport.mouseTexturePosition(...at, { bounds: kBounds }), pixel);
      assert.deepEqual(
        viewport.mouseTexturePosition(...at, { bounds: kBounds, limit: true }),
        inside ? pixel : null,
        `${px},${py}`
      );
    }
  });

  test("textureClientPosition gives the pixel centre and round-trips, even mid-animation", () => {
    function assertRoundTrip(
      viewport: Viewport,
      point: Vec2
    ): void {
      const client = viewport.textureClientPosition(point, kBounds);
      assert.deepEqual(viewport.mouseTexturePosition(client.x, client.y, { bounds: kBounds }), point);
    }
    for (const zoom of [1, 3, 32]) {
      const { viewport } = createViewport([16, 16], [300, 200], { zoom });
      for (const [dx, dy] of [[0, 0], [13, -7], [-40, 22]]) {
        viewport.applyPan(dx, dy);
        assertRoundTrip(viewport, { x: 0, y: 0 });
        assertRoundTrip(viewport, { x: 7, y: 15 });
      }
    }

    const { viewport } = createViewport([16, 16], [200, 200]);
    assert.deepEqual(viewport.textureClientPosition({ x: 2, y: 3 }, kBounds), {
      x: 40 + viewport.camera.x + 10,
      y: 25 + viewport.camera.y + 14
    });
    viewport.applyZoom(-300, 100, 100);
    viewport.update(10);
    assert.ok(!Number.isInteger(viewport.zoom.value));
    assertRoundTrip(viewport, { x: 5, y: 9 });
  });
});

describe("Viewport pan", () => {
  test("moves the camera, stopping one texture pixel inside each edge", () => {
    const { viewport, camera, changes } = createViewport([8, 8], [100, 100]);
    assert.deepEqual(camera(), [34, 34]);
    for (const [dx, dy, expected] of [
      [10, 5, [44, 39]],
      [-10_000, -10_000, [-28, -28]],
      [10_000, 10_000, [96, 96]]
    ] as const) {
      viewport.applyPan(dx, dy);
      assert.deepEqual(camera(), expected);
    }
    assert.equal(changes(), 3);
  });

  test("panRange is the pan left on each side before the texture leaves the margin", () => {
    const { viewport } = createViewport([100, 8], [100, 100], { zoom: 2 });
    assert.deepEqual(viewport.panRange(10), {
      min: { x: -118, y: 0 },
      max: { x: 2, y: 0 }
    });
  });
});

describe("Viewport zoom", () => {
  const start: [number, number] = [150, 170];

  function assertFixed(
    viewport: Viewport,
    [x, y]: [number, number],
    expected: Vec2
  ): void {
    const actual = viewport.toTexture({ x, y });
    const tolerance = (0.5 / viewport.zoom.value) + 1e-9;
    assert.ok(
      Math.abs(actual.x - expected.x) <= tolerance && Math.abs(actual.y - expected.y) <= tolerance,
      `drifted from ${JSON.stringify(expected)} to ${JSON.stringify(actual)}`
    );
    assert.ok(Number.isInteger(viewport.camera.x) && Number.isInteger(viewport.camera.y));
  }

  function settleFixed(
    viewport: Viewport,
    at: [number, number]
  ): void {
    const pixel = viewport.toTexture({ x: at[0], y: at[1] });
    while (viewport.update(16)) {
      assertFixed(viewport, at, pixel);
    }
    assertFixed(viewport, at, pixel);
  }

  test("without smoothing, a zoom or a scale applies at once around the pointer", () => {
    const { viewport, changes, animations } = createViewport([64, 64], [400, 400], { zoomSmoothing: 0 });
    const pixel = viewport.toTexture({ x: 150, y: 170 });
    viewport.applyZoom(-100, ...start);
    assert.ok(viewport.zoom.value > 4);
    assertFixed(viewport, start, pixel);
    viewport.applyScale(0.5, ...start);
    assert.ok(viewport.zoom.value < 4);
    assertFixed(viewport, start, pixel);
    assert.deepEqual([changes(), animations()], [2, 0]);
  });

  test("an eased zoom waits for update, keeping the pointed pixel fixed", () => {
    const { viewport, camera, changes, animations } = createViewport([64, 64], [400, 400]);
    const before = camera();
    assert.equal(viewport.update(16), false);
    viewport.applyZoom(-150, ...start);
    viewport.applyZoom(-150, ...start);
    assert.deepEqual([viewport.zoom.value, camera()], [4, before]);
    assert.deepEqual([changes(), animations()], [0, 1]);

    viewport.update(0);
    assert.equal(changes(), 1);
    settleFixed(viewport, start);
    assert.ok(viewport.zoom.value > 4);
  });

  test("a new zoom point or a pan moves the fixed pixel while easing", () => {
    const { viewport } = createViewport([64, 64], [400, 400]);
    viewport.applyZoom(-300, ...start);
    viewport.update(16);
    viewport.applyZoom(-100, 250, 220);
    viewport.update(1);
    viewport.applyPan(10, -5);
    settleFixed(viewport, [260, 215]);
  });

  test("centering or resizing ends a running zoom", () => {
    for (const settle of [
      (viewport: Viewport) => viewport.centerTexture(),
      (viewport: Viewport) => viewport.resizeCanvas(300, 300),
      (viewport: Viewport) => viewport.texture.resize({ x: 8, y: 8 })
    ]) {
      const { viewport } = createViewport([64, 64], [400, 400]);
      viewport.applyZoom(-300, ...start);
      settle(viewport);
      assert.equal(viewport.zoom.value, viewport.zoom.target);
      assert.equal(viewport.update(16), false);
    }
  });
});
