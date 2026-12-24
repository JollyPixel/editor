// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { PeerMetadata } from "@jolly-pixel/network";

// Import Internal Dependencies
import { StandalonePixelHistory } from "#src/history/PixelCanvasHistory.ts";
import { SelectionGhostSync } from "#src/network/presence/SelectionGhostSync.ts";
import {
  mockContext,
  readPixel
} from "../../fixtures/canvas.ts";
import {
  BLUE,
  command,
  gray,
  RED
} from "../../fixtures/commands.ts";
import {
  createPixelArtCanvas,
  drag,
  mouseEvent
} from "../../helpers/canvas.ts";
import { nextFrame } from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

class SelectionRoom extends MockRoom {
  readonly targets: MockRoom[] = [];

  override updatePresence(
    patch: PeerMetadata
  ): void {
    this.presence = { ...this.presence, ...patch };
    for (const target of this.targets) {
      target.seedPeer(this.clientId, { presence: this.presence });
      target.presents(this.clientId, patch);
    }
  }
}

function openCanvas(
  t: TestContext,
  room: MockRoom
) {
  const { manager, canvas, children } = createPixelArtCanvas({
    zoom: { default: 4, smoothing: 0 },
    history: new StandalonePixelHistory(),
    clipboard: null,
    select: { eraseColor: "#FF00FF" }
  });
  const sync = new SelectionGhostSync({
    room,
    canvas: manager,
    color: () => "#123456"
  });
  t.after(() => {
    sync.destroy();
    manager.destroy();
  });

  return {
    room,
    manager,
    canvas,
    sync,
    presence: manager.peerPresence,
    select: manager.tools.select,
    outline: (selector: string) => children
      .find((child) => child.tagName.toLowerCase() === "svg")
      ?.querySelector(selector)
      ?.getAttribute("d")
  };
}

function setup(
  t: TestContext
) {
  const ownerRoom = new SelectionRoom({ clientId: "owner" });
  const peer = openCanvas(t, new MockRoom({ clientId: "peer" }));
  ownerRoom.targets.push(peer.room);
  const owner = openCanvas(t, ownerRoom);
  owner.manager.document.on("command", (edit) => {
    peer.manager.document.applyRemoteCommand(edit);
    peer.room.deliverCommand({
      ...edit,
      clientId: "owner",
      seq: 1,
      timestamp: 1
    });
  });
  owner.manager.document.paintPixels([{ x: 2, y: 2 }], BLUE);
  owner.manager.document.paintPixels([{ x: 3, y: 2 }], RED);
  owner.manager.mode = "select";
  drag(owner.canvas, [92, 92], [96, 92]);

  function assertShown(
    floating = false,
    viewer = peer
  ): void {
    assert.equal(viewer.presence.selectionOutlines.isActive, true);
    assert.equal(
      viewer.outline("[data-layer=peer-selections] path"),
      owner.outline("[data-overlay=selection]")
    );
    assert.equal(viewer.presence.floatingSelections.isActive, floating);
    assert.deepEqual(peer.manager.texture, owner.manager.texture);
  }

  function assertHidden(): void {
    assert.equal(peer.presence.selectionOutlines.isActive, false);
    assert.equal(peer.presence.floatingSelections.isActive, false);
  }

  function previewPixel(
    x: number,
    y: number
  ): number[] {
    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 8;
    const context = mockContext(canvas);
    peer.presence.floatingSelections.draw(context.asRenderingContext());

    return readPixel(context.pixels, { x, y }, 8);
  }

  assertShown();

  return {
    owner,
    ownerRoom,
    peer,
    assertShown,
    assertHidden,
    previewPixel
  };
}

describe("SelectionGhostSync", () => {
  test("a still selection stays drawn until it is deselected or its texture replaced", async(t) => {
    const { owner, assertShown, assertHidden } = setup(t);
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    t.mock.timers.tick(60 * 60 * 1000);
    assertShown();
    t.mock.timers.reset();
    owner.manager.mode = "paint";
    await nextFrame();
    assertHidden();

    owner.manager.mode = "select";
    drag(owner.canvas, [92, 92], [96, 92]);
    assertShown();
    owner.manager.clearTexture();
    assertHidden();
  });

  test("a move previews the exact pixels and erase color, then keeps the final outline", async(t) => {
    const { owner, peer, assertShown, assertHidden, previewPixel } = setup(t);
    owner.canvas.dispatchEvent(mouseEvent("mousedown", 95, 95));
    owner.canvas.dispatchEvent(mouseEvent("mousemove", 95, 103));
    assert.equal(peer.presence.floatingSelections.isActive, false, "queued for the next frame");
    await nextFrame();
    assertShown(true);
    assert.deepEqual(previewPixel(2, 4), [0, 0, 255, 255]);
    assert.deepEqual(previewPixel(3, 4), [255, 0, 0, 255]);
    assert.deepEqual(previewPixel(2, 2), [255, 0, 255, 255]);

    owner.canvas.dispatchEvent(mouseEvent("mouseup", 95, 103));
    assertShown();
    peer.room.deliverCommand(command("select-edit", {
      positions: [{ x: 2, y: 4 }],
      colors: [gray(30)]
    }, { clientId: "another-peer" }));
    await nextFrame();
    assertShown();

    drag(owner.canvas, [95, 103]);
    assertShown();
    owner.canvas.dispatchEvent(mouseEvent("mousedown", 95, 103));
    owner.canvas.dispatchEvent(mouseEvent("mousemove", 95, 95));
    owner.manager.mode = "paint";
    await nextFrame();
    assertHidden();
  });

  test("a masked paste floats on the peer through its transforms, until deleted", async(t) => {
    const { owner, peer, assertShown, assertHidden, previewPixel } = setup(t);
    owner.manager.document.paintPixels([{ x: 3, y: 2 }, { x: 2, y: 3 }], BLUE);
    owner.select.shape = true;
    drag(owner.canvas, [93, 93]);
    assertShown();
    assert.deepEqual(owner.manager.selectionPresence?.toJSON(), {
      phase: "selected",
      rect: { x: 2, y: 2, width: 2, height: 2 },
      mask: [true, true, true, false]
    });

    assert.equal((await owner.manager.copySelection()).code, "copied-internal-only");
    owner.manager.mode = "paint";
    owner.canvas.dispatchEvent(mouseEvent("mousemove", 104, 104));
    assert.equal((await owner.manager.pasteClipboard()).code, "pasted");
    assertShown(true);
    owner.select.rotate();
    owner.select.flipHorizontal();
    owner.select.flipVertical();
    assertShown(true);

    const floating = owner.manager.selectionPresence?.toJSON();
    assert.ok(floating !== undefined && "liveRect" in floating);
    const { x, y, width } = floating.liveRect;
    for (const [index, selected] of floating.mask.entries()) {
      const position = [x + (index % width), y + Math.floor(index / width)] as const;
      assert.deepEqual(previewPixel(...position), selected ? [0, 0, 255, 255] : [0, 0, 0, 0]);
      assert.deepEqual(peer.manager.document.buffer.samplePixel(...position), [255, 255, 255, 255]);
    }
    owner.select.delete();
    assertHidden();
  });

  test("a deposit, a resize, transforms, a delete and history keep the right outline", async(t) => {
    const { owner, assertShown } = setup(t);
    drag(owner.canvas, [92, 92], [88, 88]);
    const edits = [
      () => owner.select.rotate(),
      () => owner.manager.undo(),
      () => owner.manager.redo(),
      () => owner.select.delete()
    ];
    for (const edit of edits) {
      edit();
      assertShown();
    }

    await owner.manager.copySelection();
    owner.manager.mode = "paint";
    owner.canvas.dispatchEvent(mouseEvent("mousemove", 104, 104));
    assert.equal((await owner.manager.pasteClipboard()).code, "pasted");
    assertShown(true);
    drag(owner.canvas, [103, 107], [107, 111]);
    assertShown();
    await nextFrame();
    assertShown();
  });

  test("late attachment, join, snapshots and reconnection replay the retained selection", (t) => {
    const { owner, ownerRoom, peer, assertShown, assertHidden } = setup(t);
    owner.sync.destroy();
    owner.sync.destroy();
    assertHidden();
    const replacement = new SelectionGhostSync({
      room: ownerRoom,
      canvas: owner.manager,
      color: () => "#123456"
    });
    t.after(() => replacement.destroy());
    assertShown();

    const lateRoom = new MockRoom({ clientId: "late" });
    lateRoom.seedPeer("owner", { presence: ownerRoom.presence });
    assertShown(false, openCanvas(t, lateRoom));

    peer.presence.selectionOutlines.clearAll();
    peer.room.deliverSnapshot();
    assertShown();

    peer.room.peers.clear();
    peer.room.emit("left");
    assertHidden();
    peer.room.seedPeer("new-owner-id", { presence: ownerRoom.presence });
    peer.room.emit("sync", { self: "peer", clientIds: ["new-owner-id"] });
    assertShown();
    peer.room.removePeer("new-owner-id");
    assertHidden();
  });

  test("a malformed payload clears the selection of its peer", (t) => {
    const { ownerRoom, peer, assertShown, assertHidden } = setup(t);
    peer.room.presents("owner", { selectionGhost: { phase: "unknown" } });
    assertHidden();
    peer.room.presents("owner", ownerRoom.presence);
    assertShown();
  });
});
