// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ContourTopology } from "#src/mesh-highlight/overlays/ContourTopology.ts";

// CONSTANTS
const kCornerEye = new THREE.Vector3(100, 100, 100);

function fan(
  tips: number[][]
): THREE.BufferGeometry {
  const triangles = tips.flatMap((tip) => [0, 0, 0, 0, 0, 1, ...tip]);

  return new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.Float32BufferAttribute(triangles, 3)
  );
}

describe("ContourTopology", () => {
  test("welds split vertices, so a box seen corner-on has six contour edges", () => {
    const indexed = new THREE.BoxGeometry(1, 1, 1);

    for (const geometry of [indexed, indexed.toNonIndexed()]) {
      const topology = new ContourTopology(geometry);
      assert.strictEqual(topology.edgesFacing(kCornerEye).length, 6);
    }
  });

  test("welds points on both sides of zero", () => {
    const geometry = fan([[1, 0, 0]]);
    const position = geometry.getAttribute("position");
    const mirrored = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute([
        ...position.array,
        -1e-6, -1e-6, 1,
        -1e-6, -1e-6, 0,
        -1, 0, 0
      ], 3)
    );

    assert.strictEqual(
      new ContourTopology(mirrored).edgesFacing(new THREE.Vector3(0, 100, 0)).length,
      4
    );
  });

  test("skips degenerate triangles", () => {
    const topology = new ContourTopology(fan([[0, 0, 2]]));

    assert.deepEqual(topology.edgesFacing(kCornerEye), []);
  });

  test("keeps an edge shared by three faces only while they face different ways", () => {
    const topology = new ContourTopology(fan([
      [1, 0, 0],
      [1, 0.1, 0],
      [-1, 0, 0]
    ]));
    const sharedEdge = 0;
    const borders = 6;

    const split = topology.edgesFacing(new THREE.Vector3(0, 100, 0));
    assert.ok(split.includes(sharedEdge));
    assert.strictEqual(split.length, borders + 1);

    const agreeing = new ContourTopology(fan([
      [1, 0, 0],
      [1, 0.1, 0],
      [1, 0.2, 0]
    ])).edgesFacing(new THREE.Vector3(0, 100, 0));
    assert.ok(!agreeing.includes(sharedEdge));
    assert.strictEqual(agreeing.length, borders);
  });

  test("points an edge outward precisely between two nearly coplanar faces", () => {
    const height = 1.5e-6;
    const geometry = fan([[1, -height, 0], [-1, -height, 0]])
      .rotateX(0.7)
      .rotateY(0.4);
    const position = geometry.getAttribute("position");
    const [start, end, right, , , left] = Array.from(
      { length: position.count },
      (_, index) => new THREE.Vector3().fromBufferAttribute(position, index)
    );
    const along = end.clone().sub(start).normalize();
    const expected = new THREE.Vector3();
    for (const tip of [right, left]) {
      const inward = tip.clone().sub(start);
      expected.sub(inward.addScaledVector(along, -inward.dot(along)).normalize());
    }

    const outward = new ContourTopology(geometry).edgeOutward(0);

    assert.ok(outward.distanceTo(expected.normalize()) < 1e-6);
  });

  test("is shared by geometry until its positions or index change", () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const topology = ContourTopology.scan(geometry);
    assert.strictEqual(ContourTopology.scan(geometry), topology);

    geometry.getAttribute("position").needsUpdate = true;
    const moved = ContourTopology.scan(geometry);
    assert.notStrictEqual(moved, topology);

    geometry.setIndex([0, 1, 2]);
    const reindexed = ContourTopology.scan(geometry);
    assert.notStrictEqual(reindexed, moved);
    assert.strictEqual(reindexed.edgesFacing(kCornerEye).length, 3);
  });
});
