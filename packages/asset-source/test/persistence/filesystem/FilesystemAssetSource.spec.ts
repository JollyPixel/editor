// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import { FilesystemAssetSource } from "#src/node.ts";
import { tempWorkspace } from "../../helpers/tempWorkspace.ts";
import {
  bytes,
  text
} from "../../helpers/bytes.ts";

async function writeFiles(
  root: string,
  files: readonly string[]
): Promise<void> {
  for (const file of files) {
    const absolute = path.join(root, file);
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, file);
  }
}

describe("FilesystemAssetSource", () => {
  test("hides ignored paths and never opens an ignored folder", async(t) => {
    const root = await tempWorkspace(t);
    await writeFiles(root, [
      "keep/sprite.png",
      "keep/debug.log",
      "node_modules/pkg/index.js",
      "skip/nested/sprite.png"
    ]);
    const source = new FilesystemAssetSource(root, {
      ignore: ["**/*.log", "skip/**"]
    });
    const readdir = t.mock.method(fs, "readdir");

    assert.deepEqual(await source.list(), ["keep/sprite.png"]);
    assert.deepEqual(await source.folders(), ["keep"]);
    assert.deepEqual(
      readdir.mock.calls.map(
        ({ arguments: [folder] }) => path.relative(root, String(folder))
      ),
      ["", "keep", "", "keep"]
    );
    for (const ignored of [
      "debug.log",
      ".git/config",
      ".GIT/config",
      "Node_Modules/pkg/index.js"
    ]) {
      assert.strictEqual(source.isIgnored(ignored), true, ignored);
    }
  });

  test("hides leftover atomic files but not a user .tmp file", async(t) => {
    const root = await tempWorkspace(t);
    await writeFiles(root, [
      ".sprite.png.deadbeefcafe.tmp",
      "maps/.keep.deadbeefcafe.tmp",
      ".notes.tmp"
    ]);

    assert.deepEqual(
      await new FilesystemAssetSource(root).list(),
      [".notes.tmp"]
    );
  });

  test("treats a missing root as empty until a write creates it", async(t) => {
    const root = path.join(await tempWorkspace(t), "assets");
    const source = new FilesystemAssetSource(root);

    assert.deepEqual(await source.list(), []);
    await assert.rejects(
      () => source.read("sprite.png"),
      { name: "AssetPathNotFoundError" }
    );

    await source.write("sprite.png", bytes("x"));

    assert.deepEqual(await source.list(), ["sprite.png"]);
    await assert.rejects(
      () => new FilesystemAssetSource(path.join(root, "sprite.png")).list(),
      { code: "ENOTDIR" }
    );
  });

  test("refuses a link leaving the root or aliasing an ignored folder", async(t) => {
    const root = await tempWorkspace(t);
    const outside = await tempWorkspace(t);
    await writeFiles(outside, ["a.txt"]);
    await writeFiles(root, [".jollypixel/a.txt", "sprites/a.txt"]);
    for (const [link, target] of [
      ["link", outside],
      ["alias", path.join(root, ".jollypixel")],
      ["shared", path.join(root, "sprites")]
    ]) {
      await fs.symlink(target, path.join(root, link), "junction");
    }
    const source = new FilesystemAssetSource(root);

    for (const link of ["link", "alias"]) {
      for (const operation of [
        () => source.read(`${link}/a.txt`),
        () => source.write(`${link}/planted.txt`, bytes("x")),
        () => source.delete(`${link}/a.txt`),
        () => source.deleteFolder(link)
      ]) {
        await assert.rejects(operation, { name: "AssetPathEscapeError" });
      }
    }
    assert.deepEqual(await fs.readdir(outside), ["a.txt"]);
    assert.deepEqual(await fs.readdir(path.join(root, ".jollypixel")), ["a.txt"]);
    assert.strictEqual(text(await source.read("shared/a.txt")), "sprites/a.txt");
    assert.deepEqual(await source.list(), ["sprites/a.txt"]);
    assert.deepEqual(await source.folders(), ["sprites"]);
  });

  test("watches the folder on disk", { timeout: 5000 }, async(t) => {
    const source = new FilesystemAssetSource(await tempWorkspace(t));
    const ready = Promise.withResolvers<void>();
    const changed = Promise.withResolvers<string>();
    const close = source.watch(
      (assetPath, type) => changed.resolve(`${type}:${assetPath}`),
      { onReady: ready.resolve }
    );
    t.after(close);

    await ready.promise;
    await source.createFolder("maps");

    assert.strictEqual(await changed.promise, "folder:maps");
  });
});
