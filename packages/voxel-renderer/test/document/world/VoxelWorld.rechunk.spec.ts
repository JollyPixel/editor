// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VoxelWorld,
  type VoxelCoord,
  type VoxelLayer
} from "../../../src/document/world/index.ts";
import type { VoxelWorldContentCommand } from "../../../src/document/commands/index.ts";
import {
  deserializeVoxelWorld,
  serializeVoxelWorld
} from "../../../src/document/serialization/index.ts";
import { recordCommands } from "../../helpers/fakes.ts";
import { worldHistory } from "../../helpers/history.ts";
import {
  clearAllDirty,
  voxelContent
} from "../../helpers/world.ts";

// CONSTANTS
const kLayer = "Ground";
const kCells: readonly VoxelCoord[] = [
  { x: 0, y: 0, z: 0 },
  { x: 7, y: 3, z: 15 },
  { x: -1, y: -9, z: -16 },
  { x: 33, y: 0, z: -5 }
];

function seededWorld(
  chunkSize = 4
): VoxelWorld {
  const world = new VoxelWorld(chunkSize);
  world.addLayer(kLayer);
  world.placeLayer(kLayer, { x: 3, y: -2, z: 5 });
  world.placeVoxelBulk(kLayer, kCells.map((position, index) => {
    return {
      position,
      blockId: index + 1,
      rotation: index,
      flipY: index === 1
    };
  }));
  world.placeVoxel(kLayer, {
    position: kCells[2],
    blockId: 9,
    flipY: true,
    merge: true
  });

  return world;
}

function ground(
  world: VoxelWorld
): VoxelLayer {
  const layer = world.findLayer(kLayer);
  assert.ok(layer !== undefined);

  return layer;
}

describe("VoxelWorld.rechunk", () => {
  for (const chunkSize of [1, 2, 8, 16, 32, 1024]) {
    it(`keeps every voxel in place from 4 to ${chunkSize}`, () => {
      const world = seededWorld();
      const layer = ground(world);

      assert.equal(world.rechunk(chunkSize), true);

      const expected = ground(seededWorld(chunkSize));
      assert.equal(world.chunkSize, chunkSize);
      assert.equal(ground(world), layer);
      assert.equal(layer.chunkSize, chunkSize);
      assert.equal(layer.chunkCount, expected.chunkCount);
      assert.deepEqual(voxelContent(layer), voxelContent(expected));
      assert.deepEqual(layer.worldBounds(), expected.worldBounds());
    });
  }

  it("saves the same document after a round trip", () => {
    const world = seededWorld();
    const before = serializeVoxelWorld(world);

    world.rechunk(32);
    world.rechunk(4);

    assert.deepEqual(serializeVoxelWorld(world), before);
  });

  it("emits one command a peer can replay", () => {
    const world = seededWorld();
    const peer = new VoxelWorld();
    deserializeVoxelWorld(serializeVoxelWorld(world), peer);
    const commands = recordCommands(world);

    world.rechunk(16);

    assert.deepEqual(commands, [{ action: "world-rechunked", chunkSize: 16 }]);
    for (const command of commands) {
      peer.applyCommand(command);
    }
    assert.deepEqual(serializeVoxelWorld(peer), serializeVoxelWorld(world));
  });

  it("does nothing for the size it already has", () => {
    const world = seededWorld();
    const commands = recordCommands(world);

    assert.equal(world.rechunk(4), false);
    assert.deepEqual(commands, []);
  });

  for (const chunkSize of [0, 12, 2048]) {
    it(`refuses ${chunkSize}, not a power of two up to 1024`, () => {
      const world = seededWorld();

      assert.equal(world.fitsChunkSize(chunkSize), false);
      assert.throws(
        () => world.rechunk(chunkSize),
        /must be a power of two up to 1024/
      );
      assert.equal(world.chunkSize, 4);
    });
  }

  it("refuses a size that pushes a chunk out of range", () => {
    const world = new VoxelWorld(16);
    world.addLayer(kLayer);
    world.placeVoxel(kLayer, {
      position: { x: 0, y: 4096, z: 0 },
      blockId: 1
    });

    assert.equal(world.fitsChunkSize(16), true);
    assert.equal(world.fitsChunkSize(8), false);
    assert.throws(() => world.rechunk(8), /reach too far for a chunkSize of 8/);
    assert.equal(world.chunkSize, 16);
    assert.equal(world.voxelAt({ x: 0, y: 4096, z: 0 })?.blockId, 1);
  });

  it("marks every new chunk dirty and forgets the removed ones", () => {
    const world = seededWorld();
    world.removeVoxel(kLayer, { position: kCells[3] });
    clearAllDirty(world);

    world.rechunk(8);

    assert.equal([...world.dirtyChunks()].length, ground(world).chunkCount);
    assert.deepEqual([...world.drainDetachedChunks()], []);
  });

  it("clears to another size without a command, even in a transaction", () => {
    const world = seededWorld();
    const commands = recordCommands(world);

    world.transaction(() => {
      world.clear(16);
      world.addLayer(kLayer);
      world.placeVoxel(kLayer, { position: { x: 20, y: 0, z: 0 }, blockId: 5 });
    });

    assert.equal(world.chunkSize, 16);
    assert.equal(ground(world).chunkSize, 16);
    assert.equal(world.voxelAt({ x: 20, y: 0, z: 0 })?.blockId, 5);
    assert.deepEqual(
      commands.map(({ action }) => action),
      ["added", "voxels-patched"]
    );
    assert.throws(() => world.clear(12), RangeError);
    assert.equal(ground(world).voxelCount, 1);
  });

  it("undoes an edit made before the change", () => {
    const world = seededWorld();
    const history = worldHistory(world);
    const before = ground(world).packedAt(kCells[0]);
    world.placeVoxel(kLayer, { position: kCells[0], blockId: 20 });

    world.rechunk(16);
    history.undo();

    assert.equal(ground(world).packedAt(kCells[0]), before);
  });

  it("keeps the edits of the transaction it happens in", () => {
    const world = seededWorld();
    const peer = new VoxelWorld();
    deserializeVoxelWorld(serializeVoxelWorld(world), peer);
    const commands: VoxelWorldContentCommand[] = recordCommands(world);

    world.transaction(() => {
      world.placeVoxel(kLayer, { position: { x: 20, y: 0, z: 0 }, blockId: 5 });
      world.rechunk(16);
      world.placeVoxel(kLayer, { position: { x: 20, y: 0, z: 0 }, blockId: 6 });
      world.placeVoxel(kLayer, { position: { x: 21, y: 0, z: 0 }, blockId: 7 });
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
