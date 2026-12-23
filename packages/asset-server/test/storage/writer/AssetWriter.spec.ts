// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Import Third-party Dependencies
import { AssetPathEscapeError } from "@jolly-pixel/asset-source";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  ASSET_INDEX_PATH,
  AssetPathConflictError,
  UnknownAssetKindError
} from "#src/index.ts";
import {
  ACTOR,
  syncHarness
} from "../../helpers/backend.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";
import { counterHandler, tileHandler } from "../../helpers/kinds.ts";
import { bytes } from "../../helpers/bytes.ts";

describe("AssetWriter — create", () => {
  test("appends a created event, indexes the normalized path and projects the file", async() => {
    await using harness = await syncHarness({ handlers: [counterHandler()] });

    const event = await harness.create("./nested//a.counter", "3");
    await harness.projector.flush();

    assert.strictEqual(event.eventType, ASSET_CREATED);
    assert.strictEqual(harness.assetIndex.byPath("nested/a.counter")?.kind, "counter");
    assert.deepEqual(await harness.files(), { "nested/a.counter": "3" });
  });

  test("refuses unwritable paths and unknown kinds without appending", async() => {
    await using directory = await tempDirectory();
    await using harness = await syncHarness({
      source: new FilesystemAssetSource(directory.root)
    });
    const refused = [
      { path: "../outside.png", reason: "traversal" },
      { path: "textures/nul.png", reason: "reserved" },
      { path: ".jollypixel/events.db", reason: "reserved" },
      { path: ".git/hooks/pre-commit", reason: "reserved" }
    ];

    for (const { path, reason } of refused) {
      const { val: error } = await harness.writer.create({
        path,
        data: bytes("x"),
        actor: ACTOR
      });
      assert.ok(error instanceof AssetPathEscapeError, path);
      assert.strictEqual(error.reason, reason, path);
    }
    const unknown = await harness.writer.create({
      path: "a.bin",
      kind: "voxelmap",
      data: bytes("x"),
      actor: ACTOR
    });
    await harness.projector.flush();

    assert.ok(unknown.val instanceof UnknownAssetKindError);
    assert.deepEqual(await harness.lifecycle(), []);
    assert.deepEqual(await fs.readdir(directory.root), []);
  });

  test("drops the parts its content does not list", async() => {
    await using harness = await syncHarness({ handlers: [tileHandler()] });

    await harness.writer.create({
      path: "w.tiles",
      data: bytes("a"),
      parts: new Map([["a", bytes("grass")], ["b", bytes("sand")]]),
      actor: ACTOR
    });
    await harness.flush();

    assert.deepEqual(await harness.files(), {
      "w.tiles": "a",
      "w.tiles.parts/a.tile": "grass"
    });
  });

  test("refuses parts of a kind without any, and invalid part ids", async() => {
    await using harness = await syncHarness({ handlers: [counterHandler(), tileHandler()] });
    const refused = [
      { path: "a.counter", partId: "a", error: /"counter" declares no parts/ },
      { path: "w.tiles", partId: "../a", error: /Invalid asset part id "\.\.\/a"/ }
    ];

    for (const { path, partId, error } of refused) {
      const created = await harness.writer.create({
        path,
        data: bytes("0"),
        parts: new Map([[partId, bytes("1")]]),
        actor: ACTOR
      });
      assert.throws(() => created.unwrap(), error);
    }
    assert.deepEqual(await harness.lifecycle(), []);
    assert.strictEqual(harness.assetIndex.size, 0);
  });

  test("refuses a taken path, even before it is projected, until its asset is deleted", async() => {
    await using harness = await syncHarness();
    const [first, second] = await Promise.all(["one", "two"].map(
      (content) => harness.writer.create({
        path: "a.png",
        data: bytes(content),
        actor: ACTOR
      })
    ));
    const { assetId } = first.unwrap();
    await harness.projector.flush();

    assert.ok(second.val instanceof AssetPathConflictError);
    assert.strictEqual(second.val.assetId, assetId);
    assert.strictEqual(await harness.read("a.png"), "one");

    await harness.remove(assetId);
    await harness.create("a.png", "three");
    await harness.projector.flush();

    assert.strictEqual(await harness.read("a.png"), "three");
  });

  test("suffixes a taken path before the full extension on request", async() => {
    await using harness = await syncHarness();
    await harness.create("maps/world.voxelmap.json", "taken");
    await harness.create("maps/world-2.voxelmap.json", "taken");

    const { assetId } = (await harness.writer.create({
      path: "maps/world.voxelmap.json",
      data: bytes("new"),
      actor: ACTOR,
      onPathConflict: "suffix"
    })).unwrap();
    await harness.projector.flush();

    assert.strictEqual(
      harness.assetIndex.byId(assetId)?.path,
      "maps/world-3.voxelmap.json"
    );
    assert.strictEqual(await harness.read("maps/world-3.voxelmap.json"), "new");
  });

  test("takes the explicit id, else the recorded id no live asset holds", async() => {
    await using harness = await syncHarness();
    harness.assetIndex.set({ id: "kept", path: "a.png", kind: "binary" });
    harness.assetIndex.set({ id: "ignored", path: "b.png", kind: "binary" });

    assert.strictEqual((await harness.create("a.png", "one")).assetId, "kept");
    assert.strictEqual(
      (await harness.create("b.png", "one", "explicit")).assetId,
      "explicit"
    );

    harness.assetIndex.set({ id: "kept", path: "c.png", kind: "binary" });
    assert.notStrictEqual((await harness.create("c.png", "two")).assetId, "kept");
    assert.strictEqual(harness.projector.desired("kept")?.path, "a.png");
  });
});

describe("AssetWriter — index file", () => {
  test("is written by a flush", async() => {
    await using harness = await syncHarness();
    await harness.create("a.png", "one");
    assert.strictEqual(await harness.read(ASSET_INDEX_PATH), null);

    await harness.writer.flush();

    assert.match(await harness.read(ASSET_INDEX_PATH) ?? "", /"a\.png"/);
  });

  test("is written a second after a write without a flush", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.png", "one");

    t.mock.timers.tick(1_000);
    await harness.remove(assetId);

    assert.match(await harness.read(ASSET_INDEX_PATH) ?? "", /"a\.png"/);
  });
});
