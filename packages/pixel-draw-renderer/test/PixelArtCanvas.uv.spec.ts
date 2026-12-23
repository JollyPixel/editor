// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { Texel } from "./helpers/canvas.ts";
import { createUvCanvas } from "./helpers/uv/canvas.ts";
import {
  freeData,
  makeRect,
  recordEvents
} from "./helpers/uv/map.ts";

// CONSTANTS
const kEast: Texel = [3.4, 1.5];
const kSouthEast: Texel = [3.4, 3.4];

describe("PixelArtCanvas uv mode", () => {
  test("drags a region in one undoable command, under a grab cursor", () => {
    const { manager, uv, canvas, commands, press, move, release, bounds } = createUvCanvas();
    const rect = makeRect(2, 2);
    move([7, 7]);
    assert.equal(canvas.style.cursor, "grab");
    press([1, 1]);
    assert.equal(canvas.style.cursor, "grabbing");
    move([3, 3]);
    release();
    assert.equal(canvas.style.cursor, "grab");
    assert.deepEqual(bounds(), rect);
    assert.deepEqual(commands, [
      { action: "uv-region-moved", metadata: { id: "r1", face: null, rect } }
    ]);
    manager.undo();
    assert.deepEqual(bounds(), makeRect(0, 0));
    press([1, 1], 2);
    move([3, 3]);
    release();
    press([7, 7], 2);
    release();
    assert.deepEqual([bounds(), uv.selectedRegionId], [makeRect(0, 0), "r1"]);
    manager.mode = "paint";
    assert.equal(canvas.style.cursor, "");
  });

  test("another mode cancels a drag, a blur ends it where it is", () => {
    for (const [resizable, dropped] of [[false, makeRect(2, 2)], [true, makeRect(0, 0, 6)]] as const) {
      const { manager, uv, commands, press, move, release, bounds } = createUvCanvas({ uv: { resizable } });
      const ended = recordEvents(uv, "region-drag-ended");
      press(kSouthEast);
      move([5.4, 5.4]);
      manager.mode = "paint";
      release();
      assert.deepEqual([bounds(), commands, uv.selectedRegionId], [makeRect(0, 0), [], "r1"]);
      manager.mode = "uv";
      press(kSouthEast);
      move([5.4, 5.4]);
      window.dispatchEvent(new Event("blur"));
      move([7, 7]);
      assert.deepEqual(bounds(), dropped);
      assert.deepEqual(ended.map(({ committed }) => committed), [false, true]);
    }
  });

  test("an empty click deselects unless configured not to", () => {
    for (const [deselectOnEmptyClick, expected] of [[undefined, null], [false, "r1"]] as const) {
      const { uv, drag } = createUvCanvas({ uv: { deselectOnEmptyClick } });
      drag([7, 7]);
      assert.equal(uv.selectedRegionId, expected);
    }
  });

  test("neither picks nor drags a hidden or locked region", () => {
    for (const key of ["hiddenIds", "lockedIds"] as const) {
      const { manager, uv, drag, bounds, handles } = createUvCanvas({ uv: { resizable: true } });
      assert.equal(handles(), 4);
      uv.showAll = true;
      uv[key] = ["r1"];
      assert.equal(handles(), 0);
      assert.equal(manager.shortcuts.rotate("cw"), false);
      manager.shortcuts.delete();
      drag([1, 1], [3, 3]);
      assert.deepEqual([uv.selectedRegionId, bounds()], [null, makeRect(0, 0)], key);
    }
  });

  test("a drag stops at the overflow limit", () => {
    for (const [overflow, x] of [[0, 0], [3, -3], [Infinity, -6]]) {
      const { uv, drag, bounds } = createUvCanvas();
      uv.overflow = overflow;
      drag([1, 1], [-5, 1]);
      assert.deepEqual(bounds(), makeRect(x, 0));
    }
  });

  test("a peer's drag blocks the region until it ends", () => {
    const { manager, uv, drag, bounds, handles } = createUvCanvas({ uv: { resizable: true } });
    const region = uv.get("r1");
    assert.ok(region);
    manager.peerPresence.uv.set("peer", { region, face: null, color: "#f00" });
    drag(kSouthEast, [5, 5]);
    drag([1, 1], [3, 3]);
    assert.deepEqual([bounds(), handles()], [makeRect(0, 0), 0]);
    manager.peerPresence.uv.clearAll();
    drag([1, 1], [3, 3]);
    assert.deepEqual([bounds(), handles()], [makeRect(2, 2), 4]);
  });

  test("holding the snap bypass moves a region off the grid", () => {
    const { manager, drag, bounds } = createUvCanvas({ grid: { size: 4, snap: true } });
    drag([1, 1], [2, 1]);
    assert.deepEqual(bounds(), makeRect(0, 0));
    manager.shortcuts.snapBypassHeld = true;
    assert.equal(manager.shortcuts.snapBypassHeld, true);
    drag([1, 1], [2, 1]);
    assert.deepEqual(bounds(), makeRect(1, 0));
  });
});

describe("PixelArtCanvas uv resize", () => {
  test("a hovered handle shows its cursor and resizes in one undo step", () => {
    const { manager, uv, canvas, press, move, release, bounds } = createUvCanvas({ uv: { resizable: true } });
    const dragging = recordEvents(uv, "region-dragging");
    const ended = recordEvents(uv, "region-drag-ended");
    move(kSouthEast);
    assert.equal(canvas.style.cursor, "nwse-resize");
    press(kSouthEast);
    assert.deepEqual(dragging.map(({ region }) => region.bounds), [makeRect(0, 0)]);
    release();
    press(kEast);
    move([3.8, 1.5]);
    move([5.4, 1.5]);
    release();
    assert.deepEqual(dragging.at(-1)?.region.bounds, makeRect(0, 0, 6, 4));
    assert.deepEqual(ended.map(({ committed }) => committed), [false, true]);
    assert.deepEqual(bounds(), makeRect(0, 0, 6, 4));
    manager.undo();
    assert.deepEqual(bounds(), makeRect(0, 0));
  });

  test("is off by default, and shows its handles only in uv mode", () => {
    const { manager, drag, bounds, handles } = createUvCanvas();
    assert.equal(handles(), 0);
    drag(kSouthEast, [4.4, 4.4]);
    assert.deepEqual(bounds(), makeRect(1, 1));
    manager.tools.uv.resizable = true;
    assert.equal(handles(), 4);
    manager.mode = "paint";
    assert.equal(handles(), 0);
    manager.tools.uv.resizable = false;
    manager.tools.uv.resizable = true;
    assert.equal(handles(), 0);
    manager.mode = "uv";
    assert.equal(handles(), 4);
  });

  test("resizes one net face, or its aligned row while the line key is held", () => {
    for (const [lineHeld, rightHeight] of [[false, 2], [true, 3]] as const) {
      const { manager, uv, press, move, release } = createUvCanvas({ uv: { resizable: true } });
      uv.restore({
        ...freeData("r1", { front: makeRect(0, 0, 2), right: makeRect(2, 0, 2) }),
        state: "unfolded"
      });
      press([0.5, 1.4]);
      move([0.5, 2.4]);
      manager.shortcuts.lineHeld = lineHeld;
      release();
      manager.shortcuts.lineHeld = false;
      assert.deepEqual(uv.get("r1")?.slotGeometry("front"), makeRect(0, 0, 2, 3));
      assert.deepEqual(uv.get("r1")?.slotGeometry("right"), makeRect(2, 0, 2, rightHeight));
    }
  });
});
