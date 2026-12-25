// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FoldedAsset } from "@jolly-pixel/asset-server/testing";
import {
  encodeVoxelWorld,
  VOXEL_WORLD_COMMAND_ACTIONS
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  blocksetAsset,
  VOXEL_MAP_COMMAND,
  VOXEL_MAP_EXTENSION,
  VOXEL_MAP_KIND,
  voxelMapAssetKind,
  VoxelMapState
} from "#src/index.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import {
  EMPTY_WORLD,
  HEADER,
  mapCommand,
  ORIGIN,
  patchCommand,
  templateCommands
} from "../helpers/commands.ts";
import { layerNames } from "../helpers/convergence.ts";

// CONSTANTS
const kStone = { id: "stone", asset: blocksetAsset("asset-stone") };
const kWood = { id: "wood", src: "textures/wood.png", tileSize: 32 };

function groundMap() {
  const map = new FoldedAsset(voxelMapAssetKind({ chunkSize: 16 }));
  map.state.world.restoreLayer({ id: "Ground", name: "Ground" });

  return map;
}

describe("voxelMapAssetKind", () => {
  test("claims .voxelmap.json paths and the voxel command stream", () => {
    const handler = voxelMapAssetKind();

    assert.equal(handler.kind, VOXEL_MAP_KIND);
    assert.deepEqual(Object.keys(handler.extensions), [VOXEL_MAP_EXTENSION]);
    assert.equal(handler.match, undefined);
    assert.equal(handler.commands?.eventType, VOXEL_MAP_COMMAND);
    assert.deepEqual(
      handler.commands.protocol.events.toSorted(),
      [...VOXEL_WORLD_COMMAND_ACTIONS, "world-replace"].toSorted()
    );
  });

  test("creates an empty world at the configured chunk size", () => {
    const { world } = new FoldedAsset(voxelMapAssetKind({ chunkSize: 8 })).state;

    assert.equal(world.chunkSize, 8);
    assert.deepEqual(world.layers(), []);
  });

  test("a load restores the whole document at its own chunk size, and a delete empties it", async() => {
    const source = new VoxelMapState(32);
    source.world.restoreLayer({ id: "Ground", name: "Ground" });
    source.world.placeVoxel("Ground", { position: { x: 20, y: 0, z: -3 }, blockId: 4 });
    source.blocksets.add(kWood);
    source.blocksets.add(kStone);
    const saved = source.toJSON();

    const map = await groundMap().load(encodeVoxelWorld(saved)).reloaded();
    const { state } = map;

    assert.equal(state.world.chunkSize, 32);
    assert.equal(state.world.voxelAt({ x: 20, y: 0, z: -3 })?.blockId, 4);
    assert.deepEqual(state.toJSON(), saved);
    assert.deepEqual(saved.layers[0].chunks.map(({ at }) => at), [[0, 0, -1]]);

    map.delete();

    assert.deepEqual(state.world.layers(), []);
    assert.equal(state.blocksets.size, 0);
  });

  test("a malformed document is rejected before it touches the world", () => {
    const map = groundMap();

    for (const [text, message] of [
      ["{{", /./],
      [JSON.stringify({ ...EMPTY_WORLD, blocksets: [{ id: "terrain" }] }), /\/blocksets\/0/]
    ] as const) {
      assert.throws(
        () => map.load(new TextEncoder().encode(text)),
        { name: "InvalidAssetFileError", message }
      );
    }
    assert.deepEqual(layerNames(map.state), ["Ground"]);
  });

  test("stored commands fold into the world, past and current forms", async() => {
    const [templateDefined] = templateCommands();
    const map = groundMap()
      .command(patchCommand([1, 0, 1, 3, 0]))
      .command(mapCommand(templateDefined))
      .command({
        ...HEADER,
        action: "voxel-set",
        layerId: "Ground",
        metadata: { position: { x: 1, y: 0, z: 1 }, blockId: 5, merge: true }
      })
      .command({
        ...HEADER,
        action: "position-updated",
        layerId: "Ground",
        metadata: { delta: { x: 2, y: 0, z: 0 } }
      });

    const { world } = (await map.reloaded()).state;
    const cell = world.voxelAt({ x: 3, y: 0, z: 1 });

    assert.deepEqual([cell?.blockId, cell?.partner?.blockId].sort(), [3, 5]);
    assert.deepEqual(world.findLayer("Ground")?.position, { x: 2, y: 0, z: 0 });
    assert.equal(world.templates.get("pair")?.name, "Pair");
    assert.equal(world.templates.get("pair")?.voxelCount, 2);

    map.command(mapCommand({
      action: "world-replace",
      data: { ...EMPTY_WORLD, blocksets: [{ ...kStone, slot: 0 }] }
    }));

    assert.deepEqual(map.state.world.layers(), []);
    assert.deepEqual(map.state.dependencies(), [kStone.asset]);
  });

  test("drops a command that is malformed, foreign or names an unknown layer", () => {
    const map = groundMap();
    const before = map.state.toJSON();

    map
      .command({ ...patchCommand([0, 0, 0, 9, 0]), metadata: { position: ORIGIN, blockId: "9" } })
      .command(null)
      .command({ ...HEADER, action: "block-defined", block: makeBlockDef(3, "cube") })
      .command(patchCommand([0, 0, 0, 9, 0], {}, "Missing"));

    assert.deepEqual(map.state.toJSON(), before);
  });

  test("depends on the blockset assets it links, until they are removed", () => {
    const map = groundMap()
      .command(mapCommand({ action: "blockset-added", blockset: kStone }))
      .command(mapCommand({ action: "blockset-added", blockset: kWood }));

    assert.deepEqual(map.state.toJSON().blocksets, [{ ...kStone, slot: 0 }, { ...kWood, slot: 1 }]);
    assert.deepEqual(map.handler.dependencies?.(map.state), [kStone.asset]);

    map.command(mapCommand({ action: "blockset-removed", blocksetId: "stone" }));

    assert.deepEqual(map.handler.dependencies?.(map.state), []);
  });

  test("rebinds the blockset assets that were copied, and only those", () => {
    const { handler, state } = groundMap();
    const grass = { id: "grass", asset: blocksetAsset("asset-grass") };
    for (const blockset of [kStone, kWood, grass]) {
      state.blocksets.add(blockset);
    }

    handler.rebind?.(state, new Map([["asset-stone", "copied"]]));

    assert.deepEqual(state.toJSON().blocksets, [
      { id: "stone", slot: 0, asset: blocksetAsset("copied") },
      { ...kWood, slot: 1 },
      { ...grass, slot: 2 }
    ]);
  });
});

test("voxelMapAssetKind broadcasts a snapshot for a command that did not land as sent", () => {
  const map = groundMap();
  const { broadcast } = map.live();
  const linked = mapCommand({ action: "blockset-added", blockset: { ...kStone, slot: 0 } });
  const moved = mapCommand({ action: "blockset-added", blockset: { ...kWood, slot: 0 } });
  map.command(linked).command(moved);

  for (const command of [patchCommand([0, 0, 0, 1, 0]), linked]) {
    assert.deepEqual(broadcast?.(command), { type: "command", data: command });
  }
  for (const command of [mapCommand({ action: "world-replace", data: EMPTY_WORLD }), moved]) {
    assert.deepEqual(broadcast?.(command), { type: "snapshot", data: map.state.toJSON() });
  }
});

describe("voxelMapAssetKind summarizeChange()", () => {
  test("counts the blocks placed, removed and replaced across layers", async() => {
    const before = groundMap();
    before.state.world.addLayer("Trees");
    before.command(patchCommand([0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 2, 0, 0, 1, 0]));
    before.state.world.placeVoxel("Trees", { position: { x: 0, y: 1, z: 0 }, blockId: 3 });
    before.state.world.placeVoxel("Trees", { position: { x: 0, y: 2, z: 0 }, blockId: 3 });
    const after = await before.reloaded();
    const { summarizeChange } = before.handler;

    assert.equal(summarizeChange?.(before.state, after.state), null);

    after.command(patchCommand([0, 0, 0, 0, 0, 1, 0, 0, 2, 0, 40, 0, 0, 1, 0]));
    after.state.world.removeLayer("Trees");
    assert.equal(summarizeChange?.(before.state, after.state), "blocks 1 placed, 3 removed, 1 replaced");

    after.state.world.addLayer("Sky");
    after.state.world.placeVoxel("Sky", { position: { x: 0, y: 9, z: 0 }, blockId: 3 });
    assert.equal(summarizeChange?.(before.state, after.state), "blocks 2 placed, 3 removed, 1 replaced");
  });

  test("compares the voxels of a moved map across chunk sizes", async() => {
    const before = groundMap();
    before.state.world.placeLayer("Ground", { x: 3, y: 0, z: -5 });
    for (let x = -20; x < 20; x++) {
      before.state.world.placeVoxel("Ground", { position: { x, y: 0, z: 0 }, blockId: 1 });
    }

    for (const chunkSize of [8, 32]) {
      const { state } = await before.reloaded();
      state.world.rechunk(chunkSize);
      assert.equal(before.handler.summarizeChange?.(before.state, state), null);

      state.world.placeVoxel("Ground", { position: { x: 30, y: 0, z: 0 }, blockId: 1 });
      state.world.placeVoxel("Ground", { position: { x: -20, y: 0, z: 0 }, blockId: 2 });
      assert.equal(
        before.handler.summarizeChange?.(before.state, state),
        "blocks 1 placed, 1 replaced"
      );
    }
  });
});
