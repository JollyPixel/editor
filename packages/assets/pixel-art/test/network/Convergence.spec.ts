// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { LiveAssetRoom } from "@jolly-pixel/asset-server/testing";
import type { RGBA8 } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { StandalonePixelHistory } from "#src/history/PixelCanvasHistory.ts";
import { pixelArtAssetKind } from "#src/index.ts";
import { PixelSyncClient } from "#src/network/sync/PixelSyncClient.ts";
import type { PixelWireSnapshot } from "#src/network/protocol/types.ts";
import {
  BLUE,
  command,
  RED
} from "../fixtures/commands.ts";
import {
  createPixelArtCanvas,
  drag
} from "../helpers/canvas.ts";
import { MockRoom } from "../helpers/room.ts";

// CONSTANTS
const kPixel = { x: 1, y: 1 };
const kWhite = [255, 255, 255, 255];
const kRedBytes = [255, 0, 0, 255];
const kBlueBytes = [0, 0, 255, 255];

async function setup(
  t: TestContext
) {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const server = new LiveAssetRoom(
    pixelArtAssetKind({ defaultSize: { x: 8, y: 8 } })
  );
  const room = new MockRoom({ clientId: "author" });
  const { manager, canvas } = createPixelArtCanvas({
    zoom: { default: 4 },
    history: new StandalonePixelHistory()
  });
  const { document } = manager;
  const sync = new PixelSyncClient({ room, document });
  t.after(() => {
    sync.destroy();
    manager.destroy();
  });
  function deliver(): string[] {
    const messages = server.take<PixelWireSnapshot>("author");
    for (const message of messages) {
      room.emit("message", message);
    }

    return messages.map(({ type }) => type);
  }
  await server.connect("author");
  deliver();
  await sync.whenReady();

  return {
    server,
    room,
    manager,
    canvas,
    deliver,
    paint: (color: RGBA8 = RED) => document.paintPixels([kPixel], color),
    async flush(): Promise<void> {
      for (const sent of room.sent.splice(0)) {
        await server.receive("author", sent);
      }
    },
    peerPaints: (timestamp: number) => server.receive("peer", command("stroke", {
      color: BLUE,
      positions: [kPixel]
    }, { clientId: "peer", timestamp })),
    pixels: ({ x, y } = kPixel) => [
      document.buffer.samplePixel(x, y),
      server.state.document.buffer.samplePixel(x, y)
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
    const { server, manager, room, flush, deliver } = await setup(t);
    manager.document.changePaletteColor(3, RED);
    await flush();
    await server.receive("peer", command("palette-color-changed", { index: 3, color: BLUE }, {
      clientId: "peer",
      timestamp: 1_000_000
    }));
    deliver();

    assert.equal(manager.undo(), false);
    assert.deepEqual(room.sent, []);
    for (const { palette } of [manager.document, server.state.document]) {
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
