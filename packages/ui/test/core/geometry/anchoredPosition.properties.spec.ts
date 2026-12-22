// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  anchorOrigin,
  anchoredPosition,
  type AnchorAlign,
  type AnchoredPositionOptions
} from "../../../src/core/geometry/anchoredPosition.ts";

// CONSTANTS
type Side = NonNullable<AnchoredPositionOptions["side"]>;

const kSides: Side[] = ["above", "below", "left", "right"];
const kAligns: AnchorAlign[] = ["start", "center", "end"];

const kSpan = fc
  .tuple(fc.integer({ min: 0, max: 2000 }), fc.integer({ min: 0, max: 2000 }))
  .map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as const);

const kOptions: fc.Arbitrary<Required<AnchoredPositionOptions>> = fc
  .record({
    viewport: fc.record({
      width: fc.integer({ min: 1, max: 2000 }),
      height: fc.integer({ min: 1, max: 2000 })
    }),
    panel: fc.record({
      width: fc.integer({ min: 0, max: 1200 }),
      height: fc.integer({ min: 0, max: 1200 })
    }),
    horizontal: kSpan,
    vertical: kSpan,
    gap: fc.integer({ min: 0, max: 24 }),
    side: fc.constantFrom(...kSides),
    align: fc.constantFrom(...kAligns)
  })
  .map(({ viewport, panel, horizontal, vertical, gap, side, align }) => {
    return {
      anchor: {
        left: Math.min(horizontal[0], viewport.width),
        right: Math.min(horizontal[1], viewport.width),
        top: Math.min(vertical[0], viewport.height),
        bottom: Math.min(vertical[1], viewport.height)
      },
      panel,
      viewport,
      gap,
      side,
      align
    };
  });

const kOpposite: Record<Side, Side> = {
  above: "below",
  below: "above",
  left: "right",
  right: "left"
};
const kMirroredAlign: Record<AnchorAlign, AnchorAlign> = {
  start: "end",
  center: "center",
  end: "start"
};

function isVertical(
  side: Side
): boolean {
  return side === "above" || side === "below";
}

function mirrorX(
  options: Required<AnchoredPositionOptions>
): Required<AnchoredPositionOptions> {
  const { anchor, viewport, side, align } = options;

  return {
    ...options,
    anchor: {
      ...anchor,
      left: viewport.width - anchor.right,
      right: viewport.width - anchor.left
    },
    side: isVertical(side) ? side : kOpposite[side],
    align: isVertical(side) ? kMirroredAlign[align] : align
  };
}

function mirrorY(
  options: Required<AnchoredPositionOptions>
): Required<AnchoredPositionOptions> {
  const { anchor, viewport, side, align } = options;

  return {
    ...options,
    anchor: {
      ...anchor,
      top: viewport.height - anchor.bottom,
      bottom: viewport.height - anchor.top
    },
    side: isVertical(side) ? kOpposite[side] : side,
    align: isVertical(side) ? align : kMirroredAlign[align]
  };
}

function sideStart(
  options: Required<AnchoredPositionOptions>,
  side: Side
): number {
  const { anchor, panel, gap } = options;
  switch (side) {
    case "above":
      return anchor.top - gap - panel.height;
    case "below":
      return anchor.bottom + gap;
    case "left":
      return anchor.left - gap - panel.width;
    default:
      return anchor.right + gap;
  }
}

function fitsOn(
  options: Required<AnchoredPositionOptions>,
  side: Side
): boolean {
  const start = sideStart(options, side);
  const length = isVertical(side) ? options.panel.height : options.panel.width;
  const available = isVertical(side) ? options.viewport.height : options.viewport.width;

  return start >= 0 && start + length <= available;
}

function mainAxis(
  position: {
    x: number;
    y: number;
  },
  side: Side
): number {
  return isVertical(side) ? position.y : position.x;
}

describe("anchoredPosition properties", () => {
  test("a panel smaller than the viewport ends fully inside it", () => {
    fc.assert(
      fc.property(kOptions, (options) => {
        const { panel, viewport } = options;
        fc.pre(panel.width < viewport.width && panel.height < viewport.height);
        const { x, y } = anchoredPosition(options);

        assert.ok(x >= 0 && x + panel.width <= viewport.width);
        assert.ok(y >= 0 && y + panel.height <= viewport.height);
      })
    );
  });

  test("a panel that fits on the requested side sits there, one gap away from the anchor", () => {
    fc.assert(
      fc.property(kOptions, (options) => {
        fc.pre(fitsOn(options, options.side));

        assert.strictEqual(
          mainAxis(anchoredPosition(options), options.side),
          sideStart(options, options.side)
        );
      })
    );
  });

  test("a panel that only fits on the opposite side flips there", () => {
    fc.assert(
      fc.property(kOptions, (options) => {
        const opposite = kOpposite[options.side];
        fc.pre(!fitsOn(options, options.side) && fitsOn(options, opposite));

        assert.strictEqual(
          mainAxis(anchoredPosition(options), options.side),
          sideStart(options, opposite)
        );
      })
    );
  });

  test("mirroring the anchor left to right mirrors the panel", () => {
    fc.assert(
      fc.property(kOptions, (options) => {
        fc.pre(options.panel.width < options.viewport.width);
        const position = anchoredPosition(options);
        const mirrored = anchoredPosition(mirrorX(options));

        assert.deepEqual(mirrored, {
          x: options.viewport.width - options.panel.width - position.x,
          y: position.y
        });
      })
    );
  });

  test("mirroring the anchor top to bottom mirrors the panel", () => {
    fc.assert(
      fc.property(kOptions, (options) => {
        fc.pre(options.panel.height < options.viewport.height);
        const position = anchoredPosition(options);
        const mirrored = anchoredPosition(mirrorY(options));

        assert.deepEqual(mirrored, {
          x: position.x,
          y: options.viewport.height - options.panel.height - position.y
        });
      })
    );
  });
});

describe("anchorOrigin properties", () => {
  test("the transform origin always lies inside the panel", () => {
    fc.assert(
      fc.property(kOptions, (options) => {
        const position = anchoredPosition(options);
        const origin = anchorOrigin({
          anchor: options.anchor,
          panel: options.panel,
          position
        });

        assert.ok(origin.x >= 0 && origin.x <= options.panel.width);
        assert.ok(origin.y >= 0 && origin.y <= options.panel.height);
      })
    );
  });
});
