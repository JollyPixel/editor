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
import { ChatRoom } from "../helpers/chatRoom.ts";

function occupants(
  occupancy: AssetOccupancy,
  assetId: string
): string[] {
  return occupancy.occupants(assetId).map(
    ({ peer, focused }) => `${peer.displayName}${focused ? " (editing)" : ""}`
  );
}

describe("CatalogPresence", () => {
  test("lists each other person on the assets they have open, the focused ones first", () => {
    const room = new ChatRoom();
    using presence = new CatalogPresence(room);

    room.shows("bob", null, { open: ["map-1"] });
    room.shows("alice", "map-1", { open: ["map-1", "model-1"] });
    room.shows("builder", "scene-1", { open: [] });
    room.shows("ada-2", "map-1");
    room.addPeer("old", { presence: { [OPEN_ASSETS_KEY]: ["map-1"] } });

    assert.deepEqual(occupants(presence.occupancy, "map-1"), ["Alice (editing)", "Bob"]);
    assert.deepEqual(occupants(presence.occupancy, "model-1"), ["Alice"]);
    assert.deepEqual(occupants(presence.occupancy, "scene-1"), ["Builder (editing)"]);
  });

  test("follows a peer that changes tabs, name or leaves, until disposed", () => {
    const room = new ChatRoom();
    const presence = new CatalogPresence(room);
    let changes = 0;
    presence.addEventListener("change", () => changes++);
    room.shows("alice", "map-1");

    room.shows("alice", "model-1", { open: ["map-1", "model-1"] });
    assert.deepEqual(occupants(presence.occupancy, "map-1"), ["Alice"]);
    assert.deepEqual(occupants(presence.occupancy, "model-1"), ["Alice (editing)"]);
    room.patchPeerProfile("alice", { username: "Alicia" });
    assert.deepEqual(occupants(presence.occupancy, "map-1"), ["Alicia"]);
    room.removePeer("alice");
    assert.ok(presence.occupancy.isEmpty);

    presence.dispose();
    const before = changes;
    room.shows("bob", "map-1");
    room.patchPeerProfile("bob", { username: "Bobby" });
    assert.equal(changes, before);
  });

  test("publishes the open tabs, with the focused asset or the page shown instead", () => {
    const room = new ChatRoom();
    const open = ["map-1", "model-1"];
    let now = 0;
    using presence = new CatalogPresence(room, () => ++now);

    presence.takeAttention();
    presence.watch(null);
    presence.showTabs(["map-1"], "map-1");
    presence.showTabs(open, "studio:home");
    presence.showTabs(open, "studio:home");
    presence.showTabs(open, "studio:settings", "project-game");
    presence.showTabs(open, "map-1", "project-game");
    presence.takeAttention();

    assert.deepEqual(room.presencePatches.map((patch) => patch[OPEN_ASSETS_KEY]), [
      { open: ["map-1"], focused: "map-1", activeAt: 1 },
      { open, focused: null, place: "studio:home", activeAt: 2 },
      { open, focused: null, place: "studio:settings", section: "project-game", activeAt: 3 },
      { open, focused: "map-1", activeAt: 4 },
      { open, focused: "map-1", activeAt: 5 }
    ]);
    assert.ok(presence.shows("model-1"));
    assert.ok(!presence.shows("scene-1"));
  });

  test("places a person where their most recent connection is, with every editor they have open", () => {
    const room = new ChatRoom();
    using presence = new CatalogPresence(room);

    room.shows("bob-window", "map-1", { open: ["map-1", "model-1"], activeAt: 10 });
    room.shows("bob-desktop", "scene-1", { open: ["scene-1", "map-1"], activeAt: 20 });
    room.shows("ada-2", "map-1");

    assert.partialDeepStrictEqual(presence.people.whereabouts("bob"), {
      personId: "bob",
      peer: { displayName: "Bob" },
      open: ["scene-1", "map-1", "model-1"],
      active: "scene-1",
      place: null
    });
    assert.equal(presence.people.whereabouts("ada"), null);
    assert.equal(presence.people.whereabouts("carol"), null);
  });

  test("names the page a person shows while no editor has their focus", () => {
    const room = new ChatRoom();
    using presence = new CatalogPresence(room);

    room.shows("bob", null, { open: ["map-1"], place: "studio:home", section: "readme" });
    assert.partialDeepStrictEqual(presence.people.whereabouts("bob"), {
      active: null,
      place: "studio:home",
      section: "readme"
    });
    room.shows("bob", "map-1");
    assert.partialDeepStrictEqual(presence.people.whereabouts("bob"), {
      active: "map-1",
      place: null,
      section: null
    });
  });

  test("follows who watches whom down to the person who drives the view", () => {
    const room = new ChatRoom();
    using presence = new CatalogPresence(room);
    room.shows("bob", null, { watching: "carol" });
    room.shows("carol", "map-1");
    room.shows("dave", null, { watching: "erin" });
    room.shows("erin", null, { watching: "ada" });
    room.shows("fay", null, { watching: "gus" });
    room.shows("gus", null, { watching: "fay" });

    const { people } = presence;

    for (const [personId, trail] of [
      ["bob", ["bob", "carol"]],
      ["dave", ["dave", "erin"]],
      ["fay", ["fay", "gus"]],
      ["nobody", []]
    ] as const) {
      assert.deepEqual(people.trail(personId).map((person) => person.personId), trail);
    }
    assert.deepEqual(people.watchers().map((peer) => peer.displayName), ["Dave", "Erin"]);
  });

  test("publishes who it watches and whom it dismissed, until they stop watching", () => {
    const room = new ChatRoom();
    using presence = new CatalogPresence(room, () => 1);
    const published = {
      open: [],
      focused: null,
      place: "studio:home",
      activeAt: 1,
      watching: "carol"
    };
    room.shows("bob", null, { watching: "ada" });
    presence.showTabs([], "studio:home");

    presence.watch("carol");
    presence.dismiss("bob");
    presence.dismiss("bob");
    room.shows("bob", null);

    assert.deepEqual(room.presencePatches.slice(1).map((patch) => patch[OPEN_ASSETS_KEY]), [
      published,
      { ...published, dismissed: ["bob"] },
      published
    ]);
  });
});
