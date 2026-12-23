// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  DEFAULT_UV_SLOTS,
  UVRegion,
  type UVGeometry
} from "#src/uv/region/UVRegion.ts";
import {
  uvSlotGeometries,
  uvSlotMask
} from "#src/uv/region/uvSlotMask.ts";
import { UVSlotMap } from "#src/uv/region/UVSlotMap.ts";
import { uvTargetKey } from "#src/uv/region/UVTarget.ts";
import { makeRect } from "../../helpers/uv/map.ts";
import {
  readRects,
  spreadRegion,
  stackedRegion
} from "../../helpers/uv/region.ts";

// CONSTANTS
const kRect = makeRect(1, 2, 3, 4);
const kMoved = makeRect(7, 8, 3, 4);
const kTriangle: UVGeometry = {
  shape: "triangle",
  corner: "top-right",
  rect: kRect
};
const kWider = { x: 2, y: 1 };
const kUnnoticed = { x: 1.01, y: 1 };
const kCells = {
  front: makeRect(0, 0, 8),
  back: makeRect(8, 0, 8),
  top: makeRect(16, 0, 8)
};

function sameForEverySlot(
  geometry: UVGeometry
): Record<string, UVGeometry> {
  return Object.fromEntries(DEFAULT_UV_SLOTS.map((slot) => [slot, geometry]));
}

describe("UVRegion construction", () => {
  test("a stacked region shares one rect between the default slots, in paint order", () => {
    const region = stackedRegion(kRect);
    assert.deepEqual(region.slots, ["front", "back", "left", "right", "top", "bottom"]);
    assert.deepEqual(region.activeSlots, region.slots);
    assert.deepEqual(region.listSlots(), [{ slot: null, geometry: kRect }]);
    assert.ok(region.slots.every((slot) => region.slotRect(slot).x === kRect.x));
  });

  test("a spread region keeps its active slots in the declared order, once each", () => {
    const region = spreadRegion(
      "free",
      { ...kCells, "top.1": kTriangle },
      ["top.1", "front", "top.1", "missing"]
    );
    assert.deepEqual(region.slots, ["front", "back", "top", "top.1"]);
    assert.deepEqual(region.listSlots(), [
      { slot: "top.1", geometry: kTriangle },
      { slot: "front", geometry: kCells.front }
    ]);
    assert.deepEqual(region.slotRect("top.1"), kRect);
    assert.throws(() => region.slotGeometry("bottom"), RangeError);
    assert.throws(() => UVSlotMap.shared(kRect).withSlot("missing", kRect), RangeError);
  });

  test("rejects slots it has no geometry for", () => {
    assert.throws(() => stackedRegion(kRect, { stackedFace: "missing" }), RangeError);
    assert.throws(() => spreadRegion("free", {}), RangeError);
    for (const activeFaces of [[], ["missing"]]) {
      assert.throws(() => spreadRegion("free", { front: kRect }, activeFaces), RangeError);
    }
  });

  test("shares no geometry with its data or its readers", () => {
    const rect = { ...kRect };
    const stacked = stackedRegion(rect);
    const free = spreadRegion("free", { front: rect });
    rect.x = 99;
    for (const region of [stacked, free]) {
      const data = region.toJSON();
      const copies = [
        region.bounds,
        region.slotRect("front"),
        region.slotGeometry("front"),
        region.listSlots()[0].geometry,
        data.state === "stacked" ? data.rect : data.faces.front
      ];
      for (const copy of copies) {
        Object.assign(copy, { x: 99 });
      }
      assert.deepEqual(region.slotRect("front"), kRect, region.state);
    }
  });
});

describe("UVRegion moves", () => {
  test("a stacked or unfolded region moves as a whole, whatever the slot", () => {
    for (const slot of [null, "top"]) {
      assert.deepEqual(stackedRegion(kRect).movedTo(kMoved, slot).bounds, kMoved);
      assert.deepEqual(readRects(spreadRegion("unfolded", kCells).movedTo({ x: 5, y: 7 }, slot)), {
        front: makeRect(5, 7, 8),
        back: makeRect(13, 7, 8),
        top: makeRect(21, 7, 8)
      });
    }
  });

  test("a free region moves only an active slot, and a no-op returns the same region", () => {
    const region = spreadRegion("free", { front: kTriangle, left: kRect, back: kRect }, ["front", "left"]);
    const moved = region.movedTo(kMoved, "front");
    assert.deepEqual(moved.slotGeometry("front"), { ...kTriangle, rect: kMoved });
    assert.deepEqual(moved.slotRect("left"), kRect);
    assert.deepEqual(region.slotRect("front"), kRect);

    for (const slot of [null, "back", "missing"]) {
      assert.equal(region.movedTo(kMoved, slot), region, `${slot}`);
    }
    for (const still of [region, stackedRegion(kRect), spreadRegion("unfolded", { left: kRect })]) {
      assert.equal(still.movedTo(kRect, "left"), still, still.state);
    }
  });
});

describe("UVRegion.reslotted", () => {
  test("keeps known geometry and activity, in the given order", () => {
    const region = spreadRegion("free", kCells, ["front", "top"])
      .reslotted(["top", "side-0", "back", "front"], () => kRect);
    assert.deepEqual(region.slots, ["top", "side-0", "back", "front"]);
    assert.deepEqual(readRects(region), { top: kCells.top, "side-0": kRect, front: kCells.front });

    const net = spreadRegion("unfolded", kCells)
      .reslotted(["front", "top"], () => assert.fail("no slot is added"));
    assert.equal(net.state, "unfolded");
    assert.deepEqual(readRects(net), { front: kCells.front, top: kCells.top });
  });

  test("drops the stacked face when its slot goes away", () => {
    const region = stackedRegion(kRect).free().stack("left")
      .reslotted(["top", "bottom"], () => kRect);
    assert.equal(region.stackedFace, null);
    assert.deepEqual(region.slots, ["top", "bottom"]);
    assert.deepEqual(region.bounds, kRect);
  });
});

describe("UVRegion.scaledFaces", () => {
  test("scales each face in its own frame, at least 1px", () => {
    const region = spreadRegion("free", kCells)
      .rotated("cw", "top")
      .scaledFaces((slot) => (slot === "top" ? { x: 2, y: 0.01 } : { x: 1, y: 1 }));
    assert.deepEqual(readRects(region), { ...kCells, top: makeRect(16, 0, 1, 16) });
  });

  test("repacks an unfolded region, and leaves an unchanged or stacked one alone", () => {
    const net = spreadRegion("unfolded", kCells);
    assert.deepEqual(readRects(net.scaledFaces(() => kWider)), {
      front: makeRect(0, 0, 16, 8),
      back: makeRect(0, 8, 16, 8),
      top: makeRect(0, 16, 16, 8)
    });
    assert.equal(net.scaledFaces(() => kUnnoticed), net);
    const stacked = stackedRegion(kRect);
    assert.equal(stacked.scaledFaces(() => kWider), stacked);
  });
});

describe("UVRegion serialization", () => {
  test("each state round-trips, a stacked one writing its faces only when they differ", () => {
    const plain = { state: "stacked", rect: kRect };
    const faces = { ...sameForEverySlot(kRect), left: kTriangle };
    const compound: UVGeometry = {
      shape: "compound",
      rect: kRect,
      parts: [makeRect(0, 0, 1, 0.5)]
    };
    const cases: [UVRegion, object][] = [
      [stackedRegion(kRect), plain],
      [spreadRegion("free", sameForEverySlot(kRect)).stack(), plain],
      [spreadRegion("free", faces, ["left", "top"]).stack(), {
        ...plain,
        faces,
        activeFaces: ["left", "top"],
        stackedFace: "top"
      }],
      [spreadRegion("free", { side: compound }), {
        state: "free",
        faces: { side: compound },
        activeFaces: ["side"]
      }],
      [spreadRegion("unfolded", kCells), {
        state: "unfolded",
        faces: kCells,
        activeFaces: ["front", "back", "top"]
      }]
    ];
    for (const [region, layout] of cases) {
      assert.deepEqual(region.toLayout(), layout);
      assert.deepEqual(region.toJSON(), { id: "r1", color: "#f00", ...layout });
      assert.deepEqual(UVRegion.from(region.toJSON()).toJSON(), region.toJSON());
    }
  });

  test("identity survives every change, and fromLayout gives another one", () => {
    const region = stackedRegion(kRect, { name: "Grass" });
    const changed = region.free().movedTo(kMoved, "front").stack()
      .unfold();
    assert.deepEqual([changed.id, changed.name, changed.color], ["r1", "Grass", "#f00"]);
    assert.equal(UVRegion.from(region), region);
    assert.equal(region.renamed("Grass"), region);

    const identity = { id: "r2", name: "Body", color: "#0f0" };
    assert.deepEqual(
      UVRegion.fromLayout(changed.toLayout(), identity).toJSON(),
      { ...changed.toJSON(), ...identity }
    );
  });
});

test("uvSlotMask marks the union of the active slots, clipped, without the net gaps", () => {
  function maskRows(
    geometries: Iterable<UVGeometry>
  ): string[] {
    return uvSlotMask(geometries, { x: 6, y: 2 }).join("").match(/.{6}/g) ?? [];
  }
  const faces = { front: makeRect(0, 0, 2), back: makeRect(4, 1, 4) };

  assert.deepEqual(maskRows(uvSlotGeometries([spreadRegion("unfolded", faces)])), ["110000", "110011"]);
  assert.deepEqual(maskRows(uvSlotGeometries([spreadRegion("free", faces, ["back"])])), ["000000", "000011"]);
  assert.deepEqual(
    maskRows(uvSlotGeometries([
      stackedRegion(makeRect(1, 0, 2), { faces }),
      stackedRegion(makeRect(2, 0, 2, 1))
    ])),
    ["011100", "011000"]
  );
});

test("uvTargetKey cannot collide through a slot name or a delimiter", () => {
  const keys = [
    { regionId: "a", slot: "*" },
    { regionId: "a", slot: null },
    { regionId: "a", slot: "b:c|d" },
    { regionId: "a:b", slot: "c|d" }
  ].map(uvTargetKey);
  assert.equal(new Set(keys).size, keys.length);
});
