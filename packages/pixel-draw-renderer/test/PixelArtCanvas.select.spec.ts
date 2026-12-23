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
  rgba,
  WHITE
} from "./helpers/colors.ts";
import { stubRect } from "./helpers/dom.ts";
import { FakeFrames } from "./helpers/frames.ts";
import { createSelectCanvas } from "./helpers/selection.ts";
import { makeRect } from "./helpers/uv/map.ts";

// CONSTANTS
const kSelected = { hasSelection: true, isFloating: false };

describe("PixelArtCanvas selection marquee", () => {
  test("grows with the drag, past the texture until released", () => {
    const { manager, canvas, press, move, release, events, outline } = createSelectCanvas();
    press([5, 5]);
    move([6, 6]);
    assert.equal(canvas.style.cursor, "");
    move([-1, 3]);
    assert.deepEqual(outline(), [-1, 3, 7, 3]);
    assert.equal(manager.tools.select.hasSelection, false);
    release();
    assert.deepEqual(outline(), [0, 3, 6, 3]);
    assert.deepEqual(events, [
      { phase: "creating", rect: makeRect(5, 5, 2) },
      { phase: "creating", rect: makeRect(-1, 3, 7, 3) },
      kSelected,
      "idle"
    ]);
    assert.equal(canvas.style.cursor, "grab");
  });

  test("a click or a drag outside the texture selects nothing", () => {
    for (const points of [[[2, 2]], [[-2, -2], [-1, -1]]] satisfies Texel[][]) {
      const { manager, drag, events, outline } = createSelectCanvas();
      const [from, ...rest] = points;
      drag(from, ...rest);
      assert.deepEqual([outline(), manager.tools.select.hasSelection], [null, false]);
      assert.equal(events.at(-1), "idle");
      assert.equal(manager.shortcuts.delete(), false);
    }
  });

  test("the right button neither selects nor moves", () => {
    const { press, move, release, drag, events, outline } = createSelectCanvas();
    drag([5, 5], [6, 6]);
    events.length = 0;
    press([2, 2], 2);
    move([4, 4]);
    release();
    assert.deepEqual([events, outline()], [[], [5, 5, 2, 2]]);
  });

  test("keeps its dragged corner under a still cursor when the view moves", () => {
    const { manager, container, press, move, outline } = createSelectCanvas();
    press([1, 1]);
    move([6, 6]);
    stubRect(container, { width: 300, height: 300 });
    manager.onResize();
    assert.deepEqual(outline(), [1, 1, 3, 3]);
  });

  test("pans the view when dragged to its edge", (t) => {
    const frames = new FakeFrames(t);
    const { manager, press, move, release, outline } = createSelectCanvas({
      zoom: { default: 32 }
    });
    const { x } = manager.camera;
    press([2, 2]);
    move([5.3, 5.3]);
    for (let frame = 0; frame < 3; frame++) {
      frames.run(100);
    }
    release();
    assert.ok(manager.camera.x < x);
    assert.deepEqual(outline(), [2, 2, 6, 6]);
  });

  test("can hide its size label", () => {
    for (const [sizeLabel, expected] of [[undefined, "3×2"], [false, undefined]] as const) {
      const { overlay, drag } = createSelectCanvas({ select: { sizeLabel } });
      drag([2, 2], [4, 3]);
      const label = overlay.querySelector("[data-overlay='selection-size'][visibility=visible]");
      assert.equal(label?.textContent, expected);
    }
  });
});

describe("PixelArtCanvas selection move", () => {
  test("previews the moved pixels, then commits them in one undoable edit", () => {
    const { manager, canvas, commands, paint, press, move, release, drag, cells, shown, outline, events } =
      createSelectCanvas();
    paint(BLACK, [2, 2], [3, 2]);
    drag([2, 2], [3, 2]);
    commands.length = 0;
    events.length = 0;
    press([2, 2]);
    assert.equal(canvas.style.cursor, "grabbing");
    move([4, 4]);
    assert.deepEqual([shown([2, 2]), shown([5, 4])], [rgba(WHITE), rgba(BLACK)]);
    assert.equal(manager.shortcuts.delete(), false);
    release();
    assert.deepEqual(events, [
      {
        phase: "moving",
        sourceRect: makeRect(2, 2, 2, 1),
        liveRect: makeRect(4, 4, 2, 1),
        mask: [true, true],
        blankSource: true
      },
      "committed"
    ]);
    assert.equal(canvas.style.cursor, "grab");
    assert.deepEqual(commands.map(({ action }) => action), ["select-edit"]);
    assert.deepEqual([cells(BLACK), outline()], ["4,4 5,4", [4, 4, 2, 1]]);
    manager.shortcuts.undo();
    assert.deepEqual([cells(BLACK), outline()], ["2,2 3,2", [2, 2, 2, 1]]);
    manager.shortcuts.redo();
    assert.deepEqual([cells(BLACK), outline()], ["4,4 5,4", [4, 4, 2, 1]]);
  });

  test("dropped in place, or a click outside, commits nothing", () => {
    const { commands, paint, drag, events, cells, manager, outline } = createSelectCanvas();
    paint(BLACK, [2, 2]);
    drag([2, 2], [3, 2]);
    commands.length = 0;
    events.length = 0;
    drag([2, 2], [4, 4], [2, 2]);
    assert.deepEqual(events.slice(-1), ["idle"]);
    drag([5, 5], [6, 5]);
    assert.deepEqual(outline(), [5, 5, 2, 1]);
    assert.deepEqual(commands, []);
    manager.shortcuts.delete();
    assert.equal(cells(BLACK), "2,2");
  });

  test("past the edge records only the pixels inside, and still erases its source", () => {
    const cases: [Texel, string][] = [
      [[7, 2], "2,2 3,2 7,2"],
      [[-4, -4], "2,2 3,2"]
    ];
    for (const [to, expected] of cases) {
      const { manager, commands, paint, drag, cells } = createSelectCanvas();
      paint(BLACK, [2, 2], [3, 2]);
      drag([2, 2], [3, 2]);
      drag([2, 2], to);
      assert.equal(readCells(commands.at(-1)), expected);
      assert.equal(cells(BLACK), to[0] === 7 ? "7,2" : "");
      manager.undo();
      assert.equal(cells(BLACK), "2,2 3,2");
    }
  });

  test("an undo restores the selection only in select mode, and never after a clear", () => {
    const { manager, paint, drag, cells, outline } = createSelectCanvas();
    paint(BLACK, [2, 2]);
    drag([2, 2], [3, 2]);
    drag([2, 2], [4, 4]);
    manager.mode = "paint";
    assert.equal(outline(), null);
    manager.undo();
    assert.equal(cells(BLACK), "2,2");
    manager.mode = "select";
    assert.equal(manager.tools.select.hasSelection, false);

    manager.clearTexture();
    drag([1, 1], [3, 3]);
    manager.undo();
    assert.equal(manager.tools.select.hasSelection, false);
  });
});

describe("PixelArtCanvas select all", () => {
  test("selects the whole texture at its current size, without an edit", () => {
    const { manager, canvas, commands, drag, events } = createSelectCanvas();
    drag([1, 1], [2, 2]);
    events.length = 0;
    assert.equal(manager.shortcuts.selectAll(), true);
    assert.equal(canvas.style.cursor, "grab");
    assert.deepEqual(events, ["idle"]);
    assert.equal(manager.undoDepth(), 0);
    assert.deepEqual(commands, []);
    manager.textureSize = { x: 3, y: 1 };
    assert.equal(manager.tools.select.hasSelection, false);
    manager.shortcuts.selectAll();
    assert.deepEqual(manager.selectionPresence?.toJSON(), {
      phase: "selected",
      rect: makeRect(0, 0, 3, 1),
      mask: [true, true, true]
    });
  });

  test("leaves a running gesture alone", () => {
    const gestures: [string, Texel | null, Texel][] = [
      ["creating", null, [2, 2]],
      ["moving", [3, 3], [2, 2]],
      ["resizing", [3, 3], [0.5, 0.5]]
    ];
    for (const [phase, selected, start] of gestures) {
      const { manager, press, move, release, drag } = createSelectCanvas();
      if (selected !== null) {
        drag([1, 1], selected);
      }
      press(start);
      move([5, 5]);
      const presence = manager.selectionPresence?.toJSON();
      assert.equal(presence?.phase, phase);
      assert.equal(manager.shortcuts.selectAll(), false);
      assert.deepEqual(manager.selectionPresence?.toJSON(), presence);
      release();
      assert.equal(manager.selectionPresence?.toJSON().phase, "selected");
    }
  });
});
