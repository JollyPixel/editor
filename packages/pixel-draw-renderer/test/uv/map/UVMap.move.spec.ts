// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { UVMap } from "#src/uv/map/UVMap.ts";
import type { SelectionRect } from "#src/types.ts";
import {
  freeData,
  makeRect,
  makeUvMap,
  readBounds,
  recordEvents,
  stackedData
} from "../../helpers/uv/map.ts";

// CONSTANTS
const kOuter = makeRect(4, 4, 8);
const kInner = makeRect(6, 6, 2);
const kFree = freeData("free", { front: makeRect(0, 0), back: makeRect(0, 0) });

describe("UVMap move", () => {
  test("stores and reports the clamped rect, a stacked region ignoring the slot", () => {
    const map = makeUvMap();
    map.restore(stackedData("r1", makeRect(0, 0)));
    const events = recordEvents(map, "region-moved");

    assert.equal(map.move("missing", makeRect(1, 1)), false);
    assert.equal(map.move("r1", makeRect(10, 9)), true);
    assert.equal(map.move("r1", makeRect(100, -100, 9), "top"), true);
    assert.deepEqual(map.get("r1")?.bounds, makeRect(28, 0));
    assert.deepEqual(events.map(({ region, face, previousRect }) => [region.bounds, face, previousRect]), [
      [makeRect(10, 9), null, makeRect(0, 0)],
      [makeRect(28, 0), null, makeRect(10, 9)]
    ]);
  });

  test("a free region moves one active slot, and none without a valid one", () => {
    const map = makeUvMap();
    map.restore({ ...kFree, activeFaces: ["front"] });
    const events = recordEvents(map, "region-moved");

    assert.equal(map.move("free", makeRect(10, 10), "front"), true);
    for (const slot of [null, "back", "missing"]) {
      assert.equal(map.move("free", makeRect(5, 5), slot), false, `${slot}`);
      assert.equal(map.rotate("free", "cw", slot), false, `${slot}`);
    }
    const free = map.get("free");
    assert.deepEqual(free?.slotRect("front"), makeRect(10, 10));
    assert.deepEqual(free?.slotRect("back"), makeRect(0, 0));
    assert.deepEqual(events.map(({ face }) => face), ["front"]);
  });

  test("previewMove reports the clamped region without storing it", () => {
    const map = makeUvMap();
    const stored = map.restore({
      ...kFree,
      faces: { left: { shape: "triangle", corner: "top-right", rect: makeRect(0, 0) } }
    });
    const events = recordEvents(map, "region-dragging");
    const preview = map.previewMove("free", makeRect(100, 6), "left");

    assert.deepEqual(preview?.slotGeometry("left"), {
      shape: "triangle",
      corner: "top-right",
      rect: makeRect(28, 6)
    });
    assert.deepEqual(events, [{ region: preview, face: "left" }]);
    assert.equal(map.get("free"), stored);
    assert.equal(map.previewMove("missing", makeRect(0, 0)), null);
    assert.equal(events.length, 1);
  });

  test("the overflow widens the limits, a whole net staying inside them", () => {
    const map = makeUvMap();
    map.overflow = 2;
    const { id } = map.create({ width: 4, height: 4 });
    map.applyState(id, "unfolded");
    const { width, height } = readBounds(map, id);
    map.move(id, makeRect(100, -100, width, height));

    assert.deepEqual(map.get(id)?.bounds, makeRect(34 - width, -2, width, height));
    assert.deepEqual(map.bounds.limit, makeRect(-2, -2, 36));
    map.overflow = 0;
    assert.equal(map.bounds.limit, null);
  });

  test("a locked region refuses every edit but a rename, a restore or a deletion", () => {
    const map = makeUvMap();
    const region = map.restore(stackedData("r1", makeRect(0, 0)));
    map.lockedIds = ["r1"];
    map.showAll = true;

    assert.equal(map.isEditable("r1"), false);
    assert.equal(map.move("r1", makeRect(1, 1)), false);
    assert.equal(map.resize("r1", makeRect(0, 0, 8)), false);
    assert.equal(map.rotate("r1", "cw"), false);
    assert.equal(map.mirror("r1", "horizontal"), false);
    assert.equal(map.applyState("r1", "free"), false);
    assert.equal(map.unfold("r1"), false);
    assert.equal(map.previewMove("r1", makeRect(1, 1)), null);
    assert.equal(map.previewResize("r1", makeRect(0, 0, 8)), null);
    assert.deepEqual(map.targetsWithin(makeRect(0, 0, 32)), []);
    assert.equal(map.get("r1"), region);

    assert.equal(map.rename("r1", "Locked"), true);
    assert.equal(map.restoreMove("r1", makeRect(-9, 3)), true);
    assert.deepEqual(map.get("r1")?.bounds, makeRect(-9, 3), "a restored move is not clamped");
    assert.equal(map.delete("r1"), true);
  });
});

describe("UVMap groups", () => {
  test("targetsWithin lists the editable regions fully inside a rect", () => {
    const cases: [string, SelectionRect, boolean][] = [
      ["strictly inside", kInner, true],
      ["on the inner edges", makeRect(4, 10, 8, 2), true],
      ["same rect", kOuter, true],
      ["crossing an edge", makeRect(10, 6, 4, 2), false],
      ["outside", makeRect(20, 20, 2), false]
    ];
    for (const [name, rect, nested] of cases) {
      const map = makeUvMap();
      map.restore(stackedData("outer", kOuter));
      map.restore(stackedData("inner", rect));
      const outer = { id: "outer", rect: kOuter, slot: null };

      map.select("outer");
      assert.deepEqual(map.targetsWithin(kOuter), [outer], `${name}, invisible`);
      map.showAll = true;
      assert.deepEqual(
        map.targetsWithin(kOuter),
        nested ? [outer, { id: "inner", rect, slot: null }] : [outer],
        name
      );
    }
  });

  test("targetsWithin lists the slots of a free region apart, an unfolded net as one", () => {
    const map = makeUvMap();
    map.showAll = true;
    const top = makeRect(8, 8, 2);
    map.restore(freeData("free", { front: kInner, back: makeRect(20, 20, 2), top }));
    assert.deepEqual(map.targetsWithin(kOuter), [
      { id: "free", rect: kInner, slot: "front" },
      { id: "free", rect: top, slot: "top" }
    ]);

    map.applyState("free", "unfolded");
    const rect = readBounds(map, "free");
    assert.deepEqual(map.targetsWithin(rect), [{ id: "free", rect, slot: null }]);
    assert.deepEqual(map.targetsWithin({ ...rect, width: rect.width - 1 }), []);
  });

  test("moveGroup moves every target inside one batch", () => {
    const batches: number[] = [];
    let moves = 0;
    const map = new UVMap({
      getCanvasSize: () => {
        return { x: 32, y: 32 };
      },
      batch: (apply) => {
        const before = moves;
        apply();
        batches.push(moves - before);
      }
    });
    map.restore(stackedData("outer", kOuter));
    map.restore(stackedData("inner", kInner));
    map.on("region-moved", () => moves++);

    assert.equal(map.moveGroup([
      { id: "outer", rect: makeRect(10, 4, 8), slot: null },
      { id: "inner", rect: makeRect(12, 6, 2), slot: null },
      { id: "missing", rect: kInner, slot: null }
    ]), true);
    assert.deepEqual(batches, [2]);
    assert.deepEqual([...map].map(({ bounds }) => bounds), [makeRect(10, 4, 8), makeRect(12, 6, 2)]);
    assert.equal(map.moveGroup([{ id: "missing", rect: kInner, slot: null }]), false);
  });

  test("previewMoveGroup folds the moves of one region into a single preview", () => {
    const map = makeUvMap();
    const stored = map.restore(kFree);
    const events = recordEvents(map, "region-dragging");
    const previews = map.previewMoveGroup([
      { id: "free", rect: makeRect(10, 0), slot: "front" },
      { id: "free", rect: makeRect(0, 10), slot: "back" }
    ]);

    assert.deepEqual(events, [{ region: previews[0], face: null }]);
    assert.equal(previews.length, 1);
    assert.deepEqual(previews[0].slotRect("front"), makeRect(10, 0));
    assert.deepEqual(previews[0].slotRect("back"), makeRect(0, 10));
    assert.equal(map.get("free"), stored);
  });
});
