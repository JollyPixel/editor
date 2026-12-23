// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CanvasBuffer } from "#src/buffer/CanvasBuffer.ts";
import {
  PeerFloatingSelections,
  type PeerFloatingSelectionState
} from "#src/rendering/presence/PeerFloatingSelections.ts";
import { PeerStrokes } from "#src/rendering/presence/PeerStrokes.ts";
import { SelectionEraseColor } from "#src/selection/SelectionEraseColor.ts";
import type { RGBA8 } from "#src/types.ts";
import {
  canvasPixels,
  context2d,
  readPixel
} from "../../fixtures/canvas.ts";
import { makeCanvas } from "../../helpers/dom.ts";
import {
  BLUE,
  ERASE_COLOR,
  GREEN,
  RED,
  rgba,
  WHITE
} from "../../helpers/colors.ts";
import { makeRect } from "../../helpers/uv/map.ts";

// CONSTANTS
const kState: PeerFloatingSelectionState = {
  sourceRect: makeRect(0, 0, 2, 1),
  liveRect: makeRect(3, 0, 2, 1),
  mask: [true, true],
  blankSource: false
};

function drawRow(
  layer: Pick<PeerStrokes, "draw">
): number[][] {
  const canvas = makeCanvas(5);
  const context = context2d(canvas);
  context.fillStyle = "#0f0";
  context.fillRect(0, 0, 5, 1);
  layer.draw(context);
  const pixels = canvasPixels(canvas);

  return Array.from({ length: 5 }, (_, x) => readPixel(pixels, { x, y: 0 }, 5));
}

function createFloating() {
  const buffer = new CanvasBuffer({ size: { x: 8, y: 8 }, maxSize: 32 });
  buffer.drawPixels([{ x: 0, y: 0 }], RED);
  buffer.drawPixels([{ x: 1, y: 0 }], BLUE);

  return {
    buffer,
    peers: new PeerFloatingSelections(buffer, new SelectionEraseColor(ERASE_COLOR))
  };
}

test("PeerStrokes draws the latest pixels of each peer until a commit covers one", () => {
  const strokes = new PeerStrokes();
  let changes = 0;
  strokes.on("changed", () => changes++);
  const untouched = Array.from({ length: 5 }, () => rgba(GREEN));

  strokes.remove("a");
  assert.deepEqual([changes, strokes.isActive], [0, false]);
  strokes.set("a", [{ x: 4, y: 0, color: RED }]);
  strokes.set("a", [{ x: 0, y: 0, color: RED }, { x: 1, y: 0, color: WHITE }]);
  strokes.set("b", [{ x: 3, y: 0, color: BLUE }]);
  assert.deepEqual([changes, strokes.isActive], [3, true]);
  assert.deepEqual(drawRow(strokes), [RED, WHITE, GREEN, BLUE, GREEN].map(rgba));

  strokes.removeOverlapping([]);
  strokes.removeOverlapping([{ x: 2, y: 0 }]);
  assert.equal(changes, 3);
  strokes.removeOverlapping([{ x: 1, y: 0 }]);
  assert.deepEqual(drawRow(strokes), [GREEN, GREEN, GREEN, BLUE, GREEN].map(rgba));
  strokes.clearAll();
  assert.deepEqual([changes, strokes.isActive], [5, false]);
  assert.deepEqual(drawRow(strokes), untouched);
});

describe("PeerFloatingSelections", () => {
  test("draws the sampled or received pixels at the live rect, cut by the mask", () => {
    const cases: [string, Partial<PeerFloatingSelectionState>, RGBA8[]][] = [
      ["sampled", {}, [GREEN, GREEN, GREEN, RED, BLUE]],
      ["blanked", { blankSource: true }, [ERASE_COLOR, ERASE_COLOR, GREEN, RED, BLUE]],
      ["masked", { blankSource: true, mask: [true, false] }, [ERASE_COLOR, GREEN, GREEN, RED, GREEN]],
      ["received", { pixels: [WHITE, RED], eraseColor: BLUE, blankSource: true }, [
        BLUE,
        BLUE,
        GREEN,
        WHITE,
        RED
      ]]
    ];
    for (const [name, state, expected] of cases) {
      const { peers } = createFloating();
      peers.set("a", { ...kState, ...state });
      assert.deepEqual(drawRow(peers), expected.map(rgba), name);
    }
  });

  test("samples again only when the source, mask, colors or pixels change", () => {
    const received = { ...kState, pixels: [RED, RED], eraseColor: ERASE_COLOR };
    const cases: [string, PeerFloatingSelectionState, Partial<PeerFloatingSelectionState>, RGBA8[]][] = [
      ["same source", kState, { liveRect: makeRect(2, 0, 2, 1) }, [GREEN, GREEN, RED, BLUE, GREEN]],
      ["same received pixels", received, { pixels: [{ ...RED }, { ...RED }], blankSource: true }, [
        ERASE_COLOR,
        ERASE_COLOR,
        GREEN,
        RED,
        RED
      ]],
      ["source", kState, { sourceRect: makeRect(1, 0, 2, 1) }, [GREEN, GREEN, GREEN, WHITE, GREEN]],
      ["mask", kState, { mask: [false, true] }, [GREEN, GREEN, GREEN, GREEN, WHITE]],
      ["pixels", received, { pixels: [RED, BLUE] }, [GREEN, GREEN, GREEN, RED, BLUE]],
      ["erase color", received, { eraseColor: BLUE, blankSource: true }, [BLUE, BLUE, GREEN, RED, RED]]
    ];
    for (const [name, first, next, expected] of cases) {
      const { buffer, peers } = createFloating();
      peers.set("a", first);
      buffer.drawPixels([{ x: 0, y: 0 }, { x: 1, y: 0 }], WHITE);
      buffer.drawPixels([{ x: 2, y: 0 }], GREEN);
      peers.set("a", { ...first, ...next });
      assert.deepEqual(drawRow(peers), expected.map(rgba), name);
    }
  });

  test("a commit on the selected source or live pixels removes the peer", () => {
    for (const [x, removed] of [[0, true], [1, false], [2, false], [3, true], [4, false]] as const) {
      const { peers } = createFloating();
      peers.set("a", { ...kState, mask: [true, false] });
      peers.removeOverlapping([]);
      peers.removeOverlapping([{ x, y: 0 }]);
      assert.equal(peers.isActive, !removed, `${x}`);
    }
  });

  test("a removed or destroyed peer is no longer drawn", () => {
    const { peers } = createFloating();
    peers.set("a", kState);
    peers.set("b", { ...kState, liveRect: makeRect(2, 0, 2, 1) });
    peers.remove("b");
    assert.deepEqual(drawRow(peers), [GREEN, GREEN, GREEN, RED, BLUE].map(rgba));
    peers.destroy();
    assert.equal(peers.isActive, false);
    assert.deepEqual(drawRow(peers), Array.from({ length: 5 }, () => rgba(GREEN)));
  });
});
