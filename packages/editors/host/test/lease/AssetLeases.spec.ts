// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetKindMismatchError,
  AssetNotFoundError
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  AssetLeases,
  type AssetLeasesOptions
} from "#src/lease/AssetLeases.ts";
import { AssetDocumentConflictError } from "#src/lease/errors/AssetDocumentConflictError.ts";
import { UnsettledChangesError } from "#src/lease/errors/UnsettledChangesError.ts";
import {
  FakeClient,
  fakeDocumentKind,
  record
} from "../helpers/rooms.ts";

// CONSTANTS
const kRecords = new Map([
  ["tex", record("tex", "pixelart")],
  ["grass", record("grass", "pixelart")],
  ["map", record("map", "voxelmap")]
]);

function setup(
  options: Partial<AssetLeasesOptions> = {}
) {
  const client = new FakeClient();

  return {
    client,
    kind: fakeDocumentKind("pixelart"),
    leases: new AssetLeases({
      rooms: client,
      records: {
        record: (assetId) => kRecords.get(assetId)
      },
      ...options
    })
  };
}

describe("AssetLeases", () => {
  test("leases of one asset share a joined document until the last release", async() => {
    const { client, kind, leases } = setup();

    const first = leases.open(kind, "tex");
    const second = leases.open(kind, "tex");
    const [document] = kind.documents;
    assert.equal(first.document, document);
    assert.equal(second.document, document);
    assert.equal(first.record, kRecords.get("tex"));
    assert.equal(client.fakeRoom("pixelart:tex").joins, 1);

    assert.equal(await Promise.race([first.ready, Promise.resolve("loading")]), "loading");
    kind.resolveAll();
    await first.ready;

    first.release();
    first.release();
    assert.equal(document.disposed, false);
    assert.equal(leases.holders("tex"), 1);
    second.release();
    assert.equal(document.disposed, true);
    assert.equal(client.fakeRoom("pixelart:tex").leaves, 1);
    assert.equal(leases.has("tex"), false);

    assert.equal(leases.open(kind, "tex").document.disposed, false);
    assert.equal(kind.documents.length, 2);
  });

  test("a room lease leaves joining to its holder, and shares the entry of a document lease", () => {
    const { client, kind, leases } = setup();

    const map = leases.openRoom("voxelmap", "map");
    assert.equal(map.record.id, "map");
    assert.equal(client.fakeRoom("voxelmap:map").joins, 0);
    map.release();
    assert.equal(client.fakeRoom("voxelmap:map").leaves, 1);

    const lease = leases.open(kind, "tex");
    const room = leases.openRoom("pixelart", "tex");
    lease.release();
    assert.equal(room.room, lease.room);
    assert.equal(lease.document.disposed, false);
    room.release();
    assert.equal(lease.document.disposed, true);
    assert.equal(client.fakeRoom("pixelart:tex").joins, 1);
  });

  test("leases a tag through its own room, and keeps pending changes of the current version only", () => {
    const opened: string[] = [];
    const { client, kind, leases } = setup({
      outboxes: {
        open: (room) => {
          opened.push(`${room}:${client.fakeRoom(room).joins}`);

          return {
            restore: () => [],
            keep: () => undefined,
            drop: () => undefined
          };
        }
      }
    });

    const tagged = leases.open(kind, "tex", "v1");
    const current = leases.open(kind, "tex");
    assert.notEqual(tagged.document, current.document);
    assert.deepEqual([...client.rooms.keys()], ["pixelart@v1:tex", "pixelart:tex"]);
    assert.deepEqual(opened, ["pixelart:tex:0"]);
    assert.equal(tagged.document.changes.outbox, null);
    assert.notEqual(current.document.changes.outbox, null);

    tagged.release();
    assert.equal(client.fakeRoom("pixelart@v1:tex").leaves, 1);
    assert.equal(leases.has("tex", "v1"), false);
    assert.equal(leases.holders("tex"), 1);
  });

  test("releases what it acquired when the document or the join throws", (t) => {
    const failure = new Error("failed");
    function fail(): never {
      throw failure;
    }

    for (const failing of ["factory", "join"]) {
      const { client, kind, leases } = setup();
      client.room("pixelart:tex");
      const room = client.fakeRoom("pixelart:tex");
      if (failing === "join") {
        t.mock.method(room, "join", fail);
      }

      assert.throws(() => leases.open(
        failing === "join" ? kind : { ...kind, syncDocument: fail },
        "tex"
      ), failure);
      assert.ok(kind.documents.every(({ disposed }) => disposed));
      assert.equal(kind.documents.length, failing === "join" ? 1 : 0);
      assert.equal(room.leaves, 1, failing);
      assert.equal(leases.has("tex"), false);
    }
  });

  test("rejects unknown assets, kind mismatches and conflicting documents", () => {
    const { kind, leases } = setup();
    assert.throws(() => leases.open(kind, "missing"), AssetNotFoundError);
    assert.throws(() => leases.open(kind, "map"), AssetKindMismatchError);
    assert.throws(() => leases.openRoom("pixelart", "map"), AssetKindMismatchError);
    leases.openRoom("voxelmap", "map");
    assert.throws(() => leases.openRoom("pixelart", "map"), AssetKindMismatchError);

    leases.openRoom("pixelart", "tex");
    assert.throws(() => leases.open(kind, "tex"), AssetDocumentConflictError);
    leases.open(kind, "grass");
    assert.throws(() => leases.open(fakeDocumentKind("pixelart"), "grass"), AssetDocumentConflictError);
    assert.deepEqual([leases.holders("tex"), leases.holders("grass")], [1, 1]);
  });

  test("dispose closes every open asset, then refuses acquisitions and ignores late releases", () => {
    const { client, kind, leases } = setup();
    const lease = leases.open(kind, "tex");
    leases.openRoom("voxelmap", "map");

    leases.dispose();
    lease.release();
    leases.dispose();

    assert.equal(lease.document.disposed, true);
    assert.equal(client.fakeRoom("pixelart:tex").leaves, 1);
    assert.equal(client.fakeRoom("voxelmap:map").leaves, 1);
    assert.throws(() => leases.open(kind, "grass"), /disposed/);
    assert.throws(() => leases.openRoom("pixelart", "grass"), /disposed/);
    assert.equal(client.rooms.has("pixelart:grass"), false);
  });

  test("reports unsaved while any open document has pending changes", () => {
    const { kind, leases } = setup();
    const reports: boolean[] = [];
    leases.on("unsaved", (unsaved) => reports.push(unsaved));
    const [tex, grass] = [leases.open(kind, "tex"), leases.open(kind, "grass")];

    tex.document.changes.edit();
    grass.document.changes.edit();
    tex.document.changes.acknowledge();
    assert.equal(leases.unsaved, true);
    grass.release();

    assert.equal(leases.unsaved, false);
    assert.deepEqual(reports, [true, false]);
  });

  test("settles once every pending change is acknowledged, or rejects once its signal aborts", async() => {
    const { kind, leases } = setup();
    const { changes } = leases.open(kind, "tex").document;
    changes.edit();
    const waiting = new AbortController();
    const aborted = leases.settled(waiting.signal);
    const settling = leases.settled();

    waiting.abort();
    await assert.rejects(aborted, UnsettledChangesError);
    await assert.rejects(leases.settled(waiting.signal), UnsettledChangesError);
    assert.equal(await Promise.race([settling, Promise.resolve("waiting")]), "waiting");

    changes.acknowledge();
    await settling;
    await leases.settled();
  });
});
