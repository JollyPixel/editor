// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createUvController } from "../../helpers/uv/controller.ts";

// CONSTANTS
const kSquare = {
  width: 8,
  height: 8
};
const kAtOrigin = { x: 0, y: 0, ...kSquare };

describe("UVController selection", () => {
  test("a click selects a visible region, a miss deselects it", () => {
    const { map, click } = createUvController();
    const { id } = map.create(kSquare);
    click(2, 2);
    assert.equal(map.selectedRegionId, id);
    click(20, 20);
    assert.equal(map.selectedRegionId, null);

    map.showAll = false;
    click(2, 2);
    assert.equal(map.selectedRegionId, null, "hidden");
  });

  test("the empty half of a triangular face is a miss", () => {
    const { map, click } = createUvController();
    map.restore({
      id: "ramp",
      color: "#f00",
      state: "free",
      activeFaces: ["left"],
      faces: {
        front: kAtOrigin,
        left: { shape: "triangle", corner: "top-right", rect: kAtOrigin }
      }
    });
    click(1, 6);
    assert.equal(map.selectedRegionId, null);
    click(6, 1);
    assert.equal(map.selectedRegionId, "ramp");
  });

  test("deselectOnEmptyClick: false keeps the selection and starts no drag on a miss", () => {
    const { map, controller, click, drag, previews, rect } = createUvController({
      deselectOnEmptyClick: false
    });
    const { id } = map.create(kSquare);
    click(2, 2);
    previews.length = 0;
    map.on("selection-changed", () => assert.fail("selection-changed"));

    drag([20, 20], [24, 24]);
    controller.handleEnd();
    assert.equal(map.selectedRegionId, id);
    assert.deepEqual(previews, []);
    assert.deepEqual(rect(id), kAtOrigin);
  });

  test("rotates, mirrors and deletes the selected region, except mid-drag", () => {
    const { map, controller } = createUvController();
    const { id } = map.create(kSquare);
    assert.equal(controller.rotate("cw"), false, "nothing selected");
    assert.equal(controller.mirror("horizontal"), false, "nothing selected");
    assert.equal(controller.handleDelete(), false, "nothing selected");

    controller.handleStart({ x: 2, y: 2 });
    assert.equal(controller.rotate("cw"), false, "dragging");
    assert.equal(controller.mirror("horizontal"), false, "dragging");
    controller.handleEnd();
    assert.equal(controller.rotate("cw"), true);
    assert.equal(controller.mirror("horizontal"), true);
    controller.mirrorable = false;
    assert.equal(controller.mirror("horizontal"), false, "not mirrorable");

    assert.equal(controller.handleDelete(), true);
    assert.equal(map.get(id), undefined);
  });
});

describe("UVController drag", () => {
  test("previews each move without committing, then commits on release", () => {
    const { map, controller, drag, previewed, previews, rect } = createUvController();
    const { id } = map.create(kSquare);
    const dragged: unknown[] = [];
    const ended: unknown[] = [];
    map.on("region-dragging", ({ region }) => dragged.push(region.bounds));
    map.on("region-drag-ended", (event) => ended.push(event));

    drag([2, 2], [6, 6], [7, 8]);
    assert.deepEqual(dragged, [kAtOrigin, { ...kSquare, x: 4, y: 4 }, { ...kSquare, x: 5, y: 6 }]);
    assert.deepEqual(previewed(), [{ ...kSquare, x: 5, y: 6 }]);
    assert.deepEqual(rect(id), kAtOrigin);
    assert.equal(controller.cursor, "grabbing");

    controller.handleEnd();
    assert.deepEqual(rect(id), { ...kSquare, x: 5, y: 6 });
    assert.equal(previews.at(-1), null);
    assert.deepEqual(ended, [{ id, committed: true }]);
    assert.equal(controller.cursor, "grab");
  });

  test("a click without a move commits nothing", () => {
    const { map, click } = createUvController();
    const { id } = map.create(kSquare);
    const ended: unknown[] = [];
    map.on("region-moved", () => assert.fail("region-moved"));
    map.on("region-drag-ended", (event) => ended.push(event));

    click(2, 2);
    assert.deepEqual(ended, [{ id, committed: false }]);
  });

  test("stays inside the canvas", () => {
    const { map, drag, previewed } = createUvController({}, 16);
    map.create(kSquare);
    drag([2, 2], [100, 100]);
    assert.deepEqual(previewed(), [{ ...kSquare, x: 8, y: 8 }]);
  });

  test("cancelDrag reverts the preview and commits nothing", () => {
    const { map, controller, drag, previews, rect } = createUvController();
    const { id } = map.create(kSquare);
    const dragged: unknown[] = [];
    map.on("region-dragging", ({ region }) => dragged.push(region.bounds));

    drag([2, 2], [6, 6]);
    controller.cancelDrag();
    controller.handleEnd();
    assert.deepEqual(dragged.at(-1), kAtOrigin);
    assert.equal(previews.at(-1), null);
    assert.deepEqual(rect(id), kAtOrigin);
  });

  test("a region a peer is dragging can be selected but not moved or resized", () => {
    const { map, controller, drag, peerDragged, rect } = createUvController({ resizable: true });
    const { id } = map.create(kSquare);
    peerDragged.add(id);
    for (const from of [[2, 2], [8, 8]] as [number, number][]) {
      drag(from, [12, 12]);
      controller.handleEnd();
      assert.deepEqual(rect(id), kAtOrigin, String(from));
    }
  });

  test("grabbing any cell of an unfolded region drags the whole net", () => {
    const { map, controller, drag, previewed } = createUvController({}, 64);
    const { id } = map.create({ width: 4, height: 4 });
    map.applyState(id, "unfolded");
    map.select(id);
    const faces: unknown[] = [];
    map.on("region-dragging", ({ face }) => faces.push(face));
    const moved = { x: 2, y: 3, width: 8, height: 12 };

    drag([6, 10], [8, 13]);
    assert.deepEqual(faces, [null, null]);
    assert.deepEqual(previewed(), [moved]);
    controller.handleEnd();
    assert.deepEqual(map.get(id)?.bounds, moved);
  });
});

describe("UVController snapping", () => {
  function snapping(
    resizable = false
  ) {
    const setup = createUvController({ resizable }, 64);
    setup.grid.size = 16;
    setup.grid.snap = true;

    return { ...setup, id: setup.map.create(kSquare).id };
  }

  test("a drag moves the top-left to the nearest cell line, even from an unaligned start", () => {
    const { map, id, controller, drag, rect } = snapping();
    drag([2, 2], [9, 13]);
    controller.handleEnd();
    assert.deepEqual(rect(id), { ...kSquare, x: 0, y: 16 });

    map.move(id, { ...kSquare, x: 3, y: 0 });
    drag([4, 2], [5, 2]);
    controller.handleEnd();
    assert.deepEqual(rect(id), kAtOrigin);
  });

  test("a resize moves the grabbed edge to the nearest cell line", () => {
    const { map, id, controller, drag, rect } = snapping(true);
    map.select(id);
    drag([8, 8], [19, 30]);
    controller.handleEnd();
    assert.deepEqual(rect(id), { x: 0, y: 0, width: 16, height: 32 });

    map.move(id, { x: 20, y: 20, width: 16, height: 32 });
    drag([20, 20], [17, 34]);
    controller.handleEnd();
    assert.deepEqual(rect(id), { x: 16, y: 32, width: 20, height: 20 });
  });

  test("bypassing the snap mid-drag follows the pointer, releasing it snaps again", () => {
    const { id, controller, drag, previewed, rect } = snapping();
    drag([2, 2], [7, 2]);
    controller.snapBypassed = true;
    assert.deepEqual(previewed(), [{ ...kSquare, x: 5, y: 0 }]);
    controller.snapBypassed = false;
    controller.handleEnd();
    assert.deepEqual(rect(id), kAtOrigin);
  });
});
