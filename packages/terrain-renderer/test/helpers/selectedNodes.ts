// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import type { SelectedNode } from "#src/view/lod/QuadtreeSelection.ts";
import { NODE_CORNERS } from "#src/view/lod/nodeSeams.ts";

export function stripTerrain(
  length: number
): Terrain {
  const terrain = new Terrain();
  for (let x = 0; x < length; x++) {
    terrain.addChunk(new ChunkCoord(x, 0));
  }

  return terrain;
}

export function nodesAt(
  nodes: readonly SelectedNode[],
  x: number,
  z: number
): SelectedNode[] {
  return nodes.filter((node) => (
    x >= node.x && x < node.x + node.size &&
    z >= node.z && z < node.z + node.size
  ));
}

export function acrossEdge(
  node: SelectedNode,
  other: SelectedNode,
  [outX, outZ]: readonly [number, number]
): boolean {
  const overlapX = Math.min(node.x + node.size, other.x + other.size) -
    Math.max(node.x, other.x);
  const overlapZ = Math.min(node.z + node.size, other.z + other.size) -
    Math.max(node.z, other.z);
  if (outX === 0) {
    const touches = outZ < 0 ? other.z + other.size === node.z : other.z === node.z + node.size;

    return touches && overlapX > 0;
  }
  const touches = outX < 0 ? other.x + other.size === node.x : other.x === node.x + node.size;

  return touches && overlapZ > 0;
}

export function cornerAt(
  node: SelectedNode,
  corner: number
): string {
  const [cornerX, cornerZ] = NODE_CORNERS[corner];

  return `${node.x + cornerX * node.size},${node.z + cornerZ * node.size}`;
}
