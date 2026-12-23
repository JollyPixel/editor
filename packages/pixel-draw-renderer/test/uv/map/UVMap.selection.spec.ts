// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  freeData,
  makeRect,
  makeUvMap,
  recordEvents,
  stackedData
} from "../../helpers/uv/map.ts";

function twoRegions() {
  const map = makeUvMap();
  map.restore(stackedData("stacked", makeRect(0, 0)));
  map.restore({
    ...freeData("free", {
      left: makeRect(0, 0),
      top: makeRect(4, 0),
      front: makeRect(8, 0)
    }),
    activeFaces: ["top", "left"]
  });

  return map;
}

describe("UVMap selection", () => {
  test("a free region selects the requested active slot, else its first one", () => {
    const map = twoRegions();
    for (const [id, slot, expected] of [
      ["stacked", "top", null],
      ["free", null, "top"],
      ["free", "left", "left"],
      ["free", "front", "top"]
    ] as const) {
      map.select(id, slot);
      assert.deepEqual([map.selectedRegionId, map.selectedSlot], [id, expected], `${id} ${slot}`);
    }
  });

  test("reports each real change once, unknown ids none", () => {
    const map = twoRegions();
    const events = recordEvents(map, "selection-changed");
    map.select("free");
    map.select("free");
    map.select("missing");
    map.select("free", "left");
    map.applyState("free", "stacked");
    map.select(null);
    map.select(null);

    assert.deepEqual(events.map((event) => [event.selectedRegionId, event.selectedSlot]), [
      ["free", "top"],
      ["free", "left"],
      ["free", null],
      [null, null]
    ]);
  });
});

describe("UVMap visibility", () => {
  test("only the selected region is visible, unless showing all, and never a hidden one", () => {
    const map = twoRegions();
    function visible(): boolean[] {
      return ["stacked", "free"].map((id) => map.isVisible(id));
    }
    assert.deepEqual(visible(), [false, false]);
    map.select("free");
    assert.deepEqual(visible(), [false, true]);
    map.showAll = true;
    assert.deepEqual(visible(), [true, true]);
    map.hiddenIds = ["free"];
    assert.deepEqual(visible(), [true, false]);
    assert.equal(map.isEditable("free"), false);
    assert.equal(map.selectedRegionId, "free");
  });

  test("each preference defaults off and reports only its real changes", () => {
    const cases = [
      ["showAll", "visibility-changed", false, true],
      ["showRegionLabels", "label-visibility-changed", false, true],
      ["showSizeLabels", "size-label-visibility-changed", false, true],
      ["labelScope", "label-scope-changed", "all", "selected"]
    ] as const;
    for (const [property, type, off, on] of cases) {
      const map = makeUvMap();
      let changes = 0;
      map.on("changed", () => changes++);
      const events = recordEvents(map, type);
      assert.equal(map[property], off, property);
      for (const value of [on, on, off]) {
        Reflect.set(map, property, value);
      }
      assert.deepEqual(events, [{ [property]: on }, { [property]: off }], property);
      assert.equal(changes, 2, property);
    }
  });

  test("overflow, locked and hidden ids are copied and report only real changes", () => {
    const map = makeUvMap();
    let changes = 0;
    map.on("changed", () => changes++);
    for (const property of ["lockedIds", "hiddenIds"] as const) {
      const ids = ["a", "b"];
      map[property] = ids;
      ids.push("c");
      map[property] = new Set(["b", "a"]);
      assert.deepEqual([...map[property]], ["a", "b"], property);
      (map[property] as Set<string>).clear();
      assert.equal(map[property].size, 2, property);
    }
    assert.equal(changes, 2);

    const stored = [-3, NaN, 2.7, 2, Infinity].map((overflow) => {
      map.overflow = overflow;

      return map.overflow;
    });
    assert.deepEqual(stored, [0, 0, 2, 2, Infinity]);
    assert.equal(changes, 4);
  });

  test("endPreview reports how a drag ended", () => {
    const map = makeUvMap();
    const events = recordEvents(map, "region-drag-ended");
    map.endPreview("r1", true);
    assert.deepEqual(events, [{ id: "r1", committed: true }]);
  });
});
