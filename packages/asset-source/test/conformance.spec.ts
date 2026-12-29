// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  IndexedDbAssetSource,
  MemoryAssetSource,
  ObjectAssetSource,
  type AssetSource
} from "#src/index.ts";
import { FilesystemAssetSource } from "#src/node.ts";
import {
  bytes,
  text
} from "./helpers/bytes.ts";
import { MemoryObjectStore } from "./helpers/MemoryObjectStore.ts";
import { tempWorkspace } from "./helpers/tempWorkspace.ts";

// CONSTANTS
const kImplementations: Record<
  string,
  (t: TestContext) => Promise<AssetSource>
> = {
  MemoryAssetSource: async() => new MemoryAssetSource(),
  FilesystemAssetSource: async(t) => new FilesystemAssetSource(
    await tempWorkspace(t)
  ),
  IndexedDbAssetSource: async(t) => {
    const source = await IndexedDbAssetSource.open({
      name: crypto.randomUUID()
    });
    t.after(() => source.close());

    return source;
  },
  ObjectAssetSource: async() => new ObjectAssetSource(
    new MemoryObjectStore(),
    { prefix: "projects/castle" }
  )
};

for (const [name, create] of Object.entries(kImplementations)) {
  describe(`${name} — AssetSource conformance`, () => {
    test("writes, overwrites and deletes a file", async(t) => {
      const source = await create(t);
      assert.deepEqual(await source.list(), []);
      assert.strictEqual(await source.exists("a/b.png"), false);

      await source.write("a/b.png", bytes("one"));
      await source.write("a\\b.png", bytes("two"));

      assert.strictEqual(await source.exists("a/b.png"), true);
      assert.strictEqual(text(await source.read("a/b.png")), "two");
      assert.deepEqual(await source.list(), ["a/b.png"]);

      await source.delete("a/b.png");
      await source.delete("a/b.png");

      assert.strictEqual(await source.exists("a/b.png"), false);
      assert.deepEqual(await source.list(), []);
    });

    test("does not share its bytes with the caller", async(t) => {
      const source = await create(t);
      const data = bytes("one");

      await source.write("a.png", data);
      data.fill(0);
      (await source.read("a.png")).fill(0);

      assert.strictEqual(text(await source.read("a.png")), "one");
    });

    test("writeIfAbsent lets a single write through", async(t) => {
      const source = await create(t);

      const outcomes = await Promise.all([
        source.writeIfAbsent("deep/nested/a.bin", bytes("one")),
        source.writeIfAbsent("deep/nested/a.bin", bytes("two"))
      ]);
      const winner = outcomes[0] ? "one" : "two";

      assert.deepEqual(outcomes.sort(), [false, true]);
      assert.strictEqual(
        await source.writeIfAbsent("deep/nested/a.bin", bytes("three")),
        false
      );
      assert.strictEqual(text(await source.read("deep/nested/a.bin")), winner);
    });

    test("lists sorted files and folders without the state directory", async(t) => {
      const source = await create(t);

      for (const path of ["b/d/2.png", "a.png", "b/1.png", ".jollypixel/a.json"]) {
        await source.write(path, bytes(path));
      }

      assert.deepEqual(await source.list(), ["a.png", "b/1.png", "b/d/2.png"]);
      assert.deepEqual(await source.folders(), ["b", "b/d"]);
      assert.strictEqual(source.isIgnored(".jollypixel/a.json"), true);
      assert.strictEqual(source.isIgnored("a.png"), false);
      assert.strictEqual(
        text(await source.read(".jollypixel/a.json")),
        ".jollypixel/a.json"
      );
    });

    test("creates an empty folder, which is not a file", async(t) => {
      const source = await create(t);

      await source.createFolder("maps/draft");
      await source.createFolder("maps/draft");

      assert.deepEqual(await source.folders(), ["maps", "maps/draft"]);
      assert.deepEqual(await source.list(), []);
      assert.strictEqual(await source.exists("maps"), false);
      for (const path of ["maps", "missing.png"]) {
        await assert.rejects(
          () => source.read(path),
          { name: "AssetPathNotFoundError", path }
        );
      }
    });

    test("deletes only the folders holding no file", async(t) => {
      const source = await create(t);
      await source.createFolder("maps/draft/deep");
      await source.createFolder("mapsuffix");
      await source.write("maps/world/a.json", bytes("{}"));

      await source.deleteFolder("missing");
      await source.deleteFolder("maps");
      assert.deepEqual(
        await source.folders(),
        ["maps", "maps/world", "mapsuffix"]
      );

      await source.delete("maps/world/a.json");
      assert.deepEqual(
        await source.folders(),
        ["maps", "maps/world", "mapsuffix"]
      );

      await source.deleteFolder("maps");
      assert.deepEqual(await source.folders(), ["mapsuffix"]);
    });

    test("deleting a nested folder keeps the one holding it", async(t) => {
      const source = await create(t);
      await source.createFolder("maps/draft/deep");

      await source.deleteFolder("maps/draft/deep");
      assert.deepEqual(await source.folders(), ["maps", "maps/draft"]);

      await source.deleteFolder("maps/draft");
      await source.deleteFolder("maps/missing");
      assert.deepEqual(await source.folders(), ["maps"]);
    });

    test("every operation rejects a path escaping the root", async(t) => {
      const source = await create(t);

      for (const path of ["../outside", "nested/../../outside", "/etc/passwd"]) {
        for (const operation of [
          () => source.read(path),
          () => source.exists(path),
          () => source.write(path, bytes("x")),
          () => source.writeIfAbsent(path, bytes("x")),
          () => source.delete(path),
          () => source.createFolder(path),
          () => source.deleteFolder(path)
        ]) {
          await assert.rejects(operation, { name: "AssetPathEscapeError" });
        }
      }
    });
  });
}
