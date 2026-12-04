// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { computeLocalBoundingBox } from "#src/index.ts";

function corners(
  box: THREE.Box3
): number[][] {
  return [box.min.toArray(), box.max.toArray()];
}

describe("computeLocalBoundingBox", () => {
  test("covers every instance of an InstancedMesh", () => {
    const instances = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
      2
    );
    instances.setMatrixAt(1, new THREE.Matrix4().makeTranslation(4, 0, 0));
    const target = new THREE.Group().add(instances);

    assert.deepEqual(
      corners(computeLocalBoundingBox(target)),
      [[-0.5, -0.5, -0.5], [4.5, 0.5, 0.5]]
    );
  });

  test("leaves out an excluded descendant together with its children", () => {
    const kept = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const excluded = new THREE.Group();
    excluded.add(new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9)));
    const target = new THREE.Group().add(kept, excluded);

    const box = computeLocalBoundingBox(target, {
      include: (object) => object !== excluded
    });

    assert.deepEqual(corners(box), [[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]]);
  });
});
