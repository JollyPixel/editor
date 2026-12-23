// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  CATALOG_CREATE,
  CATALOG_CREATE_FOLDER,
  CATALOG_DELETE,
  CATALOG_DELETE_FOLDER,
  CATALOG_MOVE_FOLDER,
  CATALOG_PREVIEW,
  CATALOG_READ,
  CATALOG_REJECTED,
  CATALOG_RENAME,
  CATALOG_REPLACE,
  CATALOG_TAG,
  CatalogClient,
  CatalogContentTooLargeError,
  CatalogRejectedError
} from "#src/client/index.ts";
import { MAX_KIND_CONTENT_BYTES } from "#src/index.ts";
import {
  connectedCatalog,
  FakeCatalogRoom
} from "../helpers/catalogRoom.ts";

// CONSTANTS
const kRename = [{ assetId: "a1", to: "b.pixelart" }];

function rejectedWith(
  command: string,
  message: RegExp
) {
  return (error: unknown) => {
    assert.ok(error instanceof CatalogRejectedError);
    assert.strictEqual(error.command, command);
    assert.match(error.message, message);

    return true;
  };
}

describe("CatalogClient — requests", () => {
  test("waits for the snapshot before sending a request", async() => {
    const room = new FakeCatalogRoom();
    const client = new CatalogClient(room);

    void client.rename("a1", "b.pixelart");
    await setImmediate();
    assert.equal(room.sent.length, 0);

    room.snapshot();
    await setImmediate();
    assert.equal(room.sent.length, 1);
  });

  test("creates with every option, or without content for a null content", async() => {
    const { room, client } = connectedCatalog();
    const options = {
      kind: "pixelart",
      onConflict: "suffix",
      from: ".png",
      companions: { texture: "a1" }
    } as const;

    const created = client.create("c.pixelart", Uint8Array.of(1, 2), options);
    void client.create("new.voxelmap.json", null);
    await setImmediate();
    room.applied(0, { command: CATALOG_CREATE, assetId: "a3" });

    assert.equal(await created, "a3");
    assert.deepEqual(room.sentWithoutIds(), [
      {
        type: CATALOG_CREATE,
        path: "c.pixelart",
        content: Uint8Array.of(1, 2),
        ...options
      },
      {
        type: CATALOG_CREATE,
        path: "new.voxelmap.json",
        content: undefined,
        kind: undefined,
        onConflict: undefined,
        from: undefined,
        companions: undefined
      }
    ]);
  });

  test("refuses kind content over MAX_KIND_CONTENT_BYTES without sending it", async() => {
    const { room, client } = connectedCatalog();
    const oversized = new Uint8Array(MAX_KIND_CONTENT_BYTES + 1);

    await assert.rejects(client.create("hero.glb", oversized), CatalogContentTooLargeError);
    await assert.rejects(client.replace("a1", oversized), CatalogContentTooLargeError);
    assert.deepEqual(room.sent, []);
  });

  test("sends folder commands and resolves with the folder path", async() => {
    const { room, client } = connectedCatalog();

    const created = client.createFolder("maps/draft");
    const moved = client.moveFolder("maps", "levels");
    const removed = client.removeFolder("levels");
    await setImmediate();
    room.applied(0, { command: CATALOG_CREATE_FOLDER, path: "maps/draft" });
    room.applied(1, { command: CATALOG_MOVE_FOLDER, from: "maps", path: "levels" });
    room.applied(2, { command: CATALOG_DELETE_FOLDER, path: "levels" });

    assert.strictEqual(await created, "maps/draft");
    assert.strictEqual(await moved, "levels");
    await removed;
    assert.deepEqual(room.sentWithoutIds(), [
      { type: CATALOG_CREATE_FOLDER, path: "maps/draft" },
      { type: CATALOG_MOVE_FOLDER, from: "maps", to: "levels" },
      { type: CATALOG_DELETE_FOLDER, path: "levels" }
    ]);
  });

  test("renames and removes one or many assets with one command each", async() => {
    const { room, client } = connectedCatalog();
    const renames = [...kRename, { assetId: "a2", to: "y.pixelart" }];

    const renamed = client.renameMany(renames);
    const removed = client.removeMany(["a1", "a2"], { force: true });
    const single = client.remove("a1");
    await setImmediate();
    room.applied(0, { command: CATALOG_RENAME, applied: 2 });
    room.applied(1, { command: CATALOG_DELETE, applied: 1, failure: "has dependents" });
    room.applied(2, { command: CATALOG_DELETE, applied: 1 });

    assert.deepEqual(await renamed, { applied: 2 });
    assert.deepEqual(await removed, { applied: 1, failure: "has dependents" });
    await single;
    assert.deepEqual(room.sentWithoutIds(), [
      { type: CATALOG_RENAME, renames },
      { type: CATALOG_DELETE, assetIds: ["a1", "a2"], force: true },
      { type: CATALOG_DELETE, assetIds: ["a1"], force: undefined }
    ]);
  });

  test("sends nothing for an empty list", async() => {
    const { room, client } = connectedCatalog();

    assert.deepEqual(await client.renameMany([]), { applied: 0 });
    assert.deepEqual(await client.removeMany([]), { applied: 0 });
    assert.deepEqual(room.sent, []);
  });
});

describe("CatalogClient — refusals", () => {
  test("rejects a single rename or remove the server did not apply", async() => {
    const { room, client } = connectedCatalog();

    const renamed = client.rename("a1", "b.pixelart");
    const removed = client.remove("a2");
    await setImmediate();
    room.applied(0, { command: CATALOG_RENAME, applied: 0, failure: "path is already used" });
    room.applied(1, { command: CATALOG_DELETE, applied: 0, failure: "asset has dependents" });

    await assert.rejects(renamed, rejectedWith(CATALOG_RENAME, /^path is already used$/));
    await assert.rejects(removed, rejectedWith(CATALOG_DELETE, /^asset has dependents$/));
  });

  test("rejects a refused request, and a reply for another command type", async() => {
    const { room, client } = connectedCatalog();

    const refused = client.renameMany(kRename);
    const confused = client.renameMany(kRename);
    await setImmediate();
    room.receive({
      type: CATALOG_REJECTED,
      requestId: room.sent[0].requestId,
      command: CATALOG_RENAME,
      reason: "unknown asset"
    });
    room.applied(1, { command: CATALOG_DELETE, applied: 1 });

    await assert.rejects(refused, rejectedWith(CATALOG_RENAME, /^unknown asset$/));
    await assert.rejects(confused, rejectedWith(CATALOG_RENAME, /unexpected "catalog:delete" reply/));
  });

  test("a denied command rejects only the request it refers to", async() => {
    const { room, client } = connectedCatalog();

    const first = client.renameMany(kRename);
    const second = client.renameMany(kRename);
    await setImmediate();
    room.deny(CATALOG_RENAME);
    room.deny(CATALOG_RENAME, { requestId: "another-client-request" });
    room.deny(CATALOG_RENAME, {
      requestId: room.sent[1].requestId,
      reason: "role \"viewer\" cannot write"
    });
    room.applied(0, { command: CATALOG_RENAME, applied: 1 });

    assert.deepEqual(await first, { applied: 1 });
    await assert.rejects(second, rejectedWith(CATALOG_RENAME, /^role "viewer" cannot write$/));
  });
});

describe("CatalogClient — rights", () => {
  test("a read right allows only the queries, and each change of rights is emitted", async() => {
    const { room, client } = connectedCatalog();
    let emitted = 0;
    client.on("rights", () => emitted++);
    room.right = "void";

    room.changeRights({
      [CATALOG_READ]: "read",
      [CATALOG_PREVIEW]: "read",
      [CATALOG_REPLACE]: "read",
      [CATALOG_TAG]: "write"
    });

    assert.deepEqual(
      [CATALOG_READ, CATALOG_PREVIEW, CATALOG_REPLACE, CATALOG_TAG, CATALOG_RENAME]
        .map((command) => client.can(command as typeof CATALOG_READ)),
      [true, true, false, true, false]
    );
    await assert.rejects(
      client.rename("a1", "b.pixelart"),
      rejectedWith(CATALOG_RENAME, /your role may not send/)
    );
    assert.deepEqual(room.sent, []);

    room.changeRights({});
    assert.equal(emitted, 2);
  });
});
