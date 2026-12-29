// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { S3ObjectStore } from "#src/storage/node/S3ObjectStore.ts";
import {
  BUCKET,
  S3Service
} from "../../helpers/S3Service.ts";

// CONSTANTS
const kData = new Uint8Array([1, 2, 3]);

async function keys(
  store: S3ObjectStore,
  prefix: string
): Promise<string[]> {
  const listed: string[] = [];
  for await (const key of store.list(prefix)) {
    listed.push(key);
  }

  return listed.sort();
}

describe("S3ObjectStore", () => {
  test("stores, lists and deletes objects under any key", async() => {
    await using service = await S3Service.listen();
    const store = new S3ObjectStore(service.client, BUCKET);
    const names = ["maps/", "maps/a b+c.json", "maps/été & co.json", "maps/#1?.json", "maps/z%20.json"];

    for (const name of names) {
      assert.equal(await store.has(name), false, name);
      assert.equal(await store.get(name), null, name);
      await store.put(name, name === "maps/" ? new Uint8Array() : kData);
      assert.equal(await store.has(name), true, name);
    }
    await store.put("mapsuffix.json", kData);

    assert.deepEqual(new Uint8Array(await store.get("maps/#1?.json") ?? []), kData);
    assert.equal((await store.get("maps/"))?.byteLength, 0);
    assert.deepEqual(await keys(store, "maps/"), names.sort());

    await store.delete("maps/a b+c.json");
    await store.delete("maps/a b+c.json");
    assert.equal(await store.has("maps/a b+c.json"), false);
  });

  test("takes only a missing key for an absent object", async() => {
    await using service = await S3Service.listen();
    const store = new S3ObjectStore(service.client, BUCKET);
    const denied = { status: 403, code: "AccessDenied" };

    for (const [failure, operation] of [
      [denied, () => store.get("a.png")],
      [denied, () => store.has("a.png")],
      [denied, () => store.putIfAbsent("a.png", kData)],
      [denied, () => keys(store, "")],
      [{ status: 404, code: "NoSuchBucket" }, () => store.get("a.png")]
    ] as const) {
      service.failures.push(failure);
      await assert.rejects(operation);
    }
  });

  test("writes an absent object once, trying again after a conflict", async() => {
    await using service = await S3Service.listen();
    const store = new S3ObjectStore(service.client, BUCKET);
    const conflict = { status: 409, code: "ConditionalRequestConflict" };

    service.failures.push(conflict, conflict);
    assert.equal(await store.putIfAbsent("a.png", kData), true);
    assert.equal(await store.putIfAbsent("a.png", new Uint8Array([9])), false);
    assert.deepEqual(new Uint8Array(service.objects.get("a.png")?.body ?? []), kData);

    service.failures.push(conflict, conflict, conflict);
    await assert.rejects(store.putIfAbsent("b.png", kData), { name: conflict.code });
  });

  test("refuses a truncated listing that leads to no other page", async() => {
    await using service = await S3Service.listen();
    const store = new S3ObjectStore(service.client, BUCKET);
    for (const name of ["a", "b", "c"]) {
      await store.put(name, kData);
    }
    service.losesPages = true;

    await assert.rejects(keys(store, ""), /incomplete/);
  });
});
