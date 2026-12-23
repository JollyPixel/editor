// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PeerStrokePixel } from "#src/types.ts";
import {
  createCanvas,
  readCells,
  type TestCanvas
} from "./helpers/canvas.ts";
import {
  GREEN,
  RED,
  TRANSPARENT
} from "./helpers/colors.ts";

// CONSTANTS
const kBlended = { r: 255, g: 127, b: 127, a: 255 };
const kRow = "1,1 2,1 3,1 4,1 5,1";

function createLineCanvas() {
  const created = createCanvas({
    brush: { color: "#ff0000", secondaryColor: "#00ff00" }
  });

  return {
    ...created,
    drawn: () => created.commands.splice(0).map(readCells),
    lastColor: () => {
      const command = created.commands.at(-1);

      return command?.action === "stroke" ? command.metadata.color : null;
    }
  };
}

function countLines(
  overlay: Element
): number {
  return overlay.querySelectorAll("line[visibility=visible]").length;
}

describe("PixelArtCanvas line", () => {
  test("runs from the last click to the next, chaining while the key is held", () => {
    const { manager, drag, move, press, release, drawn } = createLineCanvas();
    drag([1, 1], [2, 1]);
    move([3, 1]);
    manager.shortcuts.lineHeld = true;
    assert.equal(manager.shortcuts.lineHeld, true);
    move([4, 1]);
    manager.shortcuts.lineHeld = false;
    move([4, 2]);
    manager.shortcuts.lineHeld = true;
    press([5, 1]);
    move([7, 1]);
    release();
    assert.deepEqual(drawn(), ["1,1 2,1", kRow]);
    press([-1, 3]);
    release();
    drag([5, 3]);
    assert.deepEqual(drawn(), ["5,1 5,2 5,3"]);
    manager.shortcuts.lineHeld = false;
    drag([7, 7]);
    assert.deepEqual(drawn(), ["7,7"]);
  });

  test("starts at the first cursor position when nothing was clicked", () => {
    const { manager, move, drag, drawn } = createLineCanvas();
    manager.shortcuts.lineHeld = true;
    move([1, 1], [3, 1]);
    manager.shortcuts.lineHeld = false;
    move([4, 1]);
    manager.shortcuts.lineHeld = true;
    drag([5, 1]);
    assert.deepEqual(drawn(), [kRow]);
    drag([5, 1]);
    assert.deepEqual(drawn(), ["5,1"]);
  });

  test("the key pressed mid-stroke records it, then draws a line on release", () => {
    for (const [button, color] of [[0, RED], [2, GREEN]] as const) {
      const { manager, press, move, release, drawn, lastColor } = createLineCanvas();
      press([1, 1], button);
      move([2, 1]);
      manager.shortcuts.lineHeld = true;
      assert.deepEqual(lastColor(), color);
      assert.deepEqual(drawn(), ["1,1 2,1"]);
      move([5, 1]);
      release();
      assert.deepEqual(lastColor(), color);
      assert.deepEqual(drawn(), [kRow]);
      press([1, 3]);
      assert.deepEqual(drawn(), ["1,1 1,2 1,3"]);
    }
  });

  test("uses the color of the clicked button, blended, or erases", () => {
    const { manager, commands, drag, move, press, release, drawn, lastColor } = createLineCanvas();
    drag([1, 1]);
    manager.mode = "erase";
    manager.shortcuts.lineHeld = true;
    drag([3, 1]);
    assert.deepEqual(lastColor(), TRANSPARENT);
    assert.deepEqual(drawn(), ["1,1", "1,1 2,1 3,1"]);
    manager.shortcuts.lineHeld = false;
    manager.mode = "paint";
    move([4, 1]);
    manager.shortcuts.lineHeld = true;
    press([3, 3], 2);
    release();
    assert.deepEqual(lastColor(), GREEN);
    assert.deepEqual(drawn(), ["3,1 3,2 3,3"]);
    manager.brush.primary.opacity = 128 / 255;
    drag([5, 3]);
    assert.deepEqual(commands.at(-1)?.metadata, {
      positions: [{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }],
      colors: [{ ...GREEN, r: 128, g: 127 }, kBlended, kBlended]
    });
  });

  test("its anchor outlives other clicks, but not a new texture", () => {
    const cases: [string, (canvas: TestCanvas) => void, string][] = [
      ["pick", ({ manager, drag }) => {
        manager.tools.brush.pickArmed = true;
        drag([3, 1]);
      }, kRow],
      ["pan", ({ manager, press, release }) => {
        manager.shortcuts.panHeld = true;
        press([3, 1]);
        release();
        manager.shortcuts.panHeld = false;
      }, kRow],
      ["select", ({ manager, drag }) => {
        manager.mode = "select";
        drag([3, 1]);
        manager.mode = "paint";
      }, kRow],
      ["outside", ({ drag }) => drag([-1, -1]), kRow],
      ["blur", () => window.dispatchEvent(new Event("blur")), kRow],
      ["resize", ({ manager }) => {
        manager.textureSize = { x: 8, y: 8 };
      }, "4,1 5,1"],
      ["replace", ({ manager }) => manager.clearTexture(), "4,1 5,1"]
    ];
    for (const [name, interact, expected] of cases) {
      const canvas = createLineCanvas();
      const { manager, drag, move, drawn } = canvas;
      drag([1, 1]);
      interact(canvas);
      move([4, 1]);
      manager.shortcuts.lineHeld = true;
      drag([5, 1]);
      assert.equal(drawn().at(-1), expected, name);
    }
  });

  test("releasing the key, a mode change, a blur or a new texture cancels it", () => {
    const cases: [string, (canvas: TestCanvas) => void][] = [
      ["release", ({ manager }) => {
        manager.shortcuts.lineHeld = false;
      }],
      ["mode", ({ manager }) => {
        manager.mode = "move";
        manager.mode = "paint";
      }],
      ["blur", () => window.dispatchEvent(new Event("blur"))],
      ["resize", ({ manager }) => {
        manager.textureSize = { x: 8, y: 8 };
      }]
    ];
    for (const [name, cancel] of cases) {
      const canvas = createLineCanvas();
      const { manager, overlay, commands, move, release, drag, drawn } = canvas;
      const progress: PeerStrokePixel[][] = [];
      manager.onStrokeProgress = (pixels) => progress.push(pixels);
      move([1, 1]);
      manager.shortcuts.lineHeld = true;
      move([4, 1]);
      assert.deepEqual([progress.at(-1)?.length, countLines(overlay)], [4, 2], name);
      cancel(canvas);
      assert.deepEqual([progress.at(-1), countLines(overlay)], [[], 0], name);
      commands.length = 0;
      release();
      drag([4, 3]);
      assert.deepEqual(drawn(), ["4,3"], name);
    }
  });
});
