// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";
import {
  AssetRoom,
  CATALOG_URL_PATH
} from "@jolly-pixel/asset";
import { Server } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  ASSET_INDEX_PATH,
  PROJECTION_STATE_PATH,
  STATE_GITIGNORE_PATH,
  TEXTURE_KIND,
  textureAssetKind,
  type AssetBackendOptions
} from "#src/index.ts";
import { createCatalogHandler } from "#src/node.ts";
import { bytes } from "./helpers/bytes.ts";
import { serveHandler } from "./helpers/httpServer.ts";
import { liveCounterHandler } from "./helpers/kinds.ts";
import { assetProject } from "./helpers/project.ts";
import { recordingClient } from "./helpers/rooms.ts";
import {
  tempDirectory,
  type TempDirectory
} from "./helpers/tempDirectory.ts";

function openProject(
  directory: TempDirectory,
  options: Partial<AssetBackendOptions> = {}
) {
  return assetProject({
    source: new FilesystemAssetSource(directory.root),
    handlers: [liveCounterHandler(), textureAssetKind()],
    ...options
  });
}

function joinAs(
  server: Server,
  clientId: string
) {
  const client = recordingClient(clientId);
  const connection = server.connect(client, { subject: clientId, role: "default" });

  return {
    join: (room: string) => connection.receive({ room, kind: "join" }),
    send: (room: string, payload: unknown) => connection.receive({
      room,
      kind: "message",
      payload
    }),
    last: (room: string) => (client.received as { room: string; payload?: unknown; }[])
      .findLast((envelope) => envelope.room === room)?.payload
  };
}

describe("asset-server — end to end", () => {
  test("cold start, live edit, external drift and catalog agree", async(t) => {
    await using directory = await tempDirectory();
    await directory.write("counter.counter", "0");
    await directory.write("textures/grass.bin", "grass");
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using project = await openProject(directory, {
      snapshot: { delay: 1_000, maxDelay: 5_000 }
    });
    const { backend } = project;

    const kinds = backend.catalog.snapshot().assets.map(({ path, kind }) => [path, kind]);
    assert.deepEqual(Object.fromEntries(kinds), {
      "counter.counter": "counter",
      "textures/grass.bin": "binary"
    });
    assert.match(await directory.read(ASSET_INDEX_PATH), /"assets"/);
    assert.match(await directory.read(STATE_GITIGNORE_PATH), /state\.json/);
    assert.match(await directory.read(PROJECTION_STATE_PATH), /"checkpoints"/);

    const counter = backend.catalog.snapshot().assets.find(({ kind }) => kind === "counter");
    assert.ok(counter);
    const server = new Server();
    backend.attach(server);
    const room = new AssetRoom("counter", counter.id).toString();
    const author = joinAs(server, "A");
    await author.join(room);
    for (let index = 0; index < 3; index++) {
      await author.send(room, { action: "increment" });
    }
    assert.strictEqual(await directory.read("counter.counter"), "0");
    t.mock.timers.tick(1_000);
    await backend.flush(counter.id);
    assert.strictEqual(await directory.read("counter.counter"), "3");

    await fs.rm(directory.path("textures", "grass.bin"));
    await directory.write("textures/dirt.bin", "grass");
    (await backend.reconcile()).unwrap();
    await backend.flush();
    const events = await project.eventStore.reader.listAll({ eventTypePrefix: "asset." });
    assert.partialDeepStrictEqual(events.at(-1), {
      eventType: "asset.renamed",
      actor: { type: "system", source: "fs-watcher" }
    });

    await using http = await serveHandler(createCatalogHandler({ projection: backend.catalog }));
    const response = await fetch(`${http.origin}${CATALOG_URL_PATH}`);
    const { assets } = await response.json() as { assets: { path: string; }[]; };
    assert.deepEqual(assets, JSON.parse(JSON.stringify(backend.catalog.snapshot().assets)));
    assert.deepEqual(
      assets.map(({ path }) => path).sort(),
      ["counter.counter", "textures/dirt.bin"]
    );

    await server.close();
  });

  test("a restart over the same directory emits no new lifecycle events", async() => {
    await using directory = await tempDirectory();
    await using eventStore = EventStore.persistence.memory();
    await directory.write("a.png", "one");

    const counts: number[] = [];
    for (let open = 0; open < 2; open++) {
      await using project = await openProject(directory, { eventStore });
      assert.strictEqual(project.backend.catalog.size, 1);
      counts.push((await eventStore.reader.listAll({ eventTypePrefix: "asset." })).length);
    }

    assert.deepEqual(counts, [1, 1]);
  });

  test("catalog commands from a client reach disk, peers and open rooms", async() => {
    await using directory = await tempDirectory();
    await directory.write("a.counter", "0");
    await using project = await openProject(directory);
    const { backend } = project;
    const server = new Server();
    backend.attach(server);
    const author = await project.connect();
    const peer = await project.connect();
    const viewer = joinAs(server, "viewer");

    const grass = await author.create("textures/grass.png", bytes("grass"));
    await backend.flush();
    assert.strictEqual(await directory.read("textures/grass.png"), "grass");
    assert.strictEqual(peer.record(grass)?.path, "textures/grass.png");
    const textureRoom = new AssetRoom(TEXTURE_KIND, grass).toString();
    await viewer.join(textureRoom);
    assert.partialDeepStrictEqual(viewer.last(textureRoom), {
      type: "snapshot",
      data: bytes("grass")
    });

    const [counter] = Array.from(peer.records()).filter(({ kind }) => kind === "counter");
    const counterRoom = new AssetRoom("counter", counter.id).toString();
    await viewer.join(counterRoom);
    await author.remove(counter.id);
    await backend.flush();
    assert.deepEqual(viewer.last(counterRoom), { type: "deleted" });
    assert.strictEqual(peer.record(counter.id), undefined);
    await assert.rejects(fs.access(directory.path("a.counter")), { code: "ENOENT" });

    await server.close();
  });

  test("a default Server carries a create larger than a mebibyte", async() => {
    await using directory = await tempDirectory();
    await using project = await openProject(directory);
    const author = await project.connect();
    const content = "x".repeat(2 * 1024 * 1024);

    await author.create("large.bin", bytes(content));
    await project.backend.flush();

    assert.strictEqual(await directory.read("large.bin"), content);
  });
});
