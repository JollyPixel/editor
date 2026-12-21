// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { FollowedPeer } from "#src/shell/FollowedPeer.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";

describe("FollowedPeer", () => {
  test("names the connection of the followed person while they are in the room", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const followed = new FollowedPeer(room, { follow });
    const seen: Array<string | null> = [];
    followed.watch((clientId) => seen.push(clientId), new AbortController().signal);

    follow.personId = "ada";
    room.addPeer("client-7", { profile: { username: "Ada", peerId: "ada" } });
    room.addPeer("client-8", { profile: { username: "Bob", peerId: "bob" } });
    room.removePeer("client-7");
    room.addPeer("client-9", { profile: { username: "Ada", peerId: "ada" } });
    follow.personId = null;

    assert.deepEqual(seen, [null, "client-7", null, "client-9", null]);
    assert.equal(followed.clientId, null);
  });

  test("never names the local connection", () => {
    const room = new FakeRoom({ clientId: "local" });
    room.seedPeer("local", { profile: { username: "Me", peerId: "me" } });
    const follow = new PeerFollow();
    follow.personId = "me";

    const followed = new FollowedPeer(room, { follow });

    assert.equal(followed.clientId, null);
  });

  test("names the connection that publishes what is followed, among several of one person", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const followed = new FollowedPeer(room, {
      follow,
      publishing: "frustum"
    });
    const seen: Array<string | null> = [];
    followed.watch((clientId) => seen.push(clientId), new AbortController().signal);
    room.addPeer("scene-tab", { profile: { username: "Ada", peerId: "ada" } });
    room.addPeer("map-tab", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { frustum: { x: 1 } }
    });

    follow.personId = "ada";

    assert.deepEqual(seen, [null, "map-tab"]);
  });

  test("moves to the connection that starts publishing, and stays on it once it stops", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const followed = new FollowedPeer(room, {
      follow,
      publishing: "frustum"
    });
    const seen: Array<string | null> = [];
    followed.watch((clientId) => seen.push(clientId), new AbortController().signal);
    room.addPeer("scene-tab", { profile: { username: "Ada", peerId: "ada" } });
    room.addPeer("map-tab", { profile: { username: "Ada", peerId: "ada" } });
    room.addPeer("client-8", { profile: { username: "Bob", peerId: "bob" } });
    follow.personId = "ada";

    room.patchPeerPresence("client-8", { frustum: { x: 1 } });
    room.patchPeerPresence("map-tab", { frustum: { x: 1 } });
    room.patchPeerPresence("map-tab", { frustum: { x: 2 } });
    room.patchPeerPresence("map-tab", { frustum: null });

    assert.deepEqual(seen, [null, "scene-tab", "map-tab"]);
  });

  test("stops listening once disposed", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const followed = new FollowedPeer(room, { follow });
    follow.personId = "ada";

    followed.dispose();
    room.addPeer("client-7", { profile: { username: "Ada", peerId: "ada" } });

    assert.equal(followed.clientId, null);
  });
});
