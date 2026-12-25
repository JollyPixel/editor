// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CATALOG_ROOM } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import {
  changedMessage,
  fakeDocumentKind
} from "../helpers/rooms.ts";
import { openSession } from "../helpers/session/connection.ts";

describe("EditorSession live closure", () => {
  test("exposes stable dependency views without release ownership", async(t) => {
    const kind = fakeDocumentKind("pixelart");
    const { session, link } = await openSession(t, { kinds: [kind] });
    const added: unknown[] = [];
    session.on("dependency-added", (dependency) => added.push(dependency));

    link("grass");
    const dependency = session.dependency("grass");
    assert.ok(dependency);
    assert.equal("release" in dependency, false);
    assert.equal(Object.isFrozen(dependency), true);
    assert.equal(dependency.document, kind.documents[0]);
    kind.resolveAll();
    await dependency.ready;

    link("grass");
    assert.equal(session.dependency("grass"), dependency);
    assert.deepEqual(added, [dependency]);
    assert.deepEqual([...session.dependencies()], [dependency]);
  });

  test("leases added edges and releases removed or deleted ones, until disposed", async(t) => {
    const kind = fakeDocumentKind("pixelart");
    const { client, session, link } = await openSession(t, {
      kinds: [kind],
      dependencies: { map: ["grass"] },
      settle: kind.resolveAll
    });
    const changes: string[] = [];
    session.on("dependency-added", ({ record }) => changes.push(`+${record.id}`));
    session.on("dependency-removed", ({ id, kind: removed }) => changes.push(`-${removed}:${id}`));

    link("stone");
    assert.deepEqual(changes, ["-pixelart:grass", "+stone"]);
    assert.deepEqual(kind.documents.map(({ disposed }) => disposed), [true, false]);
    assert.equal(client.fakeRoom("pixelart:grass").leaves, 1);

    client.fakeRoom(CATALOG_ROOM).receive(changedMessage("stone", null));
    assert.deepEqual(changes.slice(2), ["-pixelart:stone"]);

    link("grass");
    session.dispose();
    link("grass", "stone");
    assert.equal(kind.documents.length, 3);
    assert.equal(kind.documents[2].disposed, true);
  });

  test("a panel lease keeps a removed dependency alive", async(t) => {
    const kind = fakeDocumentKind("pixelart");
    const { session, link } = await openSession(t, {
      kinds: [kind],
      dependencies: { map: ["grass"] },
      settle: kind.resolveAll
    });
    const panel = session.assets.open(kind, "grass");

    link();
    assert.equal(session.dependency("grass"), undefined);
    assert.equal(panel.document.disposed, false);

    panel.release();
    assert.equal(panel.document.disposed, true);
  });

  test("stops notifying when a listener disposes it", async(t) => {
    for (const [event, initial, next] of [
      ["dependency-added", [], ["grass", "stone"]],
      ["dependency-removed", ["grass"], ["stone"]]
    ] as const) {
      const kind = fakeDocumentKind("pixelart");
      const { client, session, link } = await openSession(t, {
        kinds: [kind],
        dependencies: { map: [...initial] },
        settle: kind.resolveAll
      });
      let notifications = 0;
      session.on(event, () => {
        notifications++;
        session.dispose();
      });

      link(...next);

      assert.equal(notifications, 1, event);
      assert.deepEqual([...session.dependencies()], []);
      assert.ok(kind.documents.every(({ disposed }) => disposed));
      assert.equal(client.fakeRoom("pixelart:stone").leaves, 1);
    }
  });

  test("rolls back additions before removing existing dependencies", async(t) => {
    const kind = fakeDocumentKind("pixelart");
    const audio = {
      kind: "audio",
      syncDocument: () => {
        throw new Error("factory failed");
      }
    };
    const { session, link } = await openSession(t, {
      kinds: [kind, audio],
      dependencies: { map: ["grass"] },
      settle: kind.resolveAll
    });
    const original = session.dependency("grass");
    session.on("dependency-added", () => assert.fail("nothing was added"));
    session.on("dependency-removed", () => assert.fail("nothing was removed"));

    assert.throws(() => link("stone", "sound"), /factory failed/);

    assert.ok(original);
    assert.equal(session.dependency("grass"), original);
    assert.deepEqual(kind.documents.map(({ disposed }) => disposed), [false, true]);
    assert.equal(session.assets.has("stone"), false);
  });
});
