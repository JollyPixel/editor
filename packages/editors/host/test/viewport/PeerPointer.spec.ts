// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { FollowedPeer } from "#src/shell/FollowedPeer.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";
import { PeerWatchers } from "#src/shell/PeerWatchers.ts";
import { PeerPointer } from "#src/viewport/PeerPointer.ts";

interface PointerHarness {
  room: FakeRoom;
  follow: PeerFollow;
  surface: HTMLElement;
  pointer: PeerPointer;
}

function createPointer(
  width: number,
  height: number
): PointerHarness {
  const room = new FakeRoom();
  const follow = new PeerFollow();
  const surface = document.createElement("div");
  const rect = {
    left: 100,
    top: 50,
    width,
    height
  } as DOMRect;
  surface.getBoundingClientRect = () => rect;
  const followed = new FollowedPeer(room, { follow });
  const pointer = new PeerPointer({
    room,
    surface,
    followed,
    watchers: new PeerWatchers(room, followed)
  });

  return { room, follow, surface, pointer };
}

function movePointer(
  surface: HTMLElement,
  clientX: number,
  clientY: number
): void {
  surface.dispatchEvent(Object.assign(new Event("pointermove"), {
    clientX,
    clientY
  }));
}

function drawn(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-peer-pointer]");
}

describe("PeerPointer", () => {
  test("shares where the pointer is over the surface, in half-heights from its centre", () => {
    const { room, surface, pointer } = createPointer(400, 200);
    room.addPeer("client-7", { presence: { watching: room.clientId } });

    movePointer(surface, 500, 50);
    surface.dispatchEvent(new Event("pointerleave"));
    pointer.dispose();

    assert.deepEqual(
      room.presencePatches.map((patch) => patch.pointer),
      [{ x: 2, y: 1 }, null]
    );
  });

  test("shares the pointer only while someone in the room watches", () => {
    const { room, surface, pointer } = createPointer(200, 200);

    movePointer(surface, 200, 150);
    const unwatched = room.presencePatches.filter((patch) => "pointer" in patch).length;
    room.addPeer("client-7", { presence: { watching: room.clientId } });
    room.patchPeerPresence("client-7", { watching: null });
    pointer.dispose();

    assert.equal(unwatched, 0);
    assert.deepEqual(
      room.presencePatches.flatMap((patch) => ("pointer" in patch ? [patch.pointer] : [])),
      [{ x: 0, y: 0 }, null]
    );
  });

  test("draws the followed person's pointer with their name, fitted to the local surface", () => {
    const { room, follow, pointer } = createPointer(200, 200);
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { pointer: { x: 0.5, y: -0.5 } }
    });

    const before = drawn();
    follow.personId = "ada";
    const cursor = drawn();
    const placed = cursor?.style.transform;
    const name = cursor?.textContent;
    room.patchPeerPresence("client-7", { pointer: { x: 3, y: 0 } });
    const outside = drawn();
    pointer.dispose();

    assert.equal(before, null);
    assert.equal(placed, "translate(250px,200px)");
    assert.equal(name, "Ada");
    assert.equal(outside, null);
  });

  test("removes the pointer when following stops", () => {
    const { room, follow, pointer } = createPointer(200, 200);
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: { pointer: { x: 0, y: 0 } }
    });
    follow.personId = "ada";

    follow.personId = null;
    const after = drawn();
    pointer.dispose();

    assert.equal(after, null);
  });
});
