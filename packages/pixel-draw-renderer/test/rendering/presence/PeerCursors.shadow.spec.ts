// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PeerCursors
} from "#src/rendering/presence/PeerCursors.ts";
import {
  makeSvg,
  makeViewport
} from "../../helpers/overlay.ts";

describe("PeerCursors — drop shadow", () => {
  test("defines a feDropShadow filter and applies it to every peer's group", () => {
    const svg = makeSvg();
    const overlay = new PeerCursors(svg, makeViewport());

    const filter = svg.querySelector("filter");
    assert.ok(filter, "a <filter> should be defined");
    assert.ok(
      filter.querySelector("feDropShadow"),
      "filter should contain a feDropShadow"
    );

    overlay.set(
      "peer-A",
      {
        pos: { x: 0, y: 0 },
        color: "#ff0000"
      }
    );

    const filterId = filter.getAttribute("id");
    const group = svg.querySelector("g");
    assert.ok(group);
    assert.strictEqual(
      group.getAttribute("filter"),
      `url(#${filterId})`
    );
  });

  test("two overlays sharing a page get distinct filter ids", () => {
    const svgA = makeSvg();
    const svgB = makeSvg();
    new PeerCursors(
      svgA,
      makeViewport()
    );
    new PeerCursors(
      svgB,
      makeViewport()
    );

    const filterA = svgA.querySelector("filter");
    const filterB = svgB.querySelector("filter");
    assert.ok(filterA);
    assert.ok(filterB);
    const idA = filterA.getAttribute("id");
    const idB = filterB.getAttribute("id");
    assert.notStrictEqual(idA, idB);
  });
});
