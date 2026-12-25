// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { FollowedPeer } from "#src/shell/FollowedPeer.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";
import { PeerWatchers } from "#src/shell/PeerWatchers.ts";
import { PeerPointer } from "#src/viewport/PeerPointer.ts";

function createPointer(
  t: TestContext,
  width = 200
) {
  const room = new FakeRoom();
  const follow = new PeerFollow();
  const surface = document.createElement("div");
  t.mock.method(surface, "getBoundingClientRect", () => {
    return {
      left: 100,
      top: 50,
      width,
      height: 200
    };
  });
  const followed = new FollowedPeer(room, { follow });
  const pointer = new PeerPointer({
    room,
    surface,
    followed,
    watchers: new PeerWatchers(room, followed)
  });
  t.after(() => pointer.dispose());

  return {
    room,
    follow,
    leave: () => surface.dispatchEvent(new Event("pointerleave")),
    move: (clientX: number, clientY: number) => surface.dispatchEvent(
      new MouseEvent("pointermove", { clientX, clientY })
    ),
    shared: () => room.presencePatches.flatMap(
      (patch) => ("pointer" in patch ? [patch.pointer] : [])
    )
  };
}

function drawn(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-peer-pointer]");
}

describe("PeerPointer", () => {
  test("shares where the pointer is over the surface, in half-heights from its centre", (t) => {
    const { room, move, leave, shared } = createPointer(t, 400);
    room.addPeer("client-7", { presence: { watching: room.clientId } });

    move(500, 50);
    leave();

    assert.deepEqual(shared(), [{ x: 2, y: 1 }, null]);
  });

  test("shares the pointer only while someone in the room watches", (t) => {
    const { room, move, shared } = createPointer(t);

    move(200, 150);
    assert.deepEqual(shared(), []);

    room.addPeer("client-7", { presence: { watching: room.clientId } });
    room.patchPeerPresence("client-7", { watching: null });
    assert.deepEqual(shared(), [{ x: 0, y: 0 }, null]);
  });

  test("draws the followed person's pointer with their name while it is over the surface", (t) => {
    const { room, follow } = createPointer(t);
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { pointer: { x: 0.5, y: -0.5 } }
    });
    assert.equal(drawn(), null);

    follow.personId = "ada";
    assert.equal(drawn()?.style.transform, "translate(250px,200px)");
    assert.equal(drawn()?.textContent, "Ada");
    room.patchPeerPresence("client-7", { pointer: { x: 3, y: 0 } });
    assert.equal(drawn(), null);

    room.patchPeerPresence("client-7", { pointer: { x: 0, y: 0 } });
    assert.notEqual(drawn(), null);
    follow.personId = null;
    assert.equal(drawn(), null);
  });
});
