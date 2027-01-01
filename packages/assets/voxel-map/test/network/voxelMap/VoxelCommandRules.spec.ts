// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { KeyedCommandArbiter } from "@jolly-pixel/network";
import {
  BlocksetList,
  VoxelWorld,
  type VoxelLayerCommand,
  type VoxelWorldCommand
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VOXEL_COMMAND_RULES } from "#src/network/voxelMap/VoxelCommandRules.ts";
import { voxelCommandKeys } from "#src/network/voxelMap/VoxelCommandKeys.ts";
import type { VoxelMapNetworkCommand } from "#src/network/voxelMap/types.ts";
import {
  EMPTY_WORLD,
  HEADER,
  mapCommand,
  ORIGIN,
  patchCommand,
  templateCommands
} from "../../helpers/commands.ts";

// CONSTANTS
const kWinner = { clientId: "client-B", timestamp: 2_000 };
const kObject = { id: "obj1", name: "Spawn", ...ORIGIN, visible: true };

function harness() {
  const arbiter = new KeyedCommandArbiter(VOXEL_COMMAND_RULES);
  const world = new VoxelWorld(16);
  world.restoreLayer({ id: "Ground", name: "Ground" });
  world.restoreLayer({ id: "Sky", name: "Sky" });
  const state = {
    world,
    blocksets: new BlocksetList()
  };

  return {
    arbiter,
    world,
    admitted: (command: VoxelMapNetworkCommand) => arbiter.admit(state, command)?.command ?? null,
    commit: (command: VoxelMapNetworkCommand) => arbiter.admit(state, command)?.commit()
  };
}

function objectMoved(
  objectId: string,
  toLayerName: string
): VoxelLayerCommand {
  return {
    action: "object-moved",
    layerName: "Spawns",
    metadata: { objectId, toLayerName }
  };
}

test("voxelCommandKeys names what a command writes", () => {
  const spawns = { layerName: "Spawns" };
  const cases: [command: VoxelWorldCommand, keys: string[]][] = [
    [{ action: "object-added", ...spawns, metadata: { object: kObject } }, ["object:obj1"]],
    [{ action: "object-removed", ...spawns, metadata: { objectId: "obj1" } }, ["object:obj1"]],
    [
      { action: "object-updated", ...spawns, metadata: { objectId: "obj1", patch: {} } },
      ["object:obj1"]
    ],
    [objectMoved("obj1", "Props"), ["object:obj1"]],
    [
      {
        action: "object-reordered",
        ...spawns,
        metadata: {
          objectId: "obj1",
          targetId: "obj2",
          where: "before"
        }
      },
      ["object-order:obj1"]
    ],
    ...templateCommands().map(
      (command): [VoxelWorldCommand, string[]] => [command, ["template:pair"]]
    ),
    [
      { action: "blockset-added", blockset: { id: "stone", src: "a", tileSize: 16 } },
      ["blockset:stone"]
    ],
    [{ action: "blockset-removed", blocksetId: "stone" }, ["blockset:stone"]],
    [{ action: "world-rechunked", chunkSize: 32 }, ["chunk-size"]],
    [{ action: "layer-moved", layerId: "Ground", metadata: { rank: "k" } }, ["layer-order:Ground"]],
    [{ action: "removed", layerId: "Ground", metadata: {} }, []]
  ];
  for (const [command, keys] of cases) {
    assert.deepEqual(voxelCommandKeys(mapCommand(command)), keys, command.action);
  }
  assert.deepEqual(
    voxelCommandKeys(patchCommand([1, 2, 3, 1, 0, 0, 0, -1, 0, 0])),
    ["Ground:1,2,3", "Ground:0,0,-1"]
  );
});

describe("VOXEL_COMMAND_RULES against the world", () => {
  test("admits a layer command only for the layers it needs", () => {
    const { admitted } = harness();
    const transform = { rotation: 1, flipX: false, flipZ: false, flipY: false } as const;
    const added = { name: "Other", rank: "k", options: {} };
    const cloned = { rank: "k", options: { name: "Copy" } };
    const cases: [command: VoxelWorldCommand, verdict: boolean][] = [
      [{ action: "added", layerId: "Other", metadata: added }, true],
      [{ action: "added", layerId: "Ground", metadata: added }, false],
      [{ action: "layer-transformed", layerId: "Ground", metadata: transform }, true],
      [{ action: "layer-transformed", layerId: "Missing", metadata: transform }, false],
      [{ action: "layer-moved", layerId: "Missing", metadata: { rank: "k" } }, false],
      [{ action: "cloned", layerId: "Ground", metadata: { ...cloned, cloneId: "Copy" } }, true],
      [{ action: "cloned", layerId: "Ground", metadata: { ...cloned, cloneId: "Sky" } }, false],
      [{ action: "cloned", layerId: "Missing", metadata: { ...cloned, cloneId: "Copy" } }, false],
      [{ action: "merged", layerId: "Ground", metadata: { targetLayerId: "Sky" } }, true],
      [{ action: "merged", layerId: "Ground", metadata: { targetLayerId: "Ground" } }, false],
      [{ action: "merged", layerId: "Ground", metadata: { targetLayerId: "Missing" } }, false],
      [{ action: "merged", layerId: "Missing", metadata: { targetLayerId: "Sky" } }, false]
    ];
    for (const [fields, verdict] of cases) {
      const command = mapCommand(fields);
      assert.equal(admitted(command), verdict ? command : null, JSON.stringify(fields));
    }
  });

  test("refuses a patch that is empty, malformed or on an unknown layer", () => {
    const { admitted } = harness();
    const { metadata } = patchCommand([0, 0, 0, 1, 0]) as Extract<
      VoxelMapNetworkCommand,
      { action: "voxels-patched"; }
    >;

    assert.equal(admitted(patchCommand([])), null);
    assert.equal(admitted(patchCommand([0, 0, 0, 1, 0], {}, "Missing")), null);
    for (const broken of [
      { cells: metadata.cells.slice(0, -1) },
      { partners: [1, 0] }
    ]) {
      assert.equal(admitted(mapCommand({
        action: "voxels-patched",
        layerId: "Ground",
        metadata: { ...metadata, ...broken }
      })), null);
    }
  });

  test("refuses a patch that places a voxel out of the layer's range, not one that clears it", () => {
    const { world, admitted } = harness();
    world.rechunk(8);
    const last = patchCommand([0, 4095, 0, 1, 0]);
    const clear = patchCommand([0, 4096, 0, 0, 0]);

    assert.equal(admitted(last), last);
    assert.equal(admitted(clear), clear);
    assert.equal(admitted(patchCommand([0, 4096, 0, 1, 0])), null);
    assert.equal(admitted(patchCommand([0, 0, 0, 1, 0, 8192, 0, 0, 1, 0])), null);
  });

  test("refuses a world or a template that cannot be decoded", () => {
    const { admitted } = harness();
    const [defined] = templateCommands();
    assert.ok(defined.action === "template-defined");
    const replace = mapCommand({ action: "world-replace", data: EMPTY_WORLD });
    const define = mapCommand(defined);

    assert.equal(admitted(replace), replace);
    assert.equal(admitted(define), define);
    assert.equal(admitted(mapCommand({
      action: "world-replace",
      data: { ...EMPTY_WORLD, layers: JSON.parse("[{}]") }
    })), null);
    assert.equal(admitted(mapCommand({
      ...defined,
      template: { ...defined.template, palette: [] }
    })), null);
  });

  test("admits only a chunk size the voxels fit in", () => {
    const { world, admitted } = harness();
    world.placeVoxel("Ground", { position: { x: 0, y: 4096, z: 0 }, blockId: 1 });

    assert.notEqual(admitted(mapCommand({ action: "world-rechunked", chunkSize: 32 })), null);
    assert.equal(admitted(mapCommand({ action: "world-rechunked", chunkSize: 8 })), null);
  });
});

describe("VOXEL_COMMAND_RULES between writes", () => {
  test("narrows an older patch to the cells it wins, partners renumbered", () => {
    const { admitted, commit } = harness();
    commit(patchCommand([1, 0, 0, 9, 0], kWinner));
    const cells = [0, 0, 0, 1, 0, 2, 0, 0, 3, 0];

    assert.deepEqual(
      admitted(patchCommand(
        [1, 0, 0, 2, 0, ...cells],
        {},
        "Ground",
        [0, 9, 16, 2, 9, 17]
      )),
      patchCommand(cells, {}, "Ground", [1, 9, 17])
    );
    const uncontested = patchCommand(cells);
    assert.equal(admitted(uncontested), uncontested);
  });

  test("records every cell of a patch, so an older write to any of them loses", () => {
    const { admitted, commit } = harness();
    commit(patchCommand([0, 0, 0, 1, 0, 1, 0, 0, 1, 0], kWinner));

    assert.equal(admitted(patchCommand([1, 0, 0, 5, 0])), null);
    assert.equal(admitted(patchCommand([1, 0, 0, 5, 0, 0, 0, 0, 5, 0])), null);
    assert.notEqual(admitted(patchCommand([2, 0, 0, 5, 0])), null);
  });

  test("resolves concurrent moves of one object to a single winner", () => {
    const { admitted, commit } = harness();
    commit(mapCommand(objectMoved("obj1", "Props"), kWinner));

    assert.equal(admitted(mapCommand(objectMoved("obj1", "Deco"))), null);
    assert.notEqual(admitted(mapCommand(objectMoved("obj2", "Deco"))), null);
  });

  test("a world replacement supersedes every older voxel, once committed or restored", () => {
    const replace = mapCommand({ action: "world-replace", data: EMPTY_WORLD }, kWinner);
    const { admitted, commit } = harness();
    commit(replace);
    const restored = harness();
    restored.arbiter.restore(replace, 4);
    const cells = [9, 9, 9, 1, 0];

    assert.equal(admitted(patchCommand(cells)), null);
    assert.notEqual(admitted(patchCommand(cells, { timestamp: 3_000 })), null);
    assert.equal(restored.admitted(patchCommand(cells, { basis: 2 })), null);
  });

  test("a restored write beats an older basis, not a later write", () => {
    const { arbiter, admitted } = harness();
    const cells = [0, 0, 0, 1, 0];
    arbiter.restore(patchCommand(cells, kWinner), 6);

    assert.equal(admitted(patchCommand(cells, { basis: 5 })), null);
    assert.notEqual(admitted(patchCommand(cells, { ...HEADER, timestamp: 1 })), null);
  });
});
