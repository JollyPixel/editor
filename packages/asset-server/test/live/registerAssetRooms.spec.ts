// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetRoom } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  ASSET_UPDATED,
  type AssetKindHandler,
  type AssetLiveProtocol,
  type AssetRoomBinding
} from "#src/index.ts";
import { bytes, text } from "../helpers/bytes.ts";
import {
  COUNTER_INCREMENTED,
  counterHandler,
  liveCounterHandler,
  type CounterCommand,
  type CounterState
} from "../helpers/kinds.ts";
import { incrementCounter } from "../helpers/live/counterAsset.ts";
import {
  roomHarness,
  type RoomHarnessOptions
} from "../helpers/live/roomHarness.ts";

function liveCounter(
  live: (
    binding: AssetRoomBinding<CounterState>,
    open: () => AssetLiveProtocol<CounterCommand>
  ) => AssetLiveProtocol<CounterCommand>
): AssetKindHandler<CounterState, CounterCommand> {
  const { commands, ...handler } = liveCounterHandler();
  assert.ok(commands);

  return {
    ...handler,
    commands: {
      ...commands,
      live: (binding) => live(binding, () => {
        assert.ok(commands.live);

        return commands.live(binding);
      })
    }
  };
}

function counterSnapshot(
  value: number,
  version: number
) {
  return { type: "snapshot", data: { value }, version };
}

describe("registerAssetRooms — admission", () => {
  interface RefusalCase {
    reason: string;
    room: (assetId: string) => string;
    options?: RoomHarnessOptions;
  }

  const gauge = {
    ...liveCounterHandler(),
    kind: "gauge",
    extensions: { ".gauge": "text/plain; charset=utf-8" }
  };
  const refusals: Record<string, RefusalCase> = {
    "an unregistered kind": {
      reason: "unknown kind",
      room: (id) => `voxelmap:${id}`
    },
    "an unknown asset id": {
      reason: "unknown asset",
      room: () => new AssetRoom("counter", "ghost").toString()
    },
    "an asset id of another live kind": {
      reason: "unknown asset",
      room: (id) => new AssetRoom("gauge", id).toString(),
      options: { extraHandlers: [gauge] }
    },
    "an unknown tag": {
      reason: "unknown tag",
      room: (id) => new AssetRoom("counter", id, "ghost").toString()
    },
    "a kind without a live protocol": {
      reason: "kind has no live protocol",
      room: (id) => new AssetRoom("counter", id).toString(),
      options: { handler: counterHandler() }
    }
  };
  for (const [name, { reason, room, options }] of Object.entries(refusals)) {
    test(`refuses ${name}`, async() => {
      await using harness = await roomHarness(options);

      await harness.join("A", room(harness.assetId));

      assert.deepEqual(harness.refusals, [reason]);
      assert.strictEqual(harness.sync.states.has(harness.assetId), false);
      assert.strictEqual(harness.sync.states.has("ghost"), false);
    });
  }

  test("serves the live state and appends only the commands its protocol parses", async() => {
    await using harness = await roomHarness();

    await harness.join("A");
    assert.deepEqual(harness.payloads("A"), [counterSnapshot(0, 1)]);
    for (const payload of [{ action: "decrement" }, { type: "command" }, null]) {
      await harness.send("A", payload);
    }
    assert.strictEqual(await harness.eventCount(COUNTER_INCREMENTED), 0);
    assert.strictEqual(harness.received("A", "error").length, 3);

    await harness.send("A", { action: "increment" });
    assert.strictEqual(await harness.eventCount(COUNTER_INCREMENTED), 1);
  });
});

describe("registerAssetRooms — live protocol", () => {
  test("a live protocol that fails to open keeps the room closed and releases the state", async() => {
    await using harness = await roomHarness({
      handler: liveCounter(() => {
        throw new Error("live protocol unavailable");
      })
    });

    await harness.join("A");

    assert.deepEqual(harness.clients.get("A")?.received, []);
    assert.strictEqual(harness.sync.states.has(harness.assetId), false);
  });

  test("sees the asset path and reads project files outside reserved paths", async() => {
    const bindings: AssetRoomBinding<CounterState>[] = [];
    await using harness = await roomHarness({
      handler: liveCounter((binding, open) => {
        bindings.push(binding);

        return open();
      })
    });
    for (const path of ["notes/.editorconfig", ".jollypixel/notes"]) {
      await harness.sync.source.write(path, bytes(path));
    }

    await harness.join("A");
    const [binding] = bindings;
    const read = await binding.readFile("notes/.editorconfig");

    assert.strictEqual(binding.path(), "a.counter");
    assert.strictEqual(read && text(read), "notes/.editorconfig");
    assert.strictEqual(await binding.readFile("missing/.editorconfig"), null);
    assert.strictEqual(await binding.readFile(".jollypixel/notes"), null);
  });

  test("a cold room restores its arbiter from the replayed commands", async() => {
    const restored: [unknown, number][] = [];
    await using harness = await roomHarness({
      handler: liveCounter((_binding, open) => {
        return {
          ...open(),
          restore: (command, version) => restored.push([command, version])
        };
      })
    });
    const versions = [
      await incrementCounter(harness.sync, harness.assetId),
      await incrementCounter(harness.sync, harness.assetId)
    ];

    await harness.join("A");

    assert.deepEqual(restored, versions.map((version) => [{ action: "increment" }, version]));
  });
});

describe("registerAssetRooms — lifecycle", () => {
  test("expiry flushes the asset before releasing its state", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await roomHarness({ graceMs: 100 });

    await harness.join("A");
    await harness.send("A", { action: "increment" });
    await harness.leave("A");
    t.mock.timers.tick(100);
    await harness.server.settled(harness.room);

    assert.strictEqual(await harness.sync.read("a.counter"), "1");
    assert.strictEqual(harness.sync.states.has(harness.assetId), false);
  });

  test("members get content updates and the deletion, but no scheduled snapshot", async() => {
    await using harness = await roomHarness();
    await harness.join("A");
    await harness.join("B");
    await harness.send("A", { action: "increment" });
    const seen = harness.payloads("B").length;

    await harness.sync.scheduler.flush();
    assert.strictEqual(await harness.eventCount(ASSET_UPDATED), 1);
    assert.strictEqual(harness.payloads("B").length, seen);

    const { eventVersion } = await harness.sync.update(harness.assetId, "7");
    await harness.sync.remove(harness.assetId);
    for (const member of ["A", "B"]) {
      assert.deepEqual(
        harness.payloads(member).slice(-2),
        [counterSnapshot(7, eventVersion), { type: "deleted" }]
      );
    }
  });

  test("a tag room serves the tagged version and refuses its commands", async() => {
    await using harness = await roomHarness();
    const room = await harness.tag("v1");
    await harness.join("A");
    await harness.send("A", { action: "increment" });
    const eventCount = await harness.eventCount();

    const connection = await harness.join("B", room);
    await connection.receive({ room, kind: "message", payload: { action: "increment" } });

    assert.partialDeepStrictEqual(harness.clients.get("B")?.received, [
      { rights: { increment: "read" } },
      { room, kind: "message", payload: counterSnapshot(0, 1) },
      { kind: "denied" }
    ]);
    assert.strictEqual(await harness.eventCount(), eventCount);
  });
});
