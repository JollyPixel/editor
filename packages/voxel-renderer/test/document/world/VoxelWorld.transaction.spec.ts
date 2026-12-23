// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelCellChange } from "../../../src/document/world/index.ts";
import type { VoxelWorldContentCommand } from "../../../src/document/commands/index.ts";
import { worldHistory } from "../../helpers/history.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";
import { makeWorld, writeVoxel } from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kNext = { x: 1, y: 0, z: 0 };

function patched(
  layerId: string,
  cells: number[]
): VoxelWorldContentCommand {
  return { action: "voxels-patched", layerId, metadata: flatPatch(cells) };
}

describe("VoxelWorld.transaction", () => {
  it("writes at once but emits one patch per layer at the outermost end, last write winning", () => {
    const { world, layers: [ground, top], commands } = makeWorld("Ground", "Top");
    const result = world.transaction(() => {
      world.transaction(() => world.placeVoxel("Ground", { position: kOrigin, blockId: 3 }));
      world.placeVoxel("Top", { position: { x: 5, y: 0, z: 0 }, blockId: 7 });
      world.placeVoxel("Ground", { position: kOrigin, blockId: 4, rotation: 1 });
      world.placeVoxelBulk("Ground", [{ position: { x: 1, y: 2, z: 3 }, blockId: 9 }]);
      assert.deepEqual(commands, []);

      return ground.voxelAt(kOrigin)?.blockId;
    });
    assert.equal(result, 4);
    assert.deepEqual(commands, [
      patched(ground.id, [0, 0, 0, 4, 1, 1, 2, 3, 9, 0]),
      patched(top.id, [5, 0, 0, 7, 0])
    ]);
  });

  it("keeps first-write order and last values for every cell of a chunk", () => {
    const { world, layers: [ground], commands } = makeWorld("Ground");
    const cells = Array.from({ length: 64 }, (_, index) => {
      return { x: 3 - (index % 4), y: (index >> 2) % 4, z: index >> 4 };
    });
    world.transaction(() => {
      cells.forEach((position) => world.placeVoxel("Ground", { position, blockId: 2 }));
      cells.toReversed().forEach((position) => world.placeVoxel("Ground", { position, blockId: 3 }));
    });
    assert.deepEqual(
      commands,
      [patched(ground.id, cells.flatMap(({ x, y, z }) => [x, y, z, 3, 0]))]
    );
  });

  it("drops cells that end unchanged, emitting nothing when none is left", () => {
    const { world, layers: [ground], commands } = makeWorld("Ground");
    writeVoxel(world, "Ground", kOrigin);
    function toggleNext() {
      world.placeVoxel("Ground", { position: kNext, blockId: 5 });
      world.removeVoxelBulk("Ground", [{ position: kNext }]);
    }
    world.transaction(toggleNext);
    assert.deepEqual(commands, []);
    world.transaction(() => {
      world.removeVoxel("Ground", { position: kOrigin });
      toggleNext();
    });
    assert.deepEqual(commands, [patched(ground.id, [0, 0, 0, 0, 0])]);
  });

  it("flushes pending cells ahead of a structural command", () => {
    const { world, layers: [ground], commands } = makeWorld("Ground");
    world.transaction(() => {
      world.placeVoxel("Ground", { position: kOrigin, blockId: 2 });
      world.translateLayer("Ground", { x: 4, y: 0, z: 0 });
      world.placeVoxel("Ground", { position: kOrigin, blockId: 3 });
    });
    assert.deepEqual(commands, [
      patched(ground.id, [0, 0, 0, 2, 0]),
      {
        action: "position-updated",
        layerId: ground.id,
        metadata: { position: { x: 4, y: 0, z: 0 } }
      },
      patched(ground.id, [0, 0, 0, 3, 0])
    ]);
  });

  it("still flushes when the callback throws", () => {
    const { world, commands } = makeWorld("Ground");
    assert.throws(() => world.transaction(() => {
      world.placeVoxel("Ground", { position: kOrigin, blockId: 2 });
      throw new Error("boom");
    }), /boom/);
    assert.equal(commands.length, 1);
  });

  it("stays quiet and unrecorded inside silently(), even after an error", () => {
    const { world, commands } = makeWorld("Ground");
    const history = worldHistory(world);
    world.silently(() => {
      world.transaction(() => world.placeVoxel("Ground", { position: kOrigin, blockId: 2 }));
      world.placeVoxel("Ground", { position: kNext, blockId: 2 });
      world.patchVoxels("Ground", flatPatch([2, 0, 0, 2, 0]));
    });
    assert.deepEqual(commands, []);
    assert.equal(history.canUndo, false);
    assert.equal(world.voxelCount, 3);
    assert.throws(() => world.silently(() => {
      throw new Error("boom");
    }), /boom/);
    world.removeVoxel("Ground", { position: kOrigin });
    assert.equal(commands.length, 1);
  });
});

describe("VoxelWorld.patchVoxels", () => {
  it("emits a copy of the cells as given, and nothing for none", () => {
    const { world, layers: [ground], commands } = makeWorld("Ground");
    const patch = flatPatch([0, 0, 0, 2, 0, 1, 0, 0, 3, 1, 0, 0, 0, 4, 0]);
    world.patchVoxels("Ground", patch);
    world.patchVoxels("Ground", flatPatch([]));
    const [command, ...others] = commands;
    assert.deepEqual(others, []);
    assert.equal(command.action, "voxels-patched");
    assert.deepEqual(command.metadata, patch);
    assert.notEqual(command.metadata.cells, patch.cells);
    assert.notEqual(command.metadata.palette, patch.palette);
    assert.equal(ground.voxelAt(kOrigin)?.blockId, 4);
    assert.deepEqual(ground.voxelAt(kNext), { blockId: 3, transform: 1 });
  });

  it("joins an enclosing transaction", () => {
    const { world, commands } = makeWorld("Ground");
    world.transaction(() => {
      world.placeVoxel("Ground", { position: kOrigin, blockId: 2 });
      world.patchVoxels("Ground", flatPatch([0, 0, 0, 0, 0]));
    });
    assert.deepEqual(commands, []);
    assert.equal(world.voxelAt(kOrigin), undefined);
  });

  it("writes nothing when the patch is malformed or its layer unknown", () => {
    const { world, commands } = makeWorld("Ground");
    for (const patch of [
      { palette: [1, 0], cells: [0, 0, 0] },
      { palette: [2, 0, -5, 0], cells: [0, 0, 0, 0, 1, 0, 0, 1] }
    ]) {
      assert.throws(() => world.patchVoxels("Ground", patch), RangeError);
    }
    assert.throws(
      () => world.patchVoxels("NoSuch", flatPatch([0, 0, 0, 1, 0])),
      /layer "NoSuch" does not exist/
    );
    world.patchVoxels("NoSuch", flatPatch([0, 0, 0, 0, 0]));
    assert.deepEqual(commands, []);
    assert.deepEqual([...world.chunks()], []);
  });

  it("publishes the cells written before one out of range", () => {
    const { world, layers: [ground], commands } = makeWorld("Ground");
    assert.throws(
      () => world.patchVoxels("Ground", flatPatch([0, 0, 0, 2, 0, 1 << 20, 0, 0, 2, 0])),
      /out of range/
    );
    assert.deepEqual(commands, [patched(ground.id, [0, 0, 0, 2, 0])]);
  });
});

describe("VoxelWorld recorders", () => {
  it("receive each changed cell until removed, unrecorded ones on request", () => {
    const { world, layers: [{ id: layerId }] } = makeWorld("Ground");
    const recorded: VoxelCellChange[] = [];
    const observed: VoxelCellChange[] = [];
    const [recorder, observer] = [recorded, observed].map((received) => {
      return {
        record(changes: VoxelCellChange[]) {
          assert.ok(changes.length > 0);
          received.push(...changes);
        }
      };
    });
    world.addRecorder(recorder);
    world.addRecorder(observer, { includeUnrecorded: true });
    function change(
      position: VoxelCellChange["position"],
      before: number,
      after: number
    ): VoxelCellChange {
      return { layerId, position, before, after, beforePartner: -1, afterPartner: -1 };
    }
    world.placeVoxel("Ground", { position: kOrigin, blockId: 1 });
    world.placeVoxel("Ground", { position: kOrigin, blockId: 1 });
    world.unrecorded(() => {
      world.removeVoxel("Ground", { position: kOrigin });
      world.transaction(() => world.placeVoxel("Ground", { position: kNext, blockId: 1 }));
    });
    assert.deepEqual(recorded, [change(kOrigin, -1, 256)]);
    assert.deepEqual(observed, [
      change(kOrigin, -1, 256),
      change(kOrigin, 256, -1),
      change(kNext, -1, 256)
    ]);
    assert.equal(world.removeRecorder(recorder), true);
    assert.equal(world.removeRecorder(recorder), false);
    world.removeVoxel("Ground", { position: kNext });
    assert.equal(recorded.length, 1);
    assert.equal(observed.length, 4);
  });

  it("undo a transaction or a patch as one step, even inside a transaction", () => {
    for (const edit of ["transaction", "patch"]) {
      const { world } = makeWorld("Ground");
      const history = worldHistory(world);
      world.placeVoxel("Ground", { position: kOrigin, blockId: 1 });
      if (edit === "patch") {
        world.patchVoxels("Ground", flatPatch([0, 0, 0, 2, 0, 0, 0, 0, 3, 0, 1, 0, 0, 4, 0]));
      }
      else {
        world.transaction(() => {
          world.placeVoxel("Ground", { position: kOrigin, blockId: 2 });
          world.placeVoxel("Ground", { position: kOrigin, blockId: 3 });
          world.placeVoxel("Ground", { position: kNext, blockId: 4 });
        });
      }
      history.undo();
      assert.equal(world.voxelAt(kOrigin)?.blockId, 1, edit);
      assert.equal(world.voxelAt(kNext), undefined, edit);
      world.transaction(() => history.undo());
      assert.equal(world.voxelAt(kOrigin), undefined, edit);
      assert.deepEqual([history.canUndo, history.canRedo], [false, true], edit);
    }
  });
});
