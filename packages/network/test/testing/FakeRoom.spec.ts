// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CapabilityTable,
  RoomGrants
} from "#src/index.ts";
import { FakeRoom } from "#src/testing/index.ts";

describe("FakeRoom", () => {
  test("records what the client sends, publishes and asks for", () => {
    const room = new FakeRoom<{ action: string; }>();
    const patch = { cursor: { x: 1 } };

    room.join();
    room.send({ action: "stroke" });
    room.updatePresence(patch);
    room.updatePresence({ tool: "pen" });
    room.resync();
    room.leave();
    patch.cursor.x = 2;

    assert.deepEqual(room.sent, [{ action: "stroke" }]);
    assert.deepEqual(room.presencePatches, [{ cursor: { x: 1 } }, { tool: "pen" }]);
    assert.deepEqual(room.presence, { cursor: { x: 1 }, tool: "pen" });
    assert.deepEqual([room.joins, room.resyncs, room.leaves], [1, 1, 1]);
  });

  test("answers can() from its rights, then from its fallback right", () => {
    const room = new FakeRoom({
      rights: { fill: "read" },
      right: "void"
    });

    assert.equal(room.can("fill"), "read");
    assert.equal(room.can("stroke"), "void");
    assert.equal(new FakeRoom().can("stroke"), "write");
  });

  test("admit() identifies an unjoined room and emits rights before sync", () => {
    const room = new FakeRoom({ clientId: null });
    const events: unknown[] = [];
    room.seedPeer("bob");
    room.on("rights", () => events.push(["rights", room.can("stroke")]));
    room.on("sync", (event) => events.push(["sync", event]));

    room.admit("read");

    assert.equal(room.clientId, "local");
    assert.deepEqual(events, [
      ["rights", "read"],
      ["sync", { self: "local", clientIds: ["bob"] }]
    ]);
  });

  test("changeRights() and deny() drive a RoomGrants", () => {
    const table = new CapabilityTable([
      { name: "pixels", label: "Pixels", events: ["stroke"] }
    ]);
    const room = new FakeRoom();
    const grants = new RoomGrants(room, table);
    const denied: string[] = [];
    grants.on("denied", (event) => denied.push(event));

    room.changeRights({ stroke: "read" });
    room.deny("stroke", { requestId: "r1" });

    assert.equal(grants.current.readOnly, true);
    assert.deepEqual(denied, ["stroke"]);
  });

  test("receive() delivers a server message", () => {
    const room = new FakeRoom<unknown, { type: string; }>();
    const received: string[] = [];
    room.on("message", (message) => received.push(message.type));

    room.receive({ type: "snapshot" });

    assert.deepEqual(received, ["snapshot"]);
  });

  test("adds, patches and removes peers with the matching events", () => {
    const room = new FakeRoom();
    const events: string[] = [];
    room.on("peer-joined", ({ clientId }) => events.push(`joined ${clientId}`));
    room.on("peer-presence", ({ clientId }) => events.push(`presence ${clientId}`));
    room.on("peer-profile", ({ clientId }) => events.push(`profile ${clientId}`));
    room.on("peer-left", ({ clientId }) => events.push(`left ${clientId}`));

    room.addPeer("bob", { presence: { tool: "pen" } });
    room.patchPeerPresence("bob", { cursor: 4 });
    room.patchPeerProfile("bob", { color: "red" });
    room.patchPeerProfile("local", { username: "me" });
    room.patchPeerPresence("nobody", { cursor: 1 });
    const bob = room.peers.get("bob");
    room.removePeer("bob");

    assert.deepEqual(bob, {
      clientId: "bob",
      role: "default",
      profile: { username: "bob", peerId: "bob", color: "red" },
      presence: { tool: "pen", cursor: 4 }
    });
    assert.deepEqual(room.profile, { username: "me" });
    assert.equal(room.peers.size, 0);
    assert.deepEqual(events, [
      "joined bob",
      "presence bob",
      "profile bob",
      "profile local",
      "left bob"
    ]);
  });
});
