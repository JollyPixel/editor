// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  syncHarness,
  type SyncHarness
} from "../helpers/backend.ts";
import { bytes } from "../helpers/bytes.ts";
import {
  counterHandler,
  TILE_CHANGED,
  tileHandler,
  type TileState
} from "../helpers/kinds.ts";
import { counterAsset } from "../helpers/live/counterAsset.ts";

async function tilesAsset(
  sync: SyncHarness
) {
  const { assetId } = await sync.create("w.tiles");
  await sync.projector.flush();
  await sync.states.acquire(assetId, "tiles");

  return {
    assetId,
    async paint(tile: string, value: string): Promise<void> {
      await sync.append(assetId, "tiles", TILE_CHANGED, { action: "paint", tile, value });
    },
    async erase(tile: string): Promise<void> {
      await sync.append(assetId, "tiles", TILE_CHANGED, { action: "erase", tile });
    },
    snapshot: () => sync.scheduler.snapshot(assetId),
    async savedParts() {
      const events = await sync.eventStore.reader.list(assetId);

      return (events[events.length - 1].eventData as { parts: Record<string, object>; }).parts;
    },
    async replayed(): Promise<Record<string, string>> {
      sync.states.release(assetId);
      const { state } = await sync.states.acquire(assetId, "tiles");

      return Object.fromEntries((state as TileState).tiles);
    }
  };
}

describe("SnapshotScheduler — concurrent commands", () => {
  test("a command folded while serializing keeps the asset pending, and flush retries", async() => {
    for (const trigger of ["snapshot", "flush"] as const) {
      let serializing: PromiseWithResolvers<void> | null = null;
      const released = Promise.withResolvers<void>();
      await using sync = await syncHarness({
        handlers: [
          {
            ...counterHandler(),
            async serialize({ value }) {
              if (serializing !== null) {
                serializing.resolve();
                serializing = null;
                await released.promise;
              }

              return bytes(String(value));
            }
          }
        ],
        snapshot: { delay: 60_000, maxDelay: 120_000 }
      });
      const counter = await counterAsset(sync);
      await counter.hold();
      await counter.increment();

      serializing = Promise.withResolvers<void>();
      const { promise: started } = serializing;
      const triggered = sync.scheduler[trigger](counter.assetId);
      await started;
      await counter.increment();
      released.resolve();

      assert.strictEqual(await triggered, trigger === "snapshot" ? false : undefined);
      assert.strictEqual(sync.scheduler.pending, trigger === "snapshot" ? 1 : 0);
      assert.strictEqual(counter.value, 2);

      await sync.scheduler.flush();
      assert.strictEqual(await counter.saved(), "2");
      sync.states.release(counter.assetId);
      assert.strictEqual((await counter.hold()).value, 2, "replayed");
    }
  });
});

describe("SnapshotScheduler — compaction", () => {
  test("keeps the previous snapshot and the commands since, or the whole log", async() => {
    const cases = [
      { compact: true, versions: [4, 5, 6] },
      { compact: undefined, versions: [1, 2, 3, 4, 5, 6] }
    ];
    for (const { compact, versions } of cases) {
      await using sync = await syncHarness({ handlers: [counterHandler()], compact });
      const counter = await counterAsset(sync);
      await counter.hold();
      await counter.increment();
      await counter.increment();
      await sync.scheduler.snapshot(counter.assetId);
      await counter.increment();
      await sync.scheduler.snapshot(counter.assetId);

      const events = await sync.eventStore.reader.list(counter.assetId);
      assert.deepEqual(events.map(({ eventVersion }) => eventVersion), versions);
    }
  });
});

describe("SnapshotScheduler — parts", () => {
  test("a generation holds the touched parts and points at the others", async() => {
    await using sync = await syncHarness({ handlers: [tileHandler()] });
    const tiles = await tilesAsset(sync);

    await tiles.paint("a", "grass");
    assert.strictEqual(await tiles.snapshot(), false, "no part or manifest changed");

    await tiles.paint("b", "sand");
    assert.strictEqual(await tiles.snapshot(), true);
    assert.strictEqual(sync.states.touchedParts(tiles.assetId).size, 0);
    const { a, b, ...others } = await tiles.savedParts();
    assert.deepEqual(others, {});
    assert.partialDeepStrictEqual(a, { at: 1 });
    assert.ok(!("content" in a));
    assert.ok("content" in b);

    await tiles.erase("a");
    await tiles.snapshot();
    assert.deepEqual(Object.keys(await tiles.savedParts()), ["b"]);
    assert.deepEqual(await tiles.replayed(), { b: "sand" });
  });

  test("replay restores parts held by older generations, compacted or not", async() => {
    for (const compact of [false, true]) {
      await using sync = await syncHarness({ handlers: [tileHandler()], compact });
      const tiles = await tilesAsset(sync);

      await tiles.paint("a", "water");
      await tiles.snapshot();
      await tiles.paint("b", "sand");
      await tiles.snapshot();
      await tiles.paint("b", "mud");
      await tiles.snapshot();
      await tiles.paint("b", "dirt");

      assert.deepEqual(await tiles.replayed(), { a: "water", b: "dirt" });
    }
  });
});
