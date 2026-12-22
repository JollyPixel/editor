// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  anchorOrigin,
  anchoredPosition,
  type AnchoredPositionOptions
} from "../../../src/core/geometry/anchoredPosition.ts";

function box(
  left: number,
  top: number,
  width = 0,
  height = 0
) {
  return {
    top,
    bottom: top + height,
    left,
    right: left + width
  };
}

function size(
  width: number,
  height: number
) {
  return {
    width,
    height
  };
}

describe("anchoredPosition", () => {
  const cases: [
    title: string,
    options: Omit<AnchoredPositionOptions, "viewport" | "gap">,
    x: number,
    y: number
  ][] = [
    ["sits below the anchor by the gap", { anchor: box(20, 10, 20, 20), panel: size(40, 20) }, 20, 34],
    ["clamps below when neither side fits", { anchor: box(20, 20, 20, 20), panel: size(40, 80) }, 20, 20],
    ["anchors an oversized panel at zero", { anchor: box(20, 50, 20, 20), panel: size(120, 120) }, 0, 0],
    [
      "centres a right-anchor panel vertically",
      { anchor: box(10, 30, 20, 20), panel: size(40, 40), side: "right", align: "center" },
      34,
      20
    ],
    [
      "lines the right edges up at end alignment",
      { anchor: box(50, 10, 30, 20), panel: size(60, 20), align: "end" },
      20,
      34
    ]
  ];
  for (const [title, options, x, y] of cases) {
    test(title, () => {
      const position = anchoredPosition({
        ...options,
        viewport: size(100, 100),
        gap: 4
      });

      assert.deepEqual(position, { x, y });
    });
  }
});

describe("anchorOrigin", () => {
  const cases: [
    title: string,
    anchor: ReturnType<typeof box>,
    panel: ReturnType<typeof size>,
    position: [x: number, y: number],
    origin: [x: number, y: number]
  ][] = [
    ["is the anchor point inside a panel placed at it", box(30, 40), size(50, 20), [30, 40], [0, 0]],
    ["is the bottom edge of a panel flipped above a point", box(30, 90), size(50, 20), [30, 70], [0, 20]],
    ["follows a point a viewport clamp moved inside the panel", box(95, 40), size(50, 20), [50, 40], [45, 0]],
    ["faces the anchor center from a panel below", box(20, 10, 20, 20), size(40, 20), [20, 34], [10, 0]]
  ];
  for (const [title, anchor, panel, [x, y], [originX, originY]] of cases) {
    test(title, () => {
      const origin = anchorOrigin({
        anchor,
        panel,
        position: { x, y }
      });

      assert.deepEqual(origin, {
        x: originX,
        y: originY
      });
    });
  }
});
