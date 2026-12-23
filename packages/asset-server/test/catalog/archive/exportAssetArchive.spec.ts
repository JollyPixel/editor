// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { unzipSync } from "fflate";

// Import Internal Dependencies
import {
  AssetArchiveError,
  UnknownAssetError,
  exportAssetArchive,
  readAssetArchive
} from "#src/index.ts";
import { exportedArchive } from "../../helpers/archive.ts";
import { text } from "../../helpers/bytes.ts";
import {
  linkContent,
  linkReference
} from "../../helpers/kinds.ts";
import { assetProject } from "../../helpers/project.ts";

describe("exportAssetArchive", () => {
  test("keeps ids, kinds and bytes, dependencies first, and no other file", async() => {
    await using project = await assetProject();
    const texture = await project.link("textures/block.link");
    const map = await project.link("maps/overworld.link", texture);
    await project.link("unrelated.link");

    const zipped = (await exportAssetArchive(project.backend, { root: map })).unwrap();
    const archive = readAssetArchive(zipped).unwrap();

    assert.deepEqual(Object.keys(unzipSync(zipped)).sort(), [
      "bundle.json",
      "maps/overworld.link",
      "textures/block.link"
    ]);
    assert.deepEqual(archive.root, { id: map, kind: "link" });
    assert.deepEqual(
      archive.assets.map(({ id, kind, path, data }) => [id, kind, path, text(data)]),
      [
        [texture, "link", "textures/block.link", ""],
        [map, "link", "maps/overworld.link", texture]
      ]
    );
    assert.deepEqual(archive.missing, []);
  });

  test("includes unsaved dependencies and unsaved edits of a dependency", async() => {
    await using project = await assetProject();
    const texture = await project.link("texture.link");
    const map = await project.link("map.link");
    await project.backend.flush();
    await project.editLive(map, texture);
    await project.editLive(texture, "pixels");

    const archive = await exportedArchive(project, map);

    assert.deepEqual(
      archive.assets.map(({ id, data }) => [id, text(data)]),
      [[texture, "pixels"], [map, texture]]
    );
    assert.deepEqual(archive.missing, [linkReference("pixels")]);
  });

  test("lists a deleted dependency as missing", async() => {
    await using project = await assetProject();
    const texture = await project.link("texture.link");
    const map = await project.link("map.link", texture);
    await project.remove(texture);

    const archive = await exportedArchive(project, map);

    assert.deepEqual(archive.assets.map(({ id }) => id), [map]);
    assert.deepEqual(archive.missing, [linkReference(texture)]);
  });

  test("without a root exports the whole project, with the caller's block if any", async() => {
    await using project = await assetProject();
    const ids = [await project.link("a.link"), await project.link("b.link")];
    const block = {
      version: 1,
      sections: {
        game: {
          start: "scene"
        }
      }
    };

    const archive = await exportedArchive(project);
    const withBlock = (await exportAssetArchive(project.backend, { project: block })).unwrap();

    assert.strictEqual(archive.root, undefined);
    assert.deepEqual(archive.assets.map(({ id }) => id).sort(), ids.sort());
    assert.strictEqual(Object.hasOwn(archive, "project"), false);
    assert.deepEqual(readAssetArchive(withBlock).unwrap().project, block);
  });

  test("returns an unknown root as an error", async() => {
    await using project = await assetProject();

    const { val } = await exportAssetArchive(project.backend, { root: "ghost" });

    assert.ok(val instanceof UnknownAssetError);
    assert.strictEqual(val.assetId, "ghost");
  });

  test("refuses an archive past the entry or archive cap", async() => {
    await using project = await assetProject();
    const texture = await project.link("texture.link");
    await project.link("a.link", texture);
    await project.link("b.link", texture);
    const size = texture.length;

    const caps = [
      { maxEntryBytes: size - 1, maxBytes: Infinity },
      { maxEntryBytes: Infinity, maxBytes: size }
    ];
    for (const limits of caps) {
      const { val } = await exportAssetArchive(project.backend, { limits });

      assert.ok(val instanceof AssetArchiveError);
      assert.strictEqual(val.rejection, "too-large", JSON.stringify(limits));
    }
  });

  test("refuses a stored document that import would reject", async() => {
    await using project = await assetProject();
    const map = await project.link("map.link");
    await project.source.write("map.link", linkContent("!"));

    const { val } = await exportAssetArchive(project.backend, { root: map });

    assert.ok(val instanceof AssetArchiveError);
    assert.strictEqual(val.rejection, "unreadable-asset");
    assert.strictEqual(val.assetId, map);
  });
});
