// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { AreaBoxEdges } from "#src/index.ts";
import { watchDisposal } from "../../fixtures/disposal.ts";

// CONSTANTS
const kColor = "#4da3ff";

function createEdges(
  overrides: Partial<ConstructorParameters<typeof AreaBoxEdges>[0]> = {}
): AreaBoxEdges {
  return new AreaBoxEdges({
    color: kColor,
    width: 2,
    opacity: 1,
    ...overrides
  });
}

describe("AreaBoxEdges", () => {
  describe("constructor", () => {
    test("draws fat lines in the pure area color at the requested pixel width", () => {
      const { material } = createEdges({ width: 3 });

      assert.equal(
        material.color.getHexString(),
        new THREE.Color(kColor).getHexString()
      );
      assert.equal(material.linewidth, 3);
    });

    test("is transparent only below a full opacity", () => {
      assert.equal(createEdges({ opacity: 1 }).material.transparent, false);
      assert.equal(createEdges({ opacity: 0.4 }).material.transparent, true);
    });

    test("wins the depth tie against a coplanar voxel edge", () => {
      const { material } = createEdges();

      assert.equal(material.polygonOffset, true);
      assert.ok(material.polygonOffsetFactor < -1);
      assert.ok(material.polygonOffsetUnits < -1);
    });
  });

  describe("resize", () => {
    test("rebuilds the segments rather than stretching them, growing or shrinking", () => {
      const edges = createEdges();

      edges.resize({ x: 6, y: 3, z: 4 });

      assert.ok(edges.geometry.boundingBox);
      assert.deepEqual(edges.geometry.boundingBox.min.toArray(), [0, 0, 0]);
      assert.deepEqual(edges.geometry.boundingBox.max.toArray(), [6, 3, 4]);
      assert.ok(edges.geometry.boundingSphere);
      assert.ok(edges.geometry.boundingSphere.radius > 0);
      assert.deepEqual(edges.scale.toArray(), [1, 1, 1]);

      edges.resize({ x: 1, y: 1, z: 1 });

      assert.deepEqual(edges.geometry.boundingBox.max.toArray(), [1, 1, 1]);
    });
  });

  describe("emphasize", () => {
    test("scales the idle opacity", () => {
      const edges = createEdges({ opacity: 0.5 });

      edges.emphasize(1.05, 0);

      assert.ok(Math.abs(edges.material.opacity - 0.525) < 1e-6);
    });

    test("caps at an opaque material, then turns transparent again below it", () => {
      const edges = createEdges({ opacity: 0.98 });

      edges.emphasize(1.05, 0);

      assert.equal(edges.material.opacity, 1);
      assert.equal(edges.material.transparent, false);

      edges.emphasize(1, 0);

      assert.equal(edges.material.transparent, true);
    });

    test("tints towards white without reaching it, then returns to the idle appearance", () => {
      const color = new THREE.Color(kColor);
      const edges = createEdges({ opacity: 0.5 });

      edges.emphasize(1.05, 0.24);

      const active = edges.material.color;
      assert.ok(active.r > color.r);
      assert.notEqual(active.getHexString(), "ffffff");
      assert.ok(active.b > active.r);

      edges.emphasize(1, 0);

      assert.equal(edges.material.opacity, 0.5);
      assert.equal(edges.material.color.getHexString(), color.getHexString());
    });
  });

  describe("dispose", () => {
    test("releases the geometry and the material", () => {
      const edges = createEdges();
      const disposals = watchDisposal(edges.geometry, edges.material);

      edges.dispose();

      assert.deepEqual(disposals, [1, 1]);
    });
  });
});
