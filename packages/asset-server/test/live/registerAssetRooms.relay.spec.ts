// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { RightsMap } from "@jolly-pixel/network";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  ASSET_ROOM_DELETED,
  type AssetRelay,
  type AssetRelaySchemas
} from "#src/index.ts";
import {
  COUNTER_INCREMENTED,
  liveTileHandler,
  relayCounterHandler
} from "../helpers/kinds.ts";
import { roomHarness } from "../helpers/live/roomHarness.ts";

// CONSTANTS
const kNudge = z.object({
  action: z.literal("nudge"),
  to: z.string()
});
const kPoke = z.object({
  action: z.literal("poke"),
  to: z.string()
});
const kNudged = z.object({
  type: z.literal("nudged"),
  from: z.string()
});

function nudgeHandler(
  schemas: Partial<AssetRelaySchemas<{ to: string; }>> = {},
  left: string[] = []
) {
  const relay: AssetRelay<{ to: string; }> = {
    receive: (from, { to }, room) => room.sendTo(to, { type: "nudged", from }),
    leave: (clientId) => left.push(clientId)
  };

  return relayCounterHandler({ inbound: [kNudge], outbound: [kNudged], ...schemas }, relay);
}

function readerRights(
  kind: string
): RightsMap {
  return {
    default: {
      [`${kind}.$join`]: "write",
      [`${kind}.$presence`]: "write",
      [`${kind}.*`]: "read"
    }
  };
}

describe("registerAssetRooms — relay", () => {
  test("a relay message reaches its peer outside the event log, next to the commands", async() => {
    const left: string[] = [];
    await using harness = await roomHarness({ handler: nudgeHandler({}, left) });
    await harness.join("A");
    await harness.join("B");
    const before = await harness.eventCount();

    await harness.send("A", { action: "nudge", to: "B" });
    await harness.send("A", { action: "nudge" });

    assert.deepEqual(harness.payloads("B").at(-1), { type: "nudged", from: "A" });
    assert.strictEqual(harness.received("A", "error").length, 1);
    assert.strictEqual(await harness.eventCount(), before);

    await harness.send("A", { action: "increment" });
    assert.strictEqual(await harness.eventCount(COUNTER_INCREMENTED), 1);

    const received = harness.payloads("B").length;
    await harness.sync.remove(harness.assetId);
    await harness.send("A", { action: "nudge", to: "B" });
    assert.deepEqual(harness.payloads("B").slice(received), [{ type: ASSET_ROOM_DELETED }]);

    await harness.leave("A");
    assert.deepEqual(left, ["A"]);
  });

  test("a relay clashing with a command or naming an unknown query fails registration", async() => {
    const extended = z.object({ action: z.literal("increment"), to: z.string() });

    await assert.rejects(roomHarness({ handler: nudgeHandler({ inbound: [extended] }) }), {
      name: "TypeError",
      message: /own literal "action", got increment/
    });
    await assert.rejects(roomHarness({ handler: nudgeHandler({ queries: ["nudged"] }) }), {
      name: "TypeError",
      message: /relay query "nudged" names no inbound relay message/
    });
  });
});

describe("registerAssetRooms — readers", () => {
  test("a reader may send a relay query but no other relay message", async() => {
    await using harness = await roomHarness({
      handler: nudgeHandler({ inbound: [kNudge, kPoke], queries: ["nudge"] }),
      rights: readerRights("counter")
    });
    await harness.join("A");
    await harness.join("B");

    await harness.send("A", { action: "nudge", to: "B" });
    await harness.send("A", { action: "poke", to: "B" });

    assert.deepEqual(harness.payloads("B").slice(1), [{ type: "nudged", from: "A" }]);
    assert.deepEqual(harness.received("A", "denied").map(({ event }) => event), ["poke"]);
  });

  test("a reader subscribes to parts", async() => {
    await using harness = await roomHarness({
      extraHandlers: [liveTileHandler()],
      asset: { kind: "tiles", path: "a.tiles" },
      rights: readerRights("tiles")
    });
    await harness.join("A");

    await harness.send("A", { action: "subscribe-parts", parts: ["a"] });

    assert.deepEqual(harness.received("A", "denied"), []);
    assert.partialDeepStrictEqual(harness.payloads("A").at(-1), { type: "parts" });
  });
});
