// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  isVoxelWorldCommand,
  VoxelDocument
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VoxelEdits } from "../../../src/history/VoxelEdits.ts";
import { VoxelReconciler } from "../../../src/network/voxelMap/VoxelReconciler.ts";
import type { VoxelMapNetworkCommand } from "../../../src/network/voxelMap/types.ts";
import {
  mapHistory,
  MAP_SCOPE
} from "../../helpers/history.ts";

// CONSTANTS
const kOrigin = {
  x: 0,
  y: 0,
  z: 0
};

function setup() {
  const document = new VoxelDocument({
    chunkSize: 16,
    layers: ["L3", "L2", "L1"]
  });
  const history = mapHistory(new VoxelEdits(document));
  const reconciler = new VoxelReconciler(document);
  const pending: VoxelMapNetworkCommand[] = [];
  document.on("command", (command, { origin }) => {
    if (origin === "local" && isVoxelWorldCommand(command)) {
      const stamped = {
        ...command,
        clientId: "A",
        seq: pending.length + 1,
        timestamp: 0
      };
      pending.push(stamped);
      reconciler.capture(stamped);
    }
    reconciler.observe();
  });

  return {
    document,
    history,
    reconciler,
    pending
  };
}

function names(
  document: VoxelDocument
): string[] {
  return document.world.layers().map((layer) => layer.name);
}

describe("VoxelReconciler", () => {
  test("reverts a pending undo from the cells it changed", () => {
    const { document, history, reconciler, pending } = setup();

    document.world.placeVoxel("L1", { position: kOrigin, blockId: 2 });
    history.undo(MAP_SCOPE);

    assert.strictEqual(pending.length, 2);
    assert.strictEqual(reconciler.revert([pending[1]]), true);
    assert.strictEqual(document.world.voxelAt(kOrigin)?.blockId, 2);
    assert.strictEqual(reconciler.revert([pending[0]]), true);
    assert.strictEqual(document.world.voxelAt(kOrigin), undefined);
  });

  test("reverts a pending re-chunk to the size before it", () => {
    const { document, reconciler, pending } = setup();

    document.world.rechunk(32);
    document.world.rechunk(8);

    assert.strictEqual(reconciler.revert([pending[1]]), true);
    assert.strictEqual(document.chunkSize, 32);
    assert.strictEqual(reconciler.replay(pending[1]), true);
    assert.strictEqual(document.chunkSize, 8);
    assert.strictEqual(reconciler.revert(pending), true);
    assert.strictEqual(document.chunkSize, 16);
  });

  test("reverts a pending removal of a merged cell to both of its shapes", () => {
    const { document, reconciler, pending } = setup();

    document.world.placeVoxel("L1", { position: kOrigin, blockId: 2 });
    document.world.placeVoxel("L1", { position: kOrigin, blockId: 3, merge: true });
    document.world.removeVoxel("L1", { position: kOrigin });

    assert.strictEqual(reconciler.revert([pending[2]]), true);
    assert.strictEqual(document.world.voxelAt(kOrigin)?.partner?.blockId, 3);
  });

  test("reverts layer moves to the order before them", () => {
    const { document, reconciler, pending } = setup();
    const before = names(document);

    document.world.moveLayerTo("L3", 0);
    document.world.moveLayer("L2", "up");

    assert.strictEqual(reconciler.revert(pending), true);
    assert.deepStrictEqual(names(document), before);
  });

  test("reverts a new layer by removing it", () => {
    const { document, reconciler, pending } = setup();

    document.world.addLayer("L4");

    assert.strictEqual(reconciler.revert(pending), true);
    assert.strictEqual(document.world.findLayer("L4"), undefined);
  });

  test("reverts a rename, a visibility and an anchor change to the previous values", () => {
    const { document, reconciler, pending } = setup();
    const layer = document.world.findLayer("L1");
    assert.ok(layer);

    document.world.updateLayer("L1", { name: "Floor", visible: false, anchor: true });

    assert.strictEqual(reconciler.revert(pending), true);
    assert.strictEqual(layer.name, "L1");
    assert.strictEqual(layer.visible, true);
    assert.strictEqual(layer.anchor, false);
  });

  test("reverts a layer position and a clone", () => {
    const { document, reconciler, pending } = setup();
    const layer = document.world.findLayer("L1");
    assert.ok(layer);

    document.world.placeLayer("L1", { x: 4, y: 0, z: 0 });
    document.world.cloneLayer("L1");

    assert.strictEqual(reconciler.revert(pending), true);
    assert.deepStrictEqual(layer.position, kOrigin);
    assert.deepStrictEqual(names(document), ["L1", "L2", "L3"]);
  });

  test("refuses to revert a command it has no inverse for", () => {
    const { document, reconciler, pending } = setup();

    document.world.removeLayer("L1");

    assert.strictEqual(reconciler.revert(pending), false);
    assert.strictEqual(document.world.findLayer("L1"), undefined);
  });

  test("a replay captures the cells it overwrites", () => {
    const { document, reconciler } = setup();
    document.world.placeVoxel("L1", { position: kOrigin, blockId: 5 });
    const l1Layer = document.world.findLayer("L1");
    assert.ok(l1Layer);
    const replayed: VoxelMapNetworkCommand = {
      action: "voxel-set",
      layerId: l1Layer.id,
      metadata: {
        position: kOrigin,
        blockId: 7,
        rotation: 0,
        flipX: false,
        flipY: false,
        flipZ: false
      },
      clientId: "A",
      seq: 9,
      timestamp: 0
    };

    assert.strictEqual(reconciler.replay(replayed), true);
    assert.strictEqual(document.world.voxelAt(kOrigin)?.blockId, 7);
    assert.strictEqual(reconciler.revert([replayed]), true);
    assert.strictEqual(document.world.voxelAt(kOrigin)?.blockId, 5);
  });

  test("a replay on a missing layer is rejected", () => {
    const { reconciler } = setup();

    assert.strictEqual(reconciler.replay({
      action: "voxel-removed",
      layerId: "missing",
      metadata: { position: kOrigin },
      clientId: "A",
      seq: 1,
      timestamp: 0
    }), false);
  });
});
