// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SizeLabel,
  type SizeLabelPlacement
} from "#src/rendering/overlays/SizeLabel.ts";
import type { Vec2 } from "#src/types.ts";
import {
  makeSvg,
  makeViewport,
  readAttributes
} from "../../helpers/overlay.ts";
import { makeRect } from "../../helpers/uv/map.ts";

// CONSTANTS
const kGlyphWidth = 6.2;

function makeLabel(
  camera?: Vec2
): SizeLabel {
  return new SizeLabel(makeViewport(4, undefined, camera), {
    overlay: "size",
    fill: "#000",
    stroke: "#FFF"
  });
}

function readPlacement(
  placement: SizeLabelPlacement | null
): [string, number, number, string] | null {
  return placement && [placement.label, placement.x, placement.y, placement.anchor];
}

test("outside() sits below the bottom-right corner, kept inside the canvas", () => {
  const cases: [string, Parameters<typeof makeRect>, Vec2 | undefined, ReturnType<typeof readPlacement>][] = [
    ["below", [1, 1, 16, 17], undefined, ["16×17", 68, 86, "end"]],
    ["flipped above", [0, 140, 32, 16], undefined, ["32×16", 128, 556, "end"]],
    ["clamped left", [0, 0, 4], { x: -10, y: 0 }, ["4×4", 4 + (3 * kGlyphWidth), 30, "end"]],
    ["clamped right", [190, 0, 20], undefined, ["20×20", 796, 94, "end"]],
    ["left of the canvas", [-5, 0, 4], undefined, null],
    ["above it", [0, -5, 4], undefined, null],
    ["right of it", [201, 0, 4], undefined, null],
    ["below it", [0, 151, 4], undefined, null]
  ];
  for (const [name, rect, camera, expected] of cases) {
    assert.deepEqual(readPlacement(makeLabel(camera).outside(makeRect(...rect))), expected, name);
  }
  const width = 5 * kGlyphWidth;
  assert.deepEqual(
    makeLabel().outside(makeRect(1, 1, 16))?.bounds,
    { x: 68 - width, y: 72, width, height: 10 }
  );
});

test("inside() needs room for the text and both insets", () => {
  const label = makeLabel();
  assert.deepEqual(readPlacement(label.inside(makeRect(1, 1, 16))), ["16×16", 62, 62, "end"]);
  assert.notEqual(label.inside(makeRect(0, 0, 7, 5)), null);
  assert.equal(label.inside(makeRect(0, 0, 6, 5)), null);
  assert.equal(label.inside(makeRect(0, 0, 7, 4)), null);
});

test("insideTriangle() stacks past the lines of its corner, short of the hypotenuse", () => {
  const label = makeLabel();
  const rect = makeRect(0, 0, 24);
  for (const [corner, expected] of [
    ["top-left", ["24×24", 3, 23, "start"]],
    ["top-right", ["24×24", 90, 23, "end"]],
    ["bottom-left", ["24×24", 3, 80, "start"]],
    ["bottom-right", ["24×24", 90, 80, "end"]]
  ] as const) {
    assert.deepEqual(readPlacement(label.insideTriangle(rect, corner, 1)), expected, corner);
  }
  assert.notEqual(label.insideTriangle(makeRect(0, 0, 16), "top-left", 1), null);
  assert.equal(label.insideTriangle(makeRect(0, 0, 16), "top-left", 2), null);
  assert.equal(label.insideTriangle(makeRect(0, 0, 8, 16), "top-left", 0), null);
});

test("show() draws haloed text at a placement, and clear() or no placement hides it", () => {
  const svg = makeSvg();
  const label = makeLabel();
  const rect = makeRect(0, 0, 16);
  label.appendTo(svg);
  const text = svg.querySelector("text");
  function read() {
    return readAttributes(text, "visibility", "x", "y", "text-anchor");
  }
  label.show(label.insideTriangle(rect, "top-left", 0));
  assert.deepEqual(read(), ["visible", "3", "13", "start"]);
  label.show(label.outside(rect));
  assert.deepEqual(read(), ["visible", "64", "78", "end"]);
  assert.equal(text?.textContent, "16×16");
  assert.deepEqual(readAttributes(text, "paint-order", "fill", "stroke"), ["stroke", "#000", "#FFF"]);
  label.paint({ fill: "#f00", stroke: "#0f0" });
  assert.deepEqual(readAttributes(text, "fill", "stroke"), ["#f00", "#0f0"]);

  label.show(null);
  assert.equal(read()[0], "hidden");
  label.show(label.outside(rect));
  label.clear();
  assert.equal(read()[0], "hidden");
  label.remove();
  assert.equal(svg.childElementCount, 0);
});
