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

// Import Internal Dependencies
import { sceneAssetKind } from "#src/index.ts";
import { sceneDocumentKind } from "#src/network/client.ts";
import type {
  SceneCommand,
  SceneSnapshot
} from "#src/model/types.ts";
import type { SceneNetworkCommand } from "#src/network/types.ts";
import {
  actor,
  added,
  at,
  HOUSE,
  ids,
  sceneFile,
  template
} from "../helpers/scene.ts";

async function openRoom() {
  const server = new LiveAssetRoom(sceneAssetKind());
  server.state.load(sceneFile());
  await server.connect("A");
  await server.connect("C");
  let seq = 0;

  const room = mockAssetRoom<SceneNetworkCommand, SceneSnapshot>("B");
  const { document } = sceneDocumentKind().syncDocument(room);
  await server.connect("B");
  function deliver(): void {
    for (const message of server.take<SceneSnapshot>("B")) {
      room.receive(message);
    }
  }
  deliver();

  return {
    tree: server.state,
    document,
    async peer(command: object, header: { clientId?: string; basis?: number; } = {}): Promise<void> {
      const { clientId = "A" } = header;
      seq++;
      await server.receive(clientId, { ...command, clientId, seq, timestamp: seq, ...header });
    },
    async exchange(): Promise<void> {
      deliver();
      for (const sent of room.sent.splice(0)) {
        await server.receive("B", sent);
      }
      deliver();
      assert.deepEqual(document.tree.toJSON(), server.state.toJSON());
    }
  };
}

describe("scene room", () => {
  test("keeps concurrent edits of different fields of one component", async() => {
    const { tree, peer } = await openRoom();

    await peer({ action: "component-changed", id: "light", data: { intensity: 2 } }, { basis: 0 });
    await peer(
      { action: "component-changed", id: "light", data: { color: "#ff0000" } },
      { clientId: "C", basis: 0 }
    );

    assert.deepEqual(tree.component("light")?.data, { intensity: 2, color: "#ff0000" });
  });

  test("refuses to remove a subtree edited since the basis, and removes it without a basis", async() => {
    const { tree, peer } = await openRoom();
    const removal: SceneCommand = { action: "node-removed", id: "A" };
    await peer({ action: "node-renamed", id: "B", name: "Renamed" });

    await peer(removal, { clientId: "C", basis: 0 });
    assert.equal(tree.has("A"), true);

    await peer(removal, { clientId: "C" });
    assert.equal(tree.has("A"), false);
  });

  test("converges when a peer removes the parent of a pending local actor", async() => {
    const { tree, document, peer, exchange } = await openRoom();

    document.addActor({ id: "N", name: "N", parentId: "A" });
    await peer({ action: "node-removed", id: "A" });
    await exchange();

    assert.equal(tree.has("N"), false);
  });

  test("converges on sibling order when a peer inserts before a pending move", async() => {
    const { tree, document, peer, exchange } = await openRoom();

    document.move("C", { parentId: null }, { transform: at(0), beforeId: "A" });
    await peer({ ...added(actor("Z")), beforeId: "A" });
    await exchange();

    assert.deepEqual(ids(tree.nodes()).slice(0, 3), ["Z", "C", "A"]);
  });

  test("refuses a command that breaks the protocol", async() => {
    const { tree, peer } = await openRoom();
    const before = tree.toJSON();
    const commands: object[] = [
      added(),
      { action: "node-added", nodes: [{ ...template("N"), parentId: "A" }] },
      { action: "node-added", nodes: [{ ...template("N"), prefab: HOUSE }] },
      { action: "node-added", nodes: [{ ...template("N"), template: { id: "T" } }] },
      { action: "node-added", nodes: [{ ...actor("N"), exported: true }] },
      { action: "node-renamed", id: "", name: "N" },
      { action: "actor-layers-changed", id: "A", layers: -1 },
      { action: "actor-transformed", id: "A", transform: {} },
      { action: "component-assets-changed", id: "light", assets: {} },
      { action: "component-bindings-changed", id: "light", bindings: {} },
      { action: "actor-overridden", id: "P", path: "room//door", set: { name: "Door" } },
      { action: "environment-changed", environment: HOUSE }
    ];

    for (const command of commands) {
      await assert.rejects(peer(command), TypeError, JSON.stringify(command));
    }
    assert.deepEqual(tree.toJSON(), before);

    await peer(added(template("N", { exported: true })));
    assert.equal(tree.template("N")?.exported, true);
  });
});
