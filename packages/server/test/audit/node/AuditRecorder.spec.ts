// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ASSET_CREATED,
  ASSET_DELETED,
  ASSET_RENAMED,
  ASSET_UPDATED,
  CATALOG_CREATE_FOLDER,
  CATALOG_DELETE_FOLDER,
  CATALOG_MOVE_FOLDER,
  CATALOG_TAG,
  CATALOG_UNTAG
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  ALICE,
  ASSET_ID,
  MINUTE,
  RecorderHarness,
  WRITE
} from "../../helpers/RecorderHarness.ts";

describe("AuditRecorder", () => {
  test("folds one actor's edits on one asset less than 5 minutes apart, around other actors", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.append(ASSET_CREATED, WRITE);
    await harness.edit("alice");
    await harness.at(1);
    await harness.edit("bob");
    await harness.at(2);
    await harness.edit("alice");
    await harness.edit("alice", "sky");
    await harness.at(8);
    await harness.edit("alice");

    assert.deepEqual(harness.edits(), [
      "alice map x1 8-8",
      "alice sky x1 2-2",
      "alice map x2 0-2",
      "bob map x1 1-1"
    ]);
  });

  test("keeps the versions around a run and summarizes them once it closes", async(t) => {
    await using harness = await RecorderHarness.open(t);
    const created = await harness.append(ASSET_CREATED, WRITE);
    await harness.edit("alice");
    await harness.snapshot();
    await harness.at(1);
    await harness.edit("alice");
    const second = await harness.snapshot();
    const ends = [`history/${created}`, `history/${second}`];

    assert.deepEqual(harness.runs()[0].versions, { from: created, to: second });
    assert.deepEqual(await harness.tagNames(), ends);

    await harness.at(6);

    assert.deepEqual(harness.summaries, [[ASSET_ID, ...ends]]);
    assert.equal(harness.runs()[0].summary, ends.join(" -> "));
  });

  test("keeps a moved run end that another run starts from", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.append(ASSET_CREATED, WRITE);
    await harness.edit("alice");
    const shared = await harness.snapshot();
    await harness.edit("bob");
    await harness.edit("alice");
    const last = await harness.snapshot();

    assert.ok((await harness.tagNames()).includes(`history/${shared}`));
    assert.deepEqual(harness.runs().map(({ versions }) => versions.to), [last, last]);
  });

  test("starts another run after the gap even when no timer fired, as after a sleep", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.edit("alice");
    t.mock.timers.setTime(5 * MINUTE);
    await harness.edit("alice");

    assert.deepEqual(harness.edits(), ["alice map x1 5-5", "alice map x1 0-0"]);
  });

  test("ends a run at its first snapshot until another edit follows", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.append(ASSET_CREATED, WRITE);
    await harness.edit("alice");
    const first = await harness.snapshot();
    await harness.snapshot();

    assert.equal(harness.runs()[0].versions.to, first);
  });

  test("closes the runs of a deleted asset", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.append(ASSET_CREATED, WRITE);
    await harness.edit("alice");
    await harness.snapshot();

    await harness.append(ASSET_DELETED, { path: "map.bin", kind: "binary" });

    assert.equal(harness.summaries.length, 1);
    assert.notEqual(harness.runs()[0].summary, null);
  });

  test("starts a run from a checkpoint written before it opened", async(t) => {
    await using harness = await RecorderHarness.open(t);
    const created = await harness.append(ASSET_CREATED, WRITE);
    await using reopened = await RecorderHarness.reopen(t, harness.events);

    await reopened.edit("alice");

    assert.equal(reopened.runs()[0].versions.from, created);
  });

  test("skips an asset event it cannot read", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.append(ASSET_CREATED, { path: 3 });

    assert.deepEqual(harness.rows(), []);
  });

  test("writes the count of a run still open when it stops", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.edit("alice");
    await harness.edit("alice");
    await harness.edit("alice");

    await harness.recorder[Symbol.asyncDispose]();

    assert.deepEqual(harness.edits(), ["alice map x3 0-0"]);
  });

  test("records lifecycle events and catalog activity as structure rows", async(t) => {
    await using harness = await RecorderHarness.open(t);
    const at = {
      at: 0,
      actor: ALICE
    };
    await harness.append(ASSET_CREATED, WRITE);
    await harness.append(ASSET_RENAMED, {
      from: "map.bin",
      to: "maps/map.bin",
      kind: "binary",
      hash: "h"
    });
    await harness.append(ASSET_UPDATED, WRITE);
    await harness.append(ASSET_UPDATED, {
      ...WRITE,
      restoredFrom: {
        name: "v1",
        eventVersion: 1
      }
    });
    const tag = {
      assetId: ASSET_ID,
      path: "map.bin",
      hash: "h",
      size: 0,
      eventVersion: 1,
      createdAt: new Date(0).toISOString(),
      actor: ALICE
    };
    for (const applied of [
      { command: CATALOG_CREATE_FOLDER, path: "maps" },
      { command: CATALOG_MOVE_FOLDER, from: "maps", path: "levels" },
      { command: CATALOG_DELETE_FOLDER, path: "levels" },
      { command: CATALOG_TAG, tag: { ...tag, name: "v1", message: "First" } },
      { command: CATALOG_TAG, tag: { ...tag, name: "v2" } },
      { command: CATALOG_UNTAG, assetId: ASSET_ID, name: "v1" }
    ] as const) {
      harness.activity.emit("applied", { applied, actor: ALICE });
    }
    await harness.append(ASSET_DELETED, {
      path: "levels/map.bin",
      kind: "binary"
    });

    const asset = { type: "asset", ...at, assetId: ASSET_ID };
    const folder = { type: "folder", ...at };
    assert.deepEqual(harness.rows().toReversed(), [
      { ...asset, action: "created", path: "map.bin" },
      { ...asset, action: "renamed", path: "maps/map.bin", previousPath: "map.bin" },
      { ...asset, action: "replaced", path: "map.bin" },
      { ...asset, action: "restored", path: "map.bin", tag: "v1" },
      { ...folder, action: "created", path: "maps" },
      { ...folder, action: "moved", path: "levels", previousPath: "maps" },
      { ...folder, action: "deleted", path: "levels" },
      { ...asset, type: "tag", action: "created", name: "v1", message: "First" },
      { ...asset, type: "tag", action: "created", name: "v2" },
      { ...asset, type: "tag", action: "deleted", name: "v1" },
      { ...asset, action: "deleted", path: "levels/map.bin" }
    ]);
  });

  test("prunes kept versions and rows past their age, releasing only history points", async(t) => {
    await using harness = await RecorderHarness.open(t);
    const created = await harness.append(ASSET_CREATED, WRITE);
    await harness.edit("alice");
    await harness.snapshot();
    (await harness.events.tags.create({
      assetId: ASSET_ID,
      name: "v1",
      eventVersion: created,
      actor: ALICE
    })).unwrap();
    await harness.at(40 * 24 * 60);

    harness.recorder.replaceRetention({
      keepRowsDays: null,
      keepVersionsDays: 30
    });
    await harness.recorder.settled();

    assert.deepEqual(harness.runs()[0].versions, { from: null, to: null });
    assert.deepEqual(await harness.tagNames(), ["v1"]);

    harness.recorder.replaceRetention({
      keepRowsDays: 30,
      keepVersionsDays: null
    });
    await harness.recorder.settled();

    assert.deepEqual(harness.rows(), []);
  });
});
