// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Server } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  CATALOG_APPLIED,
  CATALOG_CHANGED,
  CATALOG_CREATE,
  CATALOG_CREATE_FOLDER,
  CATALOG_DELETE,
  CATALOG_DELETE_FOLDER,
  CATALOG_DUPLICATE,
  CATALOG_EXPORT,
  CATALOG_FOLDERS,
  CATALOG_IMPORT,
  CATALOG_MOVE_FOLDER,
  CATALOG_PLAN,
  CATALOG_PREVIEW,
  CATALOG_PROGRESS,
  CATALOG_READ,
  CATALOG_REJECTED,
  CATALOG_RENAME,
  CATALOG_REPLACE,
  CATALOG_RESTORE,
  CATALOG_ROOM,
  CATALOG_SNAPSHOT,
  CATALOG_TAG,
  CATALOG_TAGS,
  CATALOG_TAGS_CHANGED,
  CATALOG_UNTAG
} from "#src/index.ts";
import { bytes } from "../../helpers/bytes.ts";
import { catalogRoom } from "../../helpers/catalog.ts";
import { recordingClient } from "../../helpers/rooms.ts";

describe("CatalogExtension", () => {
  test("each joiner gets a snapshot of the assets and folders at that time", async() => {
    await using room = await catalogRoom();
    const empty = {
      type: CATALOG_SNAPSHOT,
      manifest: { version: 1, assets: [] },
      dependencies: {},
      folders: []
    };
    assert.deepEqual(room.join("B"), empty);

    const { assetId } = await room.sync.create("a.png", "one");
    const withAsset = {
      ...empty,
      manifest: room.projection.snapshot(),
      dependencies: { [assetId]: [] }
    };
    assert.strictEqual(withAsset.manifest.assets.length, 1);
    assert.deepEqual(room.join("C"), withAsset);

    await room.backend.folders.create("textures");
    assert.deepEqual(room.join("D"), { ...withAsset, folders: ["textures"] });
  });

  test("broadcasts each catalog event once until the last client leaves", async() => {
    await using room = await catalogRoom();
    room.join("B");
    room.extension.onClientDisconnect("B");

    await room.sync.create("a.png", "one");
    assert.deepEqual(room.broadcasts.map(({ type }) => type), [CATALOG_CHANGED]);

    room.extension.onClientDisconnect("A");
    await room.sync.create("b.png", "two");
    assert.strictEqual(room.broadcasts.length, 1);
  });

  test("dispose unsubscribes from the projection", async() => {
    await using room = await catalogRoom();
    room.extension.dispose();

    await room.sync.create("a.png", "one");

    assert.deepEqual(room.broadcasts, []);
  });

  test("names its wire events for the rights table", async() => {
    await using room = await catalogRoom();
    const { inbound, outbound } = room.extension.protocols;

    assert.deepEqual(inbound?.events, [
      CATALOG_CREATE,
      CATALOG_DUPLICATE,
      CATALOG_RENAME,
      CATALOG_DELETE,
      CATALOG_CREATE_FOLDER,
      CATALOG_MOVE_FOLDER,
      CATALOG_DELETE_FOLDER,
      CATALOG_EXPORT,
      CATALOG_PLAN,
      CATALOG_IMPORT,
      CATALOG_TAGS,
      CATALOG_TAG,
      CATALOG_UNTAG,
      CATALOG_RESTORE,
      CATALOG_REPLACE,
      CATALOG_READ,
      CATALOG_PREVIEW
    ]);
    assert.deepEqual(outbound?.events, [
      CATALOG_SNAPSHOT,
      CATALOG_CHANGED,
      CATALOG_FOLDERS,
      CATALOG_TAGS_CHANGED,
      CATALOG_APPLIED,
      CATALOG_REJECTED,
      CATALOG_PROGRESS
    ]);
  });

  test("the server denies a command above the role's right and refuses a malformed one", async() => {
    await using room = await catalogRoom();
    const { assetId } = await room.sync.create("a.png", "one");
    await using stack = new AsyncDisposableStack();
    const server = new Server({
      rights: {
        author: {
          [`${CATALOG_ROOM}.${CATALOG_DELETE}`]: "read",
          "*": "write"
        }
      }
    });
    stack.defer(() => server.close());
    server.register(room.extension);
    const author = recordingClient("author");
    const connection = server.connect(author, { subject: "author", role: "author" });
    await connection.receive({ room: CATALOG_ROOM, kind: "join" });
    async function send(
      payload: unknown
    ): Promise<unknown> {
      await connection.receive({ room: CATALOG_ROOM, kind: "message", payload });

      return author.received.at(-1);
    }

    assert.deepEqual(
      await send({ type: CATALOG_DELETE, requestId: "r1", assetIds: [assetId] }),
      {
        room: CATALOG_ROOM,
        kind: "denied",
        event: CATALOG_DELETE,
        reason: `role "author" cannot write "${CATALOG_DELETE}"`,
        requestId: "r1"
      }
    );
    const malformed = await send({ type: CATALOG_RENAME, assetId });
    assert.strictEqual((malformed as { kind: string; }).kind, "error");
    await send({ type: CATALOG_CREATE, requestId: "r2", path: "b.png", content: bytes("two") });

    assert.deepEqual(
      room.projection.snapshot().assets.map(({ path }) => path),
      ["a.png", "b.png"]
    );
  });
});
