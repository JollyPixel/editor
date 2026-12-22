// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import { PeerMarkTracker } from "../../src/network/PeerMarkTracker.ts";
import { PeerMarks } from "../../src/peer/PeerMarks.ts";
import { createRoomHarness } from "../helpers/network/roomHarness.ts";

function createTracker(
  t: TestContext,
  blocks: Record<string, string> = {}
) {
  const room = createRoomHarness();
  const listeners = new Set<() => void>();
  let local: string | null = "local-key";
  let marks = new PeerMarks<string>();
  const tracker = new PeerMarkTracker<string>({
    room: room.room,
    presenceKey: "block",
    decode: (value) => (typeof value === "string" ? value : undefined),
    local: {
      read: () => local,
      subscribe: (listener) => {
        listeners.add(listener);

        return () => listeners.delete(listener);
      }
    },
    publish: (next) => {
      marks = next;
    }
  });
  t.after(() => tracker.dispose());
  for (const [clientId, block] of Object.entries(blocks)) {
    room.addPeer(clientId, { presence: { block } });
  }
  room.sync();

  return {
    ...room,
    tracker,
    listeners,
    marks: () => marks,
    idsAt: (key: string) => marks.peersAt(key).map((peer) => peer.clientId),
    patch(clientId: string, patch: Record<string, unknown>) {
      room.emit("peer-presence", { clientId, patch });
    },
    setLocal(key: string | null) {
      local = key;
      for (const listener of listeners) {
        listener();
      }
    }
  };
}

describe("PeerMarkTracker", () => {
  it("publishes the local key at once, then only its changes, null included", (t) => {
    const harness = createTracker(t);
    harness.setLocal("local-key");
    harness.setLocal(null);

    assert.deepEqual(harness.published, [{ block: "local-key" }, { block: null }]);
  });

  it("folds the peer keys known at sync time, ordered by client id", (t) => {
    const { idsAt } = createTracker(t, { zoe: "a", ada: "a", dan: "b" });

    assert.deepEqual(idsAt("a"), ["ada", "zoe"]);
    assert.deepEqual(idsAt("b"), ["dan"]);
  });

  it("names and colors a mark from the peer profile and follows its changes", (t) => {
    const harness = createTracker(t);
    for (const username of ["Bob", "Robert"]) {
      harness.addPeer("bob", {
        profile: { username, peerId: "bob" },
        presence: { block: "a" }
      });
      if (username === "Bob") {
        harness.sync();
      }
      else {
        harness.emit("peer-profile", { clientId: "bob", patch: {} });
      }
      const [mark] = harness.marks().peersAt("a");

      assert.equal(mark.displayName, username);
      assert.match(mark.color, /^#[0-9a-f]{6}$/i);
    }
  });

  it("moves or drops a mark on a presence patch of its own key only", (t) => {
    const harness = createTracker(t, { bob: "a" });

    harness.patch("bob", { frustum: {} });
    assert.deepEqual(harness.idsAt("a"), ["bob"]);

    harness.patch("bob", { block: "b" });
    assert.deepEqual(harness.idsAt("a"), []);
    assert.deepEqual(harness.idsAt("b"), ["bob"]);

    harness.patch("bob", { block: null });
    assert.equal(harness.marks().size, 0);
  });

  it("drops a mark when a peer leaves", (t) => {
    const harness = createTracker(t, { bob: "a", cleo: "a" });
    harness.removePeer("bob");
    harness.emit("peer-left", { clientId: "bob" });

    assert.deepEqual(harness.idsAt("a"), ["cleo"]);
  });

  it("clears the marks and every listener on dispose", (t) => {
    const harness = createTracker(t, { bob: "a" });
    harness.tracker.dispose();

    assert.equal(harness.marks().size, 0);
    assert.equal(harness.listeners.size, 0);
    for (const event of ["sync", "peer-left", "peer-presence", "peer-profile"] as const) {
      assert.equal(harness.listenerCount(event), 0, event);
    }
  });
});
