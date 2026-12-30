// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  AssetReference,
  AssetType
} from "../../src/index.ts";
import {
  createCoordinator,
  FAREWELL,
  GREETING
} from "../helpers/coordinator.ts";

describe("AssetCoordinator", () => {
  test("requests a handle without loading its asset", async(t) => {
    const load = t.mock.fn(async() => "loaded");
    const coordinator = createCoordinator(load);
    const handle = coordinator.request(GREETING);
    const notReady = {
      name: "AssetNotReadyError",
      id: GREETING.id,
      status: "unloaded"
    };

    await setImmediate();

    assert.equal(load.mock.callCount(), 0);
    assert.equal(handle.status, "unloaded");
    assert.throws(() => handle.get(), notReady);
    assert.throws(() => coordinator.get(GREETING), notReady);
  });

  test("keeps a loaded value in its own coordinator until evicted", async() => {
    const coordinator = createCoordinator();
    const handle = coordinator.request(GREETING);

    assert.equal(await coordinator.load(GREETING), "memory:greeting");
    assert.equal(handle.status, "ready");
    assert.equal(handle.get(), "memory:greeting");
    assert.equal(coordinator.get(GREETING), "memory:greeting");
    assert.equal(createCoordinator().request(GREETING).status, "unloaded");

    assert.equal(coordinator.evict(GREETING), "memory:greeting");
    assert.equal(handle.status, "unloaded");
    assert.equal(coordinator.evict(GREETING), undefined);
  });

  test("finds the reference a loaded value came from, until it is evicted", async() => {
    const coordinator = createCoordinator();
    const value = await coordinator.load(FAREWELL);

    assert.equal(coordinator.findReference(value, FAREWELL.type)?.equals(FAREWELL), true);
    assert.equal(coordinator.findReference(value, new AssetType<string>("model")), null);
    assert.equal(coordinator.findReference("memory:unknown", FAREWELL.type), null);

    coordinator.evict(FAREWELL);
    assert.equal(coordinator.findReference(value, FAREWELL.type), null);
  });

  test("loads the assets a loader depends on into the same coordinator", async() => {
    const coordinator = createCoordinator(async(record, { assets }) => {
      if (record.id.equals(FAREWELL.id)) {
        return "bye";
      }

      return `${await assets.load(FAREWELL)} from ${assets.catalog.get("farewell").path}`;
    });

    assert.equal(await coordinator.load(GREETING), "bye from memory:farewell");
    assert.equal(coordinator.get(FAREWELL), "bye");
  });

  test("loads an asset once for concurrent and later calls", async(t) => {
    const load = t.mock.fn(async() => "loaded");
    const coordinator = createCoordinator(load);

    const values = await Promise.all([
      coordinator.load(GREETING),
      coordinator.load(GREETING)
    ]);

    assert.deepEqual(values, ["loaded", "loaded"]);
    assert.equal(await coordinator.load(GREETING), "loaded");
    assert.equal(load.mock.callCount(), 1);
  });

  test("records a failure and permits an explicit retry", async(t) => {
    const failure = new Error("offline");
    const load = t.mock.fn(async() => "loaded");
    load.mock.mockImplementationOnce(() => Promise.reject(failure));
    const coordinator = createCoordinator(load);
    const handle = coordinator.request(GREETING);

    await assert.rejects(coordinator.load(GREETING), failure);
    assert.equal(handle.status, "failed");
    assert.equal(handle.error, failure);
    assert.throws(() => handle.get(), { status: "failed" });

    await coordinator.load(GREETING);
    assert.equal(handle.error, undefined);
    assert.equal(handle.get(), "loaded");
  });

  test("a load settling after evict does not replace a newer one", async(t) => {
    const stale = Promise.withResolvers<string>();
    const fresh = Promise.withResolvers<string>();
    const load = t.mock.fn(() => fresh.promise);
    load.mock.mockImplementationOnce(() => stale.promise);
    const coordinator = createCoordinator(load);

    const evicted = coordinator.load(GREETING);
    assert.equal(coordinator.evict(GREETING), undefined);
    const reloaded = coordinator.load(GREETING);
    stale.resolve("stale");

    assert.equal(await evicted, "stale");
    assert.equal(coordinator.request(GREETING).status, "loading");
    fresh.resolve("fresh");
    assert.equal(await reloaded, "fresh");
    assert.equal(coordinator.get(GREETING), "fresh");
  });

  test("rejects another token for a kind with a registered loader", async() => {
    const coordinator = createCoordinator();
    const foreign = new AssetReference("greeting", new AssetType("text"));
    const mismatch = {
      name: "AssetTypeMismatchError",
      kind: GREETING.kind
    };
    await coordinator.load(GREETING);

    assert.throws(() => coordinator.request(foreign), mismatch);
    assert.throws(() => coordinator.get(foreign), mismatch);
    assert.throws(() => coordinator.loadBatch([foreign]), mismatch);
    assert.throws(() => coordinator.evict(foreign), mismatch);
    await assert.rejects(coordinator.load(foreign), mismatch);
    assert.equal(coordinator.get(GREETING), "memory:greeting");
  });

  test("can load only a cataloged asset through the token of its loader", () => {
    const coordinator = createCoordinator();

    assert.equal(coordinator.canLoad(GREETING), true);
    for (const reference of [
      new AssetReference("deleted", GREETING.type),
      new AssetReference("mesh", GREETING.type),
      new AssetReference("greeting", new AssetType("text"))
    ]) {
      assert.equal(coordinator.canLoad(reference), false, JSON.stringify(reference));
    }
  });
});
