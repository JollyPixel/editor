// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  drawnIndices,
  mergeChunkGeometries
} from "../../../src/view/collision/index.ts";
import { BlockSurface } from "../../../src/document/blocks/index.ts";
import { ChunkGeometryKey } from "../../../src/view/meshing/index.ts";

function makeTriangle(
  x = 0,
  indices: number[] | null = [0, 1, 2]
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions = [x, 0, 0, x + 1, 0, 0, x, 1, 0];
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));

  return geometry.setIndex(indices);
}

function merge(
  ...geometries: THREE.BufferGeometry[]
) {
  return mergeChunkGeometries(new Map(geometries.map((geometry, index) => [
    new ChunkGeometryKey(`blockset-${index}`, new BlockSurface()),
    geometry
  ])));
}

describe("mergeChunkGeometries", () => {
  it("returns a single geometry as it is, unowned", () => {
    const geometry = makeTriangle();
    assert.deepEqual(merge(geometry), { geometry, owned: false });
  });

  it("merges the positions and drawn indices of indexed geometries into owned buffers", () => {
    const [first, second] = [makeTriangle(0, [0, 1, 2, 0, 2, 1]), makeTriangle(10)];
    first.setDrawRange(0, 3);
    const merged = merge(first, makeTriangle(5, null), second);
    assert.equal(merged?.owned, true);
    assert.deepEqual(Object.keys(merged.geometry.attributes), ["position"]);
    assert.deepEqual(
      merged.geometry.getAttribute("position").array,
      new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 10, 0, 0, 11, 0, 0, 10, 1, 0])
    );
    assert.deepEqual(merged.geometry.getIndex()?.array, new Uint32Array([0, 1, 2, 3, 4, 5]));
  });

  it("returns null when there is nothing to merge", () => {
    assert.equal(merge(), null);
    assert.equal(merge(makeTriangle(0, null), makeTriangle(1, null)), null);
  });
});

describe("drawnIndices", () => {
  it("clamps the draw range to the index", () => {
    const geometry = makeTriangle();
    geometry.setDrawRange(1, 10);
    assert.deepEqual([...drawnIndices(geometry) ?? []], [1, 2]);
    assert.equal(drawnIndices(makeTriangle(0, null)), null);
  });
});
