// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { mapHistory, MAP_SCOPE } from "../../helpers/history.ts";
import {
  convergenceSetup,
  header,
  moveToTop,
  peerPatch,
  readWorld
} from "../../helpers/convergence.ts";

// CONSTANTS
const kOrigin = {
  x: 0,
  y: 0,
  z: 0
};
const kFar = {
  x: 0,
  y: 4096,
  z: 0
};

describe("voxel-map convergence - re-chunk", () => {
  test("a re-chunk and a peer edit made meanwhile both survive", async() => {
    const { server, room, document, deliver, flush } = await convergenceSetup();

    document.world.placeVoxel("L1", { position: kOrigin, blockId: 2 });
    document.world.rechunk(32);
    await server.receive("A", peerPatch(server.state, "L2", 5));
    await server.receive("A", {
      ...moveToTop(server.state, "L3"),
      ...header("A", 5)
    });
    deliver();
    assert.strictEqual(room.resyncs, 0);
    assert.strictEqual(document.chunkSize, 32);
    await flush();
    deliver();

    assert.strictEqual(server.state.world.chunkSize, 32);
    assert.strictEqual(document.chunkSize, 32);
    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
  });

  test("the last of two concurrent re-chunks wins", async(t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 200 });
    const { server, document, deliver, flush } = await convergenceSetup();

    document.world.rechunk(32);
    await server.receive("A", {
      action: "world-rechunked",
      chunkSize: 8,
      ...header("A", 4)
    });
    deliver();
    await flush();
    deliver();

    assert.strictEqual(server.state.world.chunkSize, 32);
    assert.strictEqual(document.chunkSize, 32);
  });

  test("a pending re-chunk gives way to a peer voxel it cannot hold", async() => {
    const { server, document, deliver, flush } = await convergenceSetup();

    document.world.rechunk(8);
    await server.receive("A", peerPatch(server.state, "L2", 5, kFar));
    deliver();
    assert.strictEqual(document.world.voxelAt(kFar)?.blockId, 5);
    await flush();
    deliver();

    assert.strictEqual(server.state.world.chunkSize, 16);
    assert.strictEqual(document.chunkSize, 16);
    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
  });

  test("a peer re-chunk drops a pending voxel it cannot hold", async() => {
    const { server, document, deliver } = await convergenceSetup();

    document.world.placeVoxel("L1", { position: kFar, blockId: 2 });
    await server.receive("A", {
      action: "world-rechunked",
      chunkSize: 8,
      ...header("A", 4)
    });
    deliver();

    assert.strictEqual(document.chunkSize, 8);
    assert.strictEqual(document.world.voxelAt(kFar), undefined);
    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
  });

  test("a re-chunk keeps the steps made before it and adds none", async() => {
    const { server, document, edits, deliver, flush } = await convergenceSetup();
    const history = mapHistory(edits);

    document.world.placeVoxel("L1", { position: kOrigin, blockId: 2 });
    document.world.rechunk(32);
    history.undo(MAP_SCOPE);
    await flush();
    deliver();

    assert.strictEqual(document.world.voxelAt(kOrigin), undefined);
    assert.strictEqual(document.chunkSize, 32);
    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
  });
});
