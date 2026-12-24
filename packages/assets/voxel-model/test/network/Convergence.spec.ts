// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetRoom,
  mockAssetRoom
} from "@jolly-pixel/asset-server/testing";
import type { NetworkCommandHeader } from "@jolly-pixel/network";

// Import Internal Dependencies
import { voxelModelAssetKind } from "#src/index.ts";
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";
import type {
  VoxelModelCommand,
  VoxelModelSnapshot
} from "#src/model/types.ts";
import type { VoxelModelNetworkCommand } from "#src/network/types.ts";
import { voxelModelDocumentKind } from "#src/network/voxelModelDocumentKind.ts";
import {
  blockAdded,
  folderAdded,
  ids,
  materialAdded,
  networkCommand,
  REFERENCE_IMAGE
} from "../helpers/commands.ts";

// CONSTANTS
const kMoved = BlockTransform.create({ position: { x: 4, y: 0, z: 0 } });
const kStrayed = BlockTransform.create({ position: { x: 9, y: 9, z: 9 } });

async function setup(
  ...commands: VoxelModelCommand[]
) {
  const server = new LiveAssetRoom(voxelModelAssetKind());

  function peer(
    command: VoxelModelCommand,
    header: Partial<NetworkCommandHeader> = {}
  ): Promise<void> {
    return server.receive("A", networkCommand(command, { clientId: "A", ...header }));
  }

  for (const command of [folderAdded("N"), blockAdded("M"), blockAdded("K"), ...commands]) {
    await peer(command);
  }

  const room = mockAssetRoom<VoxelModelNetworkCommand, VoxelModelSnapshot>("B");
  const synced = voxelModelDocumentKind().syncDocument(room);
  const { document } = synced;

  function deliver(): void {
    for (const message of server.take<VoxelModelSnapshot>("B")) {
      room.receive(message);
    }
  }

  await server.connect("B");
  deliver();
  await synced.ready;

  return {
    document,
    tree: document.tree,
    peer,
    deliver,
    async settle(): Promise<void> {
      for (const sent of room.sent.splice(0)) {
        await server.receive("B", sent);
      }
      deliver();
      assert.deepEqual(document.tree.toJSON(), server.state.snapshot());
      assert.equal(room.sent.length, 0);
    }
  };
}

describe("voxel-model convergence", () => {
  test("a node moved into a folder the author removed is removed with it", async() => {
    const { document, tree, peer, settle } = await setup();

    document.remove("N");
    await peer({ action: "node-moved", id: "M", parentId: "N", transforms: [] });
    await settle();

    assert.deepEqual(ids(tree.nodes.values()), ["K"]);
  });

  test("a rebased pending edit keeps the server sibling order", async() => {
    const cases: [local: "remove" | "reorder", id: string, peer: VoxelModelCommand, order: string[]][] = [
      ["remove", "M", blockAdded("Z"), ["N", "K", "Z"]],
      ["reorder", "M", { ...blockAdded("Z"), beforeId: "M" }, ["N", "Z", "K", "M"]],
      [
        "remove",
        "N",
        { action: "node-moved", id: "K", parentId: null, transforms: [], beforeId: "N" },
        ["K", "M"]
      ]
    ];
    for (const [local, id, command, order] of cases) {
      const { document, tree, peer, deliver, settle } = await setup();

      if (local === "remove") {
        document.remove(id);
      }
      else {
        document.move(id, null);
      }
      await peer(command);
      deliver();
      await settle();

      assert.deepEqual(ids(tree.nodes.values()), order);
    }
  });

  test("a pending move into a folder a peer removed leaves the view until the server repairs it", async() => {
    const { document, tree, peer, deliver, settle } = await setup();

    document.move("M", "N");
    await peer({ action: "node-removed", id: "N" });
    deliver();
    assert.deepEqual(ids(tree.nodes.listChildren(null)).sort(), ["K", "M"]);

    await settle();
  });

  test("concurrent moves forming a cycle converge, with the edits made since", async() => {
    const { document, tree, peer, settle } = await setup(folderAdded("O"));

    document.move("O", "N");
    document.rename("N", "Renamed");
    await peer({ action: "node-moved", id: "N", parentId: "O", transforms: [] });
    await settle();

    assert.equal(tree.nodes.get("N")?.parentId, "O");
    assert.equal(tree.nodes.get("O")?.parentId, null);
    assert.equal(tree.nodes.get("N")?.name, "Renamed");
  });

  test("a rebased pending reference image change keeps the image it replaced under it", async() => {
    const { document, tree, peer, deliver, settle } = await setup({
      action: "reference-image-changed",
      image: REFERENCE_IMAGE
    });

    document.changeReferenceImage({ ...REFERENCE_IMAGE, height: 8 });
    await peer(blockAdded("Z"));
    deliver();
    assert.equal(tree.referenceImage?.height, 8);

    await settle();
    assert.equal(tree.referenceImage?.height, 8);
  });

  test("a rebased pending material removal keeps the rest of the library", async() => {
    const { document, tree, peer, deliver, settle } = await setup(
      materialAdded("iron"),
      materialAdded("glass"),
      { action: "node-material-changed", id: "M", materialId: "glass" }
    );

    document.removeMaterial("glass");
    await peer(blockAdded("Z"));
    deliver();
    assert.deepEqual(ids(tree.materials.values()), ["iron"]);
    assert.equal(tree.nodes.blockMaterialId("M"), undefined);

    await settle();
  });

  test("a pending set link and binding survive a peer edit rebased before them", async() => {
    const { document, tree, peer, deliver, settle } = await setup();

    document.linkAnimationSet({ id: "walk", kind: "voxelanimation" });
    document.remapAnimationTrack("walk", "M", "Body/M");
    await peer(blockAdded("Z"));
    deliver();
    assert.deepEqual(tree.animationSets.get("walk")?.bindings, [{ path: "M", target: "Body/M" }]);

    await settle();
  });

  test("a pending local change survives a peer change of the same value sent before it", async() => {
    const { document, tree, peer, settle } = await setup(materialAdded("glass"));

    document.transform("M", kMoved);
    document.changeMaterial("glass", { opacity: 0.5 });
    await peer({ action: "node-transformed", id: "M", transform: kStrayed });
    await peer({
      action: "material-changed",
      id: "glass",
      surface: { opacity: 0.1, roughness: 0.2 }
    });
    await settle();

    assert.deepEqual(tree.nodes.block("M")?.transform, kMoved);
    assert.partialDeepStrictEqual(
      tree.materials.material("glass")?.surface,
      { opacity: 0.5, roughness: 0.2 }
    );
  });

  test("the server refuses a write based on a version older than the value, and no other", async() => {
    const { document, tree, peer, deliver, settle } = await setup(materialAdded("glass"));
    document.transform("M", kMoved);
    document.changeMaterial("glass", { roughness: 0.2 });
    await settle();

    const cases: [command: VoxelModelCommand, admitted: boolean][] = [
      [{ action: "node-transformed", id: "M", transform: kStrayed }, false],
      [
        { action: "node-moved", id: "N", parentId: "K", transforms: [{ id: "M", transform: kStrayed }] },
        false
      ],
      [{ action: "node-removed", id: "M" }, false],
      [{ action: "material-changed", id: "glass", surface: { roughness: 0.8 } }, false],
      [{ action: "node-transformed", id: "K", transform: kStrayed }, true],
      [{ action: "node-renamed", id: "M", name: "X" }, true],
      [{ action: "material-changed", id: "glass", surface: { opacity: 0.5 } }, true]
    ];
    for (const [command, admitted] of cases) {
      const before = tree.toJSON();
      await peer(command, { basis: 0 });
      deliver();
      const changed = JSON.stringify(tree.toJSON()) !== JSON.stringify(before);
      assert.equal(changed, admitted, JSON.stringify(command));
    }
    await settle();
  });
});
