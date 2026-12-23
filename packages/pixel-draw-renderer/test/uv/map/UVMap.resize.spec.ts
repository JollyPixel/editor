// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { SelectionRect } from "#src/types.ts";
import {
  freeData,
  makeRect,
  makeUvMap,
  readBounds,
  recordEvents,
  stackedData
} from "../../helpers/uv/map.ts";

describe("UVMap resize", () => {
  test("commits as a state change, an unchanged or unknown one not at all", () => {
    const map = makeUvMap();
    const region = map.restore(stackedData("r1", makeRect(0, 0)));
    const events = recordEvents(map, "region-state-changed");

    assert.equal(map.resize("r1", makeRect(0, 0)), false);
    assert.equal(map.resize("missing", makeRect(0, 0, 8)), false);
    assert.equal(map.previewResize("missing", makeRect(0, 0, 8)), null);
    assert.equal(map.resize("r1", makeRect(0, 0, 6, 3)), true);
    assert.deepEqual(events, [{ region: map.get("r1"), previous: region.toJSON(), net: null }]);
    assert.deepEqual(map.get("r1")?.bounds, makeRect(0, 0, 6, 3));
  });

  test("stops the moved edges at the overflow limit", () => {
    const cases: [number, SelectionRect, SelectionRect][] = [
      [0, makeRect(26, -5, 12, 11), makeRect(26, 0, 6, 6)],
      [0, makeRect(-5, 2, 35, 40), makeRect(0, 2, 30)],
      [0, makeRect(26, 2, 0, -4), makeRect(26, 2, 1)],
      [4, makeRect(26, -10, 12, 16), makeRect(26, -4, 10)],
      [Infinity, makeRect(-100, -50, 300, 200), makeRect(-100, -50, 300, 200)]
    ];
    for (const [overflow, rect, expected] of cases) {
      const map = makeUvMap();
      map.overflow = overflow;
      map.restore(stackedData("r1", makeRect(26, 2)));
      map.resize("r1", rect);
      assert.deepEqual(map.get("r1")?.bounds, expected, `${overflow} ${JSON.stringify(rect)}`);
    }
  });

  test("stops an unfolded face once a sliding neighbor reaches the border", () => {
    const map = makeUvMap();
    const { id } = map.create({ width: 4, height: 4 });
    map.applyState(id, "unfolded");
    map.resize(id, makeRect(0, 0, 40, 4), "front");

    const { x, width } = readBounds(map, id);
    assert.deepEqual([x, x + width], [0, 32]);
  });

  test("previews the clamped region without storing it, naming only a free face", () => {
    const map = makeUvMap();
    const stored = map.restore(stackedData("stacked", makeRect(0, 0)));
    map.restore({ ...freeData("net", { front: makeRect(0, 0) }), state: "unfolded" });
    map.restore(freeData("free", { front: makeRect(0, 0) }));
    const events = recordEvents(map, "region-dragging");

    const preview = map.previewResize("stacked", makeRect(0, 0, 50, 4));
    assert.deepEqual(preview?.bounds, makeRect(0, 0, 32, 4));
    assert.equal(map.get("stacked"), stored);
    map.previewResize("net", makeRect(0, 0, 6), "front");
    map.previewResize("free", makeRect(0, 0, 6), "front");
    assert.equal(events[0].region, preview);
    assert.deepEqual(events.map(({ face }) => face), [null, null, "front"]);
  });
});

describe("UVMap rotate and mirror", () => {
  test("a rotation reports a reorientation and is clamped back inside the canvas", () => {
    const map = makeUvMap();
    const region = map.restore(stackedData("r1", makeRect(28, 0, 4, 16)));
    map.on("region-state-changed", () => assert.fail("region-state-changed"));
    const events = recordEvents(map, "region-reoriented");

    assert.equal(map.rotate("missing", "cw"), false);
    assert.equal(map.rotate("r1", "cw"), true);
    const rotated = map.get("r1");
    assert.deepEqual(rotated?.slotGeometry("front"), { ...makeRect(16, 0, 16, 4), rotation: 1 });
    assert.deepEqual(events.splice(0), [{
      region: rotated,
      previous: region.toJSON(),
      face: null,
      operation: "rotate"
    }]);

    map.move("r1", makeRect(4, 4, 4, 16));
    assert.deepEqual(
      map.get("r1")?.slotGeometry("front"),
      { ...makeRect(4, 4, 16, 4), rotation: 1 },
      "a move keeps the size and rotation"
    );
    assert.equal(map.restoreOrientation(region.toJSON(), "mirror"), true);
    assert.deepEqual(map.get("r1")?.toJSON(), region.toJSON());
    assert.deepEqual(events.map(({ face, operation }) => [face, operation]), [[null, "mirror"]]);
  });

  test("a free region reorients and clamps only the given slot", () => {
    const map = makeUvMap();
    map.restore(freeData("r1", { front: makeRect(0, 0, 4, 16), top: makeRect(28, 0, 4, 16) }));
    const events = recordEvents(map, "region-reoriented");

    assert.equal(map.mirror("r1", "horizontal"), false);
    assert.equal(map.rotate("r1", "cw", "top"), true);
    assert.equal(map.mirror("r1", "horizontal", "front"), true);
    const region = map.get("r1");
    assert.deepEqual(region?.slotGeometry("top"), { ...makeRect(16, 0, 16, 4), rotation: 1 });
    assert.deepEqual(region?.slotGeometry("front"), { ...makeRect(0, 0, 4, 16), mirrored: true });
    assert.deepEqual(events.map(({ face, operation }) => [face, operation]), [
      ["top", "rotate"],
      ["front", "mirror"]
    ]);
  });
});
