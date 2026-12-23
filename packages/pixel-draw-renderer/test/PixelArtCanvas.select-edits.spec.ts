// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  readCells,
  type Texel
} from "./helpers/canvas.ts";
import {
  BLACK,
  BLUE,
  RED,
  TRANSPARENT,
  WHITE
} from "./helpers/colors.ts";
import { createSelectCanvas } from "./helpers/selection.ts";

// CONSTANTS
const kSelected = { hasSelection: true, isFloating: false };
const kCleared = { hasSelection: false, isFloating: false };
const kMagenta = { r: 255, g: 0, b: 255, a: 255 };

describe("PixelArtCanvas selection edits", () => {
  test("delete fills with the surrounding color, or the configured one", () => {
    const cases = [
      [undefined, [3, 3], WHITE, "2,2 3,2 2,3 3,3"],
      ["#ff00ff", [3, 3], kMagenta, "2,2 3,2 2,3 3,3"],
      [undefined, [7, 7], TRANSPARENT, null]
    ] as const;
    for (const [eraseColor, [x, y], color, expected] of cases) {
      const { manager, commands, paint, drag, cells } = createSelectCanvas({ select: { eraseColor } });
      paint(BLACK, [2, 2], [3, 3]);
      drag(expected === null ? [0, 0] : [2, 2], [x, y]);
      assert.equal(manager.shortcuts.delete(), true);
      assert.equal(cells(BLACK), "");
      if (color !== WHITE) {
        assert.equal(cells(color), expected ?? readCells(commands.at(-1)));
      }
      manager.undo();
      assert.equal(cells(BLACK), "2,2 3,3");
      manager.redo();
      assert.equal(cells(BLACK), "");
      assert.equal(manager.tools.select.hasSelection, true);
    }
  });

  test("rotates and flips in place, undoing to the box it had", () => {
    let drawEnds = 0;
    const { manager, commands, paint, drag, cells, outline } = createSelectCanvas({
      onDrawEnd: () => drawEnds++
    });
    const { shortcuts, tools } = manager;
    assert.equal(tools.select.rotate(), false);
    assert.equal(tools.select.flipHorizontal(), false);
    assert.equal(tools.select.flipVertical(), false);

    paint(BLACK, [2, 2]);
    paint(RED, [3, 2]);
    drag([2, 2], [3, 2]);
    const edits: [() => boolean, string, string, number[]][] = [
      [() => shortcuts.rotate("cw"), "3,2", "3,3", [3, 2, 1, 2]],
      [() => tools.select.rotate(), "3,2", "3,3", [3, 2, 1, 2]],
      [() => shortcuts.rotate("ccw"), "3,3", "3,2", [3, 2, 1, 2]],
      [() => shortcuts.flipHorizontal(), "3,2", "2,2", [2, 2, 2, 1]]
    ];
    for (const [edit, black, red, box] of edits) {
      commands.length = 0;
      drawEnds = 0;
      assert.equal(edit(), true);
      assert.deepEqual([cells(BLACK), cells(RED), outline()], [black, red, box]);
      assert.deepEqual([commands.map(({ action }) => action), drawEnds], [["select-edit"], 1]);
      manager.undo();
      assert.deepEqual([cells(BLACK), cells(RED), outline()], ["2,2", "3,2", [2, 2, 2, 1]]);
    }
    drag([5, 5], [6, 6]);
    drag([2, 2], [2, 3]);
    assert.equal(shortcuts.flipVertical(), true);
    assert.equal(cells(BLACK), "2,3");
  });

  test("the shape tool selects a region of one color, and edits only its cells", () => {
    const { manager, paint, drag, press, move, release, cells, events, outline, handles } =
      createSelectCanvas({ select: { eraseColor: "#ff00ff" } });
    paint(BLACK, [2, 2], [2, 3], [3, 3]);
    paint(BLUE, [5, 4]);
    manager.tools.select.shape = true;
    assert.equal(manager.tools.select.shape, true);
    drag([5, 4], [6, 4]);
    assert.deepEqual([events, outline()], [[], null]);

    press([2, 2]);
    move([3, 2]);
    release();
    assert.deepEqual(events.splice(0), [kSelected, "idle"]);
    assert.equal(handles().length, 0);
    const moves: [Texel, string][] = [
      [[4, 4], "4,4 4,5 5,5"],
      [[5, 5], "5,5 5,6 6,6"]
    ];
    for (const [to, black] of moves) {
      drag([2, 2], to);
      assert.deepEqual(
        [cells(BLACK), cells(kMagenta), cells(BLUE)],
        [black, "2,2 2,3 3,3", "5,4"]
      );
      manager.undo();
    }

    events.length = 0;
    manager.tools.select.shape = false;
    assert.deepEqual(events.splice(0), [kCleared]);
    press([2, 2]);
    move([4, 4]);
    events.length = 0;
    manager.tools.select.shape = true;
    assert.deepEqual(events, ["idle"]);
  });
});
