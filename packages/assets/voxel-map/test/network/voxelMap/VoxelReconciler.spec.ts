// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  isVoxelWorldCommand,
  VoxelDocument,
  type VoxelWorld
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VoxelEdits } from "#src/history/VoxelEdits.ts";
import { VoxelReconciler } from "#src/network/voxelMap/VoxelReconciler.ts";
import type { VoxelMapNetworkCommand } from "#src/network/voxelMap/types.ts";
import {
  EMPTY_WORLD,
  mapCommand,
  ORIGIN,
  patchCommand
} from "../../helpers/commands.ts";
import { mapHistory, MAP_SCOPE } from "../../helpers/history.ts";

function setup() {
  const document = new VoxelDocument({
    chunkSize: 16,
    layers: ["L3", "L2", "L1"]
  });
  document.world.placeVoxel("L1", { position: ORIGIN, blockId: 5 });
  document.world.placeVoxel("L1", { position: ORIGIN, blockId: 4, merge: true });
  const history = mapHistory(new VoxelEdits(document));
  const reconciler = new VoxelReconciler(document);
  const pending: VoxelMapNetworkCommand[] = [];
  document.on("command", (command, { origin }) => {
    if (origin === "local" && isVoxelWorldCommand(command)) {
      const stamped = mapCommand(command, { seq: pending.length + 1 });
      pending.push(stamped);
      reconciler.capture(stamped);
    }
    reconciler.observe(command);
  });

  return {
    document,
    world: document.world,
    history,
    reconciler,
    pending,
    blockId: () => document.world.voxelAt(ORIGIN)?.blockId
  };
}

describe("VoxelReconciler", () => {
  const edits: Record<string, (world: VoxelWorld) => void> = {
    "a voxel write": (world) => world.placeVoxel("L1", { position: ORIGIN, blockId: 2 }),
    "a merge then a removal": (world) => {
      world.placeVoxel("L1", { position: ORIGIN, blockId: 3, merge: true });
      world.removeVoxel("L1", { position: ORIGIN });
    },
    "a cell written twice at once": (world) => world.transaction(() => {
      world.placeVoxel("L1", { position: ORIGIN, blockId: 2 });
      world.placeVoxel("L1", { position: ORIGIN, blockId: 3 });
    }),
    "re-chunks": (world) => {
      world.rechunk(32);
      world.rechunk(8);
    },
    "layer moves": (world) => {
      world.moveLayerTo("L3", 0);
      world.moveLayer("L2", "up");
    },
    "a new layer": (world) => world.addLayer("L4"),
    "layer options": (world) => world.updateLayer("L1", {
      name: "Floor",
      visible: false,
      anchor: true,
      compositing: "replace",
      properties: { biome: "snow" }
    }),
    "a layer position": (world) => world.placeLayer("L1", { x: 4, y: 0, z: 0 }),
    "a clone": (world) => world.cloneLayer("L1")
  };
  for (const [name, edit] of Object.entries(edits)) {
    test(`reverts ${name} to the world before, and replays it`, () => {
      const { document, world, reconciler, pending } = setup();
      const before = document.save();
      edit(world);
      const after = document.save();
      assert.notDeepEqual(after, before);

      for (let round = 0; round < 2; round++) {
        assert.equal(reconciler.revert(pending), true);
        assert.deepEqual(document.save(), before);
        for (const command of pending) {
          assert.equal(reconciler.replay(command), true);
        }
        assert.deepEqual(document.save(), after);
      }
    });
  }

  test("replays object moves against the new sibling order", () => {
    const { world, reconciler, pending } = setup();
    const layer = world.objectLayers.add("Markers");
    for (const id of ["start", "end", "exit"]) {
      world.objectLayers.addObject(layer.name, {
        id,
        name: id,
        visible: true,
        ...ORIGIN
      });
    }
    pending.length = 0;

    function ids(): string[] {
      return layer.objects.map((object) => object.id);
    }

    world.objectLayers.reorderObject(layer.name, "start", "end", "after");
    assert.deepEqual(ids(), ["end", "start", "exit"]);
    assert.equal(reconciler.revert(pending), true);
    assert.deepEqual(ids(), ["start", "end", "exit"]);

    world.objectLayers.reorderObject(layer.name, "exit", "end", "before");
    assert.equal(reconciler.replay(pending[0]), true);
    assert.deepEqual(ids(), ["exit", "end", "start"]);
    assert.equal(reconciler.revert([pending[0]]), true);
    assert.deepEqual(ids(), ["start", "exit", "end"]);
  });

  test("reverts a pending undo from the cells it changed", () => {
    const { world, history, reconciler, pending, blockId } = setup();
    const original = blockId();
    world.placeVoxel("L1", { position: ORIGIN, blockId: 2 });
    history.undo(MAP_SCOPE);

    assert.equal(pending.length, 2);
    assert.equal(reconciler.revert([pending[1]]), true);
    assert.equal(blockId(), 2);
    assert.equal(reconciler.revert([pending[0]]), true);
    assert.equal(blockId(), original);
  });

  test("reverts a pending layer transform from the cells it changed", () => {
    const { document, world, reconciler, pending } = setup();
    world.placeVoxel("L1", { position: { x: 2, y: 0, z: 0 }, blockId: 6 });
    const before = document.save();

    world.transformLayer("L1", { rotation: 1 });

    assert.notDeepEqual(document.save(), before);
    assert.equal(reconciler.revert(pending.slice(1)), true);
    assert.deepEqual(document.save(), before);
  });

  test("reverts nothing when one command has no inverse", () => {
    const { world, reconciler, pending, blockId } = setup();
    world.placeVoxel("L1", { position: ORIGIN, blockId: 2 });
    world.removeLayer("L2");

    assert.equal(reconciler.revert(pending), false);
    assert.equal(blockId(), 2);
    assert.equal(world.findLayer("L2"), undefined);
  });

  test("a replay is refused on a missing layer, and leaves a world replacement to the server", () => {
    const { document, reconciler } = setup();
    const before = document.save();
    const missing = { layerId: "missing" };
    const replaced = mapCommand({ action: "world-replace", data: EMPTY_WORLD });

    for (const command of [
      patchCommand([0, 0, 0, 0, 0], {}, "missing"),
      mapCommand({ ...missing, action: "updated", metadata: { options: { name: "Floor" } } }),
      mapCommand({ ...missing, action: "layer-moved", metadata: { rank: "V" } })
    ]) {
      assert.equal(reconciler.replay(command), false);
      assert.equal(reconciler.revert([command]), false);
    }
    assert.equal(reconciler.replay(replaced), true);
    assert.equal(reconciler.revert([replaced]), true);
    assert.deepEqual(document.save(), before);
  });
});
