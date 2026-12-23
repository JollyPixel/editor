// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PeerAcks } from "#src/live/room/PeerAcks.ts";

describe("PeerAcks", () => {
  test("remembers the last 256 departed clients, for their resume only", () => {
    const acks = new PeerAcks();
    for (let index = 0; index <= 256; index++) {
      acks.record(`client-${index}`, index);
      acks.depart(`client-${index}`);
    }

    assert.deepEqual(acks.resumedBy("client-0"), {});
    assert.deepEqual(acks.resumedBy("client-1"), { acks: { "client-1": 1 } });
    assert.deepEqual(acks.resumedBy("client-256"), { acks: { "client-256": 256 } });
    assert.deepEqual(acks.ofEveryone(), {});
  });
});
