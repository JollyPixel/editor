// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";
import { Server } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  createAssetBackend,
  CATALOG_APPLIED,
  CATALOG_CREATE,
  CATALOG_PROGRESS,
  CATALOG_REJECTED,
  CATALOG_ROOM
} from "#src/index.ts";
import { tempDirectory } from "./helpers/tempDirectory.ts";
import { bytes } from "./helpers/bytes.ts";
import { recordingClient } from "./helpers/rooms.ts";

type CatalogReply = { type: string; requestId?: string; } | undefined;

async function createFiles(
  server: Server,
  files: [path: string, content: string][]
): Promise<[string | undefined, string | undefined][]> {
  const author = recordingClient("A");
  const connection = server.connect(author, { subject: author.id, role: "default" });
  await connection.receive({ room: CATALOG_ROOM, kind: "join" });

  for (const [path, content] of files) {
    await connection.receive({
      room: CATALOG_ROOM,
      kind: "message",
      payload: {
        type: CATALOG_CREATE,
        requestId: path,
        path,
        content: bytes(content)
      }
    });
  }

  return author.received
    .map((message) => (message as { payload?: CatalogReply; }).payload)
    .filter((payload) => payload?.requestId !== undefined && payload.type !== CATALOG_PROGRESS)
    .map((payload) => [payload?.requestId, payload?.type]);
}

describe("asset-server — end to end", () => {
  test("catalog.maxContentBytes caps catalog:create payloads", async() => {
    await using directory = await tempDirectory();
    await using eventStore = EventStore.persistence.memory();
    await using backend = await createAssetBackend({
      source: new FilesystemAssetSource(directory.root),
      eventStore,
      reconcile: {
        watch: false
      },
      catalog: {
        maxContentBytes: 4
      }
    });
    const server = new Server();
    backend.attach(server);

    const replies = await createFiles(server, [["small.bin", "1234"], ["large.bin", "12345"]]);
    await backend.flush();

    assert.deepEqual(replies, [
      ["small.bin", CATALOG_APPLIED],
      ["large.bin", CATALOG_REJECTED]
    ]);

    await server.close();
  });

  test("a default Server carries a catalog:create larger than a mebibyte", async() => {
    await using directory = await tempDirectory();
    await using eventStore = EventStore.persistence.memory();
    await using backend = await createAssetBackend({
      source: new FilesystemAssetSource(directory.root),
      eventStore,
      reconcile: {
        watch: false
      }
    });
    const server = new Server();
    backend.attach(server);

    const replies = await createFiles(server, [["texture.bin", "x".repeat(2 * 1024 * 1024)]]);
    await backend.flush();

    assert.deepEqual(replies, [["texture.bin", CATALOG_APPLIED]]);

    await server.close();
  });
});
