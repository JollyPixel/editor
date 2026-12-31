// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CHUNK_SAMPLE_COUNT,
  ChunkCoord,
  Terrain
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  ChunkDrag,
  type ChunkMode
} from "#src/features/chunks/model/ChunkDrag.ts";
import {
  emptyGroundTarget,
  surfaceTarget
} from "#src/features/chunks/model/chunkTarget.ts";
import {
  chunkCentre,
  editingSetup,
  type ChunkPosition
} from "../helpers/editing.ts";

// CONSTANTS
const kHeight = 10;

interface DragCase {
  mode: ChunkMode;
  chunks: ChunkPosition[];
  path: [from: ChunkPosition, to: ChunkPosition];
  tiers: Record<string, number>;
}

describe("ChunkDrag", () => {
  const cases: DragCase[] = [
    {
      mode: "add",
      chunks: [[0, 0]],
      path: [[1, 0], [3, 1]],
      tiers: { "0,0": 1, "1,0": 1, "2,0": 1, "2,1": 1, "3,1": 1 }
    },
    {
      mode: "add",
      chunks: [[0, 0]],
      path: [[-1.3, 0.3], [-2.3, -0.7]],
      tiers: { "0,0": 1, "-1,0": 1, "-2,0": 1, "-2,-1": 1 }
    },
    {
      mode: "remove",
      chunks: [[0, 0], [1, 0]],
      path: [[0, 0], [2, 0]],
      tiers: { "1,0": 1 }
    },
    {
      mode: "detail",
      chunks: [[0, 0], [1, 0], [2, 0]],
      path: [[0, 0], [1, 0]],
      tiers: { "0,0": 4, "1,0": 4, "2,0": 1 }
    }
  ];
  for (const { mode, chunks, path: [from, to], tiers } of cases) {
    test(`${mode} dragged from ${from} to ${to} edits the run it crosses in one undo step`, () => {
      const { document, history, undo, undoCount } = editingSetup(chunks);
      function current(): Record<string, number> {
        const chunkTiers = Array.from(document.terrain.chunks(), ({ coord, tier }) => [coord.key, tier]);

        return Object.fromEntries(chunkTiers);
      }
      const before = current();
      const drag = new ChunkDrag({ document, history }, { mode, tier: 4 }, chunkCentre(...from));
      drag.moveTo(chunkCentre(...to));
      drag.end();
      drag.moveTo(chunkCentre(0, 1));
      drag.end();

      assert.deepEqual(current(), tiers);
      assert.equal(undoCount(), 1);
      undo();
      assert.deepEqual(current(), before);
    });
  }
});

describe("chunk targets", () => {
  const terrain = new Terrain();
  terrain.addChunk(new ChunkCoord(0, 0), { heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(kHeight) });

  test("empty ground is aimed at on a plane at the neighbouring edge's height, within reach", () => {
    const ray = {
      origin: { x: 100, y: 30, z: 32 },
      direction: { x: Math.SQRT1_2, y: -Math.SQRT1_2, z: 0 }
    };
    const target = emptyGroundTarget(terrain, ray);

    assert.equal(target?.coord.key, "1,0");
    assert.equal(target.height, kHeight);
    assert.equal(target.point.x, 100 + 30 - kHeight);
    assert.equal(emptyGroundTarget(terrain, ray, 20), null);
    assert.equal(emptyGroundTarget(terrain, { ...ray, direction: { x: 0, y: 1, z: 0 } }), null);
  });

  test("a chunk is a surface target, never an empty ground one", () => {
    const point = { x: 32, y: kHeight, z: 32 };
    const normal = { x: 0, y: 1, z: 0 };
    const origin = { ...point, y: 30 };

    assert.equal(emptyGroundTarget(terrain, { origin, direction: { x: 0, y: -1, z: 0 } }), null);
    assert.deepEqual(surfaceTarget(terrain, { point, normal, distance: 20 }), {
      coord: new ChunkCoord(0, 0),
      point: { x: 32, z: 32 },
      height: kHeight
    });
    assert.equal(surfaceTarget(terrain, { point: { ...point, x: 100 }, normal, distance: 20 }), null);
  });
});
