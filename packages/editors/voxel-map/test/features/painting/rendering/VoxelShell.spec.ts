// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { VoxelShell } from "../../../../src/features/painting/rendering/VoxelShell.ts";
import {
  BrushFootprint,
  type BrushFootprintOptions
} from "../../../../src/features/painting/model/BrushFootprint.ts";
import { cell } from "../../../helpers/voxels.ts";

// CONSTANTS
const kCube = VoxelShell.fromCells([cell(0, 0, 0)]);

function brushShell(
  size: number,
  pattern: BrushFootprintOptions["pattern"]
): VoxelShell {
  return VoxelShell.fromCells(new BrushFootprint({
    position: cell(0, 0, 0),
    size,
    pattern
  }).cells());
}

function measure(
  shell: VoxelShell
): { quads: number; edges: number; } {
  return {
    quads: shell.triangles.length / 18,
    edges: shell.edges.length / 6
  };
}

function listSegments(
  edges: number[]
): string[] {
  const segments: string[] = [];
  for (let index = 0; index < edges.length; index += 6) {
    segments.push(edges.slice(index, index + 6).join(","));
  }

  return segments.sort();
}

describe("VoxelShell.fromCells", () => {
  test("keeps one quad per outer cell face and one edge per straight run", () => {
    assert.deepEqual(measure(kCube), { quads: 6, edges: 12 });
    assert.deepEqual(
      measure(VoxelShell.fromCells([cell(0, 0, 0), cell(1, 0, 0)])),
      { quads: 10, edges: 12 }
    );
    assert.deepEqual(
      measure(VoxelShell.fromCells([cell(0, 0, 0), cell(0, 0, 0)])),
      { quads: 6, edges: 12 }
    );
    assert.deepEqual(measure(brushShell(4, "circle")), { quads: 40, edges: 36 });
  });

  test("winds every triangle outward, on each of the six faces", () => {
    const points = new THREE.Float32BufferAttribute(kCube.triangles, 3);
    const triangle = new THREE.Triangle();
    const center = new THREE.Vector3(0.5, 0.5, 0.5);
    const faces = new Set<string>();

    for (let index = 0; index < points.count; index += 3) {
      triangle.setFromAttributeAndIndices(points, index, index + 1, index + 2);
      const normal = triangle.getNormal(new THREE.Vector3());

      assert.ok(triangle.getMidpoint(new THREE.Vector3()).sub(center).dot(normal) > 0);
      const [x, y, z] = normal.round().toArray();
      faces.add(`${x + 0},${y + 0},${z + 0}`);
    }
    assert.deepEqual(
      [...faces].sort(),
      ["-1,0,0", "0,-1,0", "0,0,-1", "0,0,1", "0,1,0", "1,0,0"]
    );
  });

  test("a square footprint keeps the twelve edges of its box", () => {
    assert.deepEqual(listSegments(brushShell(3, "square").edges), listSegments([
      -1, 0, -1, 2, 0, -1,
      -1, 0, 2, 2, 0, 2,
      -1, 1, -1, 2, 1, -1,
      -1, 1, 2, 2, 1, 2,
      -1, 0, -1, -1, 0, 2,
      2, 0, -1, 2, 0, 2,
      -1, 1, -1, -1, 1, 2,
      2, 1, -1, 2, 1, 2,
      -1, 0, -1, -1, 1, -1,
      2, 0, -1, 2, 1, -1,
      -1, 0, 2, -1, 1, 2,
      2, 0, 2, 2, 1, 2
    ]));
  });

  test("marks the vertices on a rim, not those inside a flat face", () => {
    const { rims, triangles } = brushShell(3, "square");

    assert.equal(rims.length, triangles.length / 3);
    for (const [index, rim] of rims.entries()) {
      const x = triangles[index * 3];
      const z = triangles[(index * 3) + 2];
      const inside = [0, 1].includes(x) && [0, 1].includes(z);

      assert.equal(rim, inside ? 0 : 1, `vertex ${x},${z}`);
    }
  });
});

describe("VoxelShell seen from an eye", () => {
  test("keeps the edges of the faces it sees, none from inside", () => {
    const corner = listSegments(kCube.edgesFacing([5, 5, 5]));
    const hidden = ["0,0,0,0,0,1", "0,0,0,0,1,0", "0,0,0,1,0,0"];

    assert.deepEqual(
      corner,
      listSegments(kCube.edges).filter((segment) => !hidden.includes(segment))
    );
    assert.deepEqual(
      listSegments(kCube.edgesFacing([0.5, 5, 0.5])),
      ["0,1,0,0,1,1", "0,1,0,1,1,0", "0,1,1,1,1,1", "1,1,0,1,1,1"]
    );
    assert.deepEqual(kCube.edgesFacing([0.5, 0.5, 0.5]), []);
  });

  test("splits a run where the faces meeting along it change", () => {
    const shell = VoxelShell.fromCells([cell(0, 0, 0), cell(0, 0, 1), cell(1, 1, 1)]);
    const run = ["1,1,0,1,1,1", "1,1,1,1,1,2"];

    function runIn(
      edges: number[]
    ): string[] {
      return listSegments(edges).filter((segment) => run.includes(segment));
    }

    assert.deepEqual(runIn(shell.edges), run);
    assert.deepEqual(runIn(shell.edgesFacing([-5, -5, 0.5])), ["1,1,1,1,1,2"]);
  });

  test("keeps its facing key until the eye crosses a face plane", () => {
    assert.equal(kCube.facingKey([5, 5, 5]), kCube.facingKey([2, 9, 3]));
    assert.notEqual(kCube.facingKey([5, 5, 5]), kCube.facingKey([0.5, 5, 5]));
  });
});
