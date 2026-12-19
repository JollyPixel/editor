// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { LodRanges } from "#src/view/lod/LodRanges.ts";
import {
  QuadtreeSelection,
  type SelectedNode
} from "#src/view/lod/QuadtreeSelection.ts";
import {
  NODE_CORNERS,
  NODE_EDGES
} from "#src/view/lod/nodeSeams.ts";
import {
  acrossEdge,
  cornerAt,
  nodesAt,
  stripTerrain
} from "../../helpers/selectedNodes.ts";

function assertMorphsAgree(
  nodes: readonly SelectedNode[]
): void {
  const cornerMorphEnds = new Map<string, number>();
  for (const node of nodes) {
    NODE_EDGES.forEach(({ outward }, edge) => {
      const across = nodes.filter((other) => acrossEdge(node, other, outward));
      for (const other of across.filter(({ size }) => size === node.size)) {
        assert.equal(
          node.seams.edgeMorphEnds[edge],
          other.seams.edgeMorphEnds[(edge + 2) % NODE_EDGES.length],
          `edge ${edge} of the node at (${node.x}, ${node.z})`
        );
      }
    });
    NODE_CORNERS.forEach((_, corner) => {
      const key = cornerAt(node, corner);
      const morphEnd = node.seams.cornerMorphEnds[corner];
      if (cornerMorphEnds.has(key)) {
        assert.equal(morphEnd, cornerMorphEnds.get(key), `corner ${key}`);
      }
      cornerMorphEnds.set(key, morphEnd);
    });
  }
}

function boundsGap(
  node: SelectedNode,
  camera: { x: number; y: number; z: number; }
): number {
  const { min, max } = node.bounds;

  return Math.hypot(
    Math.max(min.x - camera.x, 0, camera.x - max.x),
    Math.max(min.y - camera.y, 0, camera.y - max.y),
    Math.max(min.z - camera.z, 0, camera.z - max.z)
  );
}

describe("node morph", () => {
  test("a node has fully morphed to its parent's surface by the distance its parent takes over", () => {
    const camera = { x: 10, y: 20, z: 30 };
    const ranges = new LodRanges();
    const nodes = new QuadtreeSelection(stripTerrain(20), ranges).select(camera);

    for (const node of nodes) {
      const where = `node at (${node.x}, ${node.z}) of level ${node.level}`;
      if (node.level < ranges.rootLevel) {
        assert.equal(node.morphEnd, ranges.range(node.level), where);
        assert.ok(boundsGap(node, camera) <= node.morphEnd, where);
      }
      else {
        assert.equal(node.morphEnd, Infinity, where);
      }
    }
  });

  test("both sides of every edge and corner morph by the same distance", () => {
    const terrain = stripTerrain(20);
    for (let x = 0; x < 3; x++) {
      terrain.addChunk(new ChunkCoord(x, 1));
      terrain.addChunk(new ChunkCoord(x, -1));
    }
    const selection = new QuadtreeSelection(terrain);

    for (const camera of [{ x: 10, y: 20, z: 30 }, { x: 700, y: 5, z: 60 }, { x: 95, y: 150, z: -20 }]) {
      assertMorphsAgree(selection.select(camera));
    }
    selection.focusOn([{ chunks: [{ x: 6, z: 0 }], lodBias: 4, minLevel: 5 }]);
    assertMorphsAgree(selection.select({ x: 10, y: 20, z: 30 }));
  });

  test("two leaves of different biases morph their shared edge by the nearer distance", () => {
    const selection = new QuadtreeSelection(stripTerrain(4));
    selection.focusOn([{ chunks: [{ x: 1, z: 0 }], lodBias: 2, minLevel: 5 }]);
    const nodes = selection.select({ x: CHUNK_SAMPLES, y: 4, z: 16 });
    const [west] = nodesAt(nodes, CHUNK_SAMPLES - 8, 16);
    const [east] = nodesAt(nodes, CHUNK_SAMPLES + 8, 16);

    assert.ok(west.morphEnd < east.morphEnd);
    assert.deepEqual(
      [west.seams.edgeMorphEnds[1], east.seams.edgeMorphEnds[3]],
      [west.morphEnd, west.morphEnd]
    );
  });

  test("a node held at its point of interest's minimum level never morphs", () => {
    const selection = new QuadtreeSelection(stripTerrain(60));
    selection.focusOn([{ chunks: [{ x: 55, z: 0 }], lodBias: 1, minLevel: 3 }]);
    const [node] = nodesAt(selection.select({ x: 10, y: 20, z: 30 }), 55.5 * CHUNK_SAMPLES, 32);

    assert.deepEqual([node.level, node.morphEnd], [3, Infinity]);
  });
});
