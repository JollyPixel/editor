// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockFlip } from "#src/model/nodes/BlockFlip.ts";
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";

// CONSTANTS
const kCone = { type: "cone", sides: 8 } as const;
const kTall = { x: 1, y: 4, z: 1 };

describe("BlockTransform", () => {
  test("poses a rest transform: adds position, adds rotation in degrees, multiplies scale", () => {
    const rest = BlockTransform.create({
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: 0, y: Math.PI, z: 0 },
      scale: { x: 2, y: 2, z: 2 },
      size: kTall
    });
    const transform = new BlockTransform(rest);

    assert.deepEqual(transform.pose({
      position: { x: 1, y: 0, z: -1 },
      rotation: { x: 90, y: -180, z: 0 },
      scale: { x: 0.5, y: 1, z: 2 }
    }), {
      ...rest,
      position: { x: 2, y: 2, z: 2 },
      rotation: { x: Math.PI / 2, y: 0, z: 0 },
      scale: { x: 1, y: 2, z: 4 }
    });
    assert.deepEqual(transform.pose({}), rest);
  });

  test("finds the sample that poses the rest transform into a pose, a zero scale giving 1", () => {
    const rest = new BlockTransform(BlockTransform.create({
      position: { x: 1, y: 2, z: 3 },
      scale: { x: 2, y: 0, z: 2 }
    }));
    for (const sample of [
      {
        position: { x: 1, y: 0, z: -1 },
        rotation: { x: 90, y: 0, z: 0 },
        scale: { x: 0.5, y: 1, z: 2 }
      },
      {
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 }
      }
    ]) {
      assert.deepEqual(rest.deltaTo(rest.pose(sample)), sample);
    }
  });

  test("parses the five vectors of a transform and nothing else", () => {
    const transform = BlockTransform.create({ position: { x: 3, y: 0, z: 0 } });

    assert.deepEqual(BlockTransform.parse({ ...transform, extra: true }), transform);
    for (const value of [
      { ...transform, size: { x: 1, y: "1", z: 1 } },
      { position: transform.position },
      null
    ]) {
      assert.equal(BlockTransform.parse(value), undefined, JSON.stringify(value));
    }
  });

  test("pivots a new cone a quarter of its height above the base, unless given a pivot", () => {
    const pivotOffset = { x: 0, y: 0.5, z: 0 };

    assert.deepEqual(BlockTransform.centered(kCone).pivotOffset, { x: 0, y: -0.25, z: 0 });
    assert.deepEqual(BlockTransform.centered(kCone, { size: kTall }).pivotOffset, { x: 0, y: -1, z: 0 });
    assert.deepEqual(BlockTransform.centered(kCone, { pivotOffset }).pivotOffset, pivotOffset);
    assert.deepEqual(BlockTransform.centered({ type: "box" }), BlockTransform.create());
  });

  test("tells whether the pivot sits on the centre of mass, to the hundredth, mirrored or not", () => {
    const flippedY = { x: false, y: true, z: false };
    const transform = BlockTransform.centered(kCone, { size: { x: 1, y: 1.5, z: 1 } });
    const rounded = { ...transform, pivotOffset: { x: 0, y: -0.38, z: 0 } };
    const flipped = { ...transform, pivotOffset: { x: 0, y: 0.375, z: 0 } };

    assert.equal(BlockTransform.isCentered(transform, kCone), true);
    assert.equal(BlockTransform.isCentered(rounded, kCone), true);
    assert.equal(BlockTransform.isCentered(transform, { type: "box" }), false);
    assert.equal(BlockTransform.isCentered(transform, kCone, flippedY), false);
    assert.equal(BlockTransform.isCentered(flipped, kCone, flippedY), true);
  });

  test("resizes a pivot on the centre of mass onto the new one and keeps any other pivot", () => {
    const centered = BlockTransform.centered(kCone, { position: { x: 2, y: 0, z: 0 } });
    const pinned = { ...centered, pivotOffset: { x: 0.5, y: 0, z: 0 } };

    assert.deepEqual(
      BlockTransform.resized(centered, kCone, kTall),
      { ...centered, size: kTall, pivotOffset: { x: 0, y: -1, z: 0 } }
    );
    assert.deepEqual(BlockTransform.resized(pinned, kCone, kTall), { ...pinned, size: kTall });
  });
});

test("BlockFlip combines two flips axis by axis, a flip on both sides cancelling out", () => {
  const left = { x: true, y: true, z: false };
  const right = { x: false, y: true, z: true };
  const combined = BlockFlip.combine(left, right);

  assert.deepEqual(combined, { x: true, y: false, z: true });
  assert.deepEqual(BlockFlip.combine(left, BlockFlip.none), left);
  assert.equal(BlockFlip.same(combined, { x: true, y: false, z: true }), true);
  assert.equal(BlockFlip.same(left, right), false);
});
