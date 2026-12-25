// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BINARY_KIND,
  type AssetSeedMap
} from "@jolly-pixel/asset-server";
import {
  CATALOG_ROOM,
  CatalogClient
} from "@jolly-pixel/asset-server/client";
import type * as EventStore from "@jolly-pixel/event-store";

// Import Internal Dependencies
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { LastOpenedLaunchSource } from "#src/launch/sources/LastOpenedLaunchSource.ts";
import { PeerInvites } from "#src/offline/peer/PeerInvites.ts";
import {
  OfflineServer,
  type OfflineServerOptions
} from "#src/offline/server/OfflineServer.ts";
import { stubProperty } from "../helpers/stub.ts";

// CONSTANTS
const kActor: EventStore.Actor = {
  type: "user",
  id: "guest"
};

function bytes(
  value: string
): Uint8Array {
  return new TextEncoder().encode(value);
}

function seed(): AssetSeedMap {
  return Object.fromEntries(["readme", "notes"].map((id) => [
    `notes/${id}.bin`,
    {
      id,
      kind: BINARY_KIND,
      content: () => bytes(id)
    }
  ]));
}

function open(
  options: Partial<OfflineServerOptions> = {}
): Promise<OfflineServer> {
  return OfflineServer.open({
    handlers: [],
    seed,
    ...options
  });
}

function openStored(
  name: string
): Promise<OfflineServer> {
  return open({
    storage: "indexeddb",
    name
  });
}

function paths(
  server: OfflineServer
): Record<string, string> {
  return Object.fromEntries(Array.from(
    server.backend.catalog.catalog,
    (record) => [record.id.value, record.path.value]
  ));
}

async function editNotes(
  { backend }: OfflineServer
): Promise<void> {
  (await backend.writer.update({
    assetId: "notes",
    data: bytes("edited"),
    actor: kActor
  })).unwrap();
}

describe("OfflineServer", () => {
  test("applies the backend tuning to the catalog room it serves to a guest", async() => {
    const server = await open({
      backend: {
        catalog: {
          archiveLimits: {
            maxEntryBytes: 4
          }
        }
      }
    });
    const { client, identity } = server.connect();
    const catalog = new CatalogClient(client.room(CATALOG_ROOM));
    await catalog.ready;

    assert.equal(identity.username, "Guest");
    assert.equal(catalog.record("readme")?.path, "notes/readme.bin");
    await assert.rejects(catalog.exportArchive("readme"), /exceeds 4 bytes/);

    catalog.dispose();
    client.destroy();
    await server.close();
  });

  test("hands its open back-end to serve and stops serving on close", async() => {
    const served: string[] = [];
    const server = await open({
      serve: (backend) => {
        served.push(backend.catalog.record("readme")?.path.value ?? "missing");

        return () => served.push("stopped");
      }
    });

    assert.deepEqual(served, ["notes/readme.bin"]);
    await server.close();
    assert.deepEqual(served, ["notes/readme.bin", "stopped"]);
  });

  test("keeps serving clients until the last connection is destroyed", async() => {
    const server = await open();
    const first = server.connect();
    const second = server.connect();

    first.client.destroy();
    first.client.destroy();
    server.connect().client.destroy();
    second.client.destroy();

    assert.throws(() => server.connect(), /closing/);
    await server.close();
  });

  test("launches the known query target, else the last opened one, else the first by path", async(t) => {
    const server = await open();
    const search = location.search;
    t.after(async() => {
      location.search = search;
      localStorage.clear();
      await server.close();
    });

    for (const [query, lastOpened, expected] of [
      ["", "gone", "notes"],
      ["", "readme", "readme"],
      ["?target=readme", "notes", "readme"],
      ["?target=server-only", "notes", "notes"]
    ]) {
      location.search = query;
      LastOpenedLaunchSource.remember(BINARY_KIND, lastOpened);
      const launch = await EditorLaunch.read(server.launchSources(BINARY_KIND));

      assert.equal(launch.target.value, expected, `${query} ${lastOpened}`);
    }
  });
});

describe("OfflineServer on IndexedDB", () => {
  test("a reload keeps created, renamed and deleted assets instead of seeding again", async() => {
    const first = await openStored("reload");
    const { writer } = first.backend;
    const { assetId } = (await writer.create({
      path: "maps/new.bin",
      data: bytes("map"),
      actor: kActor
    })).unwrap();
    await writer.rename({
      assetId: "readme",
      to: "notes/renamed.bin",
      actor: kActor
    });
    await writer.remove({
      assetId: "notes",
      actor: kActor
    });
    await first.close();

    const second = await openStored("reload");
    assert.equal(second.persistent, true);
    assert.deepEqual(paths(second), {
      [assetId]: "maps/new.bin",
      readme: "notes/renamed.bin"
    });
    assert.deepEqual(await second.backend.source.read("maps/new.bin"), bytes("map"));

    await second.reset();
    const third = await openStored("reload");
    assert.deepEqual(paths(third), {
      readme: "notes/readme.bin",
      notes: "notes/notes.bin"
    });
    await third.close();
  });

  test("a stale projection checkpoint does not block writes", async() => {
    const imported = {
      path: "imported.bin",
      assetId: "imported",
      actor: kActor
    };
    const first = await openStored("checkpoint");
    await first.backend.writer.create({
      ...imported,
      data: bytes("first")
    });
    for (let revision = 0; revision < 12; revision++) {
      await first.backend.writer.update({
        assetId: "imported",
        data: bytes(`revision ${revision}`),
        actor: kActor
      });
    }
    await first.backend.writer.remove({
      assetId: "imported",
      actor: kActor
    });
    await first.close();

    const second = await openStored("checkpoint");
    await second.backend.writer.create({
      ...imported,
      data: bytes("imported again")
    });
    await second.close();

    const third = await openStored("checkpoint");
    assert.deepEqual(await third.backend.source.read("imported.bin"), bytes("imported again"));
    await third.close();
  });

  test("a second tab falls back to memory until the first closes", async() => {
    const first = await openStored("tabs");
    const second = await openStored("tabs");
    assert.deepEqual([first.storage, second.storage], ["indexeddb", "memory"]);
    await editNotes(second);
    await second.close();
    await first.close();

    const third = await openStored("tabs");
    assert.equal(third.persistent, true);
    const events = await third.backend.eventStore.reader.list("notes");
    assert.ok(events.every(({ eventType }) => eventType !== "asset.updated"));
    await third.close();
  });

  test("failed seeding releases the persistent database", async() => {
    const failure = new Error("seed failed");
    await assert.rejects(open({
      storage: "indexeddb",
      name: "failed-seed",
      seed: () => {
        throw failure;
      }
    }), failure);

    const server = await openStored("failed-seed");
    assert.equal(server.persistent, true);
    await server.close();
  });

  test("an edit reaches the next session although the page never closed", async() => {
    const owned = {
      databaseName: "jolly-offline:unclosed",
      release: () => undefined,
      project: () => {
        return { handlers: [], seed };
      }
    };
    const first = await OfflineServer.openOwner(owned, new PeerInvites());
    await editNotes(first);

    const second = await OfflineServer.openOwner(owned, new PeerInvites());
    const events = await second.backend.eventStore.reader.list("notes");
    assert.equal(events.at(-1)?.eventType, "asset.updated");
    await second.close();
    await first.close();
  });

  test("flushes its writes when the page is hidden or left", async(t) => {
    const server = await openStored("flush");
    const flush = t.mock.method(server.backend, "flush");
    t.after(stubProperty(document, "visibilityState", "hidden"));

    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pagehide"));
    assert.equal(flush.mock.callCount(), 2);

    await server.close();
    window.dispatchEvent(new Event("pagehide"));
    assert.equal(flush.mock.callCount(), 3);
  });
});
