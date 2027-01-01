// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { PresencePeer } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AssetOccupancy } from "../../src/catalog/AssetOccupancy.ts";

function peer(
  displayName: string,
  clientId = displayName
): PresencePeer {
  return {
    clientId,
    displayName,
    peerId: displayName,
    color: displayName.toLowerCase()
  };
}

describe("AssetOccupancy", () => {
  test("badges three occupants at most, faded where the asset is not focused", () => {
    const occupancy = new AssetOccupancy([
      [peer("Dan"), { open: ["map-1"], focused: null }],
      [peer("Alice"), { open: [], focused: "map-1" }],
      [peer("Cid"), { open: ["map-1"], focused: null }],
      [peer("Bob"), { open: ["map-1"], focused: null }]
    ]);

    assert.deepEqual(occupancy.badges("map-1"), [
      { color: "alice", title: "Alice · Editing" },
      { color: "color-mix(in oklab, bob 40%, transparent)", title: "Bob · Open" },
      { color: "color-mix(in oklab, cid 40%, transparent)", title: "Cid · Open" }
    ]);
    assert.deepEqual(occupancy.badges("model-1"), []);
  });

  test("lists a person once per asset across connections, editing when any connection focuses it", () => {
    const occupancy = new AssetOccupancy([
      [peer("Alice", "tab-1"), { open: ["map-1", "model-1"], focused: null }],
      [peer("Alice", "tab-2"), { open: ["map-1"], focused: "map-1" }]
    ]);

    assert.deepEqual(
      ["map-1", "model-1"].map((id) => occupancy.badges(id).map((badge) => badge.title)),
      [["Alice · Editing"], ["Alice · Open"]]
    );
  });

  test("leaves out the people a predicate refuses", () => {
    const occupancy = new AssetOccupancy([
      [{ clientId: "a", displayName: "Ada", color: "red" }, { open: ["map-1"], focused: null }],
      [
        { clientId: "g", displayName: "Guest1", color: "blue", visitor: true },
        { open: ["map-1"], focused: null }
      ]
    ] as never);

    const members = occupancy.filter((peer) => peer.visitor !== true);

    assert.deepEqual(members.occupants("map-1").map(({ peer }) => peer.displayName), ["Ada"]);
    assert.equal(occupancy.occupants("map-1").length, 2);
  });

  test("warns before a removal with the name of each occupant, once", () => {
    const occupancy = new AssetOccupancy([
      [peer("Eve"), { open: ["map-1"], focused: null }],
      [peer("Bob"), { open: ["map-1"], focused: null }],
      [peer("Alice"), { open: ["map-1", "blockset-1"], focused: "blockset-1" }],
      [peer("Dan"), { open: ["map-1"], focused: null }],
      [peer("Cid"), { open: ["texture-1"], focused: null }]
    ]);

    for (const [assetIds, warning] of [
      [["model-1"], null],
      [["texture-1"], "Cid has it"],
      [["blockset-1", "texture-1"], "Alice and Cid have some of them"],
      [["map-1", "blockset-1"], "Alice, Bob, Dan and 1 other have some of them"],
      [["map-1", "texture-1"], "Alice, Bob, Cid and 2 others have some of them"]
    ] as const) {
      assert.equal(
        occupancy.removalWarning(assetIds),
        warning === null ? null : `${warning} open: their editor will close.`
      );
    }
  });
});
