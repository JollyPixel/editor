// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createUvController } from "../../helpers/uv/controller.ts";

// CONSTANTS
const kOuter = { x: 4, y: 4, width: 8, height: 8 };
const kInner = { x: 6, y: 6, width: 2, height: 2 };
const kMovedOuter = { ...kOuter, x: 8, y: 6 };
const kMovedInner = { ...kInner, x: 10, y: 8 };

function nested(
  size?: number
) {
  const setup = createUvController({}, size);
  const { map, rect } = setup;
  for (const [id, bounds] of [["outer", kOuter], ["inner", kInner]] as const) {
    map.restore({ id, color: "#f00", state: "stacked", rect: bounds });
  }
  map.select("outer");

  return {
    ...setup,
    rects: () => [rect("outer"), rect("inner")]
  };
}

describe("UVController carrying nested regions", () => {
  test("a drag moves the nested region only while carrying", () => {
    const { controller, drag, previewed, rects } = nested();
    drag([5, 5], [9, 7]);
    controller.handleEnd();
    assert.deepEqual(rects(), [kMovedOuter, kInner]);

    const carrying = nested();
    carrying.controller.lineHeld = true;
    carrying.drag([5, 5], [9, 7]);
    assert.deepEqual(carrying.previewed(), [kMovedOuter, kMovedInner]);
    carrying.controller.handleEnd();
    assert.deepEqual(carrying.rects(), [kMovedOuter, kMovedInner]);
    assert.equal(previewed(), undefined);
  });

  test("the nested region follows the dragged region's clamped delta", () => {
    const { controller, drag, rects } = nested(16);
    controller.lineHeld = true;
    drag([5, 5], [50, 5]);
    controller.handleEnd();
    assert.deepEqual(rects(), [{ ...kOuter, x: 8 }, { ...kInner, x: 10 }]);
  });

  test("releasing carry mid-drag puts the nested region back", () => {
    const { map, controller, drag, previewed, rects } = nested();
    const inner: unknown[] = [];
    map.on("region-dragging", ({ region }) => region.id === "inner" && inner.push(region.bounds));

    controller.lineHeld = true;
    controller.lineHeld = false;
    drag([5, 5], [9, 7]);
    controller.lineHeld = true;
    controller.lineHeld = false;
    assert.deepEqual(previewed(), [kMovedOuter, kInner]);
    assert.deepEqual(inner, [kMovedInner, kInner]);
    controller.handleEnd();
    assert.deepEqual(rects(), [kMovedOuter, kInner]);
  });

  test("toggling carry previews again only once the drag has moved", () => {
    const { controller, drag, previews } = nested();
    drag([5, 5]);
    controller.lineHeld = true;
    assert.equal(previews.length, 1);
    controller.handleMove({ x: 9, y: 7 });
    controller.lineHeld = false;
    assert.equal(previews.length, 3);
  });

  test("cancelDrag reverts the carried preview", () => {
    const { map, controller, drag, rects } = nested();
    const dragged: unknown[] = [];
    map.on("region-dragging", ({ region }) => dragged.push(region.bounds));
    controller.lineHeld = true;
    drag([5, 5], [9, 7]);
    controller.cancelDrag();
    assert.deepEqual(dragged.slice(-2), [kOuter, kInner]);
    assert.deepEqual(rects(), [kOuter, kInner]);
  });

  test("never carries the region around the dragged one, nor one a peer drags", () => {
    const around = nested();
    around.map.select("inner");
    around.controller.lineHeld = true;
    around.drag([6, 6], [7, 6]);
    around.controller.handleEnd();
    assert.deepEqual(around.rects(), [kOuter, { ...kInner, x: 7 }]);

    const shared = nested();
    shared.peerDragged.add("inner");
    shared.controller.lineHeld = true;
    shared.drag([5, 5], [9, 7]);
    shared.controller.handleEnd();
    assert.deepEqual(shared.rects(), [kMovedOuter, kInner]);
  });

  test("a free slot carries the sibling slots nested in it", () => {
    const { map, controller, drag, rect } = createUvController();
    map.restore({
      id: "free",
      color: "#f00",
      state: "free",
      activeFaces: ["front", "top"],
      faces: { front: kOuter, top: kInner }
    });
    map.select("free", "front");
    controller.lineHeld = true;
    drag([5, 5], [9, 7]);
    controller.handleEnd();
    assert.deepEqual([rect("free"), rect("free", "top")], [kMovedOuter, kMovedInner]);
  });
});
