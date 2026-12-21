// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { FollowedPeer } from "#src/shell/FollowedPeer.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";
import { PeerWatchers } from "#src/shell/PeerWatchers.ts";

describe("PeerWatchers", () => {
  test("publishes the connection it follows, and withdraws it when following stops", () => {
    const room = new FakeRoom();
    const follow = new PeerFollow();
    const watchers = new PeerWatchers(room, new FollowedPeer(room, { follow }));
    room.addPeer("client-7", { profile: { username: "Ada", peerId: "ada" } });

    follow.personId = "ada";
    follow.personId = null;
    watchers.dispose();

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.watching),
      ["client-7", null]
    );
  });

  test("lists who watches whom, and says when the local connection is watched", () => {
    const room = new FakeRoom();
    const watchers = new PeerWatchers(room, new FollowedPeer(room, { follow: new PeerFollow() }));
    const seen: boolean[] = [];
    watchers.watch(() => seen.push(watchers.watched), new AbortController().signal);

    room.addPeer("client-7", { presence: { watching: room.clientId } });
    room.addPeer("client-8", { presence: { watching: "client-7" } });
    room.addPeer("client-9", { presence: { watching: "client-7" } });
    const byWatched = [...watchers.byWatched()];
    room.removePeer("client-7");
    watchers.dispose();

    assert.deepEqual(byWatched, [
      [room.clientId, ["client-7"]],
      ["client-7", ["client-8", "client-9"]]
    ]);
    assert.equal(seen[0], false);
    assert.equal(seen.includes(true), true);
    assert.equal(seen.at(-1), false);
  });
});
