// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";

// Import Internal Dependencies
import { ASSET_INDEX_PATH } from "#src/index.ts";
import { syncHarness } from "../../helpers/backend.ts";
import { bytes, text } from "../../helpers/bytes.ts";

// CONSTANTS
const kActor: EventStore.Actor = {
  type: "user",
  id: "alice"
};

describe("AssetWriter — update hash", () => {
  test("records the hash its caller already computed", async() => {
    await using harness = await syncHarness();
    const created = (await harness.writer.create({
      path: "a.png",
      data: bytes("one"),
      actor: kActor
    })).unwrap();
    const data = bytes("two");
    const computed = (await harness.writer.update({
      assetId: created.assetId,
      data,
      actor: kActor
    })).unwrap();

    const given = (await harness.writer.update({
      assetId: created.assetId,
      data,
      hash: "precomputed",
      actor: kActor
    })).unwrap();

    assert.notStrictEqual(Reflect.get(Object(computed.eventData), "hash"), "precomputed");
    assert.strictEqual(Reflect.get(Object(given.eventData), "hash"), "precomputed");
  });
});

describe("AssetWriter — index file", () => {
  test("flush writes the index its writes left pending", async() => {
    await using harness = await syncHarness();
    await harness.writer.create({
      path: "a.png",
      data: bytes("one"),
      actor: kActor
    });
    const before = await harness.source.exists(ASSET_INDEX_PATH);

    await harness.writer.flush();

    assert.strictEqual(before, false);
    assert.match(text(await harness.source.read(ASSET_INDEX_PATH)), /"a\.png"/);
  });

  test("the index is written a second after a write without a flush", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();
    const created = (await harness.writer.create({
      path: "a.png",
      data: bytes("one"),
      actor: kActor
    })).unwrap();

    t.mock.timers.tick(1_000);
    await harness.writer.remove({
      assetId: created.assetId,
      actor: kActor
    });

    assert.match(text(await harness.source.read(ASSET_INDEX_PATH)), /"a\.png"/);
  });
});
