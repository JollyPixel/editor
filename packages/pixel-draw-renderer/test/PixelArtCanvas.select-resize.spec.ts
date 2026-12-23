// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { Texel } from "./helpers/canvas.ts";
import { BLACK } from "./helpers/colors.ts";
import { wheel } from "./helpers/events.ts";
import { readAttributes } from "./helpers/overlay.ts";
import { createSelectCanvas } from "./helpers/selection.ts";
import { makeRect } from "./helpers/uv/map.ts";

function corner(
  x: number,
  y: number
): Texel {
  return [x - 0.5, y - 0.5];
}

function createSelected() {
  const created = createSelectCanvas();
  created.drag([2, 2], [4, 4]);
  created.events.length = 0;

  return created;
}

describe("PixelArtCanvas selection resize", () => {
  test("each corner resizes against the opposite one, without touching the pixels", () => {
    const cases = [
      [corner(2, 2), corner(1, 1), [1, 1, 4, 4], "nwse-resize"],
      [corner(5, 2), corner(6, 1), [2, 1, 4, 4], "nesw-resize"],
      [corner(2, 5), corner(1, 6), [1, 2, 4, 4], "nesw-resize"],
      [corner(5, 5), corner(6, 6), [2, 2, 4, 4], "nwse-resize"]
    ] as const;
    for (const [from, to, box, cursor] of cases) {
      const { manager, canvas, overlay, commands, press, move, release, events, outline, handles } =
        createSelected();
      const [x, y, width, height] = box;
      move([...from]);
      assert.equal(canvas.style.cursor, cursor);
      press([...from]);
      move([...to]);
      assert.equal(canvas.style.cursor, cursor);
      assert.equal(manager.tools.select.hasSelection, true);
      assert.equal(manager.tools.select.delete(), false);
      assert.equal(manager.tools.select.rotate(), false);
      assert.deepEqual(outline(), [...box]);
      assert.equal(overlay.querySelector("[data-overlay=selection-size]")?.textContent, "4×4");
      release();
      assert.deepEqual(outline(), [...box]);
      assert.deepEqual(events, [{ phase: "creating", rect: { x, y, width, height } }, "idle"]);
      assert.deepEqual([commands, manager.canUndo(), handles().length], [[], false, 4]);
    }
  });

  test("rounds from the grab point, clips on release and keeps one pixel", () => {
    const { manager, press, move, release, drag, outline, paint, cells } = createSelected();
    paint(BLACK, [2, 2]);
    drag([4.7, 4.7], [5.1, 5.1]);
    assert.deepEqual(outline(), [2, 2, 3, 3]);
    press(corner(5, 5));
    move(corner(10, 9));
    assert.deepEqual(outline(), [2, 2, 8, 7]);
    release();
    assert.deepEqual(outline(), [2, 2, 6, 6]);
    drag(corner(8, 8), corner(1, 1));
    assert.deepEqual(outline(), [2, 2, 1, 1]);

    drag([2, 2], [3, 3]);
    assert.deepEqual(outline(), [3, 3, 1, 1]);
    assert.equal(manager.tools.select.hasSelection, true);
    assert.equal(cells(BLACK), "3,3");
  });

  test("later edits act on the pixels it now covers", () => {
    const { manager, paint, drag, cells, outline } = createSelected();
    paint(BLACK, [2, 2], [4, 4], [5, 5]);
    drag(corner(5, 5), corner(6, 6));
    manager.shortcuts.flipHorizontal();
    assert.equal(cells(BLACK), "5,2 3,4 2,5");
    manager.undo();
    drag(corner(6, 6), corner(4, 4));
    drag([3, 3], [5, 3]);
    assert.equal(cells(BLACK), "4,2 4,4 5,5");
    manager.undo();
    assert.deepEqual([cells(BLACK), outline()], ["2,2 4,4 5,5", [2, 2, 2, 2]]);
  });

  test("a resize back to its size, or out of the texture, keeps an overflowing selection", () => {
    const { manager, drag, outline } = createSelected();
    drag([3, 3], [7, 3]);
    const moved = outline();
    assert.deepEqual(moved, [6, 2, 3, 3]);
    drag(corner(9, 5), corner(10, 6), corner(9, 5));
    assert.deepEqual(outline(), moved);
    drag(corner(6, 2), corner(9, 3));
    assert.deepEqual(outline(), moved);
    assert.equal(manager.undoDepth(), 1);
  });

  test("an interruption drops the preview, a blur ends it", () => {
    const cases: [string, (created: ReturnType<typeof createSelected>) => void, boolean][] = [
      ["mode", ({ manager }) => {
        manager.mode = "paint";
      }, false],
      ["shape", ({ manager }) => {
        manager.tools.select.shape = true;
      }, false],
      ["texture", ({ manager }) => manager.clearTexture(), false],
      ["blur", () => window.dispatchEvent(new Event("blur")), true]
    ];
    for (const [name, interrupt, kept] of cases) {
      const created = createSelected();
      const { manager, press, move, events, handles } = created;
      press(corner(5, 5));
      move(corner(6, 6));
      interrupt(created);
      assert.equal(events.filter((event) => event === "idle").length, 1, name);
      assert.equal(manager.tools.select.hasSelection, kept, name);
      assert.equal(handles().length, kept ? 4 : 0, name);
    }
  });

  test("handles follow the view at a fixed size", () => {
    const { manager, canvas, press, move, handles } = createSelected();
    canvas.dispatchEvent(wheel({ deltaY: 200, clientX: 100, clientY: 100 }));
    manager.shortcuts.panHeld = true;
    press([3, 3]);
    window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, clientX: 130, clientY: 120 }));
    window.dispatchEvent(new MouseEvent("mouseup"));
    manager.shortcuts.panHeld = false;
    const { x, y } = manager.viewport.toScreen({ x: 2, y: 2 });
    assert.deepEqual(
      readAttributes(handles()[0], "x", "y", "width", "height"),
      [`${x - 3.5}`, `${y - 3.5}`, "7", "7"]
    );
    move(corner(2, 2));
    assert.equal(canvas.style.cursor, "nwse-resize");
  });

  test("works on a read-only texture", () => {
    const { manager, drag, outline } = createSelected();
    manager.textureView = "normal";
    assert.equal(outline(), null);
    drag([2, 2], [4, 4]);
    drag(corner(5, 5), corner(6, 6));
    assert.deepEqual(manager.selectionPresence?.toJSON(), {
      phase: "selected",
      rect: makeRect(2, 2, 4),
      mask: Array.from({ length: 16 }, () => true)
    });
  });
});
