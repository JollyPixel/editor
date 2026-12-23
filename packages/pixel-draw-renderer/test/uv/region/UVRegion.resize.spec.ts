// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  UVNet,
  type UVGeometry
} from "#src/uv/region/UVRegion.ts";
import type { SelectionRect } from "#src/types.ts";
import { makeRect } from "../../helpers/uv/map.ts";
import {
  readRects,
  spreadRegion,
  stackedRegion
} from "../../helpers/uv/region.ts";

// CONSTANTS
const kEveryHandle = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const kGrid = {
  front: makeRect(10, 10),
  back: makeRect(14, 10),
  left: makeRect(18, 10),
  right: makeRect(10, 14),
  top: makeRect(14, 14),
  bottom: makeRect(18, 14)
};
const kShared = {
  top: makeRect(0, 0),
  bottom: makeRect(0, 0),
  front: makeRect(4, 0),
  back: makeRect(4, 0),
  east: makeRect(8, 0)
};

describe("UVRegion.resized", () => {
  test("a stacked region resizes every face, keeping its rotation and compound parts", () => {
    const rect = makeRect(2, 3, 6, 10);
    const compound: UVGeometry = {
      shape: "compound",
      rect: makeRect(0, 0),
      parts: [makeRect(0, 0, 0.5, 1)]
    };
    const region = stackedRegion(makeRect(0, 0), { faces: { side: compound, bottom: makeRect(0, 0) } });
    assert.deepEqual(region.resized(rect).toLayout().faces, {
      side: { ...compound, rect },
      bottom: rect
    });

    const rotated = stackedRegion(makeRect(0, 0)).rotated("cw").resized(rect);
    assert.deepEqual(rotated.slotGeometry("front"), { ...rect, rotation: 1 });
    assert.deepEqual(rotated.free().slotGeometry("top"), { ...rect, rotation: 1 });
  });

  test("a free region resizes one active slot, keeping its orientation and corner", () => {
    const triangle: UVGeometry = { shape: "triangle", corner: "top-left", rect: makeRect(0, 0) };
    const region = spreadRegion("free", { ...kGrid, left: triangle }, ["left", "top"]).rotated("cw", "top");
    const rect = makeRect(1, 1, 3, 9);

    assert.deepEqual(region.resized(rect, "top").slotGeometry("top"), { ...rect, rotation: 1 });
    assert.deepEqual(region.resized(rect, "left").slotGeometry("left"), { ...triangle, rect });
    assert.deepEqual(region.resized(rect, "top").slotGeometry("left"), triangle);
    assert.equal(region.resized(rect, "front"), region);
    const net = spreadRegion("unfolded", kGrid, ["front"]);
    assert.equal(net.resized(rect, "back"), net);
  });

  test("rejects a size below one pixel", () => {
    for (const rect of [makeRect(0, 0, 0, 4), makeRect(0, 0, 4, 0)]) {
      assert.throws(() => stackedRegion(makeRect(0, 0)).resized(rect), RangeError);
    }
  });

  test("an unfolded face slides the neighbors its edges touch", () => {
    type Faces = Record<string, SelectionRect>;
    const chain = {
      front: makeRect(0, 0),
      back: makeRect(0, 4),
      left: makeRect(4, 0, 4, 6),
      right: makeRect(8, 4),
      top: makeRect(4, 6, 4, 2)
    };
    const apart = { front: makeRect(0, 0), back: makeRect(8, 0) };
    const blocked = { front: makeRect(0, 0), right: makeRect(0, 4), back: makeRect(4, 0, 4, 8) };
    const cases: [string, Faces, string, SelectionRect, Faces][] = [
      ["pushes a row", kGrid, "back", makeRect(14, 10, 7, 4), { left: makeRect(21, 10) }],
      ["pushes away from a north-west corner", kGrid, "top", makeRect(12, 13, 6, 5), {
        front: makeRect(10, 9),
        back: makeRect(14, 9),
        right: makeRect(8, 14)
      }],
      ["pulls back only the touching face", kGrid, "front", makeRect(10, 10, 4, 2), {
        right: makeRect(10, 12)
      }],
      ["passes a push on, and no further", chain, "front", makeRect(0, 0, 6, 4), {
        left: makeRect(6, 0, 4, 6),
        right: makeRect(10, 4)
      }],
      ["leaves a face out of reach", apart, "front", makeRect(0, 0, 6, 4), {}],
      ["pushes it once reached", apart, "front", makeRect(0, 0, 10, 4), { back: makeRect(10, 0) }],
      ["never pulls into a face that stays", blocked, "front", makeRect(0, 0, 2, 4), {}]
    ];
    for (const [name, faces, slot, rect, moved] of cases) {
      const region = spreadRegion("unfolded", faces);
      assert.deepEqual(readRects(region.resized(rect, slot)), { ...faces, [slot]: rect, ...moved }, name);
    }
  });

  test("an aligned edge moves the whole line, stopping at a face off it", () => {
    const grid = spreadRegion("unfolded", kGrid).resized(makeRect(10, 10, 4, 6), "front", { aligned: true });
    assert.deepEqual(readRects(grid), {
      front: makeRect(10, 10, 4, 6),
      back: makeRect(14, 10, 4, 6),
      left: makeRect(18, 10, 4, 6),
      right: makeRect(10, 16),
      top: makeRect(14, 16),
      bottom: makeRect(18, 16)
    });

    const uneven = { front: makeRect(0, 0), back: makeRect(4, 0, 4, 6), left: makeRect(8, 0) };
    const resized = spreadRegion("unfolded", uneven)
      .resized(makeRect(0, 0, 4, 5), "front", { aligned: true });
    assert.deepEqual(readRects(resized), { ...uneven, front: makeRect(0, 0, 4, 5) });
  });

  test("slots sharing a cell resize together and push their neighbors once", () => {
    const net = new UVNet([[["top", "bottom"], ["front", "back"], "east"]]);
    const region = spreadRegion("free", kShared).unfold(net);
    assert.deepEqual(readRects(region.resized(makeRect(0, 0, 6, 4), "bottom")), {
      top: makeRect(0, 0, 6, 4),
      bottom: makeRect(0, 0, 6, 4),
      front: makeRect(6, 0),
      back: makeRect(6, 0),
      east: makeRect(10, 0)
    });
  });
});

test("resizeTargets offers the shared rect, the selected slot or each net cell", () => {
  const stacked = stackedRegion(makeRect(0, 0));
  const shared = { id: "r1", slot: null, rect: makeRect(0, 0), handles: kEveryHandle };
  assert.deepEqual(stacked.resizeTargets("top"), [shared]);

  const free = spreadRegion("free", kGrid, ["front", "top"]);
  assert.deepEqual(free.resizeTargets("top"), [
    { id: "r1", slot: "top", rect: kGrid.top, handles: kEveryHandle }
  ]);
  assert.deepEqual(free.resizeTargets(null), []);
  assert.deepEqual(free.resizeTargets("back"), []);

  assert.deepEqual(spreadRegion("unfolded", kShared).resizeTargets("back"), [
    { id: "r1", slot: "top", rect: kShared.top, handles: ["e", "s"] },
    { id: "r1", slot: "front", rect: kShared.front, handles: ["e", "s"] },
    { id: "r1", slot: "east", rect: kShared.east, handles: ["e", "s"] }
  ]);
});
