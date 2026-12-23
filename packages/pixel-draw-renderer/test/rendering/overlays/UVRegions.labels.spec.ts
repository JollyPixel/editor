// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  DEFAULT_UV_SLOTS,
  type UVTriangleCorner
} from "#src/uv/region/UVRegion.ts";
import { readAttributes } from "../../helpers/overlay.ts";
import {
  freeData,
  makeRect,
  stackedData
} from "../../helpers/uv/map.ts";
import { createUvLayer } from "../../helpers/uv/overlay.ts";

// CONSTANTS
const kPile = Object.fromEntries(DEFAULT_UV_SLOTS.map((slot) => [slot, makeRect(0, 0, 12)]));

describe("UV face labels", () => {
  test("name the top face of each pile, the selected one first", () => {
    const { map, labels } = createUvLayer();
    map.restore(freeData("r1", kPile));
    map.select("r1", "left");
    assert.deepEqual(labels(), ["left +5"]);
    map.showAll = true;
    map.select(null);
    assert.deepEqual(labels(), ["front +5"]);
    map.move("r1", makeRect(20, 0, 12), "front");
    map.move("r1", makeRect(40, 0, 12), "back");
    assert.deepEqual(labels(), ["front", "back", "left +3"]);
    map.applyState("r1", "stacked");
    assert.deepEqual(labels(), []);
  });

  test("need 40 screen pixels on both axes, and contrast with the region color", () => {
    const { svg, map, labels } = createUvLayer();
    map.restore({ ...freeData("r1", { front: makeRect(0, 0, 10) }), color: "#123456" });
    map.select("r1");
    assert.deepEqual(labels(), ["front"]);
    assert.deepEqual(
      readAttributes(svg.querySelector("text"), "fill", "stroke", "paint-order"),
      ["#123456", "#ffffff", "stroke"]
    );
    for (const rect of [makeRect(0, 0, 9, 10), makeRect(0, 0, 10, 9)]) {
      map.restore(freeData("r1", { front: rect }));
      assert.deepEqual(labels(), []);
    }
  });

  test("sit at the right angle of a triangle, under or over the region name", () => {
    const cases: [UVTriangleCorner, string[], string[]][] = [
      ["top-left", ["3", "13", "start"], ["13", "23"]],
      ["top-right", ["45", "13", "end"], ["13", "23"]],
      ["bottom-left", ["3", "45", "start"], ["35", "45"]],
      ["bottom-right", ["45", "45", "end"], ["35", "45"]]
    ];
    for (const [corner, expected, lines] of cases) {
      const { svg, map } = createUvLayer();
      map.restore({
        ...freeData("r1", {}),
        faces: { side: { shape: "triangle", corner, rect: makeRect(0, 0, 12) } }
      });
      map.select("r1");
      assert.deepEqual(readAttributes(svg.querySelector("text"), "x", "y", "text-anchor"), expected, corner);
      map.showRegionLabels = true;
      const spans = [...svg.querySelectorAll("tspan")];
      assert.deepEqual(spans.map((span) => span.textContent), ["(r1)", "side"], corner);
      assert.deepEqual(spans.map((span) => span.getAttribute("y")), lines, corner);
    }
  });
});

describe("UV region labels", () => {
  test("show the name, cut at twenty characters, or the id when blank", () => {
    for (const [name, expected] of [
      ["Grass block", "(Grass block)"],
      ["   ", "(r1)"],
      ["abcdefghijklmnopqrst", "(abcdefghijklmnopqrst)"],
      ["abcdefghijklmnopqrstu", "(abcdefghijklmnopqrs…)"]
    ]) {
      const { map, labels } = createUvLayer();
      map.restore({ ...stackedData("r1", makeRect(0, 0, 12)), name });
      map.select("r1");
      assert.deepEqual(labels(), []);
      map.showRegionLabels = true;
      assert.deepEqual(labels(), [expected]);
    }
  });

  test("cover every visible region, or only the selected one", () => {
    const { map, borders, labels } = createUvLayer();
    map.restore(stackedData("r1", makeRect(0, 0, 12)));
    map.restore(freeData("r2", kPile));
    map.showAll = true;
    map.showRegionLabels = true;
    assert.deepEqual(labels(), ["(r1)", "(r2)front +5"]);
    map.labelScope = "selected";
    assert.deepEqual(labels(), []);
    assert.equal(borders().length, 7);
    map.select("r2", "top");
    assert.deepEqual(labels(), ["(r2)top +5"]);
    map.showAll = false;
    map.select(null);
    assert.deepEqual(labels(), []);
  });
});

describe("UV size labels", () => {
  test("measure only the selected region or slot, once enabled, in its color", () => {
    const { svg, map, sizes } = createUvLayer();
    map.restore(stackedData("r1", makeRect(0, 20, 1)));
    map.restore(freeData("r2", { front: makeRect(0, 0, 4), top: makeRect(0, 40, 7, 2) }));
    map.showAll = true;
    map.select("r1");
    assert.deepEqual(sizes(), []);
    map.showSizeLabels = true;
    assert.deepEqual(sizes().map(([text]) => text), ["1×1"]);
    assert.equal(svg.querySelector("[data-overlay='uv-size']")?.getAttribute("fill"), "#f00");
    map.select("r2", "top");
    assert.deepEqual(sizes(), [["7×2", "28", "182"]]);
    map.select(null);
    assert.deepEqual(sizes(), []);
    map.select("r2", "top");
    map.showSizeLabels = false;
    assert.deepEqual(sizes(), []);
  });

  test("move inside when outside would cover another region, if they fit", () => {
    for (const [size, expected] of [[8, ["8×8", "26", "26"]], [3, ["3×3", "22.6", "26"]]] as const) {
      const { map, sizes } = createUvLayer();
      map.restore(stackedData("r1", makeRect(0, 0, size)));
      map.restore(stackedData("r2", makeRect(0, size + 1, 16, 4)));
      map.select("r1");
      map.showSizeLabels = true;
      assert.equal(sizes()[0][2], `${(size * 4) + 14}`);
      map.showAll = true;
      assert.deepEqual(sizes().map(([text, , y]) => [text, y]), [[expected[0], expected[2]]]);
    }
  });

  test("sit inside each net face, the resized one outside while too small", () => {
    for (const [size, others, resized] of [[8, 5, 6], [3, 0, -14]]) {
      const { map, layer, sizes } = createUvLayer();
      const { id } = map.create({ width: size, height: size, state: "unfolded" });
      map.select(id);
      map.showSizeLabels = true;
      assert.equal(sizes().length, others && 6);
      const preview = map.previewResize(id, makeRect(0, 0, size + 1, size), "front");
      assert.ok(preview);
      layer.showLivePreview({ regions: [preview], slot: "front" });
      const label = sizes().find(([text]) => text === `${size + 1}×${size}`);
      assert.equal(sizes().length, others + 1);
      assert.equal(label?.[2], `${(size * 4) - resized}`);
      layer.showLivePreview(null);
      assert.equal(sizes().length, others && 6);
    }
  });

  test("leave room for the name lines at the right angle of a triangle", () => {
    const { map, sizes } = createUvLayer();
    map.restore({
      ...freeData("r1", {}),
      state: "unfolded",
      faces: {
        side: { shape: "triangle", corner: "top-left", rect: makeRect(0, 0, 24) },
        back: makeRect(30, 0, 8)
      }
    });
    map.select("r1");
    map.showSizeLabels = true;
    assert.deepEqual(sizes()[0], ["24×24", "3", "23"]);
    map.showRegionLabels = true;
    assert.deepEqual(sizes()[0], ["24×24", "3", "33"]);
  });
});
