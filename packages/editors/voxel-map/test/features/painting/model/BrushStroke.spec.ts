// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  BrushStroke,
  type BrushStrokeOptions
} from "../../../../src/features/painting/model/BrushStroke.ts";
import { DragThreshold } from "../../../../src/features/painting/interaction/DragThreshold.ts";
import { cell } from "../../../helpers/voxels.ts";

// CONSTANTS
const kOrigin = cell(0, 0, 0);

function createStroke(
  patch: Partial<BrushStrokeOptions> = {}
): BrushStroke {
  return new BrushStroke({
    mode: "place",
    layerName: "Ground",
    origin: kOrigin,
    ...patch
  });
}

function paintedStroke(): BrushStroke {
  const stroke = createStroke();
  stroke.claim(stroke.advance(stroke.origin));
  stroke.claim(stroke.advance(cell(3, 0, 0)));

  return stroke;
}

describe("BrushStroke.advance", () => {
  test("starts on the cell it was given, joins the skipped ones and ignores a still pointer", () => {
    const stroke = createStroke();

    assert.equal(stroke.pattern, "square");
    assert.deepEqual(stroke.advance(cell(1, 0, 2)), [cell(1, 0, 2)]);
    assert.deepEqual(
      stroke.advance(cell(4, 0, 2)),
      [cell(2, 0, 2), cell(3, 0, 2), cell(4, 0, 2)]
    );
    assert.deepEqual(stroke.advance(cell(4, 0, 2)), []);
  });

  test("stamps a cell alone and off its height when told not to join it", () => {
    const stroke = createStroke();
    stroke.advance(kOrigin);

    assert.deepEqual(stroke.advance(cell(3, 2, 0), false), [cell(3, 2, 0)]);
    assert.deepEqual(stroke.advance(cell(4, 0, 0)), [cell(4, 0, 0)]);
  });

  test("joins a step along its lower side, then lands on the target", () => {
    const stroke = createStroke();
    stroke.advance(kOrigin);

    assert.deepEqual(
      stroke.advance(cell(3, 2, 0)),
      [cell(1, 0, 0), cell(2, 0, 0), cell(3, 2, 0)]
    );
    assert.equal(stroke.height, 2);
    assert.deepEqual(stroke.advance(cell(1, 0, 0)), [cell(2, 0, 0), cell(1, 0, 0)]);
    assert.deepEqual(stroke.advance(cell(1, 1, 0)), [cell(1, 1, 0)]);
  });

  test("claims a cell once", () => {
    const stroke = createStroke();
    const cells = [kOrigin, cell(1, 0, 0)];

    assert.deepEqual(stroke.claim(cells), cells);
    assert.deepEqual(stroke.claim([cell(1, 0, 0), cell(2, 0, 0)]), [cell(2, 0, 0)]);
  });
});

describe("BrushStroke.follow", () => {
  test("follows the cell a click would paint, at any height", () => {
    const aim = {
      place: cell(2, 4, 3),
      remove: cell(2, 3, 3)
    };

    assert.deepEqual(
      createStroke().follow(aim),
      { center: aim.place, paints: true, joins: true }
    );
    assert.deepEqual(createStroke({ mode: "replace" }).follow(aim).center, aim.remove);
  });

  test("tracks the blocks it painted itself without painting from them", () => {
    assert.deepEqual(
      paintedStroke().follow({
        place: cell(1, 0, -1),
        remove: cell(1, 0, 0)
      }),
      { center: cell(1, 0, 0), paints: false, joins: true }
    );
  });

  test("builds out from an older block on the face the pointer came back through", () => {
    for (const entry of [cell(0, 0, -1), cell(0, 1, 0)]) {
      assert.deepEqual(
        paintedStroke().revisit(kOrigin, entry),
        { center: entry, paints: true, joins: false }
      );
    }
  });

  test("never builds out from its latest stamp, whatever the brush size", () => {
    const stroke = createStroke();
    stroke.claim(stroke.footprintAt(kOrigin, 3).cells());
    stroke.claim(stroke.footprintAt(cell(6, 0, 0), 3).cells());

    const extension = stroke.revisit(cell(0, 0, -1), cell(0, 0, -1));
    assert.deepEqual(extension.center, cell(0, 0, -2));

    stroke.claim(stroke.footprintAt(extension.center, 3).cells());
    assert.deepEqual(
      stroke.revisit(cell(1, 0, -1), cell(1, 0, 0)),
      { center: cell(1, 0, -1), paints: false, joins: true }
    );
  });

  test("keeps repainting around the cells it already replaced", () => {
    const stroke = createStroke({ mode: "replace" });
    stroke.claim(stroke.footprintAt(kOrigin, 3).cells());

    assert.equal(stroke.claims(cell(1, 0, 0)), true);
    assert.deepEqual(
      stroke.revisit(cell(1, 0, 0)),
      { center: cell(1, 0, 0), paints: true, joins: true }
    );
  });
});

describe("DragThreshold", () => {
  test("opens once the pointer travels the distance, and stays open", () => {
    const threshold = new DragThreshold({ x: 100, y: 100 }, 4);

    for (const [x, y, crossed] of [
      [100, 100, false],
      [102, 102, false],
      [97, 101, false],
      [104, 100, true],
      [100, 100, true]
    ] as const) {
      assert.equal(threshold.crossedBy({ x, y }), crossed, `${x},${y}`);
    }
  });
});
