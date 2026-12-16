// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { resampleHeights } from "#src/terrain/chunk/resample.ts";
import { OVERVIEW_SAMPLE_COUNT } from "#src/terrain/grid/overviewGrid.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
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

// CONSTANTS
const kProbeStep = 4;

function touching(
  left: SelectedNode,
  right: SelectedNode
): boolean {
  const overlapX = Math.min(left.x + left.size, right.x + right.size) - Math.max(left.x, right.x);
  const overlapZ = Math.min(left.z + left.size, right.z + right.size) - Math.max(left.z, right.z);

  return (overlapX === 0 && overlapZ > 0) || (overlapZ === 0 && overlapX > 0);
}

function assertSeamsAgree(
  nodes: readonly SelectedNode[]
): void {
  const cornerLods = new Map<string, number | null>();
  for (const node of nodes) {
    NODE_EDGES.forEach(({ outward, corners }, edge) => {
      const lod = node.seams.edges[edge];
      const across = nodes.filter((other) => acrossEdge(node, other, outward));
      const larger = across.find((other) => other.size > node.size);
      if (larger !== undefined) {
        const largerCorners = NODE_CORNERS.map((_, slot) => cornerAt(larger, slot));
        for (const corner of corners.filter((slot) => !largerCorners.includes(cornerAt(node, slot)))) {
          assert.equal(node.seams.corners[corner], lod, `T-junction ${cornerAt(node, corner)}`);
        }
      }
      const where = `edge ${edge} of the node at (${node.x}, ${node.z})`;
      if (across.some((other) => other.level !== node.level)) {
        assert.notEqual(lod, null, where);
      }
      if (across.length === 0) {
        assert.equal(lod, null, where);
      }
      for (const other of across.filter(({ size }) => size >= node.size)) {
        assert.equal(lod, other.seams.edges[(edge + 2) % NODE_EDGES.length], where);
      }
      if (lod !== null) {
        assert.ok(across.every((other) => lod >= other.level) && lod >= node.level, where);
      }
    });
    NODE_CORNERS.forEach((_, corner) => {
      const key = cornerAt(node, corner);
      const lod = node.seams.corners[corner];
      if (cornerLods.has(key)) {
        assert.equal(lod, cornerLods.get(key), `corner ${key}`);
      }
      cornerLods.set(key, lod);
    });
  }
}

describe("QuadtreeSelection", () => {
  test("every point of a chunk in range is drawn by exactly one node", () => {
    const terrain = stripTerrain(20);
    const nodes = new QuadtreeSelection(terrain).select({ x: 10, y: 20, z: 30 });

    for (const { coord } of terrain.chunks()) {
      const origin = coord.originSample;
      for (let z = origin.z + 1; z < origin.z + CHUNK_SAMPLES; z += kProbeStep) {
        for (let x = origin.x + 1; x < origin.x + CHUNK_SAMPLES; x += kProbeStep) {
          assert.equal(nodesAt(nodes, x, z).length, 1, `point (${x}, ${z})`);
        }
      }
    }
  });

  test("the node under the camera is a leaf and far nodes are coarse", () => {
    const nodes = new QuadtreeSelection(stripTerrain(20)).select({ x: 10, y: 20, z: 30 });

    assert.equal(nodesAt(nodes, 10, 30)[0].level, 0);
    assert.ok(nodesAt(nodes, 1200, 30)[0].level >= 3);
  });

  test("neighbouring nodes differ by at most one level", () => {
    const terrain = stripTerrain(20);
    for (let x = 0; x < 3; x++) {
      terrain.addChunk(new ChunkCoord(x, 1));
      terrain.addChunk(new ChunkCoord(x, -1));
    }
    const selection = new QuadtreeSelection(terrain);

    for (const camera of [{ x: 10, y: 20, z: 30 }, { x: 700, y: 5, z: 60 }, { x: 95, y: 150, z: -20 }]) {
      const nodes = selection.select(camera);
      for (const left of nodes) {
        for (const right of nodes) {
          if (touching(left, right)) {
            assert.ok(
              Math.abs(left.level - right.level) <= 1,
              `levels ${left.level} and ${right.level} meet at (${left.x}, ${left.z})`
            );
          }
        }
      }
    }
  });

  test("both sides of every edge agree on its seam, which follows level changes", () => {
    const terrain = stripTerrain(20);
    for (let x = 0; x < 3; x++) {
      terrain.addChunk(new ChunkCoord(x, 1));
      terrain.addChunk(new ChunkCoord(x, -1));
    }
    const selection = new QuadtreeSelection(terrain);
    let seams = 0;
    let plain = 0;

    for (const camera of [{ x: 10, y: 20, z: 30 }, { x: 700, y: 5, z: 60 }, { x: 95, y: 150, z: -20 }]) {
      const nodes = selection.select(camera);
      assertSeamsAgree(nodes);
      for (const node of nodes) {
        for (const lod of node.seams.edges) {
          if (lod === null) {
            plain++;
          }
          else {
            seams++;
          }
        }
      }
    }

    assert.ok(seams > 0 && plain > 0);
  });

  test("refined chunks near the camera get finer levels, one node per point, with seams that agree", () => {
    const terrain = stripTerrain(4);
    for (const [x, tier] of [[1, 4], [2, 2]] as const) {
      const coord = new ChunkCoord(x, 0);
      terrain.changeTier(coord, resampleHeights(terrain, coord, tier));
    }
    const nodes = new QuadtreeSelection(terrain).select({ x: 126, y: 4, z: 32 });

    assert.deepEqual(
      [nodesAt(nodes, 60, 32)[0].level, nodesAt(nodes, 110, 32)[0].level, nodesAt(nodes, 130, 32)[0].level],
      [0, -2, -1]
    );
    for (let z = 0.5; z < CHUNK_SAMPLES; z += 1) {
      for (let x = 0.5; x < CHUNK_SAMPLES * 4; x += 1) {
        assert.equal(nodesAt(nodes, x, z).length, 1, `point (${x}, ${z})`);
      }
    }
    assertSeamsAgree(nodes);
  });

  test("a point of interest's bias refines its chunks earlier, with seams that agree", () => {
    const camera = { x: 10, y: 20, z: 30 };
    const selection = new QuadtreeSelection(stripTerrain(20));
    const plain = nodesAt(selection.select(camera), 6.5 * CHUNK_SAMPLES, 32)[0].level;
    selection.focusOn([{ chunks: [{ x: 6, z: 0 }], lodBias: 4, minLevel: 5 }]);
    const nodes = selection.select(camera);

    assert.ok(nodesAt(nodes, 6.5 * CHUNK_SAMPLES, 32)[0].level < plain);
    assertSeamsAgree(nodes);
  });

  test("two leaves of different biases draw the same surface, so their edge needs no seam", () => {
    const selection = new QuadtreeSelection(stripTerrain(4));
    selection.focusOn([{ chunks: [{ x: 1, z: 0 }], lodBias: 2, minLevel: 5 }]);
    const nodes = selection.select({ x: CHUNK_SAMPLES, y: 4, z: 16 });
    const [west] = nodesAt(nodes, CHUNK_SAMPLES - 8, 16);
    const [east] = nodesAt(nodes, CHUNK_SAMPLES + 8, 16);

    assert.deepEqual([west.level, east.level, west.bias, east.bias], [0, 0, 1, 2]);
    assert.deepEqual([west.seams.edges[1], east.seams.edges[3]], [null, null]);
  });

  test("a point of interest with no bias and a coarse minimum level changes nothing in range", () => {
    const camera = { x: 10, y: 20, z: 30 };
    const selection = new QuadtreeSelection(stripTerrain(20));
    const plain = selection.select(camera);
    selection.focusOn([{ chunks: [{ x: 6, z: 0 }], lodBias: 1, minLevel: 5 }]);

    assert.deepEqual(selection.select(camera), plain);
  });

  test("a point of interest past the coarsest range is still drawn, at its minimum level", () => {
    const selection = new QuadtreeSelection(stripTerrain(60));
    selection.focusOn([{ chunks: [{ x: 55, z: 0 }], lodBias: 1, minLevel: 3 }]);
    const nodes = selection.select({ x: 10, y: 20, z: 30 });

    assert.deepEqual(nodesAt(nodes, 55.5 * CHUNK_SAMPLES, 32).map(({ level }) => level), [3]);
    assert.deepEqual(nodesAt(nodes, 50.5 * CHUNK_SAMPLES, 32), []);
  });

  test("chunks beyond the coarsest range are not drawn", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0));
    terrain.addChunk(new ChunkCoord(100, 0));
    const ranges = new LodRanges();
    const nodes = new QuadtreeSelection(terrain, ranges).select({ x: 0, y: 0, z: 0 });

    assert.ok(100 * CHUNK_SAMPLES > ranges.range(ranges.rootLevel));
    assert.ok(nodes.length > 0);
    assert.ok(nodes.every((node) => node.x < CHUNK_SAMPLES));
  });

  test("a culled node is not drawn", () => {
    const nodes = new QuadtreeSelection(stripTerrain(20)).select(
      { x: 10, y: 20, z: 30 },
      { visible: (bounds) => bounds.min.x < 512 }
    );

    assert.ok(nodes.length > 0);
    assert.ok(nodes.every((node) => node.x < 512));
  });

  test("a camera close to a raised chunk sees leaves over it", () => {
    const terrain = stripTerrain(4);
    terrain.removeChunk(new ChunkCoord(2, 0));
    terrain.addChunk(new ChunkCoord(2, 0), { heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(600) });
    const nodes = new QuadtreeSelection(terrain).select({ x: 150, y: 601, z: 30 });

    assert.equal(nodesAt(nodes, 150, 30)[0].level, 0);
  });

  test("a node bounds the lower chunk its far edge samples reach into", () => {
    const terrain = stripTerrain(4);
    terrain.removeChunk(new ChunkCoord(1, 0));
    terrain.addChunk(new ChunkCoord(1, 0), { heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(600) });
    const nodes = new QuadtreeSelection(terrain).select({ x: 120, y: 601, z: 30 });
    const [edge] = nodesAt(nodes, 120, 30);
    const [inner] = nodesAt(nodes, 70, 30);

    assert.equal(edge.x + edge.size, 2 * CHUNK_SAMPLES);
    assert.equal(edge.bounds.min.y, 0);
    assert.equal(inner.bounds.min.y, 600);
  });

  test("an unloaded chunk is still drawn, bounded by its overview samples", () => {
    const terrain = stripTerrain(4);
    terrain.removeChunk(new ChunkCoord(2, 0));
    terrain.addUnloadedChunk(new ChunkCoord(2, 0), new Float32Array(OVERVIEW_SAMPLE_COUNT).fill(600));
    const [node] = nodesAt(new QuadtreeSelection(terrain).select({ x: 150, y: 601, z: 30 }), 150, 30);

    assert.equal(node.level, 0);
    assert.deepEqual([node.bounds.min.y, node.bounds.max.y], [0, 600]);
  });
});
