// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  isUVGeometry,
  isUVRegionData
} from "#src/uv/region/validation.ts";
import { SavedUVNet } from "#src/uv/region/SavedUVNet.ts";
import { UVNetSet } from "#src/uv/region/UVNetSet.ts";
import { makeRect } from "../../helpers/uv/map.ts";

// CONSTANTS
const kRect = makeRect(0, 0);
const kUnit = makeRect(0, 0, 1);
const kNet = {
  id: "n1",
  name: "Cross",
  rows: [[["top"], null], [["front", "back"]]]
};

describe("UV region validation", () => {
  test("isUVGeometry accepts rects, triangles and compounds with valid parts", () => {
    const triangle = { shape: "triangle", corner: "top-left", rect: kRect };
    const compound = {
      shape: "compound",
      rect: kRect,
      parts: [kUnit, { ...triangle, rect: kUnit }]
    };
    for (const valid of [
      kRect,
      { ...kRect, rotation: 2, mirrored: true },
      { ...kRect, rotation: undefined, mirrored: undefined },
      ...["top-left", "top-right", "bottom-left", "bottom-right"].map((corner) => {
        return { ...triangle, corner };
      }),
      compound
    ]) {
      assert.equal(isUVGeometry(valid), true, JSON.stringify(valid));
    }
    for (const invalid of [
      null,
      "rect",
      { ...kRect, x: NaN },
      { ...kRect, y: "0" },
      { ...kRect, width: 0 },
      { ...kRect, height: -1 },
      { ...kRect, rotation: 4 },
      { ...kRect, rotation: 1.5 },
      { ...kRect, mirrored: 1 },
      { ...triangle, corner: "left" },
      { ...triangle, rect: null },
      { ...triangle, shape: "circle" },
      { ...compound, rect: null },
      { ...compound, parts: [] },
      { ...compound, parts: {} },
      { ...compound, parts: [null] },
      { ...compound, parts: [makeRect(0.5, 0, 1)] },
      { ...compound, parts: [makeRect(0, -0.5, 1)] },
      { ...compound, parts: [{ ...triangle, rect: kRect }] },
      { ...compound, parts: [{ ...triangle, corner: "left", rect: kUnit }] }
    ]) {
      assert.equal(isUVGeometry(invalid), false, JSON.stringify(invalid));
    }
  });

  test("isUVRegionData checks the identity, the state and every slot name", () => {
    const stacked = { id: "a", color: "#f00", state: "stacked", rect: kRect };
    const free = { id: "a", color: "#f00", state: "free", faces: { side: kRect } };
    for (const valid of [
      stacked,
      { ...stacked, name: "A", activeFaces: ["top"], stackedFace: "front" },
      { ...stacked, faces: free.faces, activeFaces: ["side"], stackedFace: "side" },
      free,
      { ...free, state: "unfolded", activeFaces: ["side"] }
    ]) {
      assert.equal(isUVRegionData(valid), true, JSON.stringify(valid));
    }
    for (const invalid of [
      null,
      { ...stacked, id: "" },
      { ...stacked, id: 1 },
      { ...stacked, color: null },
      { ...stacked, name: 1 },
      { ...stacked, state: "folded" },
      { ...stacked, rect: undefined },
      { ...stacked, rect: { ...kRect, rotation: -1 } },
      { ...stacked, faces: {} },
      { ...stacked, activeFaces: [] },
      { ...stacked, activeFaces: "front" },
      { ...stacked, activeFaces: ["side"] },
      { ...stacked, stackedFace: "side" },
      { ...stacked, stackedFace: "" },
      { ...free, faces: undefined },
      { ...free, faces: { "": kRect } },
      { ...free, faces: { side: null } },
      { ...free, activeFaces: ["front"] }
    ]) {
      assert.equal(isUVRegionData(invalid), false, JSON.stringify(invalid));
    }
  });
});

describe("saved UV nets", () => {
  test("a net round-trips, normalizes its cells and changes by copy", () => {
    const net = SavedUVNet.parse(kNet);
    assert.ok(net);
    assert.deepEqual(net.toJSON(), kNet);
    assert.deepEqual(net.with({}).toJSON(), kNet);
    const renamed = net.with({ name: "T" });
    const reduced = net.with({ rows: [["top", []]] });
    assert.deepEqual(renamed.toJSON(), { ...kNet, name: "T" });
    assert.deepEqual(reduced.toJSON(), { ...kNet, rows: [[["top"], null]] });
    assert.deepEqual([net, renamed, reduced].map((other) => net.equals(other)), [true, false, false]);
  });

  test("a set refuses invalid or duplicate nets and default ids", () => {
    assert.deepEqual(UVNetSet.parse({ defaultId: "n1", nets: [kNet] })?.toJSON(), {
      defaultId: "n1",
      nets: [kNet]
    });
    for (const invalid of [
      null,
      { nets: kNet },
      { nets: [], defaultId: "" },
      { nets: [kNet, kNet] },
      { nets: [null] },
      { nets: [{ ...kNet, id: "" }] },
      { nets: [{ ...kNet, name: 1 }] },
      { nets: [{ ...kNet, rows: null }] },
      { nets: [{ ...kNet, rows: [["top"]] }] },
      { nets: [{ ...kNet, rows: [[[""]]] }] },
      { nets: [{ ...kNet, rows: [[null]] }] }
    ]) {
      assert.equal(UVNetSet.parse(invalid), null, JSON.stringify(invalid));
      assert.throws(() => UVNetSet.from(invalid as never), TypeError);
    }
  });

  test("a set changes by copy, and a no-op returns the same set", () => {
    const net = new SavedUVNet(kNet);
    const set = UVNetSet.empty.with(net);
    assert.equal(set.get("n1"), net);
    assert.equal(set.with(net.with({})), set);
    assert.equal(set.without("missing"), set);
    assert.equal(set.withDefault(null), set);
    assert.deepEqual([...set.with(net.with({ name: "T" }))].map(({ name }) => name), ["T"]);
    assert.equal(set.without("n1").isEmpty, true);
    assert.equal(set.without("n1").withDefault("n1").isEmpty, false);
    assert.equal(UVNetSet.empty.isEmpty, true);
  });
});
