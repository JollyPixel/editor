// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { HighlightBoundingBox } from "@jolly-pixel/three";

// Import Internal Dependencies
import { drawnMeshes } from "../../src/scene/drawnMeshes.ts";

function mesh(
  material: THREE.Material = new THREE.MeshBasicMaterial()
): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(), material);
}

describe("drawnMeshes", () => {
  test("yields each visible mesh with its owner, its material and its geometry", () => {
    const shared = new THREE.MeshBasicMaterial();
    const first = mesh(shared);
    const second = mesh(shared);
    const root = new THREE.Group().add(first, second);

    const drawn = [...drawnMeshes(root, () => "crate")];

    assert.deepEqual(drawn, [
      { actorId: "crate", material: String(shared.id), geometry: String(first.geometry.id) },
      { actorId: "crate", material: String(shared.id), geometry: String(second.geometry.id) }
    ]);
  });

  test("skips hidden subtrees, highlight overlays and meshes without an owner", () => {
    const hidden = new THREE.Group().add(mesh());
    hidden.visible = false;
    const orphan = mesh();
    const target = new THREE.Group().add(mesh());
    new HighlightBoundingBox({ target, fillOpacity: 0.5 });
    const root = new THREE.Group().add(hidden, orphan, target);

    const owners = [...drawnMeshes(root, (object) => (object === orphan ? null : "crate"))];

    assert.equal(owners.length, 1);
  });
});
