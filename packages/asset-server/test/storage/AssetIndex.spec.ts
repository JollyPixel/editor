// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { ASSET_INDEX_PATH } from "#src/index.ts";
import {
  AssetIndex,
  type IndexedAsset
} from "#src/storage/AssetIndex.ts";
import { bytes } from "../helpers/bytes.ts";
import { recordingLogger } from "../helpers/logger.ts";

function indexed(
  id: string,
  path: string
): IndexedAsset {
  return { id, path, kind: "pixelart" };
}

describe("AssetIndex", () => {
  test("holds one entry per id and per path", () => {
    const first = indexed("1", "a.png");
    const index = new AssetIndex(new MemoryAssetSource(), [first]);
    assert.deepEqual(index.byPath("a.png"), first);
    assert.deepEqual(index.byId("1"), first);
    assert.strictEqual(index.byPath("missing.png"), undefined);

    index.set(indexed("1", "b.png"));
    assert.strictEqual(index.byPath("a.png"), undefined);
    assert.deepEqual([...index], [indexed("1", "b.png")]);

    index.set(indexed("2", "b.png"));
    assert.strictEqual(index.byId("1"), undefined);
    assert.strictEqual(index.byPath("b.png")?.id, "2");
    assert.strictEqual(index.size, 1);

    assert.strictEqual(index.removeById("2"), true);
    assert.strictEqual(index.removeById("2"), false);
    assert.strictEqual(index.byPath("b.png"), undefined);
    assert.strictEqual(index.size, 0);
  });

  test("saves its entries sorted by path, outside the asset listing", async() => {
    const source = new MemoryAssetSource();
    const index = await AssetIndex.load(source);
    index
      .set(indexed("2", "b.png"))
      .set(indexed("1", "a.png"));
    assert.strictEqual(await source.exists(ASSET_INDEX_PATH), false);

    await index.save();

    assert.deepEqual(await source.list(), []);
    assert.deepEqual((await AssetIndex.load(source)).toJSON(), {
      version: 1,
      assets: [indexed("1", "a.png"), indexed("2", "b.png")]
    });
  });

  test("load keeps the entries that parse and warns once about the rest", async() => {
    const kept = indexed("1", "a.png");
    const documents = [
      { content: '{"version":1,"assets":[{"id":"1","path"', assets: [], dropped: [] },
      { content: '"nope"', assets: [], dropped: [] },
      { content: JSON.stringify({ assets: [kept] }), assets: [kept], dropped: [] },
      {
        content: JSON.stringify({ assets: [kept, { ...kept, id: 2 }, null] }),
        assets: [kept],
        dropped: [2]
      }
    ];

    for (const { content, assets, dropped } of documents) {
      const { logger, records } = recordingLogger();
      const source = new MemoryAssetSource([[ASSET_INDEX_PATH, bytes(content)]]);

      const index = await AssetIndex.load(source, logger);

      assert.deepEqual([...index], assets, content);
      assert.deepEqual(records.map(({ metadata }) => metadata.dropped), dropped, content);
      assert.ok(records.every(({ level }) => level === "warn"), content);
    }
  });
});
