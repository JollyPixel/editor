// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VoxelChunk,
  DEFAULT_CHUNK_SIZE,
  type VoxelEntry
} from "../../../../src/document/world/index.ts";
import {
  makeVoxelEntry,
  writeChunkVoxel
} from "../../../helpers/voxelEntry.ts";

function makeChunk(
  voxels: [x: number, y: number, z: number, entry?: VoxelEntry][] = []
): VoxelChunk {
  const chunk = new VoxelChunk([1, 2, 3], 8);
  for (const [x, y, z, entry = makeVoxelEntry()] of voxels) {
    writeChunkVoxel(chunk, [x, y, z], entry);
  }

  return chunk;
}

describe("VoxelChunk", () => {
  it("starts empty and dirty, 16 cells wide by default", () => {
    const chunk = new VoxelChunk([3, -1, 7]);
    assert.deepEqual([chunk.cx, chunk.cy, chunk.cz], [3, -1, 7]);
    assert.equal(chunk.size, DEFAULT_CHUNK_SIZE);
    assert.equal(DEFAULT_CHUNK_SIZE, 16);
    assert.equal(chunk.dirty, true);
    assert.equal(chunk.isEmpty(), true);
    assert.equal(chunk.voxelAt(0, 0, 0), undefined);
    assert.equal(chunk.countBlocks().size, 0);
  });

  it("refuses a size that is not a power of two", () => {
    assert.throws(
      () => new VoxelChunk([0, 0, 0], 6),
      /chunkSize must be a power of two up to 1024, received 6/
    );
    for (const size of [0, -8, 2048]) {
      assert.throws(() => new VoxelChunk([0, 0, 0], size), RangeError, `${size}`);
    }
  });

  it("writes, overwrites and removes a voxel, dirtying on change alone", () => {
    const chunk = makeChunk();
    const [first, second] = [makeVoxelEntry(5, 2), makeVoxelEntry(6)];
    const steps: [name: string, step: () => unknown, dirties: boolean, count: number][] = [
      ["write", () => writeChunkVoxel(chunk, [1, 2, 3], first), true, 1],
      ["read", () => assert.deepEqual(chunk.voxelAt(1, 2, 3), first), false, 1],
      ["overwrite", () => writeChunkVoxel(chunk, [1, 2, 3], second), true, 1],
      ["read again", () => assert.deepEqual(chunk.voxelAt(1, 2, 3), second), false, 1],
      ["remove nothing", () => assert.equal(chunk.removeAt(3, 2, 1), false), false, 1],
      ["remove", () => assert.equal(chunk.removeAt(1, 2, 3), true), true, 0]
    ];
    for (const [name, step, dirties, count] of steps) {
      chunk.dirty = false;
      const { revision } = chunk;
      step();
      assert.equal(chunk.dirty, dirties, name);
      assert.equal(chunk.revision !== revision, dirties, name);
      assert.equal(chunk.voxelCount, count, name);
    }
    assert.equal(chunk.voxelAt(1, 2, 3), undefined);
  });

  it("tells a listener about its current and later dirty states until it leaves", () => {
    const chunk = makeChunk();
    const states: boolean[] = [];
    const stop = chunk.onDirtyChange((_, dirty) => states.push(dirty));
    chunk.dirty = false;
    chunk.dirty = false;
    stop();
    chunk.dirty = true;
    assert.deepEqual(states, [true, false]);
  });

  it("round-trips every local coordinate through the linear index", () => {
    const chunk = makeChunk();
    assert.deepEqual([chunk.shift, chunk.mask], [3, 7]);
    for (let index = 0; index < chunk.size ** 3; index++) {
      const { lx, ly, lz } = chunk.fromLinearIndex(index);
      assert.equal(chunk.linearIndex(lx, ly, lz), index);
    }
    assert.deepEqual(chunk.fromLinearIndex(chunk.linearIndex(1, 2, 3)), { lx: 1, ly: 2, lz: 3 });
  });

  it("iterates its entries with their linear indices", () => {
    const [stone, wood] = [makeVoxelEntry(1), makeVoxelEntry(2, 1)];
    const chunk = makeChunk([[0, 0, 0, stone], [2, 1, 3, wood]]);
    assert.deepEqual(
      new Map(chunk.entries()),
      new Map([[0, stone], [chunk.linearIndex(2, 1, 3), wood]])
    );
  });

  it("orders the shapes of a merged cell the same way whichever comes first", () => {
    const [stone, wood] = [makeVoxelEntry(1), makeVoxelEntry(2)];
    const chunk = makeChunk([
      [0, 0, 0, { ...wood, partner: stone }],
      [1, 0, 0, { ...stone, partner: wood }]
    ]);
    assert.deepEqual(chunk.voxelAt(0, 0, 0), { ...stone, partner: wood });
    assert.deepEqual(chunk.voxelAt(1, 0, 0), chunk.voxelAt(0, 0, 0));
    writeChunkVoxel(chunk, [0, 0, 0], wood);
    assert.deepEqual(chunk.voxelAt(0, 0, 0), wood);
  });
});

describe("VoxelChunk bounds", () => {
  it("may contain any cell of the box written so far, even after a removal", () => {
    const chunk = makeChunk();
    assert.equal(chunk.mayContain(0, 0, 0), false);
    writeChunkVoxel(chunk, [2, 3, 4], makeVoxelEntry());
    writeChunkVoxel(chunk, [5, 3, 4], makeVoxelEntry());
    chunk.removeAt(5, 3, 4);
    for (const [x, y, z, inside] of [
      [2, 3, 4, true],
      [3, 3, 4, true],
      [5, 3, 4, true],
      [1, 3, 4, false],
      [6, 3, 4, false],
      [2, 2, 4, false],
      [2, 4, 4, false],
      [2, 3, 3, false],
      [2, 3, 5, false]
    ] as const) {
      assert.equal(chunk.mayContain(x, y, z), inside, `${x},${y},${z}`);
    }
  });

  it("spans its content exactly, reusing the box until it changes", () => {
    const chunk = makeChunk([[2, 3, 4], [5, 1, 6], [7, 7, 7]]);
    chunk.removeAt(7, 7, 7);
    const bounds = chunk.contentBounds();
    assert.deepEqual(bounds, { minX: 2, minY: 1, minZ: 4, maxX: 5, maxY: 3, maxZ: 6 });
    assert.equal(chunk.contentBounds(), bounds);
    chunk.removeAt(5, 1, 6);
    assert.equal(chunk.contentBounds()?.maxX, 2);
    chunk.removeAt(2, 3, 4);
    assert.equal(chunk.contentBounds(), null);
  });
});

describe("VoxelChunk countBlocks()", () => {
  it("counts both shapes of a cell, reusing the histogram until it changes", () => {
    const chunk = makeChunk([
      [0, 0, 0, makeVoxelEntry(1, 0)],
      [1, 0, 0, makeVoxelEntry(1, 3)],
      [2, 0, 0, { ...makeVoxelEntry(1), partner: makeVoxelEntry(2) }]
    ]);
    const counts = chunk.countBlocks();
    assert.deepEqual(counts, new Map([[1, 3], [2, 1]]));
    chunk.removeAt(3, 3, 3);
    assert.equal(chunk.countBlocks(), counts);
    chunk.removeAt(2, 0, 0);
    assert.deepEqual(chunk.countBlocks(), new Map([[1, 2]]));
  });
});

describe("VoxelChunk copies", () => {
  const kMerged = { ...makeVoxelEntry(2, 1), partner: makeVoxelEntry(4) };

  it("clone into a dirty chunk that shares nothing", () => {
    const chunk = makeChunk([[1, 2, 3], [5, 6, 7, kMerged]]);
    chunk.dirty = false;
    const copy = chunk.clone();
    assert.deepEqual([copy.cx, copy.cy, copy.cz, copy.size], [1, 2, 3, 8]);
    assert.equal(copy.dirty, true);
    assert.deepEqual([...copy.packedEntries()], [...chunk.packedEntries()]);
    copy.removeAt(1, 2, 3);
    writeChunkVoxel(copy, [5, 6, 7], makeVoxelEntry(9));
    assert.deepEqual(chunk.voxelAt(1, 2, 3), makeVoxelEntry());
    assert.deepEqual(chunk.voxelAt(5, 6, 7), kMerged);
    assert.equal(chunk.dirty, false);
  });

  it("replace the voxels, bounds and counts of a target, not its place", () => {
    const target = new VoxelChunk([4, 5, 6], 8);
    writeChunkVoxel(target, [0, 0, 0], kMerged);
    target.countBlocks();
    target.dirty = false;
    target.copyFrom(makeChunk([[5, 6, 7, makeVoxelEntry(3)]]));
    assert.deepEqual([target.cx, target.cy, target.cz], [4, 5, 6]);
    assert.equal(target.dirty, true);
    assert.deepEqual([...target.entries()], [[target.linearIndex(5, 6, 7), makeVoxelEntry(3)]]);
    assert.deepEqual([...target.countBlocks()], [[3, 1]]);
    assert.equal(target.mayContain(5, 6, 7), true);
    assert.equal(target.mayContain(0, 0, 0), false);
    target.copyFrom(makeChunk());
    assert.equal(target.isEmpty(), true);
    assert.throws(() => target.copyFrom(new VoxelChunk([0, 0, 0], 16)), RangeError);
  });
});
