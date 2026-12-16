// Import Internal Dependencies
import { quadDiagonal } from "../../terrain/grid/quadDiagonal.ts";
import {
  NODE_CORNERS,
  NODE_EDGES
} from "../lod/nodeSeams.ts";

// CONSTANTS
const kGridComponents = 4;

export interface NodeMeshData {
  /**
   * Per vertex: grid X, grid Z, the vertex's edge in `NODE_EDGES` order and
   * its corner in `NODE_CORNERS` order, or -1 off an edge or corner.
   */
  readonly grid: Float32Array;
  readonly indices: Uint16Array;
}

export function buildGridMesh(
  resolution: number
): NodeMeshData {
  if (!Number.isInteger(resolution) || resolution < 2 || resolution % 2 !== 0) {
    throw new RangeError(`A node mesh needs an even resolution of at least 2, got ${resolution}.`);
  }

  const side = resolution + 1;
  const vertexCount = side * side;
  const grid = new Float32Array(vertexCount * kGridComponents);
  const indices: number[] = [];

  for (let z = 0; z <= resolution; z++) {
    for (let x = 0; x <= resolution; x++) {
      const vertex = z * side + x;
      grid.set([x, z, edgeSlot(x, z, resolution), cornerSlot(x, z, resolution)], vertex * kGridComponents);
    }
  }

  for (let z = 0; z < resolution; z++) {
    for (let x = 0; x < resolution; x++) {
      const x0z0 = z * side + x;
      const x1z0 = x0z0 + 1;
      const x0z1 = x0z0 + side;
      const x1z1 = x0z1 + 1;
      if (quadDiagonal(x, z) === "main") {
        indices.push(x0z0, x0z1, x1z1, x0z0, x1z1, x1z0);
      }
      else {
        indices.push(x0z0, x0z1, x1z0, x1z0, x0z1, x1z1);
      }
    }
  }

  return {
    grid,
    indices: Uint16Array.from(indices)
  };
}

function edgeSlot(
  x: number,
  z: number,
  resolution: number
): number {
  return NODE_EDGES.findIndex(({ outward: [outX, outZ] }) => (
    (outX < 0 && x === 0) ||
    (outX > 0 && x === resolution) ||
    (outZ < 0 && z === 0) ||
    (outZ > 0 && z === resolution)
  ));
}

function cornerSlot(
  x: number,
  z: number,
  resolution: number
): number {
  return NODE_CORNERS.findIndex(([cornerX, cornerZ]) => (
    x === cornerX * resolution && z === cornerZ * resolution
  ));
}
