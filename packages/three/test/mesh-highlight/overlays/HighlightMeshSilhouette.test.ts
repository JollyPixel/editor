// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  HighlightBoxSilhouette,
  HighlightMeshSilhouette,
  type HighlightSilhouette
} from "#src/index.ts";
import {
  createDefaultHighlightOverlayRegistry
} from "#src/mesh-highlight/overlays/builtinHighlightOverlayFactories.ts";
import { createBoxMesh } from "../helpers.ts";
import {
  createPulledMesh,
  findBackPass,
  outlineBounds
} from "./helpers.ts";

// CONSTANTS
const kVerticesPerContourEdge = 4 * 6;

function createPlaneMesh(): THREE.Mesh {
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
}

function countVertices(
  overlay: HighlightSilhouette
): number {
  const { geometry } = overlay;

  return Math.min(
    geometry.getIndex()?.count ?? geometry.getAttribute("position").count,
    geometry.drawRange.count
  );
}

function attributeNames(
  overlay: HighlightSilhouette
): string[] {
  return Object.keys(overlay.geometry.attributes).sort();
}

describe("HighlightMeshSilhouette", () => {
  test("outlines only the six contour edges of a box mesh seen corner-on", () => {
    const target = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).toNonIndexed());
    const overlay = new HighlightMeshSilhouette({ target, innerThickness: 0 });

    overlay.update(new THREE.Vector3(100, 100, 100));

    assert.strictEqual(countVertices(overlay), 6 * kVerticesPerContourEdge);
  });

  test("outlines the border of a plane, outside it, from either side", () => {
    const overlay = new HighlightMeshSilhouette({
      target: createPlaneMesh(),
      innerThickness: 0.02,
      linewidth: 0.05
    });

    for (const y of [100, -100]) {
      overlay.update(new THREE.Vector3(1, y, 1));
      const bounds = outlineBounds(overlay);

      assert.strictEqual(countVertices(overlay), 2 * 4 * kVerticesPerContourEdge);
      assert.ok(bounds.max.x >= 0.5 + 0.07 - 1e-6);
      assert.ok(bounds.min.z <= -0.5 - 0.07 + 1e-6);
    }
  });

  test("outlines the off-center bounds of a mesh that draws its faces as instances", () => {
    const overlay = new HighlightMeshSilhouette({
      target: createPulledMesh(2),
      innerThickness: 0
    });

    overlay.update(new THREE.Vector3(100, 100, 100));
    const { min, max } = outlineBounds(overlay);

    assert.ok(min.x <= 2 && min.x > 1.9);
    assert.ok(max.x >= 3 && max.x < 3.1);
    assert.ok(min.y <= 0 && min.y > -0.1);
    assert.ok(max.y >= 1 && max.y < 1.1);
  });

  test("rewrites its geometry in place, only once the contour changes", () => {
    const overlay = new HighlightMeshSilhouette({
      target: new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 12))
    });
    overlay.update(new THREE.Vector3(100, 50, 0));
    const { geometry } = overlay;
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    const { version } = position;

    overlay.update(new THREE.Vector3(120, 60, 0));
    assert.strictEqual(position.version, version);

    overlay.update(new THREE.Vector3(0, 50, 100));
    assert.strictEqual(overlay.geometry, geometry);
    assert.ok(position.version > version);
  });

  test("replaces its geometry when the contour outgrows it", () => {
    const target = new THREE.Mesh<THREE.BufferGeometry>(
      new THREE.ConeGeometry(0.5, 1, 4)
    );
    const overlay = new HighlightMeshSilhouette({ target });
    overlay.update(new THREE.Vector3(0, 0, 100));
    const { geometry } = overlay;
    let disposed = 0;
    geometry.addEventListener("dispose", () => disposed++);

    target.geometry = new THREE.TorusGeometry(1, 0.3, 12, 48);
    overlay.update(new THREE.Vector3(0, 0, 100));

    assert.notStrictEqual(overlay.geometry, geometry);
    assert.strictEqual(disposed, 1);
    assert.ok(outlineBounds(overlay).max.y > 1.3);
  });

  test("draws box bars or the contour as its target changes, with one vertex layout", () => {
    const camera = new THREE.Vector3(100, 100, 100);
    const boxBars = new HighlightBoxSilhouette({ target: createBoxMesh() });
    boxBars.update(camera);
    const coneContour = new HighlightMeshSilhouette({
      target: new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 4))
    });
    coneContour.update(camera);
    const target = createBoxMesh();
    const overlay = new HighlightMeshSilhouette({ target, xray: true });

    overlay.update(camera);
    assert.strictEqual(countVertices(overlay), countVertices(boxBars));
    assert.deepStrictEqual(attributeNames(overlay), ["color", "position"]);

    target.geometry = new THREE.ConeGeometry(0.5, 1, 4);
    overlay.update(camera);
    assert.strictEqual(countVertices(overlay), countVertices(coneContour));
    assert.deepStrictEqual(attributeNames(overlay), ["color", "position"]);
    assert.strictEqual(findBackPass(overlay)?.geometry, overlay.geometry);

    target.geometry = new THREE.BoxGeometry(1, 1, 1);
    overlay.update(camera);
    assert.strictEqual(countVertices(overlay), countVertices(boxBars));
  });
});

describe("silhouette factory", () => {
  test("outlines any mesh, where the box silhouette falls back to its bounds", () => {
    const registry = createDefaultHighlightOverlayRegistry();
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 8));

    assert.strictEqual(registry.resolve("silhouette", cylinder).id, "silhouette");
    assert.strictEqual(registry.resolve("boxSilhouette", cylinder).id, "outline");
    assert.ok(registry.create(cylinder, {
      technique: "silhouette",
      color: "#ffffff",
      opacity: 1
    }) instanceof HighlightMeshSilhouette);
  });
});
