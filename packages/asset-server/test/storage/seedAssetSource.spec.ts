// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  seedAssetSource,
  UnknownAssetKindError
} from "#src/index.ts";
import { AssetIndex } from "#src/storage/AssetIndex.ts";
import {
  bytes,
  text
} from "../helpers/bytes.ts";
import {
  counterHandler,
  tileHandler
} from "../helpers/kinds.ts";

describe("seedAssetSource", () => {
  test("writes the missing documents and indexes those that declare an id", async() => {
    const source = new MemoryAssetSource();

    const written = await seedAssetSource(source, {
      "textures/block.pixelart": {
        id: "blockset-default",
        kind: "pixelart",
        content: () => bytes("pixels")
      },
      "maps/overworld.voxelmap.json": () => Promise.resolve(bytes("{}"))
    });

    assert.deepEqual(written, [
      "textures/block.pixelart",
      "maps/overworld.voxelmap.json"
    ]);
    assert.strictEqual(text(await source.read("textures/block.pixelart")), "pixels");
    assert.strictEqual(text(await source.read("maps/overworld.voxelmap.json")), "{}");
    assert.deepEqual([...await AssetIndex.load(source)], [
      {
        id: "blockset-default",
        path: "textures/block.pixelart",
        kind: "pixelart"
      }
    ]);
  });

  test("leaves an existing document and the index alone, without calling factories", async() => {
    const source = new MemoryAssetSource([
      ["a.bin", bytes("kept")],
      ["b.pixelart", bytes("edited")],
      ["score.counter", bytes("7")]
    ]);
    function content(): never {
      assert.fail("called the factory of an existing document");
    }

    const written = await seedAssetSource(source, {
      "a.bin": content,
      "b.pixelart": { id: "b", kind: "pixelart", content },
      "score.counter": { id: "score", kind: "counter" }
    });

    assert.deepEqual(written, []);
    assert.strictEqual(text(await source.read("a.bin")), "kept");
    assert.strictEqual(text(await source.read("b.pixelart")), "edited");
    assert.strictEqual((await AssetIndex.load(source)).size, 0);
  });

  test("does not replace a document created after the existence check", async() => {
    const source = new MemoryAssetSource();
    const exists = source.exists.bind(source);
    source.exists = async(assetPath) => {
      const present = await exists(assetPath);
      await source.write(assetPath, bytes("concurrent"));

      return present;
    };

    const written = await seedAssetSource(source, {
      "a.bin": () => bytes("starter")
    });

    assert.deepEqual(written, []);
    assert.strictEqual(text(await source.read("a.bin")), "concurrent");
  });

  test("serializes a new handler state, parts included, for an entry without content", async() => {
    const source = new MemoryAssetSource();
    const seed = {
      "score.counter": { id: "score", kind: "counter" },
      "w.tiles": { id: "world", kind: "tiles" }
    };

    const written = await seedAssetSource(source, seed, {
      handlers: [counterHandler(), tileHandler()]
    });

    assert.deepEqual(written, ["score.counter", "w.tiles"]);
    assert.deepEqual(await source.list(), [
      "score.counter",
      "w.tiles",
      "w.tiles.parts/a.tile"
    ]);
    assert.strictEqual(text(await source.read("score.counter")), "0");
    assert.strictEqual(text(await source.read("w.tiles.parts/a.tile")), "grass");
    await assert.rejects(
      seedAssetSource(new MemoryAssetSource(), seed),
      UnknownAssetKindError
    );
  });
});
