// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandHistory } from "@jolly-pixel/history";
import {
  PixelDocument,
  type PixelArtCanvas,
  type SelectionRect
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { registerPixelHistory } from "#src/history/pixelHistoryRegistration.ts";
import {
  SharedPixelHistory,
  StandalonePixelHistory
} from "#src/history/PixelCanvasHistory.ts";
import {
  createPixelArtCanvas,
  drag
} from "../helpers/canvas.ts";
import { readPixel } from "../fixtures/canvas.ts";

// CONSTANTS
const kBlack = [0, 0, 0, 255];
const kWhite = [255, 255, 255, 255];

function selectedRect(
  canvas: PixelArtCanvas
): SelectionRect | null {
  const presence = canvas.selectionPresence?.toJSON();

  return presence?.phase === "selected" ? presence.rect : null;
}

function sharedCanvas() {
  const history = new CommandHistory<"build" | "animate">();
  const document = new PixelDocument({ size: { x: 8, y: 8 } });
  registerPixelHistory(history, document, { scope: "build" });
  const { manager, canvas } = createPixelArtCanvas({
    document,
    zoom: { default: 4 },
    history: new SharedPixelHistory(history, "build")
  });
  manager.commitPixels([
    { x: 2, y: 2 },
    { x: 3, y: 2 },
    { x: 2, y: 3 },
    { x: 3, y: 3 }
  ]);
  manager.mode = "select";
  drag(canvas, [92, 92], [96, 96]);
  drag(canvas, [95, 95], [103, 103]);

  return {
    history,
    document,
    manager
  };
}

describe("SharedPixelHistory", () => {
  test("files edits in the owner's scope; an undo there restores the selection after the pixels", () => {
    const { history, manager } = sharedCanvas();
    const before = { x: 2, y: 2, width: 2, height: 2 };
    const after = { x: 4, y: 4, width: 2, height: 2 };

    assert.equal(history.state("build").undoCount, 2);
    assert.equal(history.state("animate").undoCount, 0);
    assert.deepEqual(selectedRect(manager), after);

    assert.equal(history.undo("build"), true);
    assert.deepEqual(readPixel(manager.texture, before, 8), kBlack);
    assert.deepEqual(selectedRect(manager), before);

    assert.equal(history.redo("build"), true);
    assert.deepEqual(readPixel(manager.texture, after, 8), kBlack);
    assert.deepEqual(selectedRect(manager), after);

    manager.destroy();
  });

  test("a closed canvas refuses its selection steps and leaves the pixel steps to the owner", () => {
    const { history, document, manager } = sharedCanvas();
    manager.destroy();

    assert.equal(history.undo("build"), true);
    assert.deepEqual(history.state("build").refused.map(({ refused }) => refused.reason), ["closed"]);
    assert.deepEqual(document.buffer.samplePixel(2, 2), kWhite);
  });
});

describe("StandalonePixelHistory", () => {
  test("keeps one history per document, across instances and closed canvases", () => {
    const history = new StandalonePixelHistory();
    const document = new PixelDocument({ size: { x: 4, y: 4 } });
    const first = createPixelArtCanvas({ document, history });
    const elsewhere = createPixelArtCanvas({
      document: new PixelDocument({ size: { x: 4, y: 4 } }),
      history
    });
    const second = createPixelArtCanvas({
      document,
      history: new StandalonePixelHistory()
    });
    first.manager.commitPixels([{ x: 3, y: 3 }]);
    first.manager.commitPixels([{ x: 0, y: 0 }]);

    assert.equal(elsewhere.manager.canUndo(), false);
    assert.equal(second.manager.undo(), true);
    assert.deepEqual(document.buffer.samplePixel(0, 0), kWhite);
    assert.equal(first.manager.canRedo(), true);

    first.manager.destroy();
    second.manager.destroy();
    const later = createPixelArtCanvas({ document, history });
    assert.equal(later.manager.undo(), true);
    assert.deepEqual(document.buffer.samplePixel(3, 3), kWhite);
    assert.equal(later.manager.canUndo(), false);
  });

  test("keeps 10 steps by default", () => {
    for (const [limit, steps] of [[undefined, 10], [2, 2]]) {
      const { manager } = createPixelArtCanvas({
        history: new StandalonePixelHistory({ limit })
      });
      for (let x = 0; x < 12; x++) {
        manager.commitPixels([{ x: x % 8, y: Math.floor(x / 8) }]);
      }
      let undone = 0;
      while (manager.undo()) {
        undone++;
      }
      assert.equal(undone, steps);
    }
  });
});
