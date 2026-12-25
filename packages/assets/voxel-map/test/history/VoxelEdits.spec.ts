// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { HistoryStepInfo } from "@jolly-pixel/history";
import {
  isVoxelWorldCommand,
  VoxelDocument,
  type VoxelCommandContext,
  type VoxelWorldCommand
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VoxelEdits } from "#src/history/VoxelEdits.ts";
import { ORIGIN } from "../helpers/commands.ts";
import { mapHistory, MAP_SCOPE } from "../helpers/history.ts";
import { flatPatch } from "../helpers/voxelPatch.ts";

// CONSTANTS
const kNext = { x: 1, y: 0, z: 0 };
const kPeer = { origin: "remote", clientId: "alice" } as const;

interface Emitted {
  command: VoxelWorldCommand;
  context: VoxelCommandContext;
}

function setup() {
  const document = new VoxelDocument({ chunkSize: 4 });
  const { world } = document;
  const layer = world.restoreLayer({ id: "ground", name: "Ground" });
  world.restoreLayer({ id: "sky", name: "Sky" });
  const edits = new VoxelEdits(document);
  const history = mapHistory(edits);
  const refused: HistoryStepInfo[] = [];
  history.on("refused", (_scope, step) => refused.push(step));
  const emitted: Emitted[] = [];
  document.on("command", (command, context) => {
    assert.ok(isVoxelWorldCommand(command));
    emitted.push({ command, context });
  });

  return {
    document,
    edits,
    world,
    layer,
    history,
    refused,
    emitted,
    place: (blockId: number, position = ORIGIN) => world.placeVoxel("Ground", { position, blockId })
  };
}

function patched(
  ...cells: number[]
): VoxelWorldCommand {
  return {
    action: "voxels-patched",
    layerId: "ground",
    metadata: flatPatch(cells)
  };
}

describe("VoxelEdits", () => {
  it("undoes and redoes an edit, bringing back both shapes and the transform it replaced", () => {
    const { world, layer, history } = setup();
    world.silently(() => {
      world.placeVoxel("Ground", { position: ORIGIN, blockId: 1, rotation: 1, flipY: true });
      world.placeVoxel("Ground", { position: ORIGIN, blockId: 2, merge: true });
    });
    const before = layer.voxelAt(ORIGIN);

    world.placeVoxelBulk("Ground", [{ position: ORIGIN, blockId: 3 }]);
    assert.equal(history.undo(MAP_SCOPE), true);
    assert.deepEqual(layer.voxelAt(ORIGIN), before);
    assert.partialDeepStrictEqual(before, {
      blockId: 1,
      transform: 0b10001,
      partner: { blockId: 2 }
    });

    assert.equal(history.redo(MAP_SCOPE), true);
    assert.deepEqual(layer.voxelAt(ORIGIN), { blockId: 3, transform: 0 });
  });

  it("files no step for a write that changes nothing or runs unrecorded", () => {
    const { world, layer, history, place } = setup();

    world.removeVoxel("Ground", { position: ORIGIN });
    world.unrecorded(() => place(1));

    assert.equal(history.state(MAP_SCOPE).canUndo, false);
    assert.equal(layer.voxelAt(ORIGIN)?.blockId, 1);
  });

  it("undoes an open step as one patch per layer", () => {
    const { layer, history, emitted, place } = setup();

    const step = history.open(MAP_SCOPE, "Stroke");
    place(1);
    place(2);
    place(3, kNext);
    step.commit();
    emitted.length = 0;
    history.undo(MAP_SCOPE);

    assert.deepEqual(emitted.map(({ command }) => command.action), ["voxels-patched"]);
    assert.equal(layer.voxelCount, 0);
  });

  it("sends an undo as a local command whose change carries the step's version", () => {
    const { edits, history, emitted, place } = setup();
    edits.receipts.attach();

    place(1);
    const change = edits.trackedChange(emitted[0].command);
    assert.ok(change);
    edits.receipts.confirm(change, 7);
    history.undo(MAP_SCOPE);

    assert.equal(emitted[1].context.origin, "local");
    assert.equal(edits.trackedChange(emitted[1].command)?.basis, 7);
  });

  it("a peer edit refuses the steps whose cells or layer it writes, naming the peer", () => {
    const transform = { rotation: 1, flipX: false, flipY: false, flipZ: false } as const;
    const cases: [command: VoxelWorldCommand, refusals: number][] = [
      [patched(0, 0, 0, 5, 0), 1],
      [patched(2, 0, 0, 5, 0), 0],
      [{ action: "position-updated", layerId: "ground", metadata: { position: kNext } }, 2],
      [{ action: "layer-transformed", layerId: "ground", metadata: transform }, 2],
      [{ action: "merged", layerId: "sky", metadata: { targetLayerId: "ground" } }, 2],
      [{ action: "removed", layerId: "ground", metadata: {} }, 2],
      [{ action: "removed", layerId: "sky", metadata: {} }, 0],
      [{ action: "updated", layerId: "ground", metadata: { options: { name: "Floor" } } }, 0]
    ];

    for (const [command, refusals] of cases) {
      const { document, refused, place } = setup();
      place(1);
      place(1, kNext);
      document.applyCommand(command, kPeer);

      assert.deepEqual(
        refused,
        Array.from({ length: refusals }, () => {
          return { label: "Edit voxels", refused: { reason: "peer", clientId: "alice" } };
        }),
        command.action
      );
    }
  });

  it("a replayed pending edit settles the step instead of refusing it", () => {
    const { document, layer, history, refused, place } = setup();
    place(1);

    document.applyCommand(patched(0, 0, 0, 1, 0), { origin: "replay" });

    assert.deepEqual(refused, []);
    assert.equal(history.undo(MAP_SCOPE), true);
    assert.equal(layer.voxelAt(ORIGIN), undefined);
  });

  it("an undo refuses a step whose layer moved under it instead of writing stale cells", () => {
    const { world, layer, history, refused, place } = setup();
    place(1);

    world.translateLayer("Ground", kNext);

    assert.equal(history.undo(MAP_SCOPE), false);
    assert.deepEqual(refused, [{ label: "Edit voxels", refused: { reason: "changed" } }]);
    assert.equal(layer.voxelAt(kNext)?.blockId, 1);
  });

  it("a load refuses the steps whose cells it changed", () => {
    const { document, history, place } = setup();
    place(1);
    const saved = document.save();
    place(2, kNext);

    document.load(saved);

    assert.deepEqual(history.state(MAP_SCOPE).refused, [
      { label: "Edit voxels", refused: { reason: "changed" } }
    ]);
    assert.equal(history.undo(MAP_SCOPE), true);
    assert.equal(document.world.voxelAt(ORIGIN), undefined);
  });

  it("applies no step that is not a patch of a known layer, or changes nothing", () => {
    const { edits, emitted } = setup();

    for (const command of [
      { action: "removed", layerId: "ground", metadata: {} },
      { ...patched(0, 0, 0, 1, 0), layerId: "missing" },
      patched(0, 0, 0, 0, 0)
    ] as VoxelWorldCommand[]) {
      assert.equal(edits.applyStep(command, undefined), null);
    }
    assert.deepEqual(emitted, []);
  });

  it("records the cells an edit replaced only while a history listens", () => {
    const document = new VoxelDocument({ layers: ["Ground"] });
    const edits = new VoxelEdits(document);
    const inverses: (number | undefined)[] = [];
    document.on("command", (command) => {
      assert.ok(isVoxelWorldCommand(command));
      inverses.push(edits.trackedChange(command)?.inverse.length);
    });

    document.world.placeVoxel("Ground", { position: ORIGIN, blockId: 1 });
    const unsubscribe = edits.subscribe("change", () => undefined);
    document.world.placeVoxel("Ground", { position: ORIGIN, blockId: 2 });
    unsubscribe();
    document.world.placeVoxel("Ground", { position: ORIGIN, blockId: 3 });

    assert.deepEqual(inverses, [0, 1, 0]);
  });
});
