// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createPixelArtCanvas } from "./helpers/canvas.ts";
import { createUvCanvas } from "./helpers/uv/canvas.ts";
import { mouseEvent } from "./helpers/events.ts";

describe("PixelArtCanvas — locked uv regions", () => {
  test("a locked region is neither dragged nor picked", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    manager.uv.showAll = true;
    const region = manager.uv.create({
      width: 4,
      height: 4
    });
    const before = region.toJSON();
    manager.uv.lockedIds = [region.id];

    const canvas = manager.canvas();
    canvas.dispatchEvent(mouseEvent("mousedown", 84, 84));
    canvas.dispatchEvent(mouseEvent("mousemove", 92, 92));
    canvas.dispatchEvent(mouseEvent("mouseup", 92, 92));

    assert.strictEqual(manager.uv.selectedRegionId, null);
    assert.deepStrictEqual(manager.uv.get(region.id)?.toJSON(), before);
  });

  test("a locked region stays selectable from code and refuses every edit", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    const region = manager.uv.create({
      width: 4,
      height: 4
    });
    const before = region.toJSON();
    manager.uv.lockedIds = [region.id];
    manager.uv.select(region.id);

    assert.strictEqual(manager.uv.selectedRegionId, region.id);
    assert.strictEqual(manager.uv.move(region.id, { x: 2, y: 2, width: 4, height: 4 }), false);
    assert.strictEqual(manager.uv.resize(region.id, { x: 0, y: 0, width: 6, height: 4 }), false);
    assert.strictEqual(manager.uv.rotate(region.id, "cw"), false);
    assert.strictEqual(manager.uv.mirror(region.id, "horizontal"), false);
    assert.strictEqual(manager.uv.applyState(region.id, "free"), false);
    assert.strictEqual(manager.uv.unfold(region.id), false);
    manager.shortcuts.delete();

    assert.deepStrictEqual(manager.uv.get(region.id)?.toJSON(), before);
  });

  test("a locked region nested in a dragged one stays where it is", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    manager.uv.showAll = true;
    const outer = manager.uv.create({
      width: 8,
      height: 8
    });
    const inner = manager.uv.create({
      width: 2,
      height: 2
    });
    manager.uv.restoreMove(inner.id, { x: 1, y: 1, width: 2, height: 2 });
    manager.uv.lockedIds = [inner.id];

    assert.deepStrictEqual(
      manager.uv.targetsWithin(outer.bounds).map(({ id }) => id),
      [outer.id]
    );
  });

  test("unlocking makes the region editable again", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    const region = manager.uv.create({
      width: 4,
      height: 4
    });
    manager.uv.lockedIds = [region.id];
    manager.uv.lockedIds = [];

    assert.strictEqual(manager.uv.isLocked(region.id), false);
    assert.strictEqual(manager.uv.move(region.id, { x: 2, y: 2, width: 4, height: 4 }), true);
  });

  test("a locked selected region shows no resize handle", () => {
    const { manager, overlay } = createPixelArtCanvas({
      zoom: { default: 4 },
      uv: { resizable: true }
    });
    manager.mode = "uv";
    const region = manager.uv.create({ width: 4, height: 4 });
    manager.uv.select(region.id, "front");
    function handles(): NodeListOf<SVGRectElement> {
      return overlay.querySelectorAll("[part='uv-resize-handle']");
    }
    assert.equal(handles().length, 4);

    manager.uv.lockedIds = [region.id];
    assert.equal(handles().length, 0);
    manager.destroy();
  });
});
