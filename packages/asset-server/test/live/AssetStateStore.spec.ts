// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";

// Import Internal Dependencies
import {
  ASSET_UPDATED,
  AssetKindRegistry,
  InvalidAssetFileError,
  type AssetKindHandler
} from "#src/index.ts";
import { AssetStateStore } from "#src/live/AssetStateStore.ts";
import {
  ACTOR,
  syncHarness
} from "../helpers/backend.ts";
import { bytes } from "../helpers/bytes.ts";
import {
  counterHandler,
  COUNTER_INCREMENTED,
  TILE_CHANGED,
  tileHandler,
  type CounterCommand,
  type CounterState,
  type TileState
} from "../helpers/kinds.ts";
import {
  counterAsset,
  incrementCounter
} from "../helpers/live/counterAsset.ts";
import { recordingLogger } from "../helpers/logger.ts";

function counterApplying(
  apply: (state: CounterState) => void
): AssetKindHandler<CounterState, CounterCommand> {
  const { commands, ...handler } = counterHandler();
  assert.ok(commands);

  return {
    ...handler,
    commands: {
      ...commands,
      apply
    }
  };
}

function recordingCounter() {
  const folded: string[] = [];
  const inner = counterApplying((state) => {
    folded.push("apply");
    state.value++;
  });

  return {
    folded,
    handler: {
      ...inner,
      load(state: CounterState, content: Uint8Array) {
        folded.push("load");
        inner.load(state, content);
      }
    }
  };
}

describe("AssetStateStore — replay", () => {
  test("starts at the newest checkpoint of the asset, or folds the whole stream", async() => {
    const { handler, folded } = recordingCounter();
    await using sync = await syncHarness({ handlers: [handler] });
    await incrementCounter(sync, "loose");
    await incrementCounter(sync, "loose");
    await sync.states.acquire("loose", "counter");
    assert.deepEqual(folded.splice(0), ["apply", "apply"]);

    const counter = await counterAsset(sync);
    await counter.increment();
    folded.length = 0;
    await counter.hold();
    assert.deepEqual(folded, ["load", "apply"], "asset.created");

    await sync.scheduler.snapshot(counter.assetId);
    await counter.increment();
    sync.states.release(counter.assetId);
    folded.length = 0;
    assert.strictEqual((await counter.hold()).value, 2);
    assert.deepEqual(folded, ["load", "apply"], "asset.updated");
  });

  test("a scheduled snapshot advances a held state's version without a load", async() => {
    const { handler, folded } = recordingCounter();
    await using sync = await syncHarness({ handlers: [handler] });
    const counter = await counterAsset(sync);
    await counter.hold();
    const version = await counter.increment();
    assert.strictEqual(sync.states.unsavedVersion(counter.assetId), version);

    folded.length = 0;
    await sync.scheduler.flush(counter.assetId);

    assert.strictEqual((await counter.eventTypes()).at(-1), ASSET_UPDATED);
    assert.deepEqual(folded, []);
    assert.strictEqual(sync.states.openVersion(counter.assetId), version + 1);
    assert.strictEqual(sync.states.unsavedVersion(counter.assetId), undefined);

    sync.states.close();
    assert.strictEqual(sync.states.has(counter.assetId), false);
  });

  test("a long replay yields to other work and is shared by concurrent callers", async() => {
    const { handler, folded } = recordingCounter();
    await using sync = await syncHarness({ handlers: [handler] });
    for (let index = 0; index < 600; index++) {
      await incrementCounter(sync, "long");
    }

    let interleaved = false;
    void setImmediate().then(() => {
      interleaved = true;
    });
    const [first, second] = await Promise.all([
      sync.states.acquire("long", "counter"),
      sync.states.acquire("long", "counter")
    ]);

    assert.strictEqual(interleaved, true);
    assert.strictEqual(first, second);
    assert.strictEqual(await sync.states.acquire("long", "counter"), first);
    assert.strictEqual(folded.length, 600);
    assert.strictEqual((first.state as CounterState).value, 600);
  });

  test("folds once each event appended before or during the replay", async(t) => {
    await using sync = await syncHarness({ handlers: [counterHandler()] });
    for (let index = 0; index < 300; index++) {
      await incrementCounter(sync, "growing");
    }

    const { reader } = sync.eventStore;
    const list = reader.listFromCheckpoints.bind(reader);
    t.mock.method(reader, "listFromCheckpoints", async(options: Parameters<typeof list>[0]) => {
      await incrementCounter(sync, "growing");

      return list(options);
    });
    const acquired = sync.states.acquire("growing", "counter");
    await setImmediate();
    await incrementCounter(sync, "growing");

    assert.strictEqual(((await acquired).state as CounterState).value, 302);
  });

  test("a command waits for the held parts of the content update before it", async() => {
    await using eventStore = EventStore.persistence.memory();
    await using sync = await syncHarness({ eventStore, handlers: [tileHandler()] });
    const { assetId } = await sync.create("w.tiles");
    const { state } = await sync.states.acquire(assetId, "tiles");
    const held = Promise.withResolvers<void>();
    const get = eventStore.reader.get.bind(eventStore.reader);
    eventStore.reader.get = async(...parameters) => {
      await held.promise;

      return get(...parameters);
    };

    (await sync.writer.update({
      assetId,
      data: bytes("a,b"),
      parts: new Map([["b", bytes("sand")]]),
      actor: ACTOR
    })).unwrap();
    await sync.append(assetId, "tiles", TILE_CHANGED, { action: "paint", tile: "a", value: "water" });
    held.resolve();
    await setImmediate();

    assert.deepEqual(Object.fromEntries((state as TileState).tiles), { a: "water", b: "sand" });
  });
});

describe("AssetStateStore — fault isolation", () => {
  test("a throwing fold is logged and keeps the last good state", async() => {
    const faults: [Error, level: string][] = [
      [new Error("corrupt command"), "error"],
      [new InvalidAssetFileError("counter", "value is missing"), "warn"]
    ];
    for (const [error, level] of faults) {
      await using eventStore = EventStore.persistence.memory();
      const { logger, records } = recordingLogger();
      const states = new AssetStateStore({
        eventStore,
        kinds: new AssetKindRegistry([
          counterApplying(() => {
            throw error;
          })
        ]),
        logger
      });
      const increment: EventStore.AppendInput = {
        assetType: "counter",
        assetId: "a1",
        eventType: COUNTER_INCREMENTED,
        eventData: { action: "increment" },
        actor: ACTOR
      };
      await eventStore.writer.append(increment);

      states.start();
      const { state } = await states.acquire("a1", "counter");
      const live = await eventStore.writer.append(increment);
      states.close();

      assert.ok(live.ok, "a live fold does not fail the append");
      assert.strictEqual((state as CounterState).value, 0);
      assert.partialDeepStrictEqual(records, [
        { level, message: "asset event not folded", metadata: { reason: error.message } },
        { level }
      ]);
      assert.strictEqual(records.length, 2);
    }
  });
});

describe("AssetStateStore — commands since checkpoint", () => {
  test("hands over once the commands since the last checkpoint", async() => {
    await using sync = await syncHarness({ handlers: [counterHandler()] });
    const counter = await counterAsset(sync);
    function take() {
      return sync.states.takeCommandsSinceCheckpoint(counter.assetId);
    }
    const command = { action: "increment" };
    const versions = [await counter.increment(), await counter.increment()];

    await counter.hold();
    assert.deepEqual(take(), versions.map((version) => {
      return { command, version };
    }));
    assert.deepEqual(take(), []);

    sync.states.release(counter.assetId);
    await counter.hold();
    await sync.scheduler.snapshot(counter.assetId);
    const version = await counter.increment();
    assert.deepEqual(take(), [{ command, version }], "after a later checkpoint");

    sync.states.release(counter.assetId);
    await counter.hold();
    sync.states.release(counter.assetId);
    assert.deepEqual(take(), [], "a released asset");
  });
});

describe("AssetStateStore — replaced content", () => {
  test("announces only a content update of a held asset, once its state holds it", async() => {
    await using sync = await syncHarness({ handlers: [counterHandler()] });
    const counter = await counterAsset(sync);
    const seen: [string, number | undefined][] = [];
    sync.states.on("replaced", (id) => seen.push([id, counter.value]));

    await sync.update(counter.assetId, "5");
    await counter.hold();
    await counter.increment();
    assert.strictEqual(await sync.scheduler.snapshot(counter.assetId), true);
    assert.deepEqual(seen, []);

    await sync.update(counter.assetId, "7");
    assert.deepEqual(seen, [[counter.assetId, 7]]);
  });
});
