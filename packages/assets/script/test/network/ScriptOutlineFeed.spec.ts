// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";
import type { ScriptOutline } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { ScriptOutlineFeed } from "#src/network/ScriptOutlineFeed.ts";

describe("ScriptOutlineFeed", () => {
  test("reports an outline again only when it differs", () => {
    const room = new FakeRoom();
    const feed = new ScriptOutlineFeed(room);
    const received: ScriptOutline[] = [];
    feed.on("change", (outline) => received.push(outline));
    const plain = {
      behaviors: [{ name: "A", properties: [], signals: [], methods: [] }]
    };
    const renamed = {
      behaviors: [{ name: "B", properties: [], signals: [], methods: [] }]
    };

    room.receive({ type: "outline", outline: plain });
    room.receive({ type: "outline", outline: plain });
    room.receive({ type: "outline", outline: renamed });

    assert.deepEqual(received, [plain, renamed]);
    assert.deepEqual(feed.outline, renamed);
  });
});
