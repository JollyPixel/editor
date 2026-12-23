// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { DEFAULT_UV_SLOTS } from "#src/uv/region/UVRegion.ts";
import { createUvController } from "../../helpers/uv/controller.ts";

// CONSTANTS
const kSquare = {
  width: 8,
  height: 8
};

function sixFaces() {
  const setup = createUvController();
  const { id } = setup.map.create(kSquare);
  setup.map.applyState(id, "free");

  return { ...setup, id };
}

describe("UVController cycling through an overlapping stack", () => {
  test("each repeat click selects the next face on release, wrapping around", () => {
    const { map, controller, click } = sixFaces();
    const picked: unknown[] = [];
    for (let index = 0; index <= DEFAULT_UV_SLOTS.length; index++) {
      click(2, 2);
      picked.push(map.selectedSlot);
    }
    assert.deepEqual(picked, [...DEFAULT_UV_SLOTS, DEFAULT_UV_SLOTS[0]]);

    controller.handleStart({ x: 2, y: 2 });
    assert.equal(map.selectedSlot, "front");
    controller.handleEnd();
    assert.equal(map.selectedSlot, "back");
  });

  test("dragging moves the face the cycle landed on without cycling", () => {
    const { map, id, controller, click, drag, rect } = sixFaces();
    click(2, 2);
    click(2, 2);
    drag([2, 2], [6, 6]);
    controller.handleEnd();
    assert.equal(map.selectedSlot, "back");
    assert.deepEqual(rect(id, "back"), { x: 4, y: 4, ...kSquare });
    assert.deepEqual(rect(id, "top"), { x: 0, y: 0, ...kSquare });
  });

  test("a cancelled press or a drag released where it started does not cycle", () => {
    const { map, controller, click, drag } = sixFaces();
    click(2, 2);
    drag([2, 2]);
    controller.cancelDrag();
    controller.handleEnd();
    assert.equal(map.selectedSlot, "front", "cancelled");

    drag([2, 2], [20, 20], [2, 2]);
    controller.handleEnd();
    assert.equal(map.selectedSlot, "front", "returned");
  });

  test("dragging a face out of the stack, a miss or an external selection restarts the cycle", () => {
    const dragged = sixFaces();
    dragged.drag([2, 2], [22, 22]);
    dragged.controller.handleEnd();
    dragged.controller.handleStart({ x: 2, y: 2 });
    assert.equal(dragged.map.selectedSlot, "back");

    const missed = sixFaces();
    missed.click(2, 2);
    missed.click(2, 2);
    missed.click(30, 30);
    missed.map.showAll = true;
    missed.click(2, 2);
    assert.equal(missed.map.selectedSlot, "front");

    const { map, id, click } = sixFaces();
    click(2, 2);
    map.select(id, "top");
    click(2, 2);
    assert.equal(map.selectedSlot, "top", "the selected face is painted last, so it is hit first");
    click(2, 2);
    assert.equal(map.selectedSlot, "bottom");
  });

  test("a miss that keeps the selection restarts the cycle on it", () => {
    const { map, click } = createUvController({ deselectOnEmptyClick: false });
    for (const id of ["first", "second"]) {
      map.restore({ id, color: "#f00", state: "stacked", rect: { x: 0, y: 0, ...kSquare } });
    }
    const picked: unknown[] = [];
    for (const position of [2, 2, 20, 2, 2]) {
      click(position, position);
      picked.push(map.selectedRegionId);
    }
    assert.deepEqual(picked, ["first", "second", "second", "second", "first"]);
  });

  test("repeat clicks never reach a region that only partly overlaps", () => {
    const { map, controller, click, drag } = createUvController();
    for (const [id, position] of [["below", 0], ["above", 16]] as const) {
      map.restore({ id, color: "#f00", state: "stacked", rect: { x: position, y: position, ...kSquare } });
    }
    drag([20, 20], [8, 8]);
    controller.handleEnd();
    for (let index = 0; index < 3; index++) {
      click(6, 6);
      assert.equal(map.selectedRegionId, "above", `click ${index}`);
    }
    click(2, 2);
    assert.equal(map.selectedRegionId, "below", "its uncovered part stays selectable");
    click(2, 2);
    assert.deepEqual([map.selectedRegionId, map.selectedSlot], ["below", null]);
  });
});
