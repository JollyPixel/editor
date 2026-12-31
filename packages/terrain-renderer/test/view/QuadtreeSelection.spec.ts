// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  LodRanges,
  OVERVIEW_SAMPLE_COUNT,
  Terrain,
  type LodFocusArea,
  type SelectedNode
} from "#src/index.ts";
import {
  NODE_CORNERS,
  NODE_EDGES
} from "#src/view/lod/nodeSeams.ts";
import { QuadtreeSelection } from "#src/view/lod/QuadtreeSelection.ts";
import {
  buildHeights,
  retier,
  stripTerrain,
  buildTerrain
} from "../helpers/terrain.ts";

// CONSTANTS
const kCamera = { x: 10, y: 20, z: 30 };
const kProbeStep = 4;

function flankedStrip(): Terrain {
  const terrain = stripTerrain(20);
  for (const x of [0, 1, 2]) {
    terrain.addChunk(new ChunkCoord(x, 1));
    terrain.addChunk(new ChunkCoord(x, -1));
  }

  return terrain;
}

function selectionOver(
  terrain: Terrain,
  area?: LodFocusArea
): QuadtreeSelection {
  const selection = new QuadtreeSelection(terrain);
  selection.focusOn(area ? [area] : []);

  return selection;
}

function focus(
  x: number,
  lodBias: number,
  minLevel: number
): LodFocusArea {
  return { chunks: [{ x, z: 0 }], lodBias, minLevel };
}

function nodesAt(
  nodes: readonly SelectedNode[],
  x: number,
  z = 32
): SelectedNode[] {
  return nodes.filter((node) => (
    x >= node.x && x < node.x + node.size && z >= node.z && z < node.z + node.size
  ));
}

function acrossEdge(
  node: SelectedNode,
  other: SelectedNode,
  [outX, outZ]: readonly [number, number]
): boolean {
  const gapX = Math.max(node.x, other.x) - Math.min(node.x + node.size, other.x + other.size);
  const gapZ = Math.max(node.z, other.z) - Math.min(node.z + node.size, other.z + other.size);

  return outX === 0 ?
    gapZ === 0 && gapX < 0 && Math.sign(other.z - node.z) === outZ :
    gapX === 0 && gapZ < 0 && Math.sign(other.x - node.x) === outX;
}

function cornerKeys(
  { x, z, size }: SelectedNode
): string[] {
  return NODE_CORNERS.map(([cornerX, cornerZ]) => `${x + cornerX * size},${z + cornerZ * size}`);
}

function boundsGap(
  { bounds: { min, max } }: SelectedNode,
  camera: typeof kCamera
): number {
  return Math.hypot(...(["x", "y", "z"] as const).map((axis) => (
    Math.max(min[axis] - camera[axis], 0, camera[axis] - max[axis])
  )));
}

function assertDrawnOnce(
  terrain: Terrain,
  nodes: readonly SelectedNode[]
): void {
  for (const { coord: { originSample } } of terrain.chunks()) {
    for (let z = originSample.z + 1; z < originSample.z + CHUNK_SAMPLES; z += kProbeStep) {
      for (let x = originSample.x + 1; x < originSample.x + CHUNK_SAMPLES; x += kProbeStep) {
        assert.equal(nodesAt(nodes, x, z).length, 1, `point (${x}, ${z})`);
      }
    }
  }
}

function assertSidesAgree(
  nodes: readonly SelectedNode[]
): void {
  const shared = new Map<string, (number | null)[]>();
  for (const node of nodes) {
    const { edges, corners, edgeMorphEnds, cornerMorphEnds } = node.seams;
    const keys = cornerKeys(node);
    NODE_EDGES.forEach(({ outward, corners: ends }, edge) => {
      const where = `edge ${edge} of the node at (${node.x}, ${node.z})`;
      const lod = edges[edge];
      const across = nodes.filter((other) => acrossEdge(node, other, outward));
      if (across.length === 0) {
        assert.equal(lod, null, where);
      }
      for (const other of across) {
        const facing = (edge + 2) % NODE_EDGES.length;
        const coarsest = Math.max(node.level, other.level);
        assert.ok(coarsest - Math.min(node.level, other.level) <= 1, `levels across ${where}`);
        assert.ok(lod === null ? other.level === node.level : lod >= coarsest, where);
        assert.ok(lod === null || ends.every((corner) => Number(corners[corner]) >= lod), where);
        if (other.size >= node.size) {
          assert.equal(lod, other.seams.edges[facing], where);
        }
        if (other.size === node.size) {
          assert.equal(edgeMorphEnds[edge], other.seams.edgeMorphEnds[facing], where);
        }
        if (other.size > node.size) {
          for (const corner of ends.filter((slot) => !cornerKeys(other).includes(keys[slot]))) {
            assert.equal(corners[corner], lod, `T-junction ${keys[corner]}`);
            assert.ok(cornerMorphEnds[corner] <= other.morphEnd, `T-junction ${keys[corner]}`);
          }
        }
      }
    });
    keys.forEach((key, corner) => {
      const seam = [corners[corner], cornerMorphEnds[corner]];
      assert.ok(cornerMorphEnds[corner] <= node.morphEnd, `corner ${key}`);
      assert.deepEqual(seam, shared.get(key) ?? seam, `corner ${key}`);
      shared.set(key, seam);
    });
  }
}

describe("LodRanges", () => {
  test("each coarser level reaches the range ratio times farther than the previous one", () => {
    const levels = [0, 1, 2];
    const wide = new LodRanges({ leafRange: 100, rangeRatio: 3 });
    const doubling = new LodRanges({ leafRange: 100 });

    assert.deepEqual(levels.map((level) => wide.range(level)), [100, 300, 900]);
    assert.deepEqual(levels.map((level) => doubling.range(level)), [100, 200, 400]);
    assert.equal(new LodRanges().leafRange, 80);
  });

  test("rejects a leaf range under two leaves or a range ratio outside [2, 4]", () => {
    for (const options of [{ leafRange: 63 }, { rangeRatio: 1.5 }, { rangeRatio: 5 }]) {
      assert.throws(() => new LodRanges(options), RangeError, JSON.stringify(options));
    }
  });
});

describe("QuadtreeSelection", () => {
  test("nodes draw every point once, a level apart at most, with seams and morphs both sides share", () => {
    const refined = stripTerrain(4);
    retier(refined, new ChunkCoord(1, 0), 4);
    retier(refined, new ChunkCoord(2, 0), 2);
    const cases: [Terrain, typeof kCamera, LodFocusArea?][] = [
      [flankedStrip(), kCamera],
      [flankedStrip(), { x: 700, y: 5, z: 60 }],
      [flankedStrip(), { x: 95, y: 150, z: -20 }],
      [flankedStrip(), kCamera, focus(6, 4, 5)],
      [refined, { x: 126, y: 4, z: 32 }]
    ];
    for (const [terrain, camera, area] of cases) {
      const nodes = selectionOver(terrain, area).select(camera);
      const seams = nodes.flatMap((node) => node.seams.edges);

      assertDrawnOnce(terrain, nodes);
      assertSidesAgree(nodes);
      assert.ok(seams.includes(null) && seams.some((lod) => lod !== null));
    }
  });

  test("levels follow the distance, the range ratio and the tier of the ground, not its relief", () => {
    const refined = stripTerrain(4);
    retier(refined, new ChunkCoord(1, 0), 4);
    retier(refined, new ChunkCoord(2, 0), 2);
    const close = new QuadtreeSelection(refined).select({ x: 126, y: 4, z: 32 });
    const flat = new QuadtreeSelection(stripTerrain(20)).select(kCamera);
    const high = new QuadtreeSelection(stripTerrain(20)).select({ ...kCamera, y: 400 });
    const wide = new QuadtreeSelection(stripTerrain(20), new LodRanges({ rangeRatio: 3 })).select(kCamera);
    const spike = stripTerrain(20, { 12: (x, z) => (x === 18 && z === 9 ? 30 : 0) });
    const spiky = new QuadtreeSelection(spike).select(kCamera);
    const spikeX = 12 * CHUNK_SAMPLES + 18;

    assert.deepEqual([60, 110, 130].map((x) => nodesAt(close, x)[0].level), [0, -2, -1]);
    assert.equal(nodesAt(flat, 10)[0].level, 0);
    assert.ok(nodesAt(high, 10)[0].level > 0);
    assert.ok(nodesAt(flat, 1200)[0].level >= 3);
    assert.ok(nodesAt(wide, 900)[0].level < nodesAt(flat, 900)[0].level);
    assert.equal(nodesAt(spiky, spikeX)[0].level, nodesAt(flat, spikeX)[0].level);
  });

  test("a node has fully morphed to its parent's surface by the distance its parent takes over", () => {
    const ranges = new LodRanges();
    for (const node of new QuadtreeSelection(stripTerrain(20), ranges).select(kCamera)) {
      const where = `node at (${node.x}, ${node.z}) of level ${node.level}`;
      const last = node.level === ranges.rootLevel;

      assert.equal(node.morphEnd, last ? Infinity : ranges.range(node.level), where);
      assert.ok(boundsGap(node, kCamera) <= node.morphEnd, where);
    }
  });

  test("a point of interest's bias refines its chunks earlier, and changes nothing at 1", () => {
    const plain = selectionOver(stripTerrain(20)).select(kCamera);
    const biased = selectionOver(stripTerrain(20), focus(6, 4, 5)).select(kCamera);
    const overlapping = new QuadtreeSelection(stripTerrain(20));
    overlapping.focusOn([focus(6, 4, 5), focus(6, 1, 5)]);
    const middle = 6.5 * CHUNK_SAMPLES;

    assert.ok(nodesAt(biased, middle)[0].level < nodesAt(plain, middle)[0].level);
    assert.deepEqual(selectionOver(stripTerrain(20), focus(6, 1, 5)).select(kCamera), plain);
    assert.deepEqual(overlapping.select(kCamera), biased);
  });

  test("two leaves of different biases need no seam, and morph their edge by the nearer distance", () => {
    const selection = selectionOver(stripTerrain(4), focus(1, 2, 5));
    const nodes = selection.select({ x: CHUNK_SAMPLES, y: 4, z: 16 });
    const [west] = nodesAt(nodes, CHUNK_SAMPLES - 8, 16);
    const [east] = nodesAt(nodes, CHUNK_SAMPLES + 8, 16);

    assert.deepEqual([west.level, east.level, west.bias, east.bias], [0, 0, 1, 2]);
    assert.deepEqual([west.seams.edges[1], east.seams.edges[3]], [null, null]);
    assert.ok(west.morphEnd < east.morphEnd);
    assert.equal(west.seams.edgeMorphEnds[1], west.morphEnd);
    assert.equal(east.seams.edgeMorphEnds[3], west.morphEnd);
  });

  test("points of interest are drawn past the coarsest range, and never morph at their minimum level", () => {
    const nodes = selectionOver(stripTerrain(60), focus(55, 1, 3)).select(kCamera);
    const drawn = nodesAt(nodes, 55.5 * CHUNK_SAMPLES).map(({ level, morphEnd }) => [level, morphEnd]);

    assert.deepEqual(drawn, [[3, Infinity]]);
    assert.deepEqual(nodesAt(nodes, 50.5 * CHUNK_SAMPLES), []);
    const near = selectionOver(stripTerrain(20), focus(1, 1, 0)).select(kCamera);
    assert.equal(nodesAt(near, 1.1 * CHUNK_SAMPLES)[0].morphEnd, Infinity);
  });

  test("a culled node is not drawn", () => {
    for (const limit of [128, 256, 512, 768]) {
      const nodes = new QuadtreeSelection(stripTerrain(20)).select(kCamera, {
        visible: (bounds) => bounds.min.x < limit
      });

      assert.ok(nodes.length > 0 && nodes.every((node) => node.x < limit), `culled from ${limit}`);
    }
  });

  test("bounds hold the ground a node covers, unloaded or not, and the chunk its far edge reaches", () => {
    const raised = new QuadtreeSelection(stripTerrain(4, { 1: 600 })).select({ x: 120, y: 601, z: 30 });
    const [edge] = nodesAt(raised, 120);
    const terrain = buildTerrain([0, 0, 0], [1, 0, 0], [3, 0, 0]);
    terrain.addUnloadedChunk(new ChunkCoord(2, 0), new Float32Array(OVERVIEW_SAMPLE_COUNT).fill(600));
    const [unloaded] = nodesAt(new QuadtreeSelection(terrain).select({ x: 150, y: 601, z: 30 }), 150);

    assert.equal(edge.x + edge.size, 2 * CHUNK_SAMPLES);
    assert.deepEqual([edge.level, edge.bounds.min.y, nodesAt(raised, 70)[0].bounds.min.y], [0, 0, 600]);
    assert.equal(nodesAt(raised, 40)[0].bounds.max.y, 600);
    assert.deepEqual([unloaded.level, unloaded.bounds.min.y, unloaded.bounds.max.y], [0, 0, 600]);
  });

  test("invalidated chunks are measured again, and drawn when they are new", () => {
    const terrain = stripTerrain(4);
    const selection = new QuadtreeSelection(terrain);
    const raised = new ChunkCoord(2, 0);
    selection.select(kCamera);
    terrain.changeTier(raised, buildHeights(600, 128));
    const { coord } = terrain.addChunk(new ChunkCoord(-1, 0));
    selection.invalidate([raised, coord]);
    const nodes = selection.select(kCamera);

    assert.equal(nodesAt(nodes, 150)[0].bounds.max.y, 600);
    assert.equal(nodesAt(nodes, -10).length, 1);
  });
});
