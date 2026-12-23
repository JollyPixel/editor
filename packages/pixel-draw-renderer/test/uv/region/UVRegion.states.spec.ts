// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  DEFAULT_UV_SLOTS,
  UVNet,
  type UVGeometry
} from "#src/uv/region/UVRegion.ts";
import {
  makeRect,
  makeUvMap,
  recordEvents
} from "../../helpers/uv/map.ts";
import {
  readRects,
  spreadRegion,
  stackedRegion
} from "../../helpers/uv/region.ts";

// CONSTANTS
const kRect = makeRect(1, 2, 3, 4);
const kTriangle: UVGeometry = {
  shape: "triangle",
  corner: "bottom-right",
  rect: kRect
};
const kPole = {
  front: makeRect(6, 6),
  back: makeRect(6, 6),
  left: makeRect(0, 6, 16, 4),
  right: makeRect(0, 6, 16, 4),
  top: makeRect(6, 0, 4, 16),
  bottom: makeRect(6, 0, 4, 16)
};
const kStrip = new UVNet([DEFAULT_UV_SLOTS]);

describe("UVRegion.stack", () => {
  test("keeps the requested face when it is among the largest rectangles, else the first one", () => {
    const large = { ...kRect, x: 9 };
    const compound: UVGeometry = {
      shape: "compound",
      rect: kRect,
      parts: [makeRect(0, 0, 1, 0.5)]
    };
    const cases: [string, Record<string, UVGeometry>, string | null, string][] = [
      ["largest", kPole, null, "left"],
      ["requested", kPole, "top", "top"],
      ["requested but smaller", kPole, "front", "left"],
      ["requested but smaller, listed last", { front: kRect, top: makeRect(9, 9, 1) }, "top", "front"],
      ["requested triangle", { left: kTriangle, top: large }, "left", "top"],
      ["requested compound", { side: compound, top: large }, "side", "top"],
      ["triangles only", { left: kTriangle, right: kTriangle }, "right", "right"]
    ];
    for (const [name, faces, slot, expected] of cases) {
      const region = spreadRegion("free", faces);
      const stacked = region.stack(slot);
      assert.equal(stacked.state, "stacked", name);
      assert.equal(stacked.stackedFace, expected, name);
      assert.deepEqual(stacked.bounds, region.slotRect(expected), name);
    }
  });

  test("freeing gathers the faces on the moved rect, each with its own shape and size", () => {
    const region = spreadRegion("free", { ...kPole, left: { ...kTriangle, rect: makeRect(9, 9, 1) } });
    const stacked = region.stack().movedTo({ x: 20, y: 10 });
    const expected = Object.entries(kPole)
      .map(([slot, rect]) => [slot, { ...rect, x: 20, y: 10 }]);
    const free = stacked.free();
    assert.deepEqual(readRects(free), { ...Object.fromEntries(expected), left: makeRect(20, 10, 1) });
    assert.deepEqual(free.slotGeometry("left"), { ...kTriangle, rect: makeRect(20, 10, 1) });
  });

  test("a transition to the current state returns the same region", () => {
    const stacked = stackedRegion(kRect);
    const free = stacked.free();
    const net = stacked.unfold();
    assert.equal(stacked.stack(), stacked);
    assert.equal(free.free(), free);
    assert.equal(net.unfold(), net);
    assert.equal(stacked.state, "stacked");
  });
});

describe("UVRegion.unfold", () => {
  test("packs the active faces two by two from the region origin", () => {
    const net = stackedRegion(makeRect(8, 8)).unfold();
    assert.deepEqual(readRects(net), {
      front: makeRect(8, 8),
      back: makeRect(12, 8),
      left: makeRect(8, 12),
      right: makeRect(12, 12),
      top: makeRect(8, 16),
      bottom: makeRect(12, 16)
    });
    assert.deepEqual(net.slotRect("top"), makeRect(8, 8, 8, 12), "every slot reports the net bounds");
    assert.deepEqual(readRects(net.free()), readRects(net));
    assert.deepEqual(net.stack().bounds, makeRect(8, 8));
    assert.deepEqual(net.stack("bottom").bounds, makeRect(12, 16));
    assert.deepEqual(
      readRects(net.free().resized(makeRect(40, 40), "top").unfold()),
      readRects(net),
      "a hand-made layout is discarded"
    );
  });

  test("fills the rows by face size, keeping shapes", () => {
    const cases: [string, Record<string, UVGeometry>, object][] = [
      ["one face", { a: makeRect(7, 3) }, { a: makeRect(7, 3) }],
      ["five faces", {
        a: { ...kTriangle, rect: makeRect(0, 0) },
        b: makeRect(0, 0),
        c: makeRect(0, 0),
        d: makeRect(0, 0),
        e: makeRect(0, 0)
      }, {
        a: makeRect(0, 0),
        b: makeRect(4, 0),
        c: makeRect(0, 4),
        d: makeRect(4, 4),
        e: makeRect(0, 8)
      }],
      ["shorter cells beside a taller one", {
        a: makeRect(0, 0, 2, 6),
        b: makeRect(0, 0, 5, 3),
        c: makeRect(0, 0, 4, 1),
        d: makeRect(0, 0, 1)
      }, {
        a: makeRect(0, 0, 2, 6),
        b: makeRect(2, 0, 5, 3),
        c: makeRect(2, 3, 4, 1),
        d: makeRect(6, 3, 1)
      }]
    ];
    for (const [name, faces, expected] of cases) {
      assert.deepEqual(readRects(spreadRegion("free", faces).unfold()), expected, name);
    }
    const [, [, triangle]] = cases;
    const net = spreadRegion("free", triangle).unfold();
    assert.deepEqual(net.slotGeometry("a"), triangle.a);

    const pole = spreadRegion("free", kPole).unfold();
    assert.deepEqual([pole.bounds.width, pole.bounds.height], [24, 16]);
    const rects = readRects(pole);
    assert.deepEqual([rects.left.x, rects.left.y], [pole.bounds.x + 8, pole.bounds.y]);
    assert.deepEqual([rects.right.x, rects.right.y], [pole.bounds.x + 8, pole.bounds.y + 4]);
  });
});

describe("UVNet", () => {
  test("places each active slot in its grid cell, columns and rows as large as their content", () => {
    const net = new UVNet([[null, "a", "b"], ["c", "d", "off"]]);
    const region = spreadRegion("free", {
      a: makeRect(10, 20, 2, 3),
      b: makeRect(10, 20, 4, 1),
      c: makeRect(10, 20, 1, 2),
      d: makeRect(10, 20, 3, 5),
      off: makeRect(10, 20, 9)
    }, ["a", "b", "c", "d"]).unfold(net);
    assert.deepEqual(readRects(region), {
      a: makeRect(11, 20, 2, 3),
      b: makeRect(14, 20, 4, 1),
      c: makeRect(10, 23, 1, 2),
      d: makeRect(11, 23, 3, 5)
    });
  });

  test("gives a shared cell the rectangle of its first listed active slot", () => {
    const net = new UVNet([[["top", "bottom", "front"], "back"]]);
    const region = spreadRegion("free", {
      top: makeRect(10, 20, 9),
      bottom: makeRect(10, 20, 2, 3),
      front: makeRect(10, 20, 5, 1),
      back: makeRect(10, 20)
    }, ["bottom", "front", "back"]).unfold(net);
    assert.deepEqual(readRects(region), {
      bottom: makeRect(10, 20, 2, 3),
      front: makeRect(10, 20, 2, 3),
      back: makeRect(12, 20)
    });
  });

  test("packs the region when an active slot has no cell", () => {
    const net = new UVNet([["front", "back"]]);
    const region = stackedRegion(kRect);
    assert.deepEqual(net.missingSlots(["front", "top", "lid"]), ["top", "lid"]);
    assert.deepEqual(UVNet.packed.missingSlots(["lid"]), []);
    assert.deepEqual(readRects(region.unfold(net)), readRects(region.unfold()));
  });

  test("freezes its cells, empty ones becoming null, and rejects an empty grid or a repeated slot", () => {
    const net = new UVNet([["top", ["front", "back"], [], null]]);
    assert.deepEqual(net.rows, [[["top"], ["front", "back"], null, null]]);
    assert.ok(Object.isFrozen(net.rows[0][1]));
    for (const rows of [[[null], []], [["top"], [null, "top"]], [[["top", "bottom"], ["bottom"]]]]) {
      assert.throws(() => new UVNet(rows), RangeError, JSON.stringify(rows));
    }
  });
});

describe("UVMap unfolding", () => {
  test("uses the map net for applyState and create, and unfolds again only on request", () => {
    const map = makeUvMap({ x: 64, y: 64 });
    const packed = map.create({ width: 4, height: 4, state: "unfolded" });
    const events = recordEvents(map, "region-state-changed");
    map.net = kStrip;

    assert.deepEqual(packed.bounds, makeRect(0, 0, 8, 12));
    assert.equal(map.applyState(packed.id, "unfolded"), false);
    assert.equal(map.unfold(packed.id), true);
    assert.equal(map.unfold(packed.id, kStrip), false);
    assert.deepEqual(map.get(packed.id)?.bounds, makeRect(0, 0, 24, 4));
    assert.deepEqual(events.map(({ previous, net }) => [previous.state, net]), [["unfolded", kStrip]]);
    assert.deepEqual(map.create({ width: 4, height: 4, state: "unfolded" }).bounds, makeRect(16, 0, 24, 4));
  });

  test("selects and moves the net as a whole", () => {
    const map = makeUvMap({ x: 64, y: 64 });
    const { id } = map.create({ width: 4, height: 4, state: "unfolded" });
    const events = recordEvents(map, "region-moved");
    map.select(id, "top");
    map.move(id, makeRect(4, 4, 8, 12), "top");

    assert.equal(map.selectedSlot, null);
    assert.deepEqual(map.get(id)?.bounds, makeRect(4, 4, 8, 12));
    assert.deepEqual(events.map(({ face, previousRect }) => [face, previousRect]), [
      [null, makeRect(0, 0, 8, 12)]
    ]);
  });

  test("shifts an overhanging net inside, leaving extra height off the far edge", () => {
    const map = makeUvMap({ x: 16, y: 16 });
    const { id } = map.create({ width: 8, height: 8 });
    map.move(id, makeRect(8, 8, 8));
    map.applyState(id, "unfolded");
    assert.deepEqual(map.get(id)?.bounds, makeRect(0, 0, 16, 24));
  });
});
