// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VOXEL_ABSENT } from "../../../src/document/world/index.ts";
import { AIR_BLOCK_ID } from "../../../src/document/blocks/index.ts";
import { serializeVoxelLayer } from "../../../src/document/serialization/index.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import { makeLayer, voxelContent } from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kOffset = { x: 10, y: 2, z: -3 };
const kOutOfRange = 1 << 20;

describe("VoxelLayer", () => {
  it("is a visible, composited, empty layer at the origin by default", () => {
    const { visible, compositing, anchor, rank, position, properties, chunkCount } = makeLayer();
    assert.deepEqual(
      { visible, compositing, anchor, rank, position, properties, chunkCount },
      {
        visible: true,
        compositing: "composite",
        anchor: false,
        rank: "V",
        position: kOrigin,
        properties: {},
        chunkCount: 0
      }
    );
    assert.throws(
      () => makeLayer({ chunkSize: 12 }),
      /chunkSize must be a power of two up to 1024, received 12/
    );
  });

  it("writes and removes voxels, owning a chunk only while it holds one", () => {
    const layer = makeLayer();
    const voxels = [
      { x: 2, y: 1, z: 3, entry: makeVoxelEntry(7, 3), chunks: 1 },
      { x: 3, y: 0, z: 0, entry: makeVoxelEntry(2), chunks: 1 },
      { x: -1, y: 0, z: 0, entry: makeVoxelEntry(1), chunks: 2 },
      { x: 4, y: 0, z: 0, entry: makeVoxelEntry(4), chunks: 3 }
    ];
    for (const { entry, chunks, ...position } of voxels) {
      layer.writeVoxelAt(position, entry);
      assert.equal(layer.chunkCount, chunks);
    }
    for (const { entry, chunks: _, ...position } of voxels) {
      assert.deepEqual(layer.voxelAt(position), entry);
    }
    assert.equal(layer.chunkAt(-1, 0, 0)?.voxelCount, 1);
    assert.equal(layer.voxelAt({ x: 1, y: 0, z: 0 }), undefined);

    const removed = layer.chunkAt(0, 0, 0);
    layer.removeVoxelAt({ x: 3, y: 0, z: 0 });
    assert.equal(layer.chunkAt(0, 0, 0), removed);
    layer.writePackedAt({ x: 2, y: 1, z: 3 }, VOXEL_ABSENT);
    layer.removeVoxelAt({ x: 99, y: 0, z: 0 });
    assert.equal(layer.chunkAt(0, 0, 0), undefined);
    assert.deepEqual([layer.chunkCount, layer.voxelCount], [2, 2]);
    assert.deepEqual([...layer.drainPendingRemovals()], [removed]);
    assert.deepEqual([...layer.drainPendingRemovals()], []);
  });

  it("rejects air instead of storing it as a voxel", () => {
    const layer = makeLayer();
    assert.throws(
      () => layer.writeVoxelAt(kOrigin, makeVoxelEntry(AIR_BLOCK_ID)),
      /reserved for air/
    );
    assert.equal(layer.chunkCount, 0);
  });

  it("loads packed layer-local voxels across chunks", () => {
    const layer = makeLayer({ position: { x: 10, y: 0, z: 0 } });
    const positions = [0, 0, 0, 5, 1, -3, 0, 0, 1, -1, 2, 2];
    layer.loadPackedVoxels(new Int32Array(positions), [256, 513, 770, 1027]);
    assert.equal(layer.packedAt({ x: 10, y: 0, z: 0 }), 256);
    assert.equal(layer.packedAt({ x: 15, y: 1, z: -3 }), 513);
    assert.equal(layer.packedAt({ x: 10, y: 0, z: 1 }), 770);
    assert.equal(layer.packedAt({ x: 9, y: 2, z: 2 }), 1027);
    assert.deepEqual([layer.voxelCount, layer.chunkCount], [4, 3]);
    assert.equal([...layer.dirtyChunks()].length, 3);
  });
});

describe("VoxelLayer chunk keys", () => {
  it("never alias two chunks", () => {
    const layer = makeLayer();
    for (const cx of [-3, 0, 5]) {
      for (const cy of [-2, 0, 7]) {
        for (const cz of [-1, 0, 9]) {
          const chunk = layer.ensureChunk(cx, cy, cz);
          assert.deepEqual([chunk.cx, chunk.cy, chunk.cz], [cx, cy, cz]);
          assert.equal(layer.ensureChunk(cx, cy, cz), chunk);
        }
      }
    }
    assert.equal(new Set(layer.chunks()).size, 27);
  });

  it("are refused past the packable range, but reads and marks tolerate them", () => {
    const layer = makeLayer();
    for (const [x, y, z] of [[kOutOfRange, 0, 0], [0, -kOutOfRange, 0], [0, 0, kOutOfRange]]) {
      assert.throws(() => layer.ensureChunk(x, y, z), RangeError);
      assert.equal(layer.chunkAt(x, y, z), undefined);
      layer.markChunkDirty(x, y, z);
    }
  });
});

describe("VoxelLayer coordinates and bounds", () => {
  it("can hold the positions its chunks reach, from its own origin", () => {
    const layer = makeLayer({ chunkSize: 8, position: kOffset });
    for (const [axis, reach] of [["x", 8192], ["y", 4096], ["z", 8192]] as const) {
      const origin = kOffset[axis];
      const verdicts = [-reach - 1, -reach, reach - 1, reach].map(
        (distance) => layer.canHold({ ...kOffset, [axis]: origin + distance })
      );
      assert.deepEqual(verdicts, [false, true, true, false], axis);
    }
  });

  it("convert between local and world space", () => {
    const layer = makeLayer({ position: kOffset });
    assert.deepEqual(layer.localToWorld({ x: 4, y: -1, z: 8 }).toArray(), [14, 1, 5]);
    assert.deepEqual(layer.worldToLocal({ x: 14, y: 1, z: 5 }).toArray(), [4, -1, 8]);
  });

  it("follow the outermost voxels, or the position when empty", () => {
    const layer = makeLayer({ position: kOffset });
    assert.equal(layer.localBounds(), null);
    assert.equal(layer.worldBounds(), null);
    assert.deepEqual(layer.worldCenter().toArray(), [10, 2, -3]);
    layer.writeVoxelAt({ x: 8, y: 2, z: -4 }, makeVoxelEntry());
    layer.writeVoxelAt({ x: 12, y: 3, z: -3 }, makeVoxelEntry());
    const [local, world] = [layer.localBounds(), layer.worldBounds()];
    assert.deepEqual([local?.min.toArray(), local?.max.toArray()], [[-2, 0, -1], [3, 2, 1]]);
    assert.deepEqual([world?.min.toArray(), world?.max.toArray()], [[8, 2, -4], [13, 4, -2]]);
    assert.deepEqual(layer.worldCenter().toArray(), [10.5, 3, -3]);
    layer.removeVoxelAt({ x: 12, y: 3, z: -3 });
    assert.deepEqual(layer.worldBounds()?.max.toArray(), [9, 3, -3]);
  });
});

describe("VoxelLayer rebase", () => {
  it("moves the origin, not the voxels, and retires the chunks left behind", () => {
    const layer = makeLayer();
    layer.writeVoxelAt({ x: 1, y: 0, z: 0 }, makeVoxelEntry(1));
    layer.writeVoxelAt({ x: 6, y: 0, z: 0 }, {
      ...makeVoxelEntry(2),
      partner: makeVoxelEntry(3)
    });
    const [kept, retired] = [layer.chunkAt(0, 0, 0), layer.chunkAt(1, 0, 0)];
    layer.rebase({ x: 3, y: 0, z: 0 });
    assert.deepEqual(layer.position, { x: 3, y: 0, z: 0 });
    assert.deepEqual(
      Array.from(layer.localVoxels(), ([x, y, z]) => [x, y, z]).sort(),
      [[-2, 0, 0], [3, 0, 0]]
    );
    assert.deepEqual(layer.voxelAt({ x: 1, y: 0, z: 0 }), makeVoxelEntry(1));
    assert.deepEqual(layer.voxelAt({ x: 6, y: 0, z: 0 })?.partner, makeVoxelEntry(3));
    assert.equal(layer.chunkAt(0, 0, 0), kept);
    assert.equal(layer.chunkAt(1, 0, 0), undefined);
    assert.deepEqual([...layer.drainPendingRemovals()], [retired]);
    assert.deepEqual(new Set(layer.dirtyChunks()), new Set(layer.chunks()));
  });

  it("changes nothing onto its own position", () => {
    const layer = makeLayer({ position: { x: 4, y: 0, z: 0 } });
    layer.writeVoxelAt({ x: 4, y: 0, z: 0 }, makeVoxelEntry());
    const chunk = layer.ensureChunk(0, 0, 0);
    chunk.dirty = false;
    layer.rebase({ x: 4, y: 0, z: 0 });
    assert.equal(layer.chunkAt(0, 0, 0), chunk);
    assert.equal(chunk.dirty, false);
  });
});

describe("VoxelLayer clone", () => {
  it("copies everything but its overrides, sharing nothing", () => {
    const layer = makeLayer({ position: { ...kOffset }, properties: { biome: "forest" } });
    const at = { x: 11, y: 2, z: 3 };
    layer.writeVoxelAt(at, makeVoxelEntry(6, 1));
    const before = serializeVoxelLayer(layer);
    const copy = layer.clone({ visible: false, name: "Cloned", chunkSize: 16 });
    assert.deepEqual(serializeVoxelLayer(copy), { ...before, visible: false, name: "Cloned" });
    assert.equal(copy.chunkSize, 4);
    copy.position.x = 99;
    copy.properties.biome = "desert";
    copy.position.x = kOffset.x;
    copy.removeVoxelAt(at);
    copy.writeVoxelAt({ x: 20, y: 2, z: -3 }, makeVoxelEntry(3));
    assert.deepEqual(serializeVoxelLayer(layer), before);
  });
});

describe("VoxelLayer mergeFrom", () => {
  it("copies voxels through both positions, over the target's own unless told not to", () => {
    for (const [overwrite, winner] of [[undefined, 9], [true, 9], [false, 1]] as const) {
      const source = makeLayer({ position: { x: 5, y: 0, z: 0 } });
      const target = makeLayer({ position: { x: 3, y: 0, z: 0 } });
      source.writeVoxelAt({ x: 6, y: 0, z: 0 }, makeVoxelEntry(9, 1));
      source.writeVoxelAt({ x: 7, y: 0, z: 0 }, makeVoxelEntry(8));
      target.writeVoxelAt({ x: 6, y: 0, z: 0 }, makeVoxelEntry(1));
      const before = voxelContent(source);
      target.mergeFrom(source, { overwrite });
      assert.equal(target.voxelAt({ x: 6, y: 0, z: 0 })?.blockId, winner, `overwrite ${overwrite}`);
      assert.deepEqual(target.voxelAt({ x: 7, y: 0, z: 0 }), makeVoxelEntry(8));
      assert.deepEqual(target.localBounds()?.max.toArray(), [5, 1, 1]);
      assert.deepEqual(voxelContent(source), before);
    }
  });
});
