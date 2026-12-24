// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { mockAssetRoom } from "@jolly-pixel/asset-server/testing";
import {
  serializeVoxelTemplate,
  type VoxelWorldJSON
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  VOXEL_MAP_KIND,
  voxelMapDocumentKind,
  type VoxelMapNetworkCommand
} from "#src/network/client.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import {
  EMPTY_WORLD,
  mapCommand,
  ORIGIN,
  patchCommand
} from "../../helpers/commands.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";

// CONSTANTS
const kStone = { id: "stone", src: "asset-stone", tileSize: 32 };
const kPeer = { clientId: "client-B" };

function harness(
  clientId?: string
) {
  const room = mockAssetRoom<VoxelMapNetworkCommand, VoxelWorldJSON>(clientId);
  const map = voxelMapDocumentKind({ chunkSize: 8 }).syncDocument(room).document;
  const document = map.voxels;
  document.world.restoreLayer({ id: "Ground", name: "Ground" });
  const received: string[] = [];
  document.on("command", ({ action }, { origin }) => received.push(`${origin} ${action}`));

  return {
    room,
    map,
    document,
    world: document.world,
    received,
    receive: (data: VoxelMapNetworkCommand) => room.receive({ type: "command", data }),
    load: (blocksets = [kStone]) => room.receive({
      type: "snapshot",
      data: { ...EMPTY_WORLD, blocksets }
    })
  };
}

describe("SyncedVoxelMap", () => {
  it("is ready once the first snapshot is loaded", async() => {
    const { room, map, document, world, load } = harness();
    let settled = false;
    void map.ready.then(() => {
      settled = true;
    });

    await Promise.resolve();
    assert.equal(settled, false);
    assert.equal(map.loaded, false);
    assert.equal(document.chunkSize, 8);

    load();
    await map.ready;

    assert.equal(map.loaded, true);
    assert.equal(document.blocksets.has("stone"), true);
    assert.equal(world.findLayer("Ground"), undefined);
    assert.equal(room.sent.length, 0);
    assert.equal(voxelMapDocumentKind().kind, VOXEL_MAP_KIND);
  });

  it("sends local world commands stamped in order, a transaction as one patch", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 500 });
    const { document, world, received, room } = harness();

    world.transaction(() => {
      for (let x = 0; x < 20; x++) {
        world.placeVoxel("Ground", { position: { x, y: 0, z: 0 }, blockId: 1 });
      }
    });
    world.addLayer("Sky");
    document.addBlockset(kStone);
    document.removeBlockset("stone");

    const actions = ["voxels-patched", "added", "blockset-added", "blockset-removed"];
    assert.deepEqual(
      room.sent.map(({ action, clientId, seq, timestamp }) => [action, clientId, seq, timestamp]),
      actions.map((action, index) => [action, "client-A", index + 1, 500])
    );
    assert.deepEqual(received, actions.map((action) => `local ${action}`));
  });

  it("sends nothing for a change that does not apply, nor for blocks and material groups", () => {
    const { map, document, received, room } = harness();

    assert.equal(document.removeBlockset("missing"), false);
    assert.equal(map.applyStep({
      action: "voxels-patched",
      layerId: "nowhere",
      metadata: flatPatch([0, 0, 0, 0, 0])
    }), null);
    document.defineBlock(makeBlockDef(4, "slope"));
    document.defineMaterialGroup({ id: "gold" });

    assert.deepEqual(received, ["local block-defined", "local material-group-defined"]);
    assert.equal(room.sent.length, 0);
  });

  it("applies a peer's commands as remote ones, without echoing them", () => {
    const { document, world, received, room, receive } = harness();

    receive(patchCommand([1, 0, 0, 2, 0, 3, 0, 0, 4, 0], kPeer));
    receive(mapCommand({ action: "blockset-added", blockset: kStone }, kPeer));

    assert.equal(world.voxelAt({ x: 1, y: 0, z: 0 })?.blockId, 2);
    assert.equal(world.voxelAt({ x: 3, y: 0, z: 0 })?.blockId, 4);
    assert.equal(document.blocksets.has("stone"), true);
    assert.deepEqual(received, ["remote voxels-patched", "remote blockset-added"]);
    assert.equal(room.sent.length, 0);
  });

  it("ignores its own echo and a world replacement, which comes as a snapshot", () => {
    const { world, received, receive } = harness();

    receive(patchCommand([0, 0, 0, 1, 0]));
    receive(mapCommand({ action: "world-replace", data: EMPTY_WORLD }, kPeer));

    assert.equal(world.voxelAt(ORIGIN), undefined);
    assert.ok(world.findLayer("Ground"));
    assert.deepEqual(received, []);
  });

  it("carries a template over the wire to a peer", () => {
    const local = harness();
    const remote = harness("client-B");
    local.world.placeVoxel("Ground", { position: { x: 3, y: 1, z: 0 }, blockId: 2 });

    const template = local.world.templates.createFromLayer("Ground", { name: "One" });
    for (const command of local.room.sent) {
      remote.receive(JSON.parse(JSON.stringify(command)));
    }

    assert.ok(template);
    const copy = remote.world.templates.get(template.id);
    assert.ok(copy);
    assert.deepEqual(serializeVoxelTemplate(copy), serializeVoxelTemplate(template));
  });

  it("answers local edits and steps on the room's echo", () => {
    const { room, map, world, receive } = harness();
    const confirmed: unknown[] = [];
    map.receipts.subscribe("confirmed", (change) => confirmed.push(change));

    world.addLayer("Sky");
    const step = map.applyStep({
      action: "voxels-patched",
      layerId: "Ground",
      metadata: flatPatch([1, 2, 3, 1, 0])
    });
    assert.equal(world.voxelAt({ x: 1, y: 2, z: 3 })?.blockId, 1);
    assert.equal(step?.command.action, "voxels-patched");
    assert.deepEqual(confirmed, []);
    room.sent.forEach(receive);

    assert.equal(confirmed.length, 2);
    assert.equal(confirmed[1], step);
  });

  it("broadcasts a replacement world without applying it locally", () => {
    const { room, map, world } = harness();

    map.replaceWorld(EMPTY_WORLD);

    assert.deepEqual(
      room.sent.map(({ timestamp: _timestamp, ...command }) => command),
      [{ action: "world-replace", data: EMPTY_WORLD, clientId: "client-A", seq: 1 }]
    );
    assert.ok(world.findLayer("Ground"));
  });

  it("neither sends nor listens once disposed, and leaves the room to its lease", () => {
    const { document, world, received, room, map, load } = harness();
    load();

    map.dispose();
    load([]);
    world.addLayer("Late");

    assert.equal(document.blocksets.has("stone"), true);
    assert.deepEqual(received, ["local added"]);
    assert.equal(room.sent.length, 0);
    assert.equal(room.leaves, 0);
  });
});
