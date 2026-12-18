// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { mapHistory, MAP_SCOPE } from "../../helpers/history.ts";
import { makeAddedCommand } from "../../helpers/networkCommands.ts";
import {
  convergenceSetup,
  header,
  layerNames,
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

describe("voxel-map convergence", () => {
  test(
    "an undo carries the version of its step, so the server refuses it over a newer peer write",
    async() => {
      const { server, document, edits, deliver, flush } = await convergenceSetup();
      const history = mapHistory(edits);

      document.world.placeVoxel("L1", { position: kOrigin, blockId: 2 });
      await flush();
      deliver();
      await server.receive("A", peerPatch(server.state, "L1", 5));
      history.undo(MAP_SCOPE);
      await flush();
      deliver();

      assert.strictEqual(document.world.voxelAt(kOrigin)?.blockId, 5);
      assert.deepStrictEqual(readWorld(document), readWorld(server.state));
      assert.deepStrictEqual(history.state(MAP_SCOPE).refused, [
        { label: "Edit voxels", refused: { reason: "server" } }
      ]);
    }
  );

  test("a pending new layer is rebased under a remote layer move", async() => {
    const { server, room, document, deliver, flush } = await convergenceSetup();

    document.world.addLayer("L4");
    await server.receive("A", moveToTop(server.state, "L3"));
    deliver();
    await flush();
    deliver();

    assert.strictEqual(room.resyncs, 0);
    assert.deepStrictEqual(layerNames(document).slice(2), ["L1", "L2"]);
    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
  });

  test("a pending command without an inverse resyncs, then converges", async() => {
    const { server, room, document, deliver, flush } = await convergenceSetup();

    document.world.mergeLayer("L1", "L2");
    await server.receive("A", moveToTop(server.state, "L3"));
    deliver();
    assert.strictEqual(room.resyncs, 1);

    await flush();
    deliver();

    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
    assert.deepStrictEqual(layerNames(document), ["L3", "L2"]);
  });

  test("a peer rename does not strand the author's pending strokes", async() => {
    const { server, document, deliver, flush } = await convergenceSetup();

    document.world.placeVoxel("L1", { position: kOrigin, blockId: 2 });
    await server.receive("A", {
      action: "updated",
      layerId: "L1",
      metadata: { options: { name: "Floor" } },
      ...header("A", 4)
    });
    deliver();
    await flush();
    deliver();

    assert.strictEqual(server.state.world.findLayer("Floor")?.voxelAt(kOrigin)?.blockId, 2);
    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
  });

  test("concurrent layers with one name end up with the same unique names", async() => {
    const { server, document, deliver, flush } = await convergenceSetup();

    document.world.addLayer("New");
    await server.receive("A", {
      ...makeAddedCommand("peer-new"),
      metadata: { name: "New", rank: "0V", options: {} },
      ...header("A", 4)
    });
    deliver();
    await flush();
    deliver();

    assert.deepStrictEqual(
      [...layerNames(server.state)].sort(),
      ["L1", "L2", "L3", "New", "New (1)"]
    );
    assert.deepStrictEqual(readWorld(document), readWorld(server.state));
  });
});
