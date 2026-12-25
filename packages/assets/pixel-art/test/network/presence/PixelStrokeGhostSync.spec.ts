// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  PeerStrokePixel,
  RGBA8,
  Vec2
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { PixelStrokeGhostSync } from "#src/network/presence/PixelStrokeGhostSync.ts";
import {
  BLUE,
  command,
  gray,
  packed,
  RED,
  wholeCanvasCommands
} from "../../fixtures/commands.ts";
import { asCanvas } from "../../helpers/canvas.ts";
import {
  mockGhostLayer,
  nextFrame,
  readCalls
} from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

function pixel(
  x: number,
  color = RED
): PeerStrokePixel {
  return {
    x,
    y: 0,
    color
  };
}

function frame(
  from: number,
  ...spans: [color: RGBA8, xy: number[]][]
): Record<string, unknown> {
  return {
    strokeGhost: {
      from,
      spans: spans.map(([color, xy]) => {
        return { color, xy };
      })
    }
  };
}

function setup() {
  const strokes = {
    ...mockGhostLayer<PeerStrokePixel[]>(),
    removeOverlapping: mock.fn<(positions: Vec2[]) => void>()
  };
  const previous = mock.fn<(pixels: PeerStrokePixel[]) => void>();
  const host = {
    onStrokeProgress: previous as (pixels: PeerStrokePixel[]) => void,
    peerPresence: { strokes }
  };
  const room = new MockRoom();
  room.seedPeer("seeded", { presence: frame(0, [RED, [9, 0]]) });
  const sync = new PixelStrokeGhostSync({
    room,
    canvas: asCanvas(host)
  });

  return {
    room,
    host,
    previous,
    strokes,
    sync
  };
}

describe("PixelStrokeGhostSync — local strokes", () => {
  test("each frame publishes only the pixels added since the last one, in color spans", async() => {
    const { room, host } = setup();
    const stroke = [pixel(0), pixel(1), pixel(2), pixel(3, BLUE)];
    host.onStrokeProgress(stroke.slice(0, 1));
    assert.deepEqual(room.presencePatches, []);
    await nextFrame();
    host.onStrokeProgress(stroke.slice(0, 2));
    host.onStrokeProgress(stroke);
    await nextFrame();
    host.onStrokeProgress(stroke);
    await nextFrame();

    assert.deepEqual(room.presencePatches, [
      frame(0, [RED, [0, 0]]),
      frame(1, [RED, [1, 0]], [RED, [2, 0]], [BLUE, [3, 0]])
    ]);
  });

  test("a stroke that no longer extends the last one is published whole", async() => {
    const { room, host } = setup();
    for (const stroke of [
      [pixel(0), pixel(1)],
      [pixel(0), pixel(2)],
      [pixel(0, BLUE), pixel(2)],
      [pixel(0, BLUE)]
    ]) {
      host.onStrokeProgress(stroke);
      await nextFrame();
    }
    host.onStrokeProgress([pixel(0, BLUE), pixel(1)]);
    host.onStrokeProgress([pixel(5)]);
    await nextFrame();

    assert.deepEqual(room.presencePatches, [
      frame(0, [RED, [0, 0, 1, 0]]),
      frame(0, [RED, [0, 0, 2, 0]]),
      frame(0, [BLUE, [0, 0]], [RED, [2, 0]]),
      frame(0, [BLUE, [0, 0]]),
      frame(0, [RED, [5, 0]])
    ]);
  });

  test("an empty stroke drops the queued frame and clears the ghost", async() => {
    const { room, host, previous } = setup();
    host.onStrokeProgress([pixel(1)]);
    host.onStrokeProgress([]);
    await nextFrame();
    assert.deepEqual(room.presencePatches, [{ strokeGhost: null }]);
    assert.deepEqual(readCalls(previous), [[[pixel(1)]], [[]]]);

    host.onStrokeProgress([pixel(1), pixel(2)]);
    await nextFrame();
    assert.deepEqual(room.presencePatches.at(-1), frame(0, [RED, [1, 0, 2, 0]]));
  });

  test("destroy drops the queued frame, the ghosts and its own listeners", async() => {
    const { room, host, previous, strokes, sync } = setup();
    const left = mock.fn();
    room.on("peer-left", left);
    host.onStrokeProgress([pixel(1)]);
    sync.destroy();
    room.presents("peer-B", frame(0, [RED, [1, 0]]));
    room.deliverCommand(command("resized", { size: { x: 1, y: 1 } }));
    room.removePeer("seeded");
    await nextFrame();

    assert.deepEqual(room.presencePatches, []);
    assert.equal(host.onStrokeProgress, previous);
    assert.equal(strokes.set.mock.callCount(), 1);
    assert.equal(strokes.clearAll.mock.callCount(), 1);
    assert.equal(left.mock.callCount(), 1);
  });
});

describe("PixelStrokeGhostSync — peers", () => {
  test("frames grow a peer's stroke, from the seeded one or mid-stroke, until one restarts it", () => {
    const { room, strokes } = setup();
    room.presents("seeded", frame(1, [BLUE, [1, 0]]));
    room.presents("late", frame(40, [RED, [3, 0]]));
    room.presents("seeded", frame(0, [RED, [5, 0]]));

    assert.deepEqual(
      readCalls(strokes.set).slice(1).map(([clientId, pixels]) => [clientId, pixels.length]),
      [["seeded", 2], ["late", 1], ["seeded", 1]]
    );
    assert.deepEqual(readCalls(strokes.set).map(([, pixels]) => pixels), [
      [pixel(9), pixel(1, BLUE)],
      [pixel(9), pixel(1, BLUE)],
      [pixel(3)],
      [pixel(5)]
    ]);
  });

  test("a still ghost stays until its peer clears it, sends a malformed one or leaves", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { room, strokes } = setup();
    t.mock.timers.tick(60_000);
    assert.equal(strokes.remove.mock.callCount(), 0);

    const malformed = [
      [pixel(1)],
      { from: -1, spans: [] },
      { from: 0.5, spans: [] },
      { from: 0, spans: [{ color: RED, xy: [1] }] },
      { from: 0, spans: [{ color: RED, xy: [1, 0.5] }] },
      { from: 0, spans: [{ color: "red", xy: [1, 1] }] },
      { from: 0, spans: [{ color: { ...RED, a: null }, xy: [1, 1] }] }
    ];
    for (const strokeGhost of [null, ...malformed]) {
      strokes.set.mock.resetCalls();
      strokes.remove.mock.resetCalls();
      room.presents("peer-B", frame(0, [RED, [1, 0]]));
      room.presents("peer-B", { strokeGhost });
      assert.equal(strokes.set.mock.callCount(), 1, JSON.stringify(strokeGhost));
      assert.deepEqual(readCalls(strokes.remove), [["peer-B"]], JSON.stringify(strokeGhost));
    }

    room.removePeer("seeded");
    assert.deepEqual(readCalls(strokes.remove).at(-1), ["seeded"]);
  });

  test("a stroke clears the ghosts it overlaps; a snapshot or whole-canvas command clears them all", () => {
    const { room, strokes } = setup();
    const positions = [{ x: 1, y: 2 }];
    room.deliverCommand(packed(command("stroke", { color: gray(0), positions })));
    room.deliverCommand(command("uv-region-deleted", { id: "r1" }));
    assert.deepEqual(readCalls(strokes.removeOverlapping), [[positions]]);
    assert.equal(strokes.clearAll.mock.callCount(), 0);

    for (const received of wholeCanvasCommands()) {
      room.deliverCommand(received);
    }
    room.deliverSnapshot();
    assert.equal(strokes.clearAll.mock.callCount(), 4);
    room.presents("seeded", frame(1, [RED, [4, 0]]));
    assert.deepEqual(readCalls(strokes.set).at(-1), ["seeded", [pixel(4)]]);
  });
});
