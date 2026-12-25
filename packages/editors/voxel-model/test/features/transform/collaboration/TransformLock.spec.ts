// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { TransformLock } from "#src/features/transform/collaboration/TransformLock.ts";
import { createRoom } from "../../../fixtures/room.ts";

function createLock() {
  const room = createRoom();

  return {
    room,
    lock: new TransformLock({ room })
  };
}

describe("TransformLock", () => {
  test("publishes the local claim without locking its owner out, and releases it on dispose", () => {
    const { lock, room } = createLock();

    lock.claim("uuid-1");
    assert.deepEqual(room.presencePatches.at(-1), { transformLock: "uuid-1" });
    assert.equal(lock.lockedBy("uuid-1"), null);
    lock.release();
    assert.deepEqual(room.presencePatches.at(-1), { transformLock: null });

    lock.claim("uuid-1");
    lock.dispose();
    assert.deepEqual(room.presencePatches.at(-1), { transformLock: null });
    for (const event of ["sync", "peer-presence", "peer-left"] as const) {
      assert.equal(room.listenerCount(event), 0, event);
    }
  });

  test("follows a peer's claim, and tells listeners each time it changes", () => {
    const { lock, room } = createLock();
    let changes = 0;
    const unsubscribe = lock.subscribe("change", () => changes++);
    room.seedPeer("bob", {
      profile: { username: "Bob", peerId: "bob" },
      presence: { transformLock: "uuid-1" }
    });

    room.admit();
    const holder = lock.lockedBy("uuid-1");
    assert.deepEqual([holder?.clientId, holder?.displayName], ["bob", "Bob"]);
    assert.match(holder?.color ?? "", /^#[0-9a-f]{6}$/i);

    room.patchPeerPresence("bob", { block: "uuid-2" });
    assert.deepEqual([lock.lockedBy("uuid-1")?.clientId, changes], ["bob", 1]);
    room.patchPeerPresence("bob", { transformLock: "uuid-2" });
    assert.equal(lock.lockedBy("uuid-1"), null);
    assert.equal(lock.lockedBy("uuid-2")?.clientId, "bob");
    room.patchPeerPresence("bob", { transformLock: null });
    assert.deepEqual([lock.lockedBy("uuid-2"), changes], [null, 3]);

    room.patchPeerPresence("bob", { transformLock: "uuid-1" });
    room.removePeer("bob");
    assert.deepEqual([lock.lockedBy("uuid-1"), changes], [null, 5]);
    unsubscribe();
    room.seedPeer("ada");
    room.patchPeerPresence("ada", { transformLock: "uuid-1" });
    assert.equal(changes, 5);
    lock.dispose();
  });

  test("gives a block claimed twice to the lowest client id, the local one included", () => {
    const { lock, room } = createLock();
    room.seedPeer("zoe", { presence: { transformLock: "uuid-1" } });
    room.seedPeer("ada", { presence: { transformLock: "uuid-1" } });
    room.seedPeer("yan", { presence: { transformLock: "uuid-2" } });

    room.admit();
    lock.claim("uuid-2");

    assert.equal(lock.lockedBy("uuid-1")?.clientId, "ada");
    assert.equal(lock.lockedBy("uuid-2"), null);
    lock.dispose();
  });
});
