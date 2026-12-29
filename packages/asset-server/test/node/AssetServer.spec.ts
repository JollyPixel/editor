// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import { AssetRoom } from "@jolly-pixel/asset";
import { Extension } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  CONTENT_TICKET_HEADER,
  STATE_GITIGNORE_PATH,
  contentRefUrl,
  type ContentRef
} from "#src/index.ts";
import {
  AssetServer,
  type AssetServerOptions
} from "#src/node.ts";
import { ACTOR, assetActions } from "../helpers/backend.ts";
import { bytes, text } from "../helpers/bytes.ts";
import {
  PASSED_ON_STATUS,
  serveHandler
} from "../helpers/httpServer.ts";
import { liveCounterHandler } from "../helpers/kinds.ts";
import {
  LARGE_CONTENT,
  blobHandler
} from "../helpers/live/contentRefs.ts";
import { counterProtocols } from "../helpers/protocols.ts";
import { recordingClient } from "../helpers/rooms.ts";
import { tempDirectory } from "../helpers/tempDirectory.ts";

function openServer(
  options: Partial<AssetServerOptions>
): Promise<AssetServer> {
  return AssetServer.open({
    root: "unused",
    handlers: [liveCounterHandler()],
    seed: {
      "a.counter": () => bytes("0")
    },
    ...options,
    backend: {
      reconcile: {
        watch: false
      },
      ...options.backend
    }
  });
}

async function joinRoom(
  server: AssetServer,
  room: string
): Promise<unknown[]> {
  const client = recordingClient("A");
  const connection = server.network.connect(client, { subject: "A", role: "default" });
  await connection.receive({ room, kind: "join" });

  return client.received;
}

describe("AssetServer — source and seed", () => {
  test("seeds a root that does not exist yet, and leaves one holding a document alone", async() => {
    await using temporary = await tempDirectory();
    await using eventStore = EventStore.persistence.memory();
    const root = temporary.path("assets");

    {
      await using server = await openServer({ root, eventStore });
      const [record] = server.backend.catalog.snapshot().assets;
      assert.strictEqual(record.kind, "counter");
      assert.ok((await joinRoom(server, new AssetRoom("counter", record.id).toString())).length > 0);
    }
    assert.strictEqual(await temporary.read("assets/a.counter"), "0");

    await temporary.write("assets/a.counter", "7");
    await using server = await openServer({
      root,
      eventStore,
      seed: {
        "a.counter": () => bytes("0"),
        "deleted.counter": () => bytes("0")
      }
    });
    assert.strictEqual(await temporary.read("assets/a.counter"), "7");
    assert.strictEqual(server.backend.catalog.size, 1);
  });

  test("refills an emptied source from the log instead of seeding it", async() => {
    await using eventStore = EventStore.persistence.memory();
    {
      await using server = await openServer({ source: new MemoryAssetSource(), eventStore });
      const [{ id }] = server.backend.catalog.snapshot().assets;
      (await server.backend.writer.rename({
        assetId: id,
        to: "b.counter",
        actor: ACTOR
      })).unwrap();
    }
    const source = new MemoryAssetSource();

    await using server = await openServer({ source, eventStore });

    assert.deepEqual(await source.list(), ["b.counter"]);
    assert.strictEqual(server.backend.catalog.size, 1);
  });

  test("closes its event log when the source cannot be read", async() => {
    await using temporary = await tempDirectory();
    const source = new MemoryAssetSource();
    source.list = () => Promise.reject(new Error("offline"));

    await assert.rejects(openServer({ root: temporary.root, source }), /offline/);

    await fs.access(temporary.path(".jollypixel", "events.db"));
    await assert.rejects(
      fs.access(temporary.path(".jollypixel", "events.db-wal")),
      { code: "ENOENT" }
    );
  });

  test("keeps an in-memory server out of its root", async() => {
    await using temporary = await tempDirectory();
    const root = temporary.path("assets");

    await using server = await openServer({ root, inMemory: true });

    assert.strictEqual(server.backend.catalog.size, 1);
    await assert.rejects(fs.access(root), { code: "ENOENT" });
  });

  test("uses the source it is given", async() => {
    await using eventStore = EventStore.persistence.memory();
    const source = new MemoryAssetSource();

    await using server = await openServer({ source, eventStore });

    assert.strictEqual(server.source, source);
    assert.deepEqual(await source.list(), ["a.counter"]);
    assert.match(text(await source.read(STATE_GITIGNORE_PATH)), /^events\.db$[^]*^events\.db-wal$/m);
  });
});

describe("AssetServer — network", () => {
  test("registers the extensions it is given", async() => {
    class StaticExtension extends Extension {
      readonly id = "static-room";
      readonly name = "static";
      readonly protocols = counterProtocols;

      override onMessage(): void {
        return void 0;
      }
    }
    await using server = await openServer({
      inMemory: true,
      extensions: [new StaticExtension()]
    });

    assert.partialDeepStrictEqual(await joinRoom(server, "static-room"), [
      { room: "static-room", kind: "sync" }
    ]);
  });

  test("serves content refs through its content handler, only when asked to", async() => {
    for (const content of [{}, undefined]) {
      await using server = await openServer({
        inMemory: true,
        handlers: [blobHandler()],
        seed: {
          "a.blob": () => LARGE_CONTENT
        },
        content
      });
      await using http = await serveHandler(server.contentHandler);
      const [record] = server.backend.catalog.snapshot().assets;
      const received = await joinRoom(server, new AssetRoom("blob", record.id).toString());
      const { data } = (received.at(-1) as { payload: { data: unknown; }; }).payload;
      const ref = content === undefined ? { hash: "any", ticket: "any" } : data as ContentRef;

      const served = await fetch(new URL(contentRefUrl(ref.hash), http.origin), {
        headers: {
          [CONTENT_TICKET_HEADER]: ref.ticket
        }
      });

      if (content === undefined) {
        assert.strictEqual(served.status, PASSED_ON_STATUS);
        assert.deepEqual(data, LARGE_CONTENT);
      }
      else {
        assert.deepEqual(new Uint8Array(await served.arrayBuffer()), LARGE_CONTENT);
      }
    }
  });
});

describe("AssetServer — reopened over one event store", () => {
  test("keeps the catalog, and compacts the log unless told not to", async() => {
    const cases = [
      { onOpen: undefined, events: ["asset.updated"] },
      { onOpen: false, events: ["asset.created", "asset.updated"] }
    ];
    for (const { onOpen, events } of cases) {
      await using eventStore = EventStore.persistence.memory();
      const options = {
        source: new MemoryAssetSource(),
        eventStore,
        seed: undefined,
        backend: {
          compaction: { onOpen }
        }
      };

      const first = await openServer(options);
      const actions = assetActions(first.backend.writer, first.source);
      const { assetId } = await actions.create("a.png", "one");
      await actions.update(assetId, "two");
      await first.backend.flush();
      await first.close();
      await using second = await openServer(options);

      assert.deepEqual(second.backend.catalog.snapshot().assets.map(({ id }) => id), [assetId]);
      const log = await eventStore.reader.listAll();
      assert.deepEqual(log.map(({ eventType }) => eventType), events);
    }
  });

  test("leaves an event store it does not own open", async() => {
    await using eventStore = EventStore.persistence.memory();
    const server = await openServer({
      source: new MemoryAssetSource(),
      eventStore,
      seed: undefined
    });
    await server.close();

    const appended = await eventStore.writer.append({
      assetType: "counter",
      assetId: "a1",
      eventType: "counter.incremented",
      eventData: {},
      actor: ACTOR
    });

    assert.ok(appended.ok);
  });
});
