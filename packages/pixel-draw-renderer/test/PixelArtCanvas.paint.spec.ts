// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PeerStrokePixel } from "#src/types.ts";
import {
  createCanvas,
  readCells
} from "./helpers/canvas.ts";
import {
  BLACK,
  BLUE,
  GREEN,
  RED,
  rgba,
  TRANSPARENT,
  WHITE
} from "./helpers/colors.ts";
import {
  pressControl,
  wheel
} from "./helpers/events.ts";

// CONSTANTS
const kBrush = {
  color: "#ff0000",
  secondaryColor: "#00ff00"
};

describe("PixelArtCanvas strokes", () => {
  test("a drag paints each pixel once, in the color of its button when it started", () => {
    for (const [button, color] of [[0, RED], [2, GREEN]] as const) {
      const { manager, commands, press, move, release, cells } = createCanvas({ brush: kBrush });
      const progress: PeerStrokePixel[][] = [];
      manager.onStrokeProgress = (pixels) => progress.push(pixels);
      assert.equal(typeof manager.onStrokeProgress, "function");
      press([1, 1], button);
      manager.brush.swapColors();
      move([2, 1], [1, 1]);
      release();
      move([5, 5]);

      const first = { x: 1, y: 1, color };
      const second = { x: 2, y: 1, color };
      assert.deepEqual(progress, [[first], [first, second], [first, second], []]);
      assert.deepEqual(commands, [
        { action: "stroke", metadata: { positions: [{ x: 1, y: 1 }, { x: 2, y: 1 }], color } }
      ]);
      assert.equal(cells(color), "1,1 2,1");
      manager.undo();
      assert.equal(cells(color), "");
      manager.redo();
      assert.equal(cells(color), "1,1 2,1");
    }
  });

  test("a translucent drag blends each pixel once with what it covers", () => {
    const { manager, commands, drag, paint, cells } = createCanvas({
      texture: { defaultColor: "#0000ff" },
      brush: kBrush
    });
    paint(RED, [2, 1]);
    manager.brush.primary.opacity = 128 / 255;
    drag([1, 1], [2, 1], [1, 1]);
    assert.equal(cells({ r: 128, g: 0, b: 127, a: 255 }), "1,1");
    assert.equal(cells(RED), "2,1");
    assert.equal(commands.at(-1)?.action, "select-edit");
    manager.undo();
    assert.equal(cells(BLUE).split(" ").length, 63);
  });

  test("erase mode clears the brush footprint with either button", () => {
    const cases = [
      [0, undefined, TRANSPARENT],
      [2, undefined, TRANSPARENT],
      [0, "#0000ff", BLUE]
    ] as const;
    for (const [button, eraseColor, expected] of cases) {
      const { manager, press, release, cells } = createCanvas({
        defaultMode: "erase",
        brush: { ...kBrush, size: 2, eraseColor }
      });
      press([2, 2], button);
      release();
      assert.equal(cells(expected), "1,1 2,1 1,2 2,2");
      manager.mode = "paint";
      press([6, 6]);
      release();
      assert.equal(cells(RED), "5,5 6,5 5,6 6,6");
    }
  });

  test("a mode change records the stroke and ignores the rest of the drag", () => {
    const { manager, commands, press, move, release } = createCanvas();
    press([1, 1]);
    manager.mode = "erase";
    move([4, 1]);
    release();
    assert.deepEqual(commands.map(readCells), ["1,1"]);
  });
});

describe("PixelArtCanvas color picking", () => {
  function createPicker(
    defaultMode: "paint" | "fill" | "erase" = "paint"
  ) {
    const created = createCanvas({
      defaultMode,
      texture: { defaultColor: "#12345680" },
      brush: kBrush
    });
    const picked: unknown[] = [];
    created.canvas.addEventListener("colorpicked", (event) => picked.push((event as CustomEvent).detail));

    return {
      ...created,
      picked,
      colors: () => [
        created.manager.brush.primary.asString("hex"),
        created.manager.brush.secondary.asString("hex")
      ]
    };
  }

  test("an armed click samples into the color of its button, once", () => {
    const { manager, commands, press, release, picked, colors } = createPicker();
    const opacity = 128 / 255;
    manager.tools.brush.pickArmed = true;
    press([-1, 0]);
    release();
    assert.deepEqual([picked, manager.tools.brush.pickArmed], [[], true]);
    press([4, 4], 2);
    release();
    assert.deepEqual(picked, [{ hex: "#123456", opacity, slot: "secondary" }]);
    assert.deepEqual(colors(), ["#ff0000", "#123456"]);
    assert.equal(manager.tools.brush.pickArmed, false);
    assert.equal(commands.length, 0);

    manager.tools.brush.pickArmed = true;
    manager.mode = "fill";
    assert.equal(manager.tools.brush.pickArmed, false);
  });

  test("ctrl+right-click samples the primary color without painting", () => {
    const { commands, press, move, release, picked, colors } = createPicker();
    press([4, 4], 2, { ctrlKey: true });
    move([5, 4]);
    release();
    assert.deepEqual(picked.length, 1);
    assert.deepEqual(colors(), ["#123456", "#00ff00"]);
    assert.equal(commands.length, 0);
  });

  test("tools.brush.pick samples in any mode, and returns null outside the texture", () => {
    const { manager, colors } = createPicker();
    manager.mode = "select";
    for (const [x, y] of [[-1, 0], [0, -1], [8, 0], [0, 8]]) {
      assert.equal(manager.tools.brush.pick(x, y), null);
    }
    assert.deepEqual(colors(), ["#ff0000", "#00ff00"]);
    assert.deepEqual(manager.tools.brush.pick(7, 7), { r: 0x12, g: 0x34, b: 0x56, a: 128 });
    assert.deepEqual(colors(), ["#123456", "#00ff00"]);
  });

  test("holding the pick key samples every click in paint and fill, not in erase", () => {
    for (const mode of ["paint", "fill"] as const) {
      const { manager, commands, press, release, colors } = createPicker("erase");
      manager.shortcuts.pickHeld = true;
      press([4, 4]);
      release();
      assert.equal(commands.splice(0).length, 1);

      manager.mode = mode;
      for (const button of [0, 2]) {
        press([2, 2], button);
        release();
      }
      assert.deepEqual(colors(), ["#123456", "#123456"]);
      assert.deepEqual([commands.length, manager.mode], [0, mode]);

      window.dispatchEvent(new Event("blur"));
      assert.equal(manager.shortcuts.pickHeld, false);
      manager.brush.primary.set("#ff0000", 1);
      press([2, 2]);
      release();
      assert.equal(commands.length, 1);
    }
  });
});

describe("PixelArtCanvas brush highlight", () => {
  function createHighlighted() {
    const created = createCanvas({ brush: { size: 5, maxSize: 6 } });
    const group = created.overlay.querySelector("g[data-overlay='brush-highlight']");

    return {
      ...created,
      highlight: () => (group?.getAttribute("visibility") === "visible" ?
        Number(group.getAttribute("transform")?.match(/scale\((\d+)\)/)?.[1]) / 16 :
        null)
    };
  }

  test("covers the brush, or one pixel when filling or picking", () => {
    const { manager, move, highlight } = createHighlighted();
    move([4, 4]);
    assert.equal(highlight(), 5);
    manager.shortcuts.pickHeld = true;
    assert.equal(highlight(), 1);
    manager.shortcuts.pickHeld = false;
    assert.equal(highlight(), 5);
    manager.tools.brush.pickArmed = true;
    move([4, 5]);
    assert.equal(highlight(), 1);
    manager.mode = "fill";
    assert.equal(highlight(), 1);
    manager.mode = "move";
    assert.equal(highlight(), null);
    manager.mode = "paint";
    assert.equal(highlight(), 5);
    manager.shortcuts.panHeld = true;
    assert.equal(highlight(), null);
    manager.shortcuts.panHeld = false;
    assert.equal(highlight(), 5);
  });

  test("ctrl+wheel resizes the brush by one, but zooms while filling or panning", () => {
    for (const mode of ["paint", "erase"] as const) {
      const { manager, canvas, move, highlight } = createHighlighted();
      manager.mode = mode;
      move([4, 4]);
      pressControl();
      canvas.dispatchEvent(wheel({ deltaY: -100, ctrlKey: true }));
      assert.deepEqual([manager.brush.size, highlight()], [6, 6]);
      canvas.dispatchEvent(wheel({ deltaY: 300, ctrlKey: true }));
      assert.deepEqual([manager.brush.size, manager.zoom.value], [5, 16]);

      manager.shortcuts.panHeld = true;
      canvas.dispatchEvent(wheel({ deltaY: 100, ctrlKey: true }));
      const { value } = manager.zoom;
      assert.ok(value < 16);
      manager.shortcuts.panHeld = false;
      manager.mode = "fill";
      canvas.dispatchEvent(wheel({ deltaY: 100, ctrlKey: true }));
      assert.ok(manager.zoom.value < value);
      assert.equal(manager.brush.size, 5);
    }
  });
});

test("commitPixels paints one command with either brush color, and nothing without pixels", () => {
  const { manager, commands, cells } = createCanvas({ brush: kBrush });
  manager.commitPixels([]);
  assert.equal(commands.length, 0);
  manager.commitPixels([{ x: 1, y: 1 }]);
  manager.commitPixels([{ x: 2, y: 1 }, { x: 3, y: 1 }], "secondary");
  assert.deepEqual([cells(RED), cells(GREEN), cells(BLACK)], ["1,1", "2,1 3,1", ""]);
  assert.deepEqual(commands.map(readCells), ["1,1", "2,1 3,1"]);
  assert.deepEqual([...manager.texture.subarray(0, 4)], rgba(WHITE));
});
