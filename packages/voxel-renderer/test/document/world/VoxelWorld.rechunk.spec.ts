// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VoxelWorld } from "../../../src/document/world/index.ts";
import {
  deserializeVoxelWorld,
  serializeVoxelWorld
} from "../../../src/document/serialization/index.ts";
import { recordCommands } from "../../helpers/fakes.ts";
import { worldHistory } from "../../helpers/history.ts";
import { clearAllDirty, voxelContent } from "../../helpers/world.ts";

// CONSTANTS
const kCells = [
  { x: 0, y: 0, z: 0 },
  { x: 7, y: 3, z: 15 },
  { x: -1, y: -9, z: -16 },
  { x: 33, y: 0, z: -5 }
];

function seedWorld(
  chunkSize = 4
) {
  const world = new VoxelWorld(chunkSize);
  const ground = world.addLayer("Ground");
  world.placeLayer("Ground", { x: 3, y: -2, z: 5 });
  world.placeVoxelBulk("Ground", kCells.map((position, index) => {
    return { position, blockId: index + 1, rotation: index, flipY: index === 1 };
  }));
  world.placeVoxel("Ground", { position: kCells[2], blockId: 9, flipY: true, merge: true });

  return { world, ground, commands: recordCommands(world) };
}

describe("VoxelWorld.rechunk", () => {
  it("keeps every voxel in place for any size, and back", () => {
    const { world, ground } = seedWorld();
    const before = serializeVoxelWorld(world);
    for (const chunkSize of [1, 2, 8, 16, 32, 1024]) {
      const { ground: expected } = seedWorld(chunkSize);
      assert.equal(world.rechunk(chunkSize), true);
      assert.deepEqual([world.chunkSize, ground.chunkSize], [chunkSize, chunkSize]);
      assert.equal(world.findLayer("Ground"), ground);
      assert.equal(ground.chunkCount, expected.chunkCount, `chunkSize ${chunkSize}`);
      assert.deepEqual(voxelContent(ground), voxelContent(expected), `chunkSize ${chunkSize}`);
      assert.deepEqual(ground.worldBounds(), expected.worldBounds(), `chunkSize ${chunkSize}`);
    }
    world.rechunk(4);
    assert.deepEqual(serializeVoxelWorld(world), before);
  });

  it("does nothing for its own size and refuses an invalid one", () => {
    const { world, commands } = seedWorld();
    assert.equal(world.rechunk(4), false);
    for (const chunkSize of [0, 12, 2048]) {
      assert.equal(world.fitsChunkSize(chunkSize), false);
      assert.throws(() => world.rechunk(chunkSize), /must be a power of two up to 1024/);
      assert.throws(() => world.clear(chunkSize), RangeError);
    }
    assert.equal(world.chunkSize, 4);
    assert.equal(world.voxelCount, 4);
    assert.deepEqual(commands, []);
  });

  it("refuses a size that pushes a chunk out of range", () => {
    for (const position of [{ x: 0, y: 4096, z: 0 }, { x: -8200, y: 0, z: 0 }]) {
      const world = new VoxelWorld(16);
      world.addLayer("Ground");
      world.placeVoxel("Ground", { position, blockId: 1 });
      assert.equal(world.fitsChunkSize(16), true);
      assert.equal(world.fitsChunkSize(8), false);
      assert.throws(() => world.rechunk(8), /reach too far for a chunkSize of 8/);
      assert.equal(world.chunkSize, 16);
      assert.equal(world.voxelAt(position)?.blockId, 1);
    }
  });

  it("marks every new chunk dirty and forgets the removed ones", () => {
    const { world, ground } = seedWorld();
    world.removeVoxel("Ground", { position: kCells[3] });
    world.addLayer("Removed");
    world.placeVoxel("Removed", { position: kCells[0], blockId: 1 });
    world.removeLayer("Removed");
    clearAllDirty(world);
    world.rechunk(8);
    assert.equal([...world.dirtyChunks()].length, ground.chunkCount);
    assert.deepEqual([...world.drainDetachedChunks()], []);
  });

  it("clears to another size without a command, even in a transaction", () => {
    const { world, commands } = seedWorld();
    const position = { x: 20, y: 0, z: 0 };
    world.transaction(() => {
      world.clear(16);
      world.addLayer("Ground");
      world.placeVoxel("Ground", { position, blockId: 5 });
    });
    assert.equal(world.findLayer("Ground")?.chunkSize, 16);
    assert.equal(world.voxelAt(position)?.blockId, 5);
    assert.deepEqual(commands.map(({ action }) => action), ["added", "voxels-patched"]);
  });

  it("undoes an edit made before the change", () => {
    const { world, ground } = seedWorld();
    const history = worldHistory(world);
    const before = ground.packedAt(kCells[0]);
    world.placeVoxel("Ground", { position: kCells[0], blockId: 20 });
    world.rechunk(16);
    history.undo();
    assert.equal(ground.packedAt(kCells[0]), before);
  });

  it("keeps the edits of the transaction it happens in", () => {
    const { world, commands } = seedWorld();
    const peer = new VoxelWorld();
    deserializeVoxelWorld(serializeVoxelWorld(world), peer);
    world.transaction(() => {
      world.placeVoxel("Ground", { position: { x: 20, y: 0, z: 0 }, blockId: 5 });
      world.rechunk(16);
      world.placeVoxel("Ground", { position: { x: 20, y: 0, z: 0 }, blockId: 6 });
      world.placeVoxel("Ground", { position: { x: 21, y: 0, z: 0 }, blockId: 7 });
    });
    for (const command of commands) {
      peer.applyCommand(command);
    }
    assert.deepEqual(
      commands.map(({ action }) => action),
      ["voxels-patched", "world-rechunked", "voxels-patched"]
    );
    assert.equal(peer.voxelAt({ x: 20, y: 0, z: 0 })?.blockId, 6);
    assert.deepEqual(serializeVoxelWorld(peer), serializeVoxelWorld(world));
  });
});
