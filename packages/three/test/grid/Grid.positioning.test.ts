// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { Grid } from "#src/index.ts";
import { watchDisposal } from "../fixtures/disposal.ts";

function triggerRender(
  grid: Grid,
  camera: THREE.Camera
): void {
  // @ts-expect-error
  grid.onBeforeRender(void 0, void 0, camera, void 0, void 0, void 0);
}

describe("infiniteGrid", () => {
  test("extent option is ignored", () => {
    const grid = new Grid({
      infiniteGrid: true,
      extent: 999
    });

    const params = grid.geometry.parameters;
    assert.strictEqual(params.width, 2);
    assert.strictEqual(params.height, 2);
  });

  test("does not reposition on onBeforeRender (no camera-follow in infinite mode)", () => {
    const grid = new Grid({
      infiniteGrid: true
    });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(10, 6, -4);

    triggerRender(grid, camera);

    assert.strictEqual(grid.position.x, 0);
    assert.strictEqual(grid.position.y, 0);
    assert.strictEqual(grid.position.z, 0);
  });
});

describe("extent", () => {
  test("resizes the plane live and releases the previous geometry", () => {
    const grid = new Grid({ extent: 100 });
    const disposals = watchDisposal(grid.geometry);

    grid.extent = 100;
    assert.deepEqual(disposals, [0]);

    grid.extent = 40;
    grid.geometry.computeBoundingBox();

    assert.deepEqual(disposals, [1]);
    assert.strictEqual(grid.toOptions().extent, 40);
    assert.strictEqual(grid.geometry.boundingBox?.max.x, 20);
    assert.ok(Math.abs(grid.geometry.boundingBox.max.z - 20) < 1e-6);
  });
});

describe("camera-following via onBeforeRender", () => {
  test("follows the camera on the in-plane axes as it moves", () => {
    const grid = new Grid({
      plane: "xz"
    });
    const camera = new THREE.PerspectiveCamera();

    camera.position.set(10, 6, -4);
    triggerRender(grid, camera);
    assert.deepStrictEqual(grid.position.toArray(), [10, 0, -4]);

    camera.position.set(-9, 0, 3);
    triggerRender(grid, camera);
    assert.deepStrictEqual(grid.position.toArray(), [-9, 0, 3]);
  });

  test("pins the normal axis to the constructor offset, then to a live offset change", () => {
    const grid = new Grid({
      plane: "xz",
      offset: 2.5
    });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(1, 99, 1);

    triggerRender(grid, camera);
    assert.strictEqual(grid.position.y, 2.5);

    grid.offset = 4;
    triggerRender(grid, camera);
    assert.strictEqual(grid.position.y, 4);
  });

  test("followCamera: false keeps the grid pinned to the origin plane regardless of camera position", () => {
    const grid = new Grid({
      plane: "xz",
      followCamera: false,
      offset: 3
    });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(10, 6, -4);

    triggerRender(grid, camera);

    assert.strictEqual(grid.position.x, 0);
    assert.strictEqual(grid.position.y, 3);
    assert.strictEqual(grid.position.z, 0);
  });

  test("followCamera can be toggled live", () => {
    const grid = new Grid({
      plane: "xz"
    });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(5, 0, 5);

    triggerRender(grid, camera);
    assert.strictEqual(grid.position.x, 5);
    assert.strictEqual(grid.position.z, 5);

    grid.followCamera = false;
    triggerRender(grid, camera);
    assert.strictEqual(grid.position.x, 0);
    assert.strictEqual(grid.position.z, 0);
  });
});

describe("target fade mode via onBeforeRender", () => {
  test("fade.target can be swapped live and is followed on the next call", () => {
    const firstTarget = new THREE.Object3D();
    firstTarget.position.set(1, 0, 1);
    const secondTarget = new THREE.Object3D();
    secondTarget.position.set(-4, 0, 8);

    const grid = new Grid({
      plane: "xz",
      fade: {
        from: "target",
        target: firstTarget
      }
    });
    const camera = new THREE.PerspectiveCamera();

    triggerRender(grid, camera);
    assert.strictEqual(grid.position.x, 1);
    assert.strictEqual(grid.position.z, 1);

    grid.fade.target = secondTarget;
    triggerRender(grid, camera);
    assert.strictEqual(grid.position.x, -4);
    assert.strictEqual(grid.position.z, 8);
  });

  test("falls back to the camera position once fade.target is cleared", () => {
    const target = new THREE.Object3D();
    target.position.set(1, 0, 1);

    const grid = new Grid({
      plane: "xz",
      fade: {
        from: "target",
        target
      }
    });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(5, 0, 5);

    grid.fade.target = null;
    triggerRender(grid, camera);

    assert.strictEqual(grid.position.x, 5);
    assert.strictEqual(grid.position.z, 5);
  });

  test("still tracks fade.target's world position in infinite mode", (t) => {
    const target = new THREE.Object3D();
    target.position.set(3, 0, -7);

    const grid = new Grid({
      infiniteGrid: true,
      fade: {
        from: "target",
        target
      }
    });
    const trackTarget = t.mock.method(grid.fade, "trackTarget");
    const camera = new THREE.PerspectiveCamera();

    triggerRender(grid, camera);

    assert.strictEqual(trackTarget.mock.callCount(), 1);
    const [targetPosition, fallbackPosition] = trackTarget.mock.calls[0].arguments;
    assert.deepStrictEqual(targetPosition.toArray(), [3, 0, -7]);
    assert.strictEqual(fallbackPosition, camera.position);
  });
});
