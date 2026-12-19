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

describe("PixelArtCanvas — hidden uv regions", () => {
  test("a hidden region is neither dragged nor picked", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    manager.uv.showAll = true;
    const region = manager.uv.create({
      width: 4,
      height: 4
    });
    const before = region.toJSON();
    manager.uv.hiddenIds = [region.id];

    const canvas = manager.canvas();
    canvas.dispatchEvent(mouseEvent("mousedown", 84, 84));
    canvas.dispatchEvent(mouseEvent("mousemove", 92, 92));
    canvas.dispatchEvent(mouseEvent("mouseup", 92, 92));

    assert.strictEqual(manager.uv.selectedRegionId, null);
    assert.deepStrictEqual(manager.uv.get(region.id)?.toJSON(), before);
  });

  test("a hidden region stays hidden once selected and ignores the shortcuts", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    manager.uv.showAll = true;
    const region = manager.uv.create({
      width: 4,
      height: 4
    });
    const before = region.toJSON();
    manager.uv.hiddenIds = [region.id];
    manager.uv.select(region.id);

    assert.strictEqual(manager.uv.selectedRegionId, region.id);
    assert.strictEqual(manager.uv.isVisible(region.id), false);
    assert.strictEqual(manager.shortcuts.rotate("cw"), false);
    manager.shortcuts.delete();

    assert.deepStrictEqual(manager.uv.get(region.id)?.toJSON(), before);
  });

  test("a hidden region nested in a dragged one stays where it is", () => {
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
    manager.uv.hiddenIds = [inner.id];

    assert.deepStrictEqual(
      manager.uv.targetsWithin(outer.bounds).map(({ id }) => id),
      [outer.id]
    );
  });

  test("a region is editable only while visible and unlocked", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    manager.uv.showAll = true;
    const region = manager.uv.create({
      width: 4,
      height: 4
    });
    assert.strictEqual(manager.uv.isEditable(region.id), true);

    manager.uv.hiddenIds = [region.id];
    assert.strictEqual(manager.uv.isEditable(region.id), false);

    manager.uv.hiddenIds = [];
    manager.uv.lockedIds = [region.id];
    assert.strictEqual(manager.uv.isEditable(region.id), false);
  });

  test("a hidden region still moves from code and shows again once unhidden", () => {
    const manager = createUvCanvas();
    manager.mode = "uv";
    manager.uv.showAll = true;
    const region = manager.uv.create({
      width: 4,
      height: 4
    });
    manager.uv.hiddenIds = [region.id];

    assert.strictEqual(manager.uv.move(region.id, { x: 2, y: 2, width: 4, height: 4 }), true);

    manager.uv.hiddenIds = [];

    assert.strictEqual(manager.uv.isVisible(region.id), true);
  });

  test("a hidden region draws neither its border nor its resize handles", () => {
    const { manager, overlay } = createPixelArtCanvas({
      zoom: { default: 4 },
      uv: { resizable: true }
    });
    manager.mode = "uv";
    manager.uv.showAll = true;
    function parts(): number[] {
      return [
        overlay.querySelectorAll("[part='uv-resize-handle']").length,
        overlay.querySelectorAll("path").length
      ];
    }
    const empty = parts();
    const region = manager.uv.create({ width: 4, height: 4 });
    manager.uv.select(region.id, "front");
    const shown = parts();
    assert.ok(shown.every((count, index) => count > empty[index]), `drawn parts: ${shown}`);

    manager.uv.hiddenIds = [region.id];
    assert.deepEqual(parts(), empty);

    manager.uv.hiddenIds = [];
    assert.deepEqual(parts(), shown);
    manager.destroy();
  });
});
