// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { UVGeometry } from "#src/uv/region/UVRegion.ts";
import { readAttributes } from "../../helpers/overlay.ts";
import {
  freeData,
  makeRect,
  stackedData
} from "../../helpers/uv/map.ts";
import { createUvLayer } from "../../helpers/uv/overlay.ts";

// CONSTANTS
const kFree = freeData("r1", {
  front: makeRect(0, 0),
  back: makeRect(8, 0),
  top: makeRect(16, 0)
});
const kNet = {
  ...kFree,
  state: "unfolded"
} as const;

describe("UVRegionLayer borders", () => {
  test("follow the visibility, position and deletion of the regions until destroyed", () => {
    const { svg, map, layer, borders } = createUvLayer();
    map.restore(stackedData("a", makeRect(0, 0, 2, 3)));
    map.restore(stackedData("b", makeRect(4, 4)));
    assert.deepEqual(borders(), []);
    map.select("a");
    assert.deepEqual(borders().map(({ box }) => box), [[0, 0, 8, 12]]);
    map.showAll = true;
    map.move("b", makeRect(5, 5));
    assert.deepEqual(borders().map(({ box }) => box), [[20, 20, 16, 16], [0, 0, 8, 12]]);
    map.delete("a");
    assert.equal(borders().length, 1);
    map.showAll = false;
    assert.equal(borders().length, 0);

    map.showAll = true;
    map.showSizeLabels = true;
    layer.editing = true;
    layer.resizable = true;
    map.select("b");
    assert.ok(svg.querySelector("[part='uv-resize-handle']"));
    layer.destroy();
    map.move("b", makeRect(1, 1));
    assert.equal(svg.childElementCount, 0);
  });

  test("are solid, over a contrasting casing inset by a pixel", () => {
    const cases = [
      ["#ffe08a", "#000000", 4, [1, 1, 6, 10]],
      ["#123456", "#ffffff", 4, [1, 1, 6, 10]],
      ["#123456", "#ffffff", 0.5, [0.5, 0.75, 0, 0]]
    ] as const;
    for (const [color, ink, zoom, box] of cases) {
      const { map, viewport, layer, borders } = createUvLayer();
      viewport.zoom.jumpTo(Math.max(1, zoom));
      const rect = zoom < 1 ? makeRect(0, 0, 1) : makeRect(0, 0, 2, 3);
      map.restore({ ...stackedData("r1", rect), color });
      map.showAll = true;
      layer.refresh();
      const [border] = borders();
      assert.deepEqual([border.color, border.width, border.dashed], [color, "2", false]);
      assert.deepEqual(border.casing, {
        box: zoom < 1 ? [0.5, 0.5, 0, 0] : [...box],
        color: ink,
        width: "4"
      });
    }
  });

  test("the selected entry is painted last and tinted, thicker unless stacked", () => {
    const { map, borders } = createUvLayer();
    function read() {
      return borders().map(({ width, fill, fillOpacity, opacity }) => [width, fill, fillOpacity, opacity]);
    }
    map.restore(kFree);
    map.select("r1", "front");
    const dimmed = ["2", "none", "", "0.45"];
    assert.deepEqual(read(), [dimmed, dimmed, ["3", "#f00", "0.06", ""]]);
    assert.deepEqual(borders().at(-1)?.box, [0, 0, 16, 16]);

    map.applyState("r1", "unfolded");
    assert.deepEqual(read(), Array.from({ length: 3 }, () => ["3", "#f00", "0.06", ""]));

    map.applyState("r1", "stacked");
    assert.deepEqual(read(), [["2", "#f00", "0.06", ""]]);
    map.showAll = true;
    map.select(null);
    assert.deepEqual(read(), [["2", "none", "", ""]]);
  });

  test("outline each shape, a compound as the union of its parts", () => {
    const rect = makeRect(0, 0);
    const compound: UVGeometry = {
      shape: "compound",
      rect,
      parts: [makeRect(0, 0.5, 1, 0.5), makeRect(0.5, 0, 0.5, 0.5)]
    };
    const cases: [UVGeometry, string][] = [
      [rect, "M0,0L16,0L16,16L0,16Z"],
      [{ shape: "triangle", corner: "top-left", rect }, "M0,0L16,0L0,16Z"],
      [compound, "M0,8L8,8L8,0L16,0L16,16L0,16Z"]
    ];
    for (const [geometry, expected] of cases) {
      const { map, borders } = createUvLayer();
      map.restore({ ...kFree, faces: { left: geometry } });
      map.select("r1");
      assert.equal(borders()[0].path, expected);
    }
  });

  test("mark the top edge of a turned face, half of it when mirrored", () => {
    const cases = [
      [{}, null],
      [{ rotation: 1 }, "16,3 16,13 11,8"],
      [{ rotation: 2 }, "13,16 3,16 8,11"],
      [{ rotation: 3 }, "0,13 0,3 5,8"],
      [{ mirrored: true }, "3,0 8,0 8,5"]
    ] as const;
    const { map, borders } = createUvLayer();
    map.showAll = true;
    for (const [orientation, expected] of cases) {
      map.restore(stackedData("r1", { ...makeRect(0, 0), ...orientation }));
      assert.equal(borders()[0].marker, expected, JSON.stringify(orientation));
    }
    map.restore(stackedData("r1", makeRect(0, 0)));
    assert.equal(borders()[0].marker, null);
  });
});

test("a live preview replaces the stored geometry until it ends", () => {
  const { map, layer, borders } = createUvLayer();
  map.restore(kFree);
  map.restore(stackedData("r2", makeRect(0, 8)));
  map.showAll = true;
  function readPositions(): string[] {
    return borders().map(({ box: [x, y] }) => `${x},${y}`);
  }
  const stored = readPositions();
  assert.deepEqual(stored, ["0,0", "32,0", "64,0", "0,32"]);
  layer.showLivePreview({
    regions: map.previewMoveGroup([
      { id: "r1", rect: makeRect(9, 9), slot: "back" },
      { id: "r2", rect: makeRect(10, 10), slot: null }
    ]),
    slot: null
  });
  assert.deepEqual(readPositions(), ["0,0", "36,36", "64,0", "40,40"]);
  layer.showLivePreview(null);
  assert.deepEqual(readPositions(), stored);
});

test("resize handles show only on a selected region being edited", () => {
  const { svg, map, layer } = createUvLayer();
  const region = map.restore(stackedData("r1", makeRect(2, 2)));
  function handles() {
    return [...svg.querySelectorAll("[part='uv-resize-handle']")]
      .map((handle) => readAttributes(handle, "x", "y").join());
  }
  const corners = ["4.5,4.5", "20.5,4.5", "4.5,20.5", "20.5,20.5"];
  map.select("r1");
  layer.resizable = true;
  assert.deepEqual(handles(), []);
  layer.editing = true;
  assert.deepEqual(handles(), corners);

  layer.showLivePreview({ regions: [region], slot: null });
  assert.deepEqual(handles(), [], "while dragging");
  layer.showLivePreview(null);
  layer.showPeerPreviews(new Map([["peer", { region, face: null, color: "#0f0" }]]));
  assert.deepEqual([handles(), layer.isPeerDragging("r1"), layer.isPeerDragging("r2")], [[], true, false]);
  layer.showPeerPreviews(new Map());
  map.lockedIds = ["r1"];
  assert.deepEqual(handles(), [], "locked");
  map.lockedIds = [];
  assert.deepEqual(handles(), corners);
  layer.resizable = false;
  assert.deepEqual(handles(), []);
  layer.resizable = true;
  map.applyState("r1", "unfolded");
  assert.deepEqual(handles(), [], "a net has only edges");
  map.restore(kNet);
  map.applyState("r1", "stacked");
  map.select(null);
  assert.deepEqual(handles(), []);
});

test("the overflow limit shows only while editing with a finite overflow", () => {
  const { svg, map, layer } = createUvLayer();
  function limit() {
    return readAttributes(svg.querySelector("[part='uv-overflow-limit']"), "x", "y", "width", "height");
  }
  const none = [undefined, undefined, undefined, undefined];
  map.overflow = 2;
  assert.deepEqual(limit(), none);
  layer.editing = true;
  assert.deepEqual(limit(), ["-8", "-8", "272", "272"]);
  assert.equal(svg.querySelector("[part='uv-overflow-limit-label']")?.textContent, "UV limit");
  map.overflow = Infinity;
  assert.deepEqual(limit(), none);
  map.overflow = 1;
  layer.editing = false;
  assert.deepEqual(limit(), none);
});
