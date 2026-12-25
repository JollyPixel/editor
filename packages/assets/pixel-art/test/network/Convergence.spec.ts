// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { LiveAssetSession } from "@jolly-pixel/asset-server/testing";
import type { RGBA8 } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { StandalonePixelHistory } from "#src/history/PixelCanvasHistory.ts";
import { pixelArtAssetKind } from "#src/index.ts";
import { PixelSyncClient } from "#src/network/sync/PixelSyncClient.ts";
import type { PixelArtRoom } from "#src/network/protocol/types.ts";
import {
  BLUE,
  RED
} from "../fixtures/commands.ts";
import {
  createPixelArtCanvas,
  drag
} from "../helpers/canvas.ts";

// CONSTANTS
const kPixel = { x: 1, y: 1 };
const kWhite = [255, 255, 255, 255];
const kRedBytes = [255, 0, 0, 255];
const kBlueBytes = [0, 0, 255, 255];

async function setup(
  t: TestContext
) {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const { manager, canvas } = createPixelArtCanvas({
    zoom: { default: 4 },
    history: new StandalonePixelHistory()
  });
  const { document } = manager;
  const session = new LiveAssetSession(pixelArtAssetKind({ defaultSize: { x: 8, y: 8 } }), {
    syncDocument(room: PixelArtRoom) {
      const sync = new PixelSyncClient({ room, document });

      return {
        document,
        ready: sync.whenReady(),
        dispose: () => sync.destroy()
      };
    }
  });
  t.after(() => {
    session.dispose();
    manager.destroy();
  });
  const author = await session.join("author");

  return {
    session,
    room: author.room,
    manager,
    canvas,
    paint: (color: RGBA8 = RED) => document.paintPixels([kPixel], color),
    flush: () => session.upload(author),
    deliver: () => session.deliver(author).map(({ type }) => type),
    peerPaints: (timestamp: number) => session.send("peer", {
      action: "stroke",
      metadata: { color: BLUE, positions: [kPixel] }
    }, { timestamp }),
    pixels: ({ x, y } = kPixel) => [
      document.buffer.samplePixel(x, y),
      session.state.document.buffer.samplePixel(x, y)
    ]
  };
}

describe("pixel-art convergence", () => {
  test("the stroke the server receives last wins, whatever the clocks say", async(t) => {
    const { paint, flush, deliver, peerPaints, pixels } = await setup(t);
    t.mock.timers.setTime(1_000_000 - 120_000);
    paint();
    await peerPaints(1_000_000);
    await flush();
    deliver();
    assert.deepEqual(pixels(), [kRedBytes, kRedBytes]);

    await peerPaints(1);
    deliver();
    assert.deepEqual(pixels(), [kBlueBytes, kBlueBytes]);
  });

  test("an undo carries the version of its stroke, and overlapping strokes undo to the start", async(t) => {
    const { manager, room, paint, flush, deliver, pixels } = await setup(t);
    paint(BLUE);
    await flush();
    deliver();
    paint();
    await flush();
    manager.undo();
    manager.undo();
    assert.equal(room.sent.at(-1)?.basis, 1);
    await flush();
    deliver();

    assert.deepEqual(pixels(), [kWhite, kWhite]);
  });

  test("an undo that loses to a peer's unseen stroke is corrected without a snapshot", async(t) => {
    const { manager, paint, flush, deliver, peerPaints, pixels } = await setup(t);
    paint();
    await flush();
    deliver();
    await peerPaints(1_000_000);
    manager.undo();
    await flush();
    assert.deepEqual(pixels(), [kWhite, kBlueBytes]);

    assert.deepEqual(deliver(), ["command", "correction"]);
    assert.deepEqual(pixels(), [kBlueBytes, kBlueBytes]);
  });

  test("a palette undo after a peer's newer color is refused before it reaches the server", async(t) => {
    const { session, manager, room, flush, deliver } = await setup(t);
    manager.document.changePaletteColor(3, RED);
    await flush();
    await session.send("peer", {
      action: "palette-color-changed",
      metadata: { index: 3, color: BLUE }
    }, { timestamp: 1_000_000 });
    deliver();

    assert.equal(manager.undo(), false);
    assert.deepEqual(room.sent, []);
    for (const { palette } of [manager.document, session.state.document]) {
      assert.deepEqual(palette.colorAt(3), BLUE);
    }
  });

  test("a deleted selection and its undo both reach the server", async(t) => {
    const { manager, canvas, flush, pixels } = await setup(t);
    const at = { x: 2, y: 2 };
    manager.document.paintPixels([at], RED);
    manager.mode = "select";
    drag(canvas, [92, 92], [96, 92]);
    manager.shortcuts.delete();
    await flush();
    assert.deepEqual(pixels(at), [kWhite, kWhite]);

    manager.undo();
    await flush();
    assert.deepEqual(pixels(at), [kRedBytes, kRedBytes]);
  });
});
