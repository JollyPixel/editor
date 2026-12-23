// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { FolderMovedIntoItselfError } from "#src/index.ts";
import { catalogRoom } from "../helpers/catalog.ts";
import { assetProject } from "../helpers/project.ts";

async function foldersHarness() {
  const room = await catalogRoom();
  const { folders } = room.backend;
  const emitted: string[][] = [];
  folders.on("changed", (paths) => emitted.push([...paths]));

  return {
    sync: room.sync,
    folders,
    emitted,
    async [Symbol.asyncDispose]() {
      folders.close();
      await room[Symbol.asyncDispose]();
    }
  };
}

describe("CatalogFolders", () => {
  test("refresh lists the source folders and those of unprojected assets", async() => {
    await using harness = await foldersHarness();
    await harness.sync.source.createFolder("drafts");
    await harness.sync.create("maps/world/overworld.json", "{}");

    await harness.folders.refresh();
    await harness.folders.refresh();

    assert.deepEqual(harness.folders.toJSON(), ["drafts", "maps", "maps/world"]);
    assert.deepEqual(harness.emitted.at(-1), harness.folders.toJSON());
  });

  test("keeps the folder an asset is renamed out of", async() => {
    await using harness = await foldersHarness();
    const { assetId } = await harness.sync.create("maps/overworld.json", "{}");
    await harness.sync.rename(assetId, "tiles/overworld.json");

    assert.deepEqual(harness.emitted, [["maps"], ["maps", "tiles"]]);
  });

  test("create adds the folder and its parents once", async() => {
    await using harness = await foldersHarness();

    assert.strictEqual(await harness.folders.create("maps/draft"), "maps/draft");
    await harness.folders.create("maps/draft");

    assert.deepEqual(harness.emitted, [["maps", "maps/draft"]]);
  });

  test("delete keeps the sub-folders still holding an asset", async() => {
    await using harness = await foldersHarness();
    await harness.folders.create("maps/draft");
    await harness.sync.create("maps/world/overworld.json", "{}");
    await harness.sync.projector.flush();

    await harness.folders.delete("maps");

    assert.deepEqual(harness.folders.toJSON(), ["maps", "maps/world"]);
  });

  test("move recreates the subtree at the target and removes the emptied origin", async() => {
    await using harness = await foldersHarness();
    await harness.folders.create("maps/draft/deep");
    const { assetId } = await harness.sync.create("maps/overworld.json", "{}");
    await harness.sync.rename(assetId, "levels/overworld.json");

    assert.strictEqual(await harness.folders.move("maps", "levels"), "levels");
    assert.deepEqual(harness.folders.toJSON(), [
      "levels",
      "levels/draft",
      "levels/draft/deep"
    ]);
    assert.deepEqual(await harness.sync.source.list(), ["levels/overworld.json"]);
  });

  test("move rejects a folder moved into itself", async() => {
    await using harness = await foldersHarness();
    await harness.folders.create("maps");

    await assert.rejects(
      harness.folders.move("maps", "maps/inner"),
      FolderMovedIntoItselfError
    );
    assert.deepEqual(harness.folders.toJSON(), ["maps"]);
  });

  test("a folder created while a refresh reads the source is kept", async(t) => {
    await using harness = await foldersHarness();
    const { source } = harness.sync;
    const listed = Promise.withResolvers<void>();
    const original = source.folders.bind(source);
    t.mock.method(source, "folders", async() => {
      const folders = await original();
      await listed.promise;

      return folders;
    });

    const refreshed = harness.folders.refresh();
    const created = harness.folders.create("drafts");
    listed.resolve();
    await Promise.all([refreshed, created]);

    assert.deepEqual(harness.folders.toJSON(), ["drafts"]);
    assert.deepEqual(harness.emitted.at(-1), ["drafts"]);
  });

  test("a backend lists the empty folders of its source at startup", async() => {
    const source = new MemoryAssetSource([
      ["maps/overworld.json", new Uint8Array()]
    ]);
    await source.createFolder("drafts/empty");
    await using project = await assetProject({ source });

    assert.deepEqual(project.backend.folders.toJSON(), [
      "drafts",
      "drafts/empty",
      "maps"
    ]);
  });
});
