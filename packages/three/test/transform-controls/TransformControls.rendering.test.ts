// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  COMPACT_GIZMO_APPEARANCE,
  type TransformMode
} from "#src/index.ts";
import { SilhouetteRing } from "#src/transform-controls/handles/SilhouetteRing.ts";
import {
  type ControlsHarness,
  createHarness
} from "./harness.ts";

// CONSTANTS
const kModes: TransformMode[] = ["translate", "rotate", "scale"];

function visibleMeshes(
  harness: ControlsHarness
): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  harness.scene.updateMatrixWorld(true);
  harness.controls.helper.traverseVisible((object) => {
    if (object instanceof THREE.Mesh && object.material.visible) {
      meshes.push(object);
    }
  });

  return meshes;
}

describe("rendering", () => {
  test("draws every handle of a mode with one transparent single-sided mesh", () => {
    for (const appearance of [{}, COMPACT_GIZMO_APPEARANCE]) {
      const harness = createHarness({ appearance });
      for (const mode of kModes) {
        harness.controls.mode = mode;
        const [mesh, ...others] = visibleMeshes(harness);
        const material = mesh.material as THREE.Material;

        assert.equal(others.length, 0, mode);
        assert.equal(material.transparent, true);
        assert.equal(material.side, THREE.FrontSide);
      }
      harness.controls.dispose();
    }
  });

  test("draws the parts in paint order and follows the camera", () => {
    const harness = createHarness();

    for (const [axis, z] of [["z-positive", 10], ["x-positive", -10]] as const) {
      harness.lookFrom(2, 1, z);
      const parts = harness.drawnParts();
      const orders = parts.map((part) => part.order);

      assert.deepEqual(orders, orders.toSorted((a, b) => a - b));
      assert.equal(parts.at(-1), harness.handle(axis).visual);
    }

    harness.controls.dispose();
  });

  test("draws the silhouette ring beneath the rotation rings", () => {
    const harness = createHarness();
    harness.controls.mode = "rotate";
    const silhouette = harness.controls.helper.getObjectByName(
      "transform-silhouette"
    );
    assert.ok(silhouette instanceof SilhouetteRing);

    assert.equal(harness.drawnParts()[0], silhouette.parts[0]);

    harness.controls.dispose();
  });

  test("uploads new triangles only when the paint order changes", () => {
    const harness = createHarness();
    harness.lookFrom(2, 1, 10);
    const [batch] = harness.batches();
    const index = batch.geometry.getIndex();
    assert.ok(index);
    const { version } = index;

    harness.lookFrom(2.01, 1, 10);
    assert.equal(index.version, version);

    harness.lookFrom(2, 1, -10);
    assert.ok(index.version > version);

    harness.controls.dispose();
  });

  test("leaves hidden handles out of the draw", () => {
    const harness = createHarness({
      appearance: {
        hideInactive: true
      }
    });
    const handle = harness.handle("x-positive");
    const [batch] = harness.batches();
    const { count } = batch.geometry.drawRange;

    harness.send("pointerdown", harness.pointOnHandle("x-positive"));

    assert.deepEqual(harness.drawnParts(), [handle.outline, handle.visual]);
    assert.ok(batch.geometry.drawRange.count < count);

    harness.controls.dispose();
  });
});
