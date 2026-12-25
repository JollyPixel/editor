// Import Node.js Dependencies
import {
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PixelSyncClient } from "#src/network/sync/PixelSyncClient.ts";
import { UVGhostSync } from "#src/network/presence/UVGhostSync.ts";
import { freeRegion } from "../../fixtures/commands.ts";
import {
  createPixelArtCanvas,
  drag,
  mouseEvent
} from "../../helpers/canvas.ts";
import { nextFrame } from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

// CONSTANTS
const kRegion = freeRegion("r1");

function openCanvas(
  t: TestContext,
  clientId: string
) {
  const room = new MockRoom({ clientId });
  const { manager, canvas, children } = createPixelArtCanvas({
    zoom: { default: 4 },
    uv: { resizable: true }
  });
  manager.mode = "uv";
  manager.uv.restore(kRegion);
  manager.uv.move("r1", { x: 0, y: 0, width: 2, height: 2 });
  manager.uv.select("r1", "front");
  const syncs = [
    new UVGhostSync({ room, canvas: manager, color: () => "#ff0000" }),
    new PixelSyncClient({ room, document: manager.document })
  ];
  t.after(() => {
    for (const sync of syncs) {
      sync.destroy();
    }
    manager.destroy();
  });

  return {
    room,
    manager,
    canvas,
    width: () => manager.uv.get("r1")?.slotRect("front").width,
    handles: () => children
      .flatMap((child) => [...child.querySelectorAll("[part='uv-resize-handle']")])
      .map((handle) => Number(handle.getAttribute("x")))
  };
}

for (const ending of ["cancel", "commit", "disconnect"] as const) {
  test(`a region a peer resizes cannot be resized until ${ending}`, async(t) => {
    const owner = openCanvas(t, "A");
    const peer = openCanvas(t, "B");
    async function relayFrame(): Promise<void> {
      await nextFrame();
      for (const patch of owner.room.presencePatches.splice(0)) {
        peer.room.presents("A", patch);
      }
    }
    const before = peer.handles();
    assert.equal(before.length, 4);

    owner.canvas.dispatchEvent(mouseEvent("mousedown", 92, 92));
    await relayFrame();
    assert.deepEqual(peer.handles(), []);
    owner.canvas.dispatchEvent(mouseEvent("mousemove", 100, 96));
    await relayFrame();
    drag(peer.canvas, [91, 91], [96, 96]);
    assert.equal(peer.width(), 2);
    assert.deepEqual(peer.room.sent, []);

    if (ending === "disconnect") {
      peer.room.seedPeer("A");
      peer.room.removePeer("A");
    }
    else if (ending === "cancel") {
      owner.manager.mode = "paint";
      await relayFrame();
    }
    else {
      owner.canvas.dispatchEvent(mouseEvent("mouseup", 100, 96));
      assert.equal(owner.room.sent.length, 1);
      peer.room.deliverCommand(owner.room.sent[0]);
      await relayFrame();
      assert.deepEqual(peer.manager.uv.get("r1")?.toJSON(), owner.manager.uv.get("r1")?.toJSON());
    }
    const grown = ending === "commit" ? 2 : 0;
    assert.equal(peer.width(), 2 + grown);
    assert.deepEqual(peer.handles(), before.map((x) => (x === Math.max(...before) ? x + (grown * 4) : x)));
  });
}
