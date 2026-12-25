// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { LiveAssetSession } from "@jolly-pixel/asset-server/testing";

// Import Internal Dependencies
import { sceneAssetKind } from "#src/index.ts";
import { sceneDocumentKind } from "#src/network/client.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  added,
  at,
  HOUSE,
  ids,
  sceneFile,
  template
} from "../helpers/scene.ts";

function openSession() {
  const session = new LiveAssetSession(sceneAssetKind(), sceneDocumentKind(), {
    converged: ({ tree }, state) => assert.deepEqual(tree.toJSON(), state.toJSON())
  });
  session.state.load(sceneFile());

  return session;
}

describe("scene room", () => {
  test("keeps concurrent edits of different fields of one component", async() => {
    const session = openSession();

    for (const [clientId, data] of [["A", { intensity: 2 }], ["C", { color: "#ff0000" }]] as const) {
      await session.send(clientId, { action: "component-changed", id: "light", data }, { basis: 0 });
    }

    assert.deepEqual(session.state.component("light")?.data, { intensity: 2, color: "#ff0000" });
  });

  test("refuses to remove a subtree edited since the basis, and removes it without a basis", async() => {
    const session = openSession();
    const removal: SceneCommand = { action: "node-removed", id: "A" };
    await session.send("A", { action: "node-renamed", id: "B", name: "Renamed" });

    await session.send("C", removal, { basis: 0 });
    assert.equal(session.state.has("A"), true);

    await session.send("C", removal);
    assert.equal(session.state.has("A"), false);
  });

  test("converges when a peer removes the parent of a pending local actor", async() => {
    const session = openSession();
    const { document } = await session.join("B");

    document.addActor({ id: "N", name: "N", parentId: "A" });
    await session.send("A", { action: "node-removed", id: "A" });
    await session.settle();

    assert.equal(session.state.has("N"), false);
  });

  test("converges on sibling order when a peer inserts before a pending move", async() => {
    const session = openSession();
    const { document } = await session.join("B");

    document.move("C", { parentId: null }, { transform: at(0), beforeId: "A" });
    await session.send("A", { ...added(actor("Z")), beforeId: "A" });
    await session.settle();

    assert.deepEqual(ids(session.state.nodes()).slice(0, 3), ["Z", "C", "A"]);
  });

  test("refuses a command that breaks the protocol", async() => {
    const session = openSession();
    const before = session.state.toJSON();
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
      await assert.rejects(session.send("A", command), TypeError, JSON.stringify(command));
    }
    assert.deepEqual(session.state.toJSON(), before);

    await session.send("A", added(template("N", { exported: true })));
    assert.equal(session.state.template("N")?.exported, true);
  });
});
