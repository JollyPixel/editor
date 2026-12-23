// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { OverlayLayer } from "#src/rendering/overlays/OverlayLayer.ts";
import { PeerCursors } from "#src/rendering/presence/PeerCursors.ts";
import { PeerSelectionOutlines } from "#src/rendering/presence/PeerSelectionOutlines.ts";
import { PeerUVPreview } from "#src/rendering/presence/PeerUVPreview.ts";
import { PeerUVSelections } from "#src/rendering/presence/PeerUVSelections.ts";
import { UVRegion } from "#src/uv/region/UVRegion.ts";
import {
  makeBrush,
  makeSvg,
  makeViewport,
  readAttributes
} from "../../helpers/overlay.ts";
import { makeContainer } from "../../helpers/dom.ts";
import {
  freeData,
  makeRect,
  makeUvMap,
  stackedData
} from "../../helpers/uv/map.ts";
import { createUvLayer } from "../../helpers/uv/overlay.ts";

test("PeerCursors tracks one shadowed arrow and label per peer", () => {
  const svg = makeSvg();
  const viewport = makeViewport();
  const cursors = new PeerCursors(svg, viewport);
  function read() {
    return [...svg.querySelectorAll("g")].map((group) => [
      ...readAttributes(group, "visibility", "transform"),
      group.querySelector("path")?.getAttribute("fill"),
      group.querySelector("text")?.getAttribute("fill"),
      group.textContent
    ]);
  }
  cursors.set("a", { pos: { x: 2, y: 3 }, color: "#f00", label: "Alice" });
  cursors.set("b", { pos: { x: 0, y: 0 }, color: "#0f0" });
  assert.deepEqual(read(), [
    ["visible", "translate(8, 12)", "#f00", "#f00", "Alice"],
    ["visible", "translate(0, 0)", "#0f0", "#0f0", ""]
  ]);
  const filter = svg.querySelector("filter:has(feDropShadow)");
  assert.equal(svg.querySelector("g")?.getAttribute("filter"), `url(#${filter?.id})`);
  const other = makeSvg();
  new PeerCursors(other, viewport);
  assert.notEqual(other.querySelector("filter")?.id, filter?.id);

  viewport.applyPan(5, -2);
  cursors.refresh();
  assert.equal(read()[0][1], "translate(13, 10)");
  cursors.set("a", { pos: { x: 2, y: 3 }, color: "#f00" });
  assert.equal(read()[0][4], "");
  cursors.set("a", { pos: null, color: "#f00" });
  assert.equal(read()[0][0], "hidden");
  cursors.remove("a");
  cursors.remove("nobody");
  assert.equal(read().length, 1);
  cursors.destroy();
  assert.equal(svg.childElementCount, 0);
});

test("PeerSelectionOutlines traces each peer selection until a commit touches it", () => {
  const svg = makeSvg();
  const viewport = makeViewport();
  const outlines = new PeerSelectionOutlines(svg, viewport);
  function read() {
    return [...svg.querySelectorAll("path")]
      .map((path) => readAttributes(path, "d", "stroke", "stroke-dasharray"));
  }
  outlines.set("a", { rect: makeRect(0, 0, 9), mask: null, color: "#f00" });
  outlines.set("a", { rect: makeRect(2, 3, 5, 6), mask: null, color: "#f00" });
  outlines.set("b", { rect: makeRect(0, 0, 2), mask: [true, true, true, false], color: "#0f0" });
  assert.deepEqual(read(), [
    ["M 8 12 L 28 12 L 28 36 L 8 36 Z", "#f00", "6 4"],
    ["M 0 0 L 8 0 L 8 4 L 4 4 L 4 8 L 0 8 Z", "#0f0", "6 4"]
  ]);
  viewport.applyPan(5, -2);
  outlines.refresh();
  assert.match(`${read()[0][0]}`, /^M 13 10 /);

  outlines.removeOverlapping([{ x: 1, y: 1 }, { x: 7, y: 3 }]);
  assert.equal(read().length, 2);
  outlines.removeOverlapping([{ x: 6, y: 8 }]);
  assert.deepEqual(read().map(([, stroke]) => stroke), ["#0f0"]);
  outlines.clearAll();
  assert.equal(svg.childElementCount, 0);
});

describe("PeerUVPreview", () => {
  function setup() {
    const uv = createUvLayer();
    uv.map.restore(stackedData("r1", makeRect(0, 0)));
    uv.map.showAll = true;

    return {
      ...uv,
      previews: new PeerUVPreview(uv.layer),
      read: () => uv.borders().map(({ box, color, dashed }) => [box.join(), color, dashed])
    };
  }

  test("a dashed ghost replaces the border of the region it moves", () => {
    const { viewport, layer, previews, borders, read } = setup();
    const region = new UVRegion(stackedData("r1", makeRect(2, 3, 5, 6)));
    previews.set("a", { region: new UVRegion(stackedData("r1", makeRect(9, 9))), face: null, color: "#0f0" });
    previews.set("a", { region, face: null, color: "#0f0" });
    assert.deepEqual(read(), [["8,12,20,24", "#0f0", true]]);
    assert.equal(borders()[0].casing, null);
    viewport.applyPan(5, -2);
    layer.refresh();
    assert.deepEqual(read(), [["13,10,20,24", "#0f0", true]]);

    previews.set("b", { region: new UVRegion(stackedData("r2", makeRect(1, 1))), face: null, color: "#00f" });
    previews.removeByRegion("unknown");
    previews.removeByRegion("r1");
    assert.deepEqual(read(), [["5,-2,16,16", "#f00", false], ["9,2,16,16", "#00f", true]]);
    previews.clearAll();
    assert.equal(read().length, 1);
  });

  test("draws the dragged face of a free region, every face of a net", () => {
    const { map, previews, read } = setup();
    const free = map.restore(freeData("r1", { front: makeRect(0, 0), top: makeRect(4, 0) }));
    previews.set("a", { region: free, face: "top", color: "#0f0" });
    assert.deepEqual(read(), [["0,0,16,16", "#f00", false], ["16,0,16,16", "#0f0", true]]);

    map.applyState("r1", "unfolded");
    previews.set("a", { region: free.unfold(), face: null, color: "#0f0" });
    assert.deepEqual(read().map(([, color, dashed]) => [color, dashed]), [["#0f0", true], ["#0f0", true]]);
  });
});

test("PeerUVSelections colors a region under the local selection", () => {
  const { map, layer, borders } = createUvLayer();
  const selections = new PeerUVSelections(layer);
  map.restore(freeData("r1", { front: makeRect(0, 0), top: makeRect(4, 0) }));
  map.restore(stackedData("r2", makeRect(8, 0)));
  map.showAll = true;
  function read() {
    return borders().map(({ color, fill, width, opacity }) => [color, fill, width, opacity].join());
  }
  const state = { regionId: "r1", color: "#0f0" };
  const plain = ["#f00,none,2,0.45", "#f00,none,2,0.45", "#f00,none,2,"];
  selections.set("a", state);
  selections.set("b", { regionId: "r1", color: "#00f" });
  state.color = "#fff";
  assert.deepEqual(read(), ["#f00,none,2,", "#0f0,none,2,", "#0f0,none,2,"]);
  selections.remove("a");
  assert.deepEqual(read(), ["#f00,none,2,", "#00f,none,2,", "#00f,none,2,"]);
  map.select("r2");
  assert.deepEqual(read(), ["#00f,none,2,", "#00f,none,2,", "#f00,#f00,2,"]);
  map.select("r1", "front");
  assert.deepEqual(read(), ["#f00,none,2,0.45", "#f00,none,2,", "#f00,#f00,3,"]);
  map.select(null);
  selections.destroy();
  assert.deepEqual(read(), plain);
});

test("OverlayLayer keeps its layers in order, follows its size and parent, and cleans up", () => {
  const parent = makeContainer(200);
  const viewport = makeViewport();
  const uvMap = makeUvMap();
  const overlays = new OverlayLayer({ parent, viewport, brush: makeBrush(), uvMap });
  const svg = parent.querySelector("svg");
  assert.deepEqual(readAttributes(svg, "width", "height"), ["200", "200"]);
  overlays.resize(300, 100);
  assert.deepEqual(readAttributes(svg, "width", "height"), ["300", "100"]);

  uvMap.create({ width: 4, height: 4 });
  uvMap.showAll = true;
  overlays.peerSelectionOutlines.set("a", { rect: makeRect(0, 0), mask: null, color: "#f00" });
  overlays.brushHighlight.update(0, 0, () => 1);
  viewport.applyPan(8, 0);
  overlays.refresh();
  assert.deepEqual(
    [...svg?.children ?? []].map((layer) => layer.getAttribute("data-layer")),
    ["uv", "peer-selections", "brush", "line", "selection", "peer-cursors"]
  );
  assert.ok(svg?.querySelector("[data-layer=peer-selections] > path"));
  assert.match(`${svg?.querySelector("[data-layer=uv] path")?.getAttribute("d")}`, /^M9,1/);
  assert.match(
    `${svg?.querySelector("[data-overlay=brush-highlight]")?.getAttribute("transform")}`,
    /^translate\(0, 0\)/
  );

  const other = makeContainer(100);
  overlays.reparentTo(other);
  assert.deepEqual([parent.childElementCount, other.firstElementChild], [0, svg]);
  overlays.destroy();
  assert.equal(other.childElementCount, 0);
});
