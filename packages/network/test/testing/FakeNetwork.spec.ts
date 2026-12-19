// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { FakeNetwork } from "#src/testing/index.ts";

describe("FakeNetwork", () => {
  test("introduces connected rooms to each other", () => {
    const network = new FakeNetwork();
    const alice = network.connect("alice");
    const joined: string[] = [];
    alice.on("peer-joined", ({ clientId }) => joined.push(clientId));

    const bob = network.connect("bob");

    assert.deepEqual(joined, ["bob"]);
    assert.deepEqual([...bob.peers.keys()], ["alice"]);
    assert.deepEqual(alice.peers.get("bob")?.profile, {
      username: "bob",
      peerId: "bob"
    });
  });

  test("carries presence to the other rooms only", () => {
    const network = new FakeNetwork();
    const alice = network.connect("alice");
    const bob = network.connect("bob");
    const patches: unknown[] = [];
    alice.on("peer-presence", () => patches.push("alice"));
    bob.on("peer-presence", (event) => patches.push(event));

    alice.updatePresence({ cursor: 4 });

    assert.deepEqual(patches, [{ clientId: "alice", patch: { cursor: 4 } }]);
    assert.deepEqual(bob.peers.get("alice")?.presence, { cursor: 4 });
  });

  test("removes a room that leaves", () => {
    const network = new FakeNetwork();
    const alice = network.connect("alice");
    const bob = network.connect("bob");
    const left: string[] = [];
    alice.on("peer-left", ({ clientId }) => left.push(clientId));

    bob.leave();
    bob.updatePresence({ cursor: 1 });

    assert.deepEqual(left, ["bob"]);
    assert.equal(alice.peers.size, 0);
  });
});
