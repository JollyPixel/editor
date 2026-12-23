// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import { makeLayer } from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };

describe("VoxelLayer dirtyChunks", () => {
  it("lists a chunk from its first write until it is marked clean", () => {
    const layer = makeLayer();
    const { dirtyRevision } = layer;
    layer.writeVoxelAt(kOrigin, makeVoxelEntry());
    const chunk = layer.ensureChunk(0, 0, 0);
    assert.deepEqual([...layer.dirtyChunks()], [chunk]);
    assert.ok(layer.dirtyRevision > dirtyRevision);
    chunk.dirty = false;
    assert.deepEqual([...layer.dirtyChunks()], []);
    layer.markChunkDirty(0, 0, 0);
    assert.deepEqual([...layer.dirtyChunks()], [chunk]);
  });

  it("forgets a removed chunk without silencing its other listeners", () => {
    const layer = makeLayer();
    layer.writeVoxelAt(kOrigin, makeVoxelEntry());
    const chunk = layer.ensureChunk(0, 0, 0);
    const changes: boolean[] = [];
    chunk.onDirtyChange((_, dirty) => changes.push(dirty));
    layer.removeVoxelAt(kOrigin);
    chunk.dirty = false;
    chunk.dirty = true;
    assert.deepEqual(changes, [true, false, true]);
    assert.deepEqual([...layer.dirtyChunks()], []);
  });

  it("belongs to one layer, not its clones", () => {
    const layer = makeLayer();
    layer.writeVoxelAt(kOrigin, makeVoxelEntry());
    const copy = layer.clone();
    assert.equal([...copy.dirtyChunks()].length, 1);
    for (const chunk of copy.chunks()) {
      chunk.dirty = false;
    }
    assert.equal([...copy.dirtyChunks()].length, 0);
    assert.equal([...layer.dirtyChunks()].length, 1);
  });

  it("covers the chunks overlapping a world box, through the layer position", () => {
    const layer = makeLayer({ position: { x: 4, y: 0, z: 0 } });
    for (const x of [4, 8, 12]) {
      layer.writeVoxelAt({ x, y: 0, z: 0 }, makeVoxelEntry());
    }
    for (const chunk of layer.chunks()) {
      chunk.dirty = false;
    }
    layer.markBoxDirty({ x: 7, y: 0, z: 0 }, { x: 8, y: 0, z: 0 });
    assert.deepEqual(Array.from(layer.dirtyChunks(), ({ cx }) => cx), [0, 1]);
  });
});

describe("VoxelLayer revision", () => {
  it("advances on every write path, even while a chunk stays dirty", () => {
    const layer = makeLayer();
    const writes: Array<() => void> = [
      () => layer.writeVoxelAt({ x: 1, y: 0, z: 0 }, makeVoxelEntry()),
      () => layer.writeVoxelAt({ x: 2, y: 0, z: 0 }, makeVoxelEntry()),
      () => layer.loadPackedVoxels(new Int32Array([3, 0, 0]), [256]),
      () => layer.loadPackedChunk([1, 0, 0], [0], [256]),
      () => layer.removeVoxelAt({ x: 1, y: 0, z: 0 }),
      () => layer.rebase({ x: 2, y: 0, z: 0 })
    ];
    for (const write of writes) {
      const before = layer.revision;
      write();
      assert.ok(layer.revision > before, String(write));
    }
  });
});
