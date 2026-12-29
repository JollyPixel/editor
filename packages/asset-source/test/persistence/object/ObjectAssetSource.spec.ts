// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ObjectAssetSource } from "#src/index.ts";
import { bytes, text } from "../../helpers/bytes.ts";
import { MemoryObjectStore } from "../../helpers/MemoryObjectStore.ts";

function keys(
  store: MemoryObjectStore
): string[] {
  return [...store.objects.keys()].sort();
}

describe("ObjectAssetSource", () => {
  test("keeps the assets of each prefix apart", async() => {
    const store = new MemoryObjectStore();
    const first = new ObjectAssetSource(store, { prefix: "games/a" });
    const second = new ObjectAssetSource(store, { prefix: "games/ab/" });

    await first.write("maps/world.json", bytes("first"));
    await second.write("maps/world.json", bytes("second"));
    await second.createFolder("drafts");

    assert.deepEqual(keys(store), [
      "games/a/maps/world.json",
      "games/ab/drafts/",
      "games/ab/maps/world.json"
    ]);
    assert.strictEqual(text(await first.read("maps/world.json")), "first");
    assert.deepEqual(await first.list(), ["maps/world.json"]);
    assert.deepEqual(await first.folders(), ["maps"]);
  });

  test("ignores a marker for the prefix itself", async() => {
    const store = new MemoryObjectStore();
    const source = new ObjectAssetSource(store, { prefix: "games/a" });
    await store.put("games/a/", new Uint8Array());

    assert.deepEqual(await source.list(), []);
    assert.deepEqual(await source.folders(), []);
  });

  test("marks the folder of a file before deleting it, and only for a file it holds", async() => {
    const store = new MemoryObjectStore();
    const source = new ObjectAssetSource(store);
    await source.write("maps/world.json", bytes("{}"));
    await source.write("root.json", bytes("{}"));

    await source.delete("ghost/missing.json");
    await source.delete("root.json");
    store.delete = () => Promise.reject(new Error("offline"));
    await assert.rejects(source.delete("maps/world.json"), /offline/);

    assert.deepEqual(keys(store), ["maps/", "maps/world.json"]);
  });

  test("reports a store failure instead of a missing asset", async() => {
    const store = new MemoryObjectStore();
    const source = new ObjectAssetSource(store);
    store.get = () => Promise.reject(new Error("access denied"));
    store.has = () => Promise.reject(new Error("access denied"));

    for (const operation of [
      () => source.read("a.png"),
      () => source.exists("a.png"),
      () => source.delete("a.png")
    ]) {
      await assert.rejects(operation, /access denied/);
    }
  });

  test("refuses a listing that stops halfway", async() => {
    const store = new MemoryObjectStore();
    const source = new ObjectAssetSource(store);
    await source.createFolder("maps");
    store.list = async function* list() {
      yield "maps/";
      throw new Error("second page lost");
    };

    for (const operation of [
      () => source.list(),
      () => source.folders(),
      () => source.deleteFolder("maps")
    ]) {
      await assert.rejects(operation, /second page lost/);
    }
    assert.deepEqual(keys(store), ["maps/"]);
  });
});
