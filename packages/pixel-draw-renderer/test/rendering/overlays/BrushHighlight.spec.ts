// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BrushHighlightView } from "#src/rendering/overlays/BrushHighlight.ts";
import { LinePreview } from "#src/rendering/overlays/LinePreview.ts";
import {
  makeBrush,
  makeSvg,
  makeViewport,
  readAttributes
} from "../../helpers/overlay.ts";

test("BrushHighlightView snaps to the pixel grid of a panned camera until hidden", () => {
  const svg = makeSvg();
  const highlight = new BrushHighlightView(svg, makeViewport(4, undefined, { x: 6, y: 10 }), makeBrush());
  function read() {
    return readAttributes(svg.querySelector("g"), "visibility", "transform");
  }
  let size = 1;
  assert.equal(read()[0], "hidden");
  highlight.update(1, 1, () => size);
  assert.deepEqual(read(), ["visible", "translate(-2, -2) scale(4)"]);
  highlight.update(13, 21, () => size);
  assert.deepEqual(read(), ["visible", "translate(10, 18) scale(4)"]);
  size = 2;
  highlight.refresh();
  assert.deepEqual(read(), ["visible", "translate(6, 14) scale(8)"]);

  highlight.hide();
  assert.equal(read()[0], "hidden");
  highlight.refresh();
  assert.equal(read()[0], "visible");
  highlight.update(null, null, () => size);
  assert.equal(read()[0], "hidden");
  assert.deepEqual(
    [...svg.querySelectorAll("rect")].map((rect) => rect.getAttribute("stroke")),
    ["#FFF", "#000"]
  );
});

test("LinePreview runs an outline and an inline through the pixel centers", () => {
  const svg = makeSvg();
  const preview = new LinePreview(svg, makeViewport(4, undefined, { x: 3, y: -5 }), makeBrush());
  function read() {
    return [...svg.querySelectorAll("line")].map(
      (line) => readAttributes(line, "stroke", "visibility", "x1", "y1", "x2", "y2")
    );
  }
  preview.drawLine({ x: 1, y: 1 }, { x: 2, y: 1 });
  assert.deepEqual(read(), [
    ["#000", "visible", "9", "1", "13", "1"],
    ["#FFF", "visible", "9", "1", "13", "1"]
  ]);
  preview.clear();
  assert.deepEqual(read().map(([, visibility]) => visibility), ["hidden", "hidden"]);
});
