// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  ASSET_UPDATED,
  SNAPSHOT_ACTOR,
  type SnapshotPolicy
} from "#src/index.ts";
import { syncHarness } from "../helpers/backend.ts";
import { counterHandler } from "../helpers/kinds.ts";
import { counterAsset } from "../helpers/live/counterAsset.ts";

// CONSTANTS
const kSlowSnapshot: SnapshotPolicy = {
  delay: 60_000,
  maxDelay: 120_000
};

describe("SnapshotScheduler — cadence", () => {
  interface CadenceCase {
    name: string;
    snapshot?: SnapshotPolicy;
    replacedBy?: SnapshotPolicy;
    gaps: number[];
  }

  const cases: CadenceCase[] = [
    {
      name: "writes once, a quiet period after the last edit",
      snapshot: { delay: 1_000, maxDelay: 10_000 },
      gaps: [400, 400, 1_000]
    },
    {
      name: "the max delay caps a continuously edited asset",
      snapshot: { delay: 1_000, maxDelay: 2_500 },
      gaps: [500, 500, 500, 500, 500]
    },
    {
      name: "a zero delay snapshots on the next timer turn",
      snapshot: { delay: 0, maxDelay: 10_000 },
      gaps: [0]
    },
    {
      name: "defaults to a 2s quiet period",
      gaps: [2_000]
    },
    {
      name: "defaults to a 30s max delay",
      gaps: Array.from({ length: 20 }, () => 1_500)
    },
    {
      name: "an open asset follows a replaced policy",
      snapshot: { delay: 1_000, maxDelay: 10_000 },
      replacedBy: { delay: 100, maxDelay: 10_000 },
      gaps: [100]
    }
  ];
  for (const { name, snapshot, replacedBy, gaps } of cases) {
    test(name, async(t) => {
      t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
      await using sync = await syncHarness({ handlers: [counterHandler()], snapshot });
      const counter = await counterAsset(sync);
      await counter.hold();
      if (replacedBy !== undefined) {
        sync.scheduler.replacePolicy(replacedBy);
      }
      const write = t.mock.method(sync.source, "write");

      for (const gap of gaps) {
        await counter.increment();
        const lastMillisecond = Math.min(gap, 1);
        t.mock.timers.tick(gap - lastMillisecond);
        await setImmediate();
        assert.strictEqual(sync.scheduler.pending, gap === 0 ? 0 : 1);
        t.mock.timers.tick(lastMillisecond);
        await setImmediate();
      }
      assert.strictEqual(sync.scheduler.pending, 0);
      await sync.scheduler.flush();

      assert.strictEqual(await counter.saved(), String(gaps.length));
      assert.strictEqual(
        write.mock.calls.filter((call) => call.arguments[0] === "a.counter").length,
        1
      );
    });
  }
});

describe("SnapshotScheduler — triggers", () => {
  test("flush and close snapshot without waiting for the timer", async() => {
    for (const trigger of ["flush", "close"] as const) {
      await using sync = await syncHarness({
        handlers: [counterHandler()],
        snapshot: kSlowSnapshot
      });
      const counter = await counterAsset(sync);
      await counter.hold();

      await counter.increment();
      assert.strictEqual(sync.scheduler.pending, 1);
      await sync.scheduler[trigger]();

      assert.strictEqual(sync.scheduler.pending, 0);
      assert.strictEqual(await counter.saved(), "1", trigger);
    }
  });

  test("ignores lifecycle events and assets nobody holds", async() => {
    await using sync = await syncHarness({ handlers: [counterHandler()] });
    const counter = await counterAsset(sync);

    await counter.increment();
    assert.strictEqual(sync.scheduler.pending, 0);
    assert.strictEqual(await sync.scheduler.snapshot(counter.assetId), false);

    await counter.hold();
    await sync.rename(counter.assetId, "b.counter");
    assert.strictEqual(sync.scheduler.pending, 0);
  });

  test("records a changed state as an update by the snapshot actor, once", async() => {
    await using sync = await syncHarness({ handlers: [counterHandler()] });
    const counter = await counterAsset(sync);
    await counter.hold();
    await counter.increment();

    assert.strictEqual(await sync.scheduler.snapshot(counter.assetId), true);
    assert.strictEqual(await sync.scheduler.snapshot(counter.assetId), false);

    const updates = await sync.eventStore.reader.listAll({ eventTypePrefix: ASSET_UPDATED });
    assert.strictEqual(updates.length, 1);
    assert.partialDeepStrictEqual(updates[0], {
      assetType: "counter",
      actor: SNAPSHOT_ACTOR,
      eventData: { path: "a.counter", kind: "counter" }
    });
  });

  test("tracks snapshots when timers return numbers, as in browsers", async(t) => {
    await using sync = await syncHarness({ handlers: [counterHandler()] });
    const counter = await counterAsset(sync);
    await counter.hold();
    t.mock.method(globalThis, "setTimeout", () => 1);
    const clear = t.mock.method(globalThis, "clearTimeout", () => void 0);

    await counter.increment();
    assert.strictEqual(sync.scheduler.pending, 1);
    await sync.scheduler.flush();

    assert.strictEqual(sync.scheduler.pending, 0);
    assert.strictEqual(clear.mock.calls[0].arguments[0], 1);
    assert.strictEqual(await counter.saved(), "1");
  });
});
