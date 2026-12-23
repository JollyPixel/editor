// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  CATALOG_FOLDERS,
  CATALOG_ROOM,
  CATALOG_SNAPSHOT,
  CatalogClient,
  CatalogUnavailableError
} from "#src/client/index.ts";
import {
  connectedCatalog,
  FakeCatalogRoom,
  PIXELART_RECORD
} from "../helpers/catalogRoom.ts";

function reference(
  id: string
): { id: string; kind: string; } {
  return {
    id,
    kind: "pixelart"
  };
}

function changed(
  room: FakeCatalogRoom,
  ...targets: string[]
): void {
  room.change({
    eventType: "asset.updated",
    assetId: "map",
    record: {
      id: "map",
      kind: "voxelmap",
      path: "map.voxelmap.json"
    },
    dependencies: targets.map(reference)
  });
}

function dependencyEvents(
  client: CatalogClient
): string[] {
  const emitted: string[] = [];
  client.on("dependencies", (assetId) => emitted.push(assetId));

  return emitted;
}

describe("CatalogClient — mirrored catalog", () => {
  test("joins, then applies the snapshot and each list of changes before one change event", async() => {
    const room = new FakeCatalogRoom();
    const client = new CatalogClient(room);
    const seen: string[][] = [];
    client.on("change", () => seen.push(Array.from(client.records(), ({ id }) => id)));

    room.snapshot();
    await client.ready;
    const record = { id: "a2", kind: "pixelart", path: "textures/b.pixelart" };
    room.change(
      { eventType: "asset.created", assetId: "a2", record },
      { eventType: "asset.deleted", assetId: "a1", record: null }
    );

    assert.equal(room.joins, 1);
    assert.deepEqual(seen, [["a1"], ["a2"]]);
    assert.deepEqual(client.record("a2"), record);
  });

  test("mirrors folder lists, and toSnapshot describes its current state", () => {
    const { room, client } = connectedCatalog();
    room.snapshot({ folders: ["maps"] });
    assert.deepEqual([...client.folders()], ["maps"]);
    let changes = 0;
    client.on("change", () => changes++);

    room.receive({ type: CATALOG_FOLDERS, folders: ["maps", "maps/draft"] });

    assert.strictEqual(changes, 1);
    assert.deepEqual([...client.folders()], ["maps", "maps/draft"]);
    assert.deepEqual(client.toSnapshot(), {
      type: CATALOG_SNAPSHOT,
      manifest: {
        version: 1,
        assets: [PIXELART_RECORD]
      },
      dependencies: {},
      folders: ["maps", "maps/draft"]
    });
  });
});

describe("CatalogClient — dependencies", () => {
  test("reads edges from the snapshot", () => {
    const room = new FakeCatalogRoom();
    const client = new CatalogClient(room);
    const emitted = dependencyEvents(client);
    client.on("change", () => {
      emitted.push(`change with ${client.dependencies.listDependents("a")}`);
    });

    room.snapshot({ dependencies: { map: [reference("a")], a: [reference("b")] } });

    assert.deepEqual(client.dependencies.listDependencies("map"), [reference("a")]);
    assert.deepEqual(emitted, ["change with map", "map", "a"]);
  });

  test("emits after the change event, only when an asset's edges change", () => {
    const { room, client } = connectedCatalog();
    const emitted = dependencyEvents(client);
    const seen: string[][] = [];
    client.on("change", () => seen.push(
      client.dependencies.listDependencies("map").map(({ id }) => id)
    ));

    changed(room, "a");
    changed(room, "a");
    changed(room, "b");
    room.change({ eventType: "asset.deleted", assetId: "map", record: null });

    assert.deepEqual(emitted, ["map", "map", "map"]);
    assert.deepEqual(seen, [["a"], ["a"], ["b"], []]);
  });

  test("a new snapshot drops the edges and records it no longer lists", () => {
    const { room, client } = connectedCatalog();
    changed(room, "a");
    const emitted = dependencyEvents(client);

    room.snapshot({ manifest: { version: 1, assets: [] } });

    assert.deepEqual([...client.records()], []);
    assert.deepEqual(emitted, ["map"]);
    assert.deepEqual(client.dependencies.listDependents("a"), []);
  });

  test("listDependents lists only the dependents with a record", () => {
    const { room, client } = connectedCatalog();
    room.snapshot({ dependencies: { map: [reference("a")] } });
    assert.deepEqual(client.listDependents("a"), []);

    changed(room, "a");
    assert.deepEqual(client.listDependents("a").map(({ path }) => path), ["map.voxelmap.json"]);
  });
});

describe("CatalogClient.connect", () => {
  test("opens the catalog room and resolves once the snapshot arrives", async(t) => {
    const room = new FakeCatalogRoom();
    const source = { room: t.mock.fn((_name: string) => room) };

    const connecting = CatalogClient.connect(source, { timeoutMs: 60_000 });
    room.snapshot();
    const client = await connecting;

    assert.deepEqual(source.room.mock.calls.map((call) => call.arguments), [[CATALOG_ROOM]]);
    assert.strictEqual(room.joins, 1);
    assert.deepEqual(client.record("a1"), PIXELART_RECORD);
  });

  test("rejects and leaves the room when no snapshot arrives in time", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const room = new FakeCatalogRoom();

    const connecting = CatalogClient.connect({ room: () => room }, { timeoutMs: 100 });
    t.mock.timers.tick(100);

    await assert.rejects(connecting, CatalogUnavailableError);
    assert.strictEqual(room.leaves, 1);
  });

  test("rejects with the abort reason and leaves the room, before or while waiting", async() => {
    const reason = new Error("token refused");

    for (const abortedFirst of [true, false]) {
      const room = new FakeCatalogRoom();
      const controller = new AbortController();
      if (abortedFirst) {
        controller.abort(reason);
      }
      const connecting = CatalogClient.connect({ room: () => room }, {
        timeoutMs: 60_000,
        signal: controller.signal
      });
      controller.abort(reason);

      await assert.rejects(connecting, (error) => error === reason);
      assert.strictEqual(room.leaves, 1);
    }
  });

  test("dispose rejects pending requests and leaves the room", async() => {
    const { room, client } = connectedCatalog();
    const renamed = client.rename("a1", "textures/z.pixelart");
    await setImmediate();
    client.dispose();

    await assert.rejects(renamed, /disposed/);
    assert.equal(room.leaves, 1);
    room.snapshot({ folders: ["late"] });
    assert.deepEqual([...client.folders()], []);
  });
});
