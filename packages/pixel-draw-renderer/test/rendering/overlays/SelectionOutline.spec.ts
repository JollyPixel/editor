// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SelectionOutline } from "#src/rendering/overlays/SelectionOutline.ts";
import { traceSelectionContour } from "#src/rendering/overlays/selectionContour.ts";
import {
  makeBrush,
  makeSvg,
  makeViewport,
  readAttributes
} from "../../helpers/overlay.ts";
import { makeRect } from "../../helpers/uv/map.ts";

function makeOutline(
  options?: ConstructorParameters<typeof SelectionOutline>[3]
) {
  const svg = makeSvg();
  const viewport = makeViewport(4, undefined, { x: 3, y: -5 });

  return {
    svg,
    outline: new SelectionOutline(svg, viewport, makeBrush(), options),
    paths: () => [...svg.querySelectorAll("path")].map((path) => readAttributes(path, "visibility", "d")),
    label: () => svg.querySelector("[data-overlay='selection-size']"),
    handles: () => [...svg.querySelectorAll("[data-overlay='selection-resize-handle']")]
      .map((handle) => readAttributes(handle, "visibility", "x", "y"))
  };
}

describe("SelectionOutline", () => {
  test("draws a dashed pair around the rect, or along a partial mask", () => {
    const { svg, outline, paths, label } = makeOutline();
    const rect = makeRect(1, 2, 2);
    const plain = ["visible", "M 7 3 L 15 3 L 15 11 L 7 11 Z"];
    for (const [mask, expected] of [
      [null, plain],
      [[true, true, true, true], plain],
      [[true, false, false, false], ["visible", "M 7 3 L 11 3 L 11 7 L 7 7 Z"]]
    ] as const) {
      outline.draw(rect, mask);
      assert.deepEqual(paths(), [expected, expected]);
      assert.equal(label()?.textContent, "2×2", "the label ignores the mask");
    }
    assert.deepEqual(
      [...svg.querySelectorAll("path")]
        .map((path) => readAttributes(path, "stroke", "stroke-dasharray", "stroke-dashoffset")),
      [["#000", "6 6", null], ["#FFF", "6 6", "6"]]
    );
  });

  test("hides its label below two pixels and its handles unless resizable", () => {
    const { outline, paths, label, handles } = makeOutline();
    for (const [width, height, expected] of [
      [8, 8, "visible"],
      [1, 8, "hidden"],
      [2, 2, "visible"],
      [8, 1, "hidden"]
    ] as const) {
      outline.draw(makeRect(1, 2, width, height));
      assert.equal(label()?.getAttribute("visibility"), expected, `${width}x${height}`);
      assert.ok(handles().every(([visibility]) => visibility === "hidden"));
    }

    outline.draw(makeRect(1, 2, 2), null, true);
    assert.deepEqual(handles(), [
      ["visible", "3.5", "-0.5"],
      ["visible", "11.5", "-0.5"],
      ["visible", "3.5", "7.5"],
      ["visible", "11.5", "7.5"]
    ]);
    outline.clear();
    assert.ok([...paths(), ...handles()].every(([visibility]) => visibility === "hidden"));
    assert.equal(label()?.getAttribute("visibility"), "hidden");
  });

  test("can go without a size label", () => {
    const { outline, paths, label } = makeOutline({ sizeLabel: false });
    outline.draw(makeRect(1, 2, 8));
    outline.clear();
    assert.equal(label(), null);
    assert.equal(paths().length, 2);
  });
});

test("traceSelectionContour walks each contour clockwise, splitting at a shared corner", () => {
  const cases: [string, string[], string[]][] = [
    ["one cell", ["#"], ["0,0 1,0 1,1 0,1"]],
    ["full", ["##", "##"], ["0,0 2,0 2,2 0,2"]],
    ["empty", ["..", ".."], []],
    ["L", ["#.", "##"], ["0,0 1,0 1,1 2,1 2,2 0,2"]],
    ["corner joined by a third cell", ["##", ".#"], ["0,0 2,0 2,2 1,2 1,1 0,1"]],
    ["ring", ["###", "#.#", "###"], ["0,0 3,0 3,3 0,3", "2,1 1,1 1,2 2,2"]],
    ["corner only", ["#.", ".#"], ["0,0 1,0 1,1 0,1", "1,1 2,1 2,2 1,2"]]
  ];
  for (const [name, rows, expected] of cases) {
    const mask = [...rows.join("")].map((cell) => cell === "#");
    const loops = traceSelectionContour(rows[0]?.length, rows.length, mask);
    assert.deepEqual(loops.map((loop) => loop.map(({ x, y }) => `${x},${y}`).join(" ")), expected, name);
  }
});
