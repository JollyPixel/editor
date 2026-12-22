// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  placeSubmenu,
  submenuSide
} from "../../../src/containers/context-menu/submenuPlacement.ts";

// CONSTANTS
const kViewport = {
  width: 800,
  height: 600
};

type Side = "left" | "right";

function place(
  left: number,
  top: number,
  side: Side = "right"
) {
  return placeSubmenu({
    item: {
      top,
      bottom: top + 20,
      left,
      right: left + 150
    },
    panel: {
      width: 100,
      height: 60
    },
    viewport: kViewport,
    padding: 4,
    side
  });
}

function pickSide(
  left: number,
  prefer: Side,
  width = kViewport.width
): Side {
  return submenuSide({
    menu: {
      left,
      right: left + 160
    },
    budget: 320,
    viewport: {
      ...kViewport,
      width
    },
    prefer
  });
}

describe("ContextMenu.placeSubmenu", () => {
  test("opens past the parent menu edge, flipping left without room on the right", () => {
    assert.deepEqual(place(100, 200), { x: 254, y: 196, side: "right" });
    assert.deepEqual(place(600, 200), { x: 496, y: 196, side: "left" });
  });

  test("keeps cascading left while it fits", () => {
    assert.equal(place(300, 200, "left").side, "left");
  });

  test("slides up to stay inside the viewport near the bottom", () => {
    assert.equal(place(100, 580).y, 540);
  });
});

test("ContextMenu.submenuSide keeps the preferred side unless only the other one fits", () => {
  assert.equal(pickSide(320, "right"), "right");
  assert.equal(pickSide(321, "right"), "left");
  assert.equal(pickSide(320, "left"), "left");
  assert.equal(pickSide(200, "right", 600), "right");
  assert.equal(pickSide(200, "left", 600), "left");
});
