// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { StrokedLines } from "@jolly-pixel/three";

// Import Internal Dependencies
import { BrushFootprint } from "../../../../src/features/painting/model/BrushFootprint.ts";
import { BrushMesh } from "../../../../src/features/painting/rendering/BrushMesh.ts";

function drawnEdges(
  mesh: BrushMesh,
  eye: THREE.Vector3Tuple
): number {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(...eye);
  camera.updateMatrixWorld();
  mesh.updateMatrixWorld();

  const lines = mesh.children.find((child) => child instanceof StrokedLines);
  assert.ok(lines);
  const drawn: THREE.Object3D[] = [];
  lines.traverseVisible((object) => drawn.push(object));
  const [halo] = lines.strokes;
  if (drawn.includes(halo)) {
    // @ts-expect-error
    halo.onBeforeRender(void 0, void 0, camera);
  }

  return halo.geometry.instanceCount;
}

describe("BrushMesh", () => {
  test("outlines the brush again once the camera leaves it", () => {
    const mesh = new BrushMesh();
    mesh.draw(new BrushFootprint({
      position: { x: 0, y: 0, z: 0 },
      size: 3,
      pattern: "square"
    }));

    const outside = drawnEdges(mesh, [20, 20, 20]);
    assert.ok(outside > 0);
    assert.equal(drawnEdges(mesh, mesh.position.toArray()), 0);
    assert.equal(drawnEdges(mesh, [20, 20, 20]), outside);
  });
});
