// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATCH_UP_EVENT,
  MessageParser,
  MessageProtocol,
  SNAPSHOT_EVENT,
  withEvent
} from "@jolly-pixel/network";
import * as z from "zod/mini";

// Import Internal Dependencies
import { assetRoomOutboundProtocol } from "#src/live/room/AssetRoomProtocols.ts";

// CONSTANTS
const kCommandProtocol = new MessageProtocol(z.union([
  z.object({
    action: z.literal("voxel-set")
  }),
  z.object({
    action: z.literal("object-added")
  })
]));

describe("assetRoomOutboundProtocol", () => {
  test("names sync messages by their inner action, then the room notices and relay messages", () => {
    const { events } = assetRoomOutboundProtocol(kCommandProtocol, z.object({}), [
      withEvent(z.object({
        type: z.literal("nudge")
      }), "$nudge")
    ]);

    assert.deepEqual(events, [
      SNAPSHOT_EVENT,
      "voxel-set",
      "object-added",
      "voxel-set",
      "object-added",
      CATCH_UP_EVENT,
      SNAPSHOT_EVENT,
      "deleted",
      "rejected",
      "$nudge"
    ]);
  });

  test("resolves a server message to its event and validates its fields", () => {
    const parser = new MessageParser(
      assetRoomOutboundProtocol(kCommandProtocol, z.object({}))
    );
    const set = { action: "voxel-set" };
    const added = { action: "object-added" };

    const cases: [message: object, event: string | null][] = [
      [{ type: "snapshot", data: {}, version: 4, acks: { A: 2 } }, SNAPSHOT_EVENT],
      [{ type: "snapshot", data: {}, acks: { A: -1 } }, null],
      [{ type: "command", data: added, version: 4 }, "object-added"],
      [{ type: "command", data: set, version: -1 }, null],
      [{ type: "correction", data: set }, "voxel-set"],
      [{ type: "catch-up", data: [set, added], version: 9, acks: { A: 3 } }, CATCH_UP_EVENT],
      [{ type: "catch-up", data: [{ action: "unknown" }], version: 9 }, null]
    ];
    for (const [message, event] of cases) {
      const parsed = parser.parse(message);

      assert.strictEqual(parsed.ok ? parsed.val.event : null, event, JSON.stringify(message));
    }
  });
});
