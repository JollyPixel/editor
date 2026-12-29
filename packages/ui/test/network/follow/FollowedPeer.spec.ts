// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  FollowedPeer,
  type FollowedPeerOptions
} from "../../../src/network/follow/FollowedPeer.ts";
import { PeerFollow } from "../../../src/network/follow/PeerFollow.ts";
import { PeerWatchers } from "../../../src/network/follow/PeerWatchers.ts";

// CONSTANTS
const kAda = { username: "Ada", peerId: "ada" };

function followedPeer(
  options: FollowedPeerOptions = {}
) {
  const room = new FakeRoom();
  const follow = new PeerFollow();
  const followed = new FollowedPeer(room, { follow, ...options });
  const seen: Array<string | null> = [];
  followed.watch((clientId) => seen.push(clientId), new AbortController().signal);

  return { room, follow, followed, seen };
}

describe("FollowedPeer", () => {
  test("names the connection of the followed person while they are in the room, until disposed", () => {
    const { room, follow, followed, seen } = followedPeer();

    follow.personId = "ada";
    room.addPeer("client-7", { profile: kAda });
    room.addPeer("bob");
    room.removePeer("client-7");
    room.addPeer("client-9", { profile: kAda });
    follow.personId = null;
    assert.deepEqual(seen, [null, "client-7", null, "client-9", null]);

    follow.personId = "carol";
    followed.dispose();
    room.addPeer("carol");
    assert.equal(followed.clientId, null);
  });

  test("never names the local connection", () => {
    const { room, follow, followed } = followedPeer();
    room.seedPeer("local", { profile: kAda });

    follow.personId = "ada";

    assert.equal(followed.clientId, null);
  });

  test("prefers the connection that publishes what is followed, and stays on it once it stops", () => {
    const { room, follow, seen } = followedPeer({ publishing: "frustum" });
    const frustum = { x: 1 };
    room.addPeer("scene-tab", { profile: kAda });
    room.addPeer("map-tab", { profile: kAda, presence: { frustum } });
    room.addPeer("bob");

    follow.personId = "ada";
    room.patchPeerPresence("bob", { frustum });
    room.patchPeerPresence("map-tab", { frustum: null });
    room.patchPeerPresence("scene-tab", { frustum });
    room.patchPeerPresence("scene-tab", { frustum: { x: 2 } });

    assert.deepEqual(seen, [null, "map-tab", "scene-tab"]);
  });
});

describe("PeerWatchers", () => {
  test("publishes the connection it follows, and withdraws it when following stops", () => {
    const { room, follow, followed } = followedPeer();
    const watchers = new PeerWatchers(room, followed);
    room.addPeer("ada");

    follow.personId = "ada";
    follow.personId = null;
    watchers.dispose();
    follow.personId = "ada";

    assert.deepEqual(room.presencePatches.map((patch) => patch.watching), ["ada", null]);
  });

  test("lists who watches whom, and says when the local connection is watched", () => {
    const { room, followed } = followedPeer();
    const watchers = new PeerWatchers(room, followed);
    const seen: boolean[] = [];
    watchers.watch(() => seen.push(watchers.watched), new AbortController().signal);

    room.addPeer("ada", { presence: { watching: room.clientId } });
    room.addPeer("bob", { presence: { watching: "ada" } });
    room.addPeer("carol", { presence: { watching: "ada" } });
    const byWatched = [...watchers.byWatched()];
    room.removePeer("ada");
    watchers.dispose();

    assert.deepEqual(byWatched, [
      [room.clientId, ["ada"]],
      ["ada", ["bob", "carol"]]
    ]);
    assert.deepEqual([seen[0], seen.includes(true), seen.at(-1)], [false, true, false]);
  });
});
