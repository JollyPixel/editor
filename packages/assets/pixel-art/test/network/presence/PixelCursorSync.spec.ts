// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Vec2 } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  PixelCursorSync,
  type PixelCursorSyncOptions
} from "#src/network/presence/PixelCursorSync.ts";
import { asCanvas } from "../../helpers/canvas.ts";
import {
  mockGhostLayer,
  readCalls
} from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

interface PeerCursorState {
  pos: Vec2 | null;
  color: string;
  label?: string;
}

function setup(
  options: Partial<PixelCursorSyncOptions> = {}
) {
  const cursors = mockGhostLayer<PeerCursorState>();
  const previous = mock.fn<(pos: Vec2 | null) => void>();
  const host = {
    onCursorMove: previous as (pos: Vec2 | null) => void,
    peerPresence: { cursors }
  };
  const room = new MockRoom();
  room.seedPeer("peer-B", {
    profile: { username: "Bob", tint: "#123456" },
    presence: { cursor: { x: 3, y: 4 } }
  });
  const sync = new PixelCursorSync({
    room,
    canvas: asCanvas(host),
    color: (clientId, profile) => `${clientId} ${String(profile.tint)}`,
    ...options
  });

  return {
    room,
    host,
    previous,
    cursors,
    sync
  };
}

describe("PixelCursorSync", () => {
  test("publishes local moves once per position, after the listener it found", () => {
    const { room, host, previous, sync } = setup();
    const moves = [{ x: 5, y: 6 }, { x: 5, y: 6 }, null];
    for (const pos of moves) {
      host.onCursorMove(pos);
    }

    assert.deepEqual(room.presencePatches, [{ cursor: { x: 5, y: 6 } }, { cursor: null }]);
    assert.deepEqual(readCalls(previous), moves.map((pos) => [pos]));
    sync.destroy();
    assert.equal(host.onCursorMove, previous);
  });

  test("draws the cursor of a peer already there, moving or joining, and removes it on leave", () => {
    const { room, cursors } = setup();
    const bob = { color: "peer-B #123456", label: "Bob" };
    room.presents("peer-B", { cursor: { x: 1, y: 2 } });
    room.presents("peer-B", { cursor: null });
    room.presents("peer-B", { somethingElse: true });
    room.addPeer("peer-C", {
      profile: { username: "Cara", tint: "red" },
      presence: { cursor: { x: 7, y: 8 } }
    });

    assert.deepEqual(readCalls(cursors.set), [
      ["peer-B", { ...bob, pos: { x: 3, y: 4 } }],
      ["peer-B", { ...bob, pos: { x: 1, y: 2 } }],
      ["peer-B", { ...bob, pos: null }],
      ["peer-C", { color: "peer-C red", label: "Cara", pos: { x: 7, y: 8 } }]
    ]);
    room.removePeer("peer-B");
    room.presents("peer-C", { cursor: "invalid" });
    assert.deepEqual(readCalls(cursors.remove), [["peer-B"], ["peer-C"]]);
  });

  test("names a peer with the label option", () => {
    const { cursors } = setup({ label: (clientId, profile) => `${clientId}/${String(profile.username)}` });

    assert.equal(readCalls(cursors.set)[0][1].label, "peer-B/Bob");
  });

  test("destroy removes the cursors and only its own room listeners", () => {
    const { room, cursors, sync } = setup();
    const joined = mock.fn();
    room.on("peer-joined", joined);
    sync.destroy();
    room.addPeer("peer-C", { presence: { cursor: { x: 0, y: 0 } } });

    assert.deepEqual(readCalls(cursors.remove), [["peer-B"]]);
    assert.equal(cursors.set.mock.callCount(), 1);
    assert.equal(joined.mock.callCount(), 1);
  });
});
