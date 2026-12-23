// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InteractionRouter } from "#src/input/InteractionRouter.ts";
import type { Mode } from "#src/types.ts";
import { createRouter, pointerAt } from "../helpers/input/router.ts";

describe("InteractionRouter", () => {
  test("enters the default mode without syncing the cursor", () => {
    const { router, paint, cursors } = createRouter();

    assert.equal(router.mode, "paint");
    assert.deepEqual(paint.takeCalls(), [["onEnter"]]);
    assert.deepEqual(cursors, []);
  });

  test("rejects unknown modes and leaves the active one untouched", () => {
    const { router, paint } = createRouter();
    paint.takeCalls();

    assert.throws(
      () => new InteractionRouter({
        modes: [paint],
        defaultMode: "select",
        setCursor: () => undefined
      }),
      /Unknown default mode: "select"/
    );
    assert.throws(() => {
      router.mode = "nope" as Mode;
    }, /Unknown mode: "nope"/);
    assert.equal(router.mode, "paint");
    assert.deepEqual(paint.calls, []);
  });

  test("a mode is handed the pointer and the held keys when it becomes active", () => {
    const { router, paint, select, cursors, modeChanges } = createRouter();
    router.onHover(pointerAt(4, 7));
    router.snapBypassHeld = true;
    router.pickHeld = true;
    paint.takeCalls();
    cursors.length = 0;

    router.mode = "select";
    router.mode = "select";

    assert.deepEqual(paint.calls, [["onExit"]]);
    assert.deepEqual(select.calls, [
      ["onEnter"],
      ["onCursorMove", { x: 4, y: 7 }],
      ["onHover", { x: 40, y: 70 }],
      ["onSnapBypassHeldChange", true],
      ["onPickHeldChange", true]
    ]);
    assert.deepEqual(cursors, ["select-cursor"]);
    assert.deepEqual(modeChanges, [["select", "paint"]]);
  });

  test("forwards pointer input to the active mode and re-syncs the cursor on press and release", () => {
    const { router, paint, cursors } = createRouter();
    paint.takeCalls();
    const position = pointerAt(4, 7);

    assert.equal(router.onPointerDown("secondary", position, true), true);
    router.onPointerMove("secondary", position);
    router.onPointerUp("secondary");
    router.onMouseUp();
    assert.equal(router.onCtrlWheel(-3), true);
    paint.handled = false;
    assert.equal(router.onPointerDown("primary", position, false), false);

    assert.deepEqual(paint.calls, [
      ["onPointerDown", "secondary", position, true],
      ["onPointerMove", "secondary", position],
      ["onPointerUp", "secondary"],
      ["onMouseUp"],
      ["onCtrlWheel", -3],
      ["onPointerDown", "primary", position, false]
    ]);
    assert.deepEqual(cursors, ["paint-cursor", "paint-cursor", "paint-cursor"]);
  });

  test("hover reports the canvas position, then the bounded texture cursor", () => {
    const { router, paint } = createRouter();
    paint.takeCalls();
    const external: unknown[] = [];
    router.onExternalCursorMove = (position) => external.push(position);

    router.onHover(pointerAt(20, 3, null));
    router.onHover(pointerAt(4, 7));
    assert.deepEqual(router.textureCursor, { x: 4, y: 7 });
    router.onHover(null);

    assert.equal(router.textureCursor, null);
    assert.deepEqual(paint.calls, [
      ["onHover", { x: 200, y: 30 }],
      ["onCursorMove", null],
      ["onHover", { x: 40, y: 70 }],
      ["onCursorMove", { x: 4, y: 7 }],
      ["onHover", null],
      ["onCursorMove", null]
    ]);
    assert.deepEqual(external, [null, { x: 4, y: 7 }, null]);
  });

  test("routes edit shortcuts to the active mode and returns whether it handled them", () => {
    const { router, paint, cursors } = createRouter();

    for (const handled of [true, false]) {
      paint.handled = handled;
      paint.takeCalls();

      assert.deepEqual([
        router.selectAll(),
        router.delete(),
        router.rotate("ccw"),
        router.flipHorizontal(),
        router.flipVertical()
      ], Array.from({ length: 5 }, () => handled));
      assert.deepEqual(paint.calls, [
        ["onSelectAll"],
        ["onDelete"],
        ["onRotate", "ccw"],
        ["onFlipHorizontal"],
        ["onFlipVertical"]
      ]);
    }
    assert.deepEqual(cursors, ["paint-cursor"], "only a handled select all syncs");
  });

  test("held keys report each change once, and a blur releases them all", () => {
    const { router, paint, cursors } = createRouter();
    const keys = [
      ["lineHeld", "onLineHeldChange"],
      ["snapBypassHeld", "onSnapBypassHeldChange"],
      ["pickHeld", "onPickHeldChange"]
    ] as const;
    paint.takeCalls();

    for (const [key, hook] of keys) {
      for (const held of [true, true, false, false, true]) {
        router[key] = held;
        assert.equal(router[key], held);
      }
      assert.deepEqual(paint.takeCalls(), [[hook, true], [hook, false], [hook, true]]);
    }

    router.panHeld = true;
    router.onBlur();

    assert.equal(router.panHeld, false);
    assert.deepEqual(paint.calls, [
      ["onBlur"],
      ...keys.map(([, hook]) => [hook, false])
    ]);
    assert.deepEqual(cursors, ["grab", "paint-cursor"]);
  });

  describe("navigation", () => {
    test("shows grab while pan is held and grabbing during a pan", () => {
      const { router, cursors } = createRouter();

      router.panHeld = true;
      router.panHeld = true;
      router.onPanStart();
      router.onHover(null);
      router.onPanEnd();
      router.panHeld = false;
      router.onPanStart();
      router.panHeld = true;

      assert.deepEqual(cursors, [
        "grab",
        "grabbing",
        "grabbing",
        "grab",
        "paint-cursor",
        "grabbing",
        "grabbing"
      ]);
    });

    test("hides the mode hover until both the pan and the held key end", () => {
      const { router, paint, select } = createRouter();
      router.onHover(pointerAt(4, 4));
      paint.takeCalls();

      router.onPanStart();
      router.panHeld = true;
      router.onPanEnd();
      router.onHover(pointerAt(6, 6));
      assert.deepEqual(paint.calls, [
        ["onHover", null],
        ["onCursorMove", { x: 6, y: 6 }]
      ]);

      router.mode = "select";
      router.panHeld = false;
      assert.deepEqual(
        select.calls.filter(([hook]) => hook === "onHover"),
        [["onHover", null], ["onHover", { x: 60, y: 60 }]]
      );
    });

    test("held pan takes over ctrl+wheel and the primary drag", () => {
      const { router, paint } = createRouter();
      paint.takeCalls();
      assert.equal(router.pansOnPrimary, false);

      router.panHeld = true;
      assert.equal(router.pansOnPrimary, true);
      assert.equal(router.onCtrlWheel(-100), false);
      assert.deepEqual(paint.calls, []);

      router.panHeld = false;
      router.mode = "move";
      assert.equal(router.pansOnPrimary, true);
    });
  });

  test("pixelsReadOnly displaces a pixel-writing mode to move, then restores it", () => {
    const { router, modeChanges } = createRouter();
    router.mode = "fill";
    modeChanges.length = 0;
    assert.equal(router.unavailableModes.size, 0);

    router.pixelsReadOnly = true;
    router.mode = "paint";
    assert.equal(router.mode, "move");
    assert.deepEqual([...router.unavailableModes], ["paint", "fill"]);
    assert.equal(router.unavailableModes, router.unavailableModes);

    router.pixelsReadOnly = false;
    assert.deepEqual(modeChanges, [["move", "fill"], ["fill", "move"]]);

    router.pixelsReadOnly = true;
    router.mode = "select";
    router.pixelsReadOnly = false;
    assert.equal(router.mode, "select", "a mode chosen meanwhile is kept");
  });
});
