// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CornerRadii } from "#src/element/spotlight/CornerRadii.ts";
import { Hole } from "#src/element/spotlight/Hole.ts";
import {
  SpotlightPlacement,
  type SpotlightView
} from "#src/element/spotlight/SpotlightPlacement.ts";

type Rect = [left: number, top: number, right: number, bottom: number];

// CONSTANTS
const kView: SpotlightView = {
  viewport: { width: 800, height: 600 },
  card: { width: 200, height: 100 },
  side: "below"
};
const kRounded = new CornerRadii(4, 4, 0, 0);
const kTarget: Rect = [100, 100, 200, 150];

function around(
  [left, top, right, bottom]: Rect,
  view: Partial<SpotlightView> = {},
  radii = kRounded
): SpotlightPlacement {
  const rect = {
    left,
    top,
    right,
    bottom
  };

  return SpotlightPlacement.around({ rect, radii }, { ...kView, ...view });
}

describe("SpotlightPlacement", () => {
  test("pads a target clear of the viewport edges, rounds its corners and places the card", () => {
    const { hole, lit, card } = around([300, 100, 500, 150]);

    assert.equal(lit, true);
    assert.deepEqual(hole, new Hole({
      x: 294,
      y: 94,
      width: 212,
      height: 62,
      radii: new CornerRadii(10, 10, 6, 6)
    }));
    assert.deepEqual(card, { x: 300, y: 166 });
  });

  const fitted: Array<[string, Rect]> = [
    ["touches the left edge", [0, 100, 200, 150]],
    ["sits closer to the top than the padding", [100, 3, 200, 150]],
    ["runs past the right edge", [700, 100, 820, 150]],
    ["comes within the padding of the bottom", [100, 400, 200, 598]]
  ];
  for (const [name, rect] of fitted) {
    test(`fits the hole to a target that ${name}, keeping its corners`, () => {
      const [x, y, right, bottom] = rect;

      assert.deepEqual(around(rect).hole, new Hole({
        x,
        y,
        width: right - x,
        height: bottom - y,
        radii: kRounded
      }));
    });
  }

  test("centres the card and lights nothing without a target", () => {
    const { card, lit } = SpotlightPlacement.centred(kView);

    assert.equal(lit, false);
    assert.deepEqual(card, { x: 300, y: 250 });
  });

  test("equals only a placement built from the same target and view", () => {
    const placement = around(kTarget);
    assert.equal(placement.equals(around(kTarget)), true);

    for (const [name, other] of [
      ["target moved", around([100, 100, 220, 150])],
      ["corners changed", around(kTarget, {}, CornerRadii.SQUARE)],
      ["card widened", around(kTarget, { card: { width: 240, height: 100 } })],
      ["viewport resized", around(kTarget, { viewport: { width: 900, height: 600 } })],
      ["target lost", SpotlightPlacement.centred(kView)]
    ] as const) {
      assert.equal(placement.equals(other), false, name);
    }
  });

  test("cuts the hole out of the scrim, clamping its corners, and outlines it with the ring", () => {
    const [scrim, ring, card] = ["div", "div", "div"].map((tag) => document.createElement(tag));
    around([100, 100, 108, 150], {}, new CornerRadii(20, 4, 0, 0)).paint({ scrim, ring, card });

    assert.equal(scrim.style.clipPath, [
      "path(evenodd, \"M0 0H800V600H0Z",
      "M104 94H104A10 10 0 0 1 114 104V150A6 6 0 0 1 108 156",
      "H100A6 6 0 0 1 94 150V104A10 10 0 0 1 104 94Z\")"
    ].join(""));
    assert.equal(ring.hidden, false);
    assert.equal(ring.style.transform, "translate(94px, 94px)");
    assert.deepEqual([ring.style.width, ring.style.height], ["20px", "62px"]);
    assert.equal(ring.style.borderRadius, "26px 10px 6px 6px");
    assert.match(card.style.transform, /^translate\(/);

    SpotlightPlacement.centred(kView).paint({ scrim, ring, card });
    assert.equal(ring.hidden, true);
    assert.equal(card.style.transform, "translate(300px, 250px)");
  });
});
