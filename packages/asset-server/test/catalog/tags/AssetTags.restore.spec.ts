// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { EventVersionConflictError } from "@jolly-pixel/event-store";

// Import Internal Dependencies
import {
  ASSET_CHECKPOINT_EVENT_TYPES,
  UnknownAssetError,
  UnknownTagError,
  UnrestorableTagError
} from "#src/index.ts";
import { ACTOR } from "../../helpers/backend.ts";
import { readBackups } from "../../helpers/backups.ts";
import {
  bytes,
  text
} from "../../helpers/bytes.ts";
import { sha256Hex } from "../../helpers/hash.ts";
import {
  linkHandler,
  linkReference,
  TILE_CHANGED,
  tileHandler
} from "../../helpers/kinds.ts";
import {
  tagHarness,
  type TagHarness
} from "../../helpers/tags.ts";

async function restored(
  harness: TagHarness,
  name: string,
  assetId?: string
) {
  return (await harness.restore(name, assetId)).unwrap();
}

describe("AssetTags — restore", () => {
  test("brings the tagged content back to the live state and the file, and back again", async() => {
    await using harness = await tagHarness();
    await harness.increment(2);
    await harness.tag("v1");
    await harness.increment(3);

    const { restorePoint, ...report } = await restored(harness, "v1");

    assert.deepEqual(report, { restored: true, missing: [] });
    assert.ok(restorePoint);
    assert.strictEqual(restorePoint.name, "restore/8");
    assert.strictEqual(restorePoint.hash, sha256Hex(bytes("5")));
    assert.strictEqual(restorePoint.message, "Before restoring \"v1\"");
    assert.deepEqual(restorePoint.actor, { type: "system", source: "restore" });
    assert.strictEqual(harness.liveValue(), 2);
    assert.strictEqual(await harness.sync.read("a.counter"), "2");

    const last = (await harness.sync.eventStore.reader.list(harness.assetId)).at(-1);
    assert.deepEqual(last?.actor, ACTOR);
    assert.deepEqual(
      (last.eventData as { restoredFrom?: unknown; }).restoredFrom,
      { name: "v1", eventVersion: 4 }
    );

    await restored(harness, restorePoint.name);
    assert.strictEqual(harness.liveValue(), 5);
    assert.strictEqual(await harness.sync.read("a.counter"), "5");
  });

  test("adds no restore point when a tag already holds the current content", async() => {
    await using harness = await tagHarness();
    await harness.tag("v1");
    await harness.increment();
    await harness.tag("v2");

    assert.deepEqual(await restored(harness, "v1"), { restored: true, missing: [] });
    assert.deepEqual(await harness.names(), ["v1", "v2"]);
  });

  test("does nothing when the tagged content is the current content", async() => {
    await using harness = await tagHarness();
    const { reader } = harness.sync.eventStore;
    await harness.increment();
    await harness.tag("v1");
    const before = await reader.list(harness.assetId);

    assert.deepEqual(await restored(harness, "v1"), { restored: false, missing: [] });
    assert.strictEqual((await reader.list(harness.assetId)).length, before.length);
    assert.deepEqual(await harness.names(), ["v1"]);
  });

  test("still works once compaction removed the events around the tag", async() => {
    await using harness = await tagHarness({ compact: true });
    await harness.increment();
    await harness.tag("v1");
    for (let index = 0; index < 3; index++) {
      await harness.increment();
      await harness.sync.scheduler.flush(harness.assetId);
    }
    await harness.sync.eventStore.compact({
      checkpointEventTypes: ASSET_CHECKPOINT_EVENT_TYPES
    });

    await restored(harness, "v1");

    assert.strictEqual(harness.liveValue(), 1);
    assert.strictEqual(await harness.sync.read("a.counter"), "1");
  });

  test("keeps the current path of a renamed asset", async() => {
    await using harness = await tagHarness();
    await harness.tag("v1");
    await harness.sync.rename(harness.assetId, "b.counter");
    await harness.increment();

    await restored(harness, "v1");

    assert.deepEqual(await harness.sync.files(), { "b.counter": "0" });
  });

  test("reports the tagged dependencies that no longer exist", async() => {
    await using harness = await tagHarness({ handlers: [linkHandler()] });
    const { sync } = harness;
    const target = await sync.create("target.bin", "t");
    const link = await sync.create("a.link", target.assetId);
    await harness.tag("v1", undefined, link.assetId);
    await sync.update(link.assetId, "");
    await sync.remove(target.assetId);

    const { missing } = await restored(harness, "v1", link.assetId);

    assert.deepEqual(missing, [linkReference(target.assetId)]);
  });

  test("an edit landing during the restore fails it with a version conflict", async() => {
    let editing = false;
    await using harness = await tagHarness({
      writer: (sync) => {
        return {
          update: async(input) => {
            if (editing) {
              await harness.increment();
            }

            return sync.writer.update(input);
          }
        };
      }
    });
    await harness.tag("v1");
    await harness.increment();
    editing = true;

    assert.ok((await harness.restore("v1")).val instanceof EventVersionConflictError);
    assert.strictEqual(harness.liveValue(), 2);
  });

  test("refuses an unknown tag, and a deleted asset keeps its tags", async() => {
    await using harness = await tagHarness();
    assert.ok((await harness.restore("v1")).val instanceof UnknownTagError);

    await harness.tag("v1");
    await harness.sync.remove(harness.assetId);

    assert.ok((await harness.restore("v1")).val instanceof UnknownAssetError);
    assert.deepEqual(await harness.names(), ["v1"]);
  });

  test("a tag on an event without content is neither listed nor restored", async() => {
    await using harness = await tagHarness();
    const { eventVersion } = await harness.sync.rename(harness.assetId, "b.counter");
    (await harness.sync.eventStore.tags.create({
      assetId: harness.assetId,
      name: "renamed",
      eventVersion,
      actor: ACTOR
    })).unwrap();

    assert.deepEqual(await harness.names(), []);
    assert.ok((await harness.restore("renamed")).val instanceof UnrestorableTagError);
  });
});

describe("AssetTags — parts", () => {
  async function tilesHarness() {
    const harness = await tagHarness({ handlers: [tileHandler()], path: "w.tiles" });
    const { sync, assetId } = harness;

    return {
      ...harness,
      async paint(tile: string, value: string) {
        await sync.append(assetId, "tiles", TILE_CHANGED, { action: "paint", tile, value });
        await sync.scheduler.snapshot(assetId);
      }
    };
  }

  test("a tag reads back and backs up every part at its part file path", async() => {
    await using harness = await tilesHarness();
    await harness.paint("b", "sand");
    await harness.tag("v1");

    const { parts = [] } = (await harness.tags.read(harness.assetId, "v1")).unwrap();

    assert.deepEqual(
      Array.from(parts, ([partId, data]) => [partId, text(data)]),
      [["a", "grass"], ["b", "sand"]]
    );
    assert.deepEqual(
      (await readBackups(harness.sync.source)).map(({ path }) => path),
      ["w.tiles", "w.tiles.parts/a.tile", "w.tiles.parts/b.tile"]
    );
  });

  test("restore drops newer parts, and brings back one changed under the same manifest", async() => {
    await using harness = await tilesHarness();
    await harness.tag("v1");

    for (const [tile, value] of [["b", "sand"], ["a", "lava"]]) {
      await harness.paint(tile, value);

      assert.strictEqual((await restored(harness, "v1")).restored, true);
      assert.deepEqual(await harness.sync.files(), {
        "w.tiles": "a",
        "w.tiles.parts/a.tile": "grass"
      });
    }
  });
});
