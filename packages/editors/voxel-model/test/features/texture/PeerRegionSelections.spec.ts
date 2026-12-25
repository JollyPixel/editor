// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { blockUuidFromRegion } from "#src/features/texture/blockRegionId.ts";
import { PeerRegionSelections } from "#src/features/texture/PeerRegionSelections.ts";
import { PresenceStore } from "#src/state/index.ts";
import { BOB } from "../../fixtures/peers.ts";

test("PeerRegionSelections outlines the region of each peer's block until disposed", () => {
  const presence = new PresenceStore();
  const calls: unknown[][] = [];
  presence.blockSelections = new PeerMarks([[BOB, "torso"]]);
  const selections = new PeerRegionSelections({
    presence,
    target: {
      set: (...state) => void calls.push(["set", ...state]),
      remove: (clientId) => void calls.push(["remove", clientId]),
      clearAll: () => void calls.push(["clearAll"])
    }
  });

  presence.blockSelections = new PeerMarks([[BOB, "head"]]);
  presence.blockSelections = new PeerMarks();
  selections.dispose();
  presence.blockSelections = new PeerMarks([[BOB, "head"]]);

  assert.deepEqual(calls, [
    ["set", "bob", { regionId: "block-torso", color: "#ff0000" }],
    ["set", "bob", { regionId: "block-head", color: "#ff0000" }],
    ["remove", "bob"],
    ["clearAll"]
  ]);
});

test("blockUuidFromRegion reads a uuid holding the prefix, and rejects a region of no block", () => {
  for (const [regionId, uuid] of [
    ["block-torso", "torso"],
    ["block-block-1", "block-1"],
    ["unrelated-region", null],
    ["my-block-1", null]
  ] as const) {
    assert.equal(blockUuidFromRegion(regionId), uuid, regionId);
  }
});
