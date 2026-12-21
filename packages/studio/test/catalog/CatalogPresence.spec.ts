// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { OPEN_ASSETS_KEY } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { AssetOccupancy } from "../../src/catalog/AssetOccupancy.ts";
import { CatalogPresence } from "../../src/catalog/CatalogPresence.ts";
import { chatRoomHarness } from "../helpers/chatRoom.ts";

function occupants(
  occupancy: AssetOccupancy,
  assetId: string
): string[] {
  return occupancy.occupants(assetId).map(
    ({ peer, focused }) => `${peer.displayName}${focused ? " (editing)" : ""}`
  );
}

describe("CatalogPresence", () => {
  test("lists each peer on the assets it has open, the focused ones first", () => {
    const harness = chatRoomHarness();
    using presence = new CatalogPresence(harness.room);

    harness.addPeer("bob", { username: "Bob" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: null }
    });
    harness.addPeer("alice", { username: "Alice" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1", "model-1"], focused: "map-1" }
    });
    harness.addPeer("builder", { username: "Builder" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: "scene-1" }
    });
    harness.addPeer("old", { username: "Old" }, {
      [OPEN_ASSETS_KEY]: ["map-1"]
    });

    assert.deepEqual(occupants(presence.occupancy, "map-1"), ["Alice (editing)", "Bob"]);
    assert.deepEqual(occupants(presence.occupancy, "model-1"), ["Alice"]);
    assert.deepEqual(occupants(presence.occupancy, "scene-1"), ["Builder (editing)"]);
  });

  test("leaves out the other connections of the local person", () => {
    const harness = chatRoomHarness("write", { username: "Ada", peerId: "ada" });
    using presence = new CatalogPresence(harness.room);

    harness.addPeer("other-tab", { username: "Ada", peerId: "ada" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1" }
    });
    harness.addPeer("bob", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: null }
    });

    assert.deepEqual(occupants(presence.occupancy, "map-1"), ["Bob"]);
  });

  test("follows a peer that changes tabs or leaves", () => {
    const harness = chatRoomHarness();
    using presence = new CatalogPresence(harness.room);
    harness.addPeer("alice", { username: "Alice" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1" }
    });

    harness.patchPresence("alice", {
      [OPEN_ASSETS_KEY]: { open: ["map-1", "model-1"], focused: "model-1" }
    });
    const switched = presence.occupancy;
    harness.removePeer("alice");

    assert.deepEqual(occupants(switched, "map-1"), ["Alice"]);
    assert.deepEqual(occupants(switched, "model-1"), ["Alice (editing)"]);
    assert.ok(presence.occupancy.isEmpty);
  });

  test("publishes the open tabs, with the focused asset or the page shown instead", () => {
    const harness = chatRoomHarness();
    let now = 0;
    using presence = new CatalogPresence(harness.room, () => ++now);

    presence.takeAttention();
    presence.showTabs(["map-1"], "map-1");
    presence.showTabs(["map-1", "model-1"], "studio:home");
    presence.showTabs(["map-1", "model-1"], "studio:home");
    presence.showTabs(["map-1", "model-1"], "studio:settings");
    presence.showTabs(["map-1", "model-1"], "studio:settings", "project-game");
    presence.showTabs(["map-1", "model-1"], "map-1", "project-game");

    assert.deepEqual(harness.published, [
      {
        [OPEN_ASSETS_KEY]: {
          open: ["map-1"],
          focused: "map-1",
          activeAt: 1
        }
      },
      {
        [OPEN_ASSETS_KEY]: {
          open: ["map-1", "model-1"],
          focused: null,
          place: "studio:home",
          activeAt: 2
        }
      },
      {
        [OPEN_ASSETS_KEY]: {
          open: ["map-1", "model-1"],
          focused: null,
          place: "studio:settings",
          activeAt: 3
        }
      },
      {
        [OPEN_ASSETS_KEY]: {
          open: ["map-1", "model-1"],
          focused: null,
          place: "studio:settings",
          section: "project-game",
          activeAt: 4
        }
      },
      {
        [OPEN_ASSETS_KEY]: {
          open: ["map-1", "model-1"],
          focused: "map-1",
          activeAt: 5
        }
      }
    ]);
    assert.ok(presence.shows("model-1"));
    assert.ok(!presence.shows("scene-1"));
  });

  test("publishes the same tabs again when the window takes the attention back", () => {
    const harness = chatRoomHarness();
    let now = 0;
    using presence = new CatalogPresence(harness.room, () => ++now);

    presence.showTabs(["map-1"], "map-1");
    presence.takeAttention();

    assert.deepEqual(harness.published.at(-1), {
      [OPEN_ASSETS_KEY]: {
        open: ["map-1"],
        focused: "map-1",
        activeAt: 2
      }
    });
  });

  test("places a person where their most recent connection is, with every editor they have open", () => {
    const harness = chatRoomHarness("write", { username: "Ada", peerId: "ada" });
    using presence = new CatalogPresence(harness.room);

    harness.addPeer("bob-window", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: ["map-1", "model-1"],
        focused: "map-1",
        activeAt: 10
      }
    });
    harness.addPeer("bob-desktop", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: ["scene-1", "map-1"],
        focused: "scene-1",
        activeAt: 20
      }
    });
    harness.addPeer("other-tab", { username: "Ada", peerId: "ada" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1" }
    });
    const bob = presence.people.whereabouts("bob");

    assert.equal(bob?.personId, "bob");
    assert.equal(bob?.peer.displayName, "Bob");
    assert.deepEqual(bob?.open, ["scene-1", "map-1", "model-1"]);
    assert.equal(bob?.active, "scene-1");
    assert.equal(bob?.place, null);
    assert.equal(presence.people.whereabouts("ada"), null);
    assert.equal(presence.people.whereabouts("carol"), null);
  });

  test("follows who watches whom down to the person who drives the view", () => {
    const harness = chatRoomHarness("write", { username: "Ada", peerId: "ada" });
    using presence = new CatalogPresence(harness.room);
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, watching: "carol" }
    });
    harness.addPeer("carol-1", { username: "Carol", peerId: "carol" }, {
      [OPEN_ASSETS_KEY]: { open: ["map-1"], focused: "map-1" }
    });
    harness.addPeer("dave-1", { username: "Dave", peerId: "dave" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, watching: "erin" }
    });
    harness.addPeer("erin-1", { username: "Erin", peerId: "erin" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, watching: "ada" }
    });

    const { people } = presence;
    const names = people.trail("bob").map(({ peer }) => peer.displayName);

    assert.deepEqual(names, ["Bob", "Carol"]);
    assert.deepEqual(people.trail("nobody"), []);
    assert.ok(!people.watchesLocal("bob"));
    assert.ok(people.watchesLocal("erin"));
    assert.ok(people.watchesLocal("dave"));
    assert.deepEqual(
      people.watchers().map((peer) => peer.displayName),
      ["Dave", "Erin"]
    );
  });

  test("publishes who it watches and whom it dismissed, until they stop watching", () => {
    const harness = chatRoomHarness("write", { username: "Ada", peerId: "ada" });
    using presence = new CatalogPresence(harness.room, () => 1);
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: [], focused: null, watching: "ada" }
    });
    presence.showTabs([], "studio:home");

    presence.watch("carol");
    presence.dismiss("bob");
    const dismissing = harness.published.at(-1);
    harness.patchPresence("bob-1", {
      [OPEN_ASSETS_KEY]: { open: [], focused: null }
    });

    assert.deepEqual(dismissing, {
      [OPEN_ASSETS_KEY]: {
        open: [],
        focused: null,
        place: "studio:home",
        activeAt: 1,
        watching: "carol",
        dismissed: ["bob"]
      }
    });
    assert.deepEqual(harness.published.at(-1), {
      [OPEN_ASSETS_KEY]: {
        open: [],
        focused: null,
        place: "studio:home",
        activeAt: 1,
        watching: "carol"
      }
    });
  });

  test("names the page a person shows while no editor has their focus", () => {
    const harness = chatRoomHarness();
    using presence = new CatalogPresence(harness.room);
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: ["map-1"],
        focused: null,
        place: "studio:home",
        section: "readme",
        activeAt: 5
      }
    });

    const home = presence.people.whereabouts("bob");
    harness.patchPresence("bob-1", {
      [OPEN_ASSETS_KEY]: {
        open: ["map-1"],
        focused: "map-1",
        activeAt: 6
      }
    });
    const editing = presence.people.whereabouts("bob");
    harness.removePeer("bob-1");

    assert.equal(home?.active, null);
    assert.equal(home?.place, "studio:home");
    assert.equal(home?.section, "readme");
    assert.equal(editing?.section, null);
    assert.equal(editing?.active, "map-1");
    assert.equal(editing?.place, null);
    assert.equal(presence.people.whereabouts("bob"), null);
  });
});
