// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { textureAssetKind } from "#src/index.ts";
import { ACTOR } from "../helpers/backend.ts";
import { bytes } from "../helpers/bytes.ts";
import {
  counterHandler,
  liveLinkHandler,
  tileHandler
} from "../helpers/kinds.ts";
import {
  assetProject,
  type AssetProject
} from "../helpers/project.ts";

function duplicateProject(): Promise<AssetProject> {
  return assetProject({
    handlers: [
      liveLinkHandler(),
      counterHandler(),
      tileHandler(),
      textureAssetKind()
    ]
  });
}

describe("catalog:duplicate", () => {
  test("copies the named companions beside the copy and keeps the other references", async() => {
    await using project = await duplicateProject();
    const catalog = await project.connect();
    const counter = (await project.create("maps/world.counter", "7")).assetId;
    const shared = (await project.create("shared.counter", "3")).assetId;
    const world = await project.link("maps/world.link", counter, shared);
    await project.backend.flush();

    const copy = await catalog.duplicate(world, "maps/world.link", { companions: [counter] });
    const reusing = await catalog.duplicate(world, "backup/world.link");
    await project.backend.flush();

    assert.notStrictEqual(copy, world);
    assert.strictEqual(catalog.record(copy)?.path, "maps/world-2.link");
    assert.strictEqual(catalog.record(reusing)?.path, "backup/world.link");
    const copied = [...catalog.records()].find(({ path }) => path === "maps/world-2.counter");
    assert.ok(copied);
    assert.deepEqual(await project.files(), {
      "maps/world.counter": "7",
      "shared.counter": "3",
      "maps/world.link": `${counter},${shared}`,
      "maps/world-2.counter": "7",
      "maps/world-2.link": `${copied.id},${shared}`,
      "backup/world.link": `${counter},${shared}`
    });
  });

  test("suffixes the copy and its companions together", async() => {
    await using project = await duplicateProject();
    const catalog = await project.connect();
    const counter = (await project.create("world.counter", "7")).assetId;
    const world = await project.link("world.link", counter);
    await project.create("world-2.counter", "1");

    const copy = await catalog.duplicate(world, "world.link", { companions: [counter] });
    await project.backend.flush();

    assert.strictEqual(catalog.record(copy)?.path, "world-3.link");
    assert.strictEqual(await project.read("world-3.counter"), "7");
  });

  test("copies the edits not written to disk yet", async() => {
    await using project = await duplicateProject();
    const catalog = await project.connect();
    const world = await project.link("world.link", "old");
    await project.editLive(world, "edited");

    await catalog.duplicate(world, "copy.link");
    await project.backend.flush();

    assert.strictEqual(await project.read("copy.link"), "edited");
  });

  test("keeps the parts and the extension of a copied asset and companion", async() => {
    await using project = await duplicateProject();
    const catalog = await project.connect();
    const { backend } = project;
    const tiles = (await backend.writer.create({
      path: "world.tiles",
      data: bytes("a"),
      parts: new Map([["a", bytes("sand")]]),
      actor: ACTOR
    })).unwrap().assetId;
    const photo = (await project.create("world.jpg", "jpeg")).assetId;
    const world = await project.link("world.link", tiles, photo);

    await catalog.duplicate(tiles, "alone.tiles");
    await catalog.duplicate(world, "copy.link", { companions: [tiles, photo] });
    await backend.flush();

    assert.partialDeepStrictEqual(await project.files(), {
      "alone.tiles.parts/a.tile": "sand",
      "copy.tiles.parts/a.tile": "sand",
      "copy.jpg": "jpeg"
    });
  });

  test("copies an asset missing a part file without that part", async() => {
    await using project = await duplicateProject();
    const catalog = await project.connect();
    const tiles = (await project.backend.writer.create({
      path: "world.tiles",
      data: bytes("a,b"),
      parts: new Map([["a", bytes("sand")], ["b", bytes("rock")]]),
      actor: ACTOR
    })).unwrap().assetId;
    await project.backend.flush();
    await project.source.delete("world.tiles.parts/b.tile");

    await catalog.duplicate(tiles, "copy.tiles");
    await project.backend.flush();

    assert.deepEqual(await project.files(), {
      "world.tiles": "a,b",
      "world.tiles.parts/a.tile": "sand",
      "copy.tiles": "a,b",
      "copy.tiles.parts/a.tile": "sand"
    });
  });

  test("refuses two copies that would take the same name", async() => {
    await using project = await duplicateProject();
    const catalog = await project.connect();
    const first = (await project.create("first.counter", "1")).assetId;
    const second = (await project.create("second.counter", "2")).assetId;
    const linked = await project.link("linked.link");
    const world = await project.link("world.link", first, second, linked);

    await assert.rejects(
      catalog.duplicate(world, "copy.link", { companions: [first, second] }),
      /both "first\.counter" and "second\.counter"/
    );
    await assert.rejects(
      catalog.duplicate(world, "copy.link", { companions: [linked] }),
      /both "world\.link" and "linked\.link"/
    );
    assert.strictEqual(project.backend.catalog.size, 4);
  });

  test("rejects an unknown asset and a companion the asset does not reference", async() => {
    await using project = await duplicateProject();
    const catalog = await project.connect();
    const world = await project.link("world.link");
    const other = await project.link("other.link");

    await assert.rejects(catalog.duplicate("ghost", "copy.link"), /ghost/);
    await assert.rejects(
      catalog.duplicate(world, "copy.link", { companions: [other] }),
      /does not reference/
    );
    assert.strictEqual(catalog.record(world)?.path, "world.link");
    assert.strictEqual(project.backend.catalog.size, 2);
  });
});
