// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PresenceChannel,
  decodeString
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { PeopleFilter } from "../../../src/network/people/PeopleFilter.ts";
import { VisibleRoom } from "../../../src/network/people/VisibleRoom.ts";
import { createRoomHarness } from "../../helpers/network/roomHarness.ts";

function setup() {
  const harness = createRoomHarness();
  const filter = new PeopleFilter();
  harness.addPeer("ada", { presence: { tool: "brush" } });
  harness.addPeer("guest", {
    profile: {
      username: "Guest25050",
      visitor: true
    },
    presence: { tool: "eraser" }
  });
  const room = new VisibleRoom(harness.room, filter);
  const channel = new PresenceChannel(room, {
    key: "tool",
    decode: decodeString
  });

  return {
    ...harness,
    filter,
    visible: room,
    tools: () => Object.fromEntries(channel.values)
  };
}

describe("VisibleRoom", () => {
  test("hides the presence of visitors, then of everyone, and brings it back", () => {
    const { filter, tools } = setup();
    const everyone = { ada: "brush", guest: "eraser" };
    assert.deepEqual(tools(), everyone);

    for (const [shown, expected] of [
      ["members", { ada: "brush" }],
      ["nobody", {}],
      ["everyone", everyone]
    ] as const) {
      filter.shown = shown;
      assert.deepEqual(tools(), expected, shown);
    }
  });

  test("keeps what a hidden peer does out until it shows again", () => {
    const { filter, room, emit, tools } = setup();
    filter.shown = "members";

    const guest = room.peers.get("guest");
    assert.ok(guest);
    guest.presence.tool = "bucket";
    emit("peer-presence", {
      clientId: "guest",
      patch: { tool: "bucket" }
    });
    assert.deepEqual(tools(), { ada: "brush" });

    filter.shown = "everyone";
    assert.deepEqual(tools(), { ada: "brush", guest: "bucket" });
  });

  test("leaves out a visitor who joins while visitors are hidden", () => {
    const { filter, addPeer, emit, tools } = setup();
    filter.shown = "members";

    addPeer("late", {
      profile: { visitor: true },
      presence: { tool: "fill" }
    });
    emit("peer-joined", { clientId: "late" });

    assert.deepEqual(tools(), { ada: "brush" });
  });

  test("tells of no hidden peer, in any event", () => {
    const { filter, visible, addPeer, removePeer, emit, sync } = setup();
    const told: string[] = [];
    visible.on("sync", ({ clientIds }) => told.push(`sync ${clientIds.join()}`));
    for (const type of ["peer-joined", "peer-left", "peer-profile"] as const) {
      visible.on(type, ({ clientId }: { clientId: string; }) => told.push(`${type} ${clientId}`));
    }
    filter.shown = "members";
    sync();

    for (const [clientId, visitor] of [["late", true], ["bob", false]] as const) {
      addPeer(clientId, { profile: { visitor } });
      emit("peer-joined", { clientId });
      emit("peer-profile", { clientId, patch: { avatar: null } });
      removePeer(clientId);
      emit("peer-left", { clientId });
    }

    assert.deepEqual(told, [
      "sync ada",
      "sync ada",
      "peer-joined bob",
      "peer-profile bob",
      "peer-left bob"
    ]);
  });

  test("still publishes the local presence, and stops following once disposed", () => {
    const { filter, published, visible, tools } = setup();
    filter.shown = "nobody";

    visible.updatePresence({ tool: "fill" });
    visible.dispose();
    filter.shown = "everyone";

    assert.deepEqual(published, [{ tool: "fill" }]);
    assert.deepEqual(tools(), {});
  });
});
