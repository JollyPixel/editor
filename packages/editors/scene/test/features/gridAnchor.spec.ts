// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  gridAnchor,
  type GridAnchor
} from "../../src/features/viewport/gridAnchor.ts";

// CONSTANTS
const kCellCenter = new THREE.Vector3(0.5, 0, 2.5);

function anchorAt(
  quaternion: THREE.Quaternion,
  step: number | null
): GridAnchor {
  return gridAnchor(kCellCenter, quaternion, step, {
    position: new THREE.Vector3(),
    origin: new THREE.Vector3()
  });
}

function rounded(
  vector: THREE.Vector3
): number[] {
  return vector.toArray().map((value) => Math.round(value * 1e6) / 1e6 + 0);
}

describe("gridAnchor", () => {
  test("sits on a grid node, so the faces of a cell-centered unit box land on grid lines", () => {
    const anchor = anchorAt(new THREE.Quaternion(), 1);

    assert.deepEqual(rounded(anchor.position), [1, 0, 3]);
    assert.deepEqual(rounded(anchor.origin), [-0.5, 0, -0.5]);
  });

  test("expresses the actor origin along the actor's rotated axes", () => {
    const quarterTurn = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      Math.PI / 2
    );
    const anchor = anchorAt(quarterTurn, 1);

    assert.deepEqual(rounded(anchor.origin), [0.5, 0, -0.5]);
  });

  test("stays on the actor without snapping", () => {
    const anchor = anchorAt(new THREE.Quaternion(), null);

    assert.deepEqual(rounded(anchor.position), [0.5, 0, 2.5]);
    assert.deepEqual(rounded(anchor.origin), [0, 0, 0]);
  });
});
