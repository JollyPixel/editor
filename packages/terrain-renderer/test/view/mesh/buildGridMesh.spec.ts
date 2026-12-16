// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { quadDiagonal } from "#src/terrain/grid/quadDiagonal.ts";
import {
  NODE_CORNERS,
  NODE_EDGES
} from "#src/view/lod/nodeSeams.ts";
import {
  buildGridMesh,
  type NodeMeshData
} from "#src/view/mesh/buildGridMesh.ts";

// CONSTANTS
const kResolution = 8;

type Vec3 = [number, number, number];

function vertex(
  mesh: NodeMeshData,
  index: number,
  height: (x: number, z: number) => number
): Vec3 {
  const x = mesh.grid[index * 4];
  const z = mesh.grid[index * 4 + 1];

  return [x, height(x, z), z];
}

function triangles(
  mesh: NodeMeshData,
  height: (x: number, z: number) => number = () => 0
): Vec3[][] {
  const result: Vec3[][] = [];
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    result.push([0, 1, 2].map((corner) => vertex(mesh, mesh.indices[offset + corner], height)));
  }

  return result;
}

function normal(
  [a, b, c]: Vec3[]
): Vec3 {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];

  return [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0]
  ];
}

function hasCorner(
  triangle: Vec3[],
  x: number,
  z: number
): boolean {
  return triangle.some(([vx, , vz]) => vx === x && vz === z);
}

describe("quadDiagonal", () => {
  test("alternates from one quad to the next on both axes", () => {
    for (let z = -3; z < 3; z++) {
      for (let x = -3; x < 3; x++) {
        assert.notEqual(quadDiagonal(x, z), quadDiagonal(x + 1, z));
        assert.notEqual(quadDiagonal(x, z), quadDiagonal(x, z + 1));
      }
    }
  });
});

describe("buildGridMesh", () => {
  test("the surface faces up and has no vertex outside the grid", () => {
    const mesh = buildGridMesh(kResolution);

    assert.equal(mesh.grid.length / 4, (kResolution + 1) ** 2);
    for (const triangle of triangles(mesh)) {
      assert.ok(normal(triangle)[1] > 0, "surface faces up");
    }
  });

  test("each border vertex names its edge, and each corner its corner", () => {
    const mesh = buildGridMesh(kResolution);
    const side = kResolution + 1;

    for (let index = 0; index < side * side; index++) {
      const [x, z, edge, corner] = mesh.grid.subarray(index * 4, index * 4 + 4);
      const edges = NODE_EDGES.flatMap(({ outward: [outX, outZ] }, slot) => {
        const onEdge = outX === 0 ?
          z === (outZ < 0 ? 0 : kResolution) :
          x === (outX < 0 ? 0 : kResolution);

        return onEdge ? [slot] : [];
      });
      const expectedCorner = NODE_CORNERS.findIndex(([cornerX, cornerZ]) => (
        x === cornerX * kResolution && z === cornerZ * kResolution
      ));

      assert.equal(corner, expectedCorner, `vertex (${x}, ${z})`);
      assert.ok(edges.length === 0 ? edge === -1 : edges.includes(edge), `vertex (${x}, ${z})`);
    }
  });

  test("each quad is split along its quadDiagonal", () => {
    const mesh = buildGridMesh(kResolution);
    const surface = triangles(mesh);

    assert.equal(surface.length, kResolution * kResolution * 2);
    for (const triangle of surface) {
      const quadX = Math.min(...triangle.map(([x]) => x));
      const quadZ = Math.min(...triangle.map(([, , z]) => z));
      if (quadDiagonal(quadX, quadZ) === "main") {
        assert.ok(hasCorner(triangle, quadX, quadZ) && hasCorner(triangle, quadX + 1, quadZ + 1));
      }
      else {
        assert.ok(hasCorner(triangle, quadX + 1, quadZ) && hasCorner(triangle, quadX, quadZ + 1));
      }
    }
  });

  test("no fine triangle crosses a coarse quad's diagonal", () => {
    const mesh = buildGridMesh(kResolution);

    for (const triangle of triangles(mesh)) {
      const quadX = Math.floor(Math.min(...triangle.map(([x]) => x)) / 2);
      const quadZ = Math.floor(Math.min(...triangle.map(([, , z]) => z)) / 2);
      const sides = triangle.map(([x, , z]) => {
        const u = x / 2 - quadX;
        const v = z / 2 - quadZ;

        return Math.sign(quadDiagonal(quadX, quadZ) === "main" ? u - v : 1 - u - v);
      });

      assert.ok(!(sides.includes(1) && sides.includes(-1)), `triangle at (${quadX}, ${quadZ})`);
    }
  });

  test("rejects an odd or too small resolution", () => {
    assert.throws(() => buildGridMesh(7), RangeError);
    assert.throws(() => buildGridMesh(0), RangeError);
  });
});
