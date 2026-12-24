// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ORIGIN } from "../../helpers/commands.ts";
import { convergenceSetup, layerNames } from "../../helpers/convergence.ts";
import { mapHistory, MAP_SCOPE } from "../../helpers/history.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";

// CONSTANTS
const kFar = { x: 0, y: 4096, z: 0 };

type Convergence = Awaited<ReturnType<typeof convergenceSetup>>;

function assertConverged(
  { server, document }: Convergence
): void {
  assert.equal(document.chunkSize, server.state.world.chunkSize);
  assert.deepEqual(document.save().layers, server.state.toJSON().layers);
}

function place(
  { document }: Convergence,
  blockId: number,
  position = ORIGIN
): void {
  document.world.placeVoxel("L1", { position, blockId });
}

describe("voxel-map convergence", () => {
  test("concurrent layer moves leave the author in the server's order", async() => {
    const map = await convergenceSetup();
    assert.deepEqual(layerNames(map.document), ["L1", "L2", "L3"]);

    map.document.world.moveLayerTo("L2", 0);
    await map.peerMovesToTop("L3");
    await map.exchange();

    assert.deepEqual(layerNames(map.document), ["L3", "L2", "L1"]);
    assertConverged(map);
  });

  test("a newer local voxel write survives an older peer write to the same cell", async(t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 200 });
    const map = await convergenceSetup();

    place(map, 2);
    await map.peerPatch("L1", 1);
    await map.exchange();

    assert.equal(map.document.world.voxelAt(ORIGIN)?.blockId, 2);
    assertConverged(map);
  });

  test("a voxel replay the server refuses is corrected, not resynced", async() => {
    const map = await convergenceSetup();
    await map.peerPatch("L1", 1);
    map.deliver();
    const received: string[] = [];
    map.room.on("message", ({ type }) => received.push(type));

    await map.server.receive("B", {
      action: "voxels-patched",
      layerId: "L1",
      metadata: flatPatch([0, 0, 0, 0, 0]),
      clientId: "B",
      seq: 1,
      timestamp: 0,
      basis: 3
    });
    map.deliver();

    assert.deepEqual(received, ["correction"]);
    assert.equal(map.document.world.voxelAt(ORIGIN)?.blockId, 1);
    assertConverged(map);
  });

  test("a remote layer move is applied under pending writes, a new layer and an undo", async() => {
    const map = await convergenceSetup();
    const { document, room } = map;
    const history = mapHistory(map.edits);

    place(map, 2);
    history.undo(MAP_SCOPE);
    document.world.placeVoxel("L2", { position: ORIGIN, blockId: 3 });
    document.world.addLayer("L4");
    await map.peerMovesToTop("L3");
    map.deliver();

    assert.equal(room.resyncs, 0);
    assert.deepEqual(layerNames(document).slice(2), ["L1", "L2"]);
    assert.equal(document.world.findLayer("L1")?.voxelAt(ORIGIN), undefined);
    assert.equal(document.world.findLayer("L2")?.voxelAt(ORIGIN)?.blockId, 3);
    await map.exchange();
    assertConverged(map);
  });

  test("a pending command without an inverse resyncs, then converges", async() => {
    const map = await convergenceSetup();

    map.document.world.mergeLayer("L1", "L2");
    await map.peerMovesToTop("L3");
    map.deliver();
    assert.equal(map.room.resyncs, 1);

    await map.exchange();
    assert.deepEqual(layerNames(map.document), ["L3", "L2"]);
    assertConverged(map);
  });

  test("a peer rename does not strand the author's pending strokes", async() => {
    const map = await convergenceSetup();

    place(map, 2);
    await map.peer({
      action: "updated",
      layerId: "L1",
      metadata: { options: { name: "Floor" } }
    });
    map.deliver();
    await map.exchange();

    assert.equal(map.server.state.world.findLayer("Floor")?.voxelAt(ORIGIN)?.blockId, 2);
    assertConverged(map);
  });

  test("concurrent layers with one name end up with the same unique names", async() => {
    const map = await convergenceSetup();

    map.document.world.addLayer("New");
    await map.peer({
      action: "added",
      layerId: "peer-new",
      metadata: { name: "New", rank: "0V", options: {} }
    });
    map.deliver();
    await map.exchange();

    assert.deepEqual(layerNames(map.server.state).sort(), ["L1", "L2", "L3", "New", "New (1)"]);
    assertConverged(map);
  });
});

describe("voxel-map convergence - history", () => {
  test("a peer write landing after the server confirmed an edit refuses its step", async() => {
    const map = await convergenceSetup();
    const history = mapHistory(map.edits);

    place(map, 2);
    await map.exchange();
    await map.peerPatch("L1", 5);
    map.deliver();

    assert.deepEqual(history.state(MAP_SCOPE).refused, [
      { label: "Edit voxels", refused: { reason: "peer", clientId: "A" } }
    ]);
  });

  test("the server refuses an undo over a newer peer write, by the version of its step", async() => {
    const map = await convergenceSetup();
    const history = mapHistory(map.edits);

    place(map, 2);
    await map.exchange();
    await map.peerPatch("L1", 5);
    history.undo(MAP_SCOPE);
    await map.exchange();

    assert.equal(map.document.world.voxelAt(ORIGIN)?.blockId, 5);
    assert.deepEqual(history.state(MAP_SCOPE).refused, [
      { label: "Edit voxels", refused: { reason: "server" } }
    ]);
    assertConverged(map);
  });

  test("a re-chunk keeps the steps made before it and adds none", async() => {
    const map = await convergenceSetup();
    const history = mapHistory(map.edits);

    place(map, 2);
    map.document.world.rechunk(32);
    history.undo(MAP_SCOPE);
    await map.exchange();

    assert.equal(map.document.world.voxelAt(ORIGIN), undefined);
    assert.equal(map.document.chunkSize, 32);
    assertConverged(map);
  });
});

describe("voxel-map convergence - re-chunk", () => {
  test("a re-chunk and the peer edits made meanwhile all survive", async() => {
    const map = await convergenceSetup();

    place(map, 2);
    map.document.world.rechunk(32);
    await map.peerPatch("L2", 5);
    await map.peerMovesToTop("L3");
    map.deliver();
    assert.equal(map.room.resyncs, 0);
    assert.equal(map.document.chunkSize, 32);
    await map.exchange();

    assert.equal(map.server.state.world.chunkSize, 32);
    assert.equal(map.document.world.findLayer("L2")?.voxelAt(ORIGIN)?.blockId, 5);
    assertConverged(map);
  });

  test("the last of two concurrent re-chunks wins", async(t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 200 });
    const map = await convergenceSetup();

    map.document.world.rechunk(32);
    await map.peer({ action: "world-rechunked", chunkSize: 8 });
    map.deliver();
    await map.exchange();

    assert.equal(map.server.state.world.chunkSize, 32);
    assertConverged(map);
  });

  test("a pending re-chunk gives way to a peer voxel it cannot hold", async() => {
    const map = await convergenceSetup();

    map.document.world.rechunk(8);
    await map.peerPatch("L2", 5, kFar);
    map.deliver();
    assert.equal(map.document.world.voxelAt(kFar)?.blockId, 5);
    await map.exchange();

    assert.equal(map.server.state.world.chunkSize, 16);
    assertConverged(map);
  });

  test("a peer re-chunk drops a pending voxel it cannot hold", async() => {
    const map = await convergenceSetup();

    place(map, 2, kFar);
    await map.peer({ action: "world-rechunked", chunkSize: 8 });
    map.deliver();

    assert.equal(map.document.chunkSize, 8);
    assert.equal(map.document.world.voxelAt(kFar), undefined);
    assertConverged(map);
  });
});
