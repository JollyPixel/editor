// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";

describe("BlockTransform", () => {
  test("poses a rest transform: adds position, adds rotation in degrees, multiplies scale", () => {
    const rest = BlockTransform.create({
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: 0, y: Math.PI, z: 0 },
      scale: { x: 2, y: 2, z: 2 },
      size: { x: 4, y: 1, z: 1 }
    });

    const posed = new BlockTransform(rest).pose({
      position: { x: 1, y: 0, z: -1 },
      rotation: { x: 90, y: -180, z: 0 },
      scale: { x: 0.5, y: 1, z: 2 }
    });

    assert.deepEqual(posed.position, { x: 2, y: 2, z: 2 });
    assert.deepEqual(posed.rotation, { x: Math.PI / 2, y: 0, z: 0 });
    assert.deepEqual(posed.scale, { x: 1, y: 2, z: 4 });
    assert.deepEqual(posed.size, rest.size);
    assert.deepEqual(new BlockTransform(rest).pose({}), rest);
  });

  test("finds the sample that poses the rest transform into a pose", () => {
    const rest = new BlockTransform(BlockTransform.create({
      position: { x: 1, y: 2, z: 3 },
      scale: { x: 2, y: 0, z: 2 }
    }));
    const sample = {
      position: { x: 1, y: 0, z: -1 },
      rotation: { x: 90, y: 0, z: 0 },
      scale: { x: 0.5, y: 1, z: 2 }
    };

    assert.deepEqual(rest.deltaTo(rest.pose(sample)), sample);
    assert.deepEqual(rest.deltaTo(rest.toJSON()), {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 }
    });
  });

  test("parses the five vectors of a transform and nothing else", () => {
    const transform = BlockTransform.create({ position: { x: 3, y: 0, z: 0 } });

    assert.deepEqual(BlockTransform.parse({ ...transform, extra: true }), transform);
    assert.equal(BlockTransform.parse({ ...transform, size: { x: 1, y: "1", z: 1 } }), undefined);
    assert.equal(BlockTransform.parse({ position: transform.position }), undefined);
    assert.equal(BlockTransform.parse(null), undefined);
  });

  test("pivots a new cone on its centre of mass, a quarter of its height above the base", () => {
    const cone = { type: "cone", sides: 8 } as const;

    assert.deepEqual(BlockTransform.centered(cone).pivotOffset, { x: 0, y: -0.25, z: 0 });
    assert.deepEqual(
      BlockTransform.centered(cone, { size: { x: 1, y: 4, z: 1 } }).pivotOffset,
      { x: 0, y: -1, z: 0 }
    );
    assert.deepEqual(BlockTransform.centered({ type: "box" }).pivotOffset, { x: 0, y: 0, z: 0 });
  });

  test("keeps a pivot the overrides give", () => {
    const pivotOffset = { x: 0, y: 0.5, z: 0 };

    assert.deepEqual(
      BlockTransform.centered({ type: "cone", sides: 8 }, { pivotOffset }).pivotOffset,
      pivotOffset
    );
  });

  test("tells whether the pivot sits on the centre of mass, to the hundredth, mirrored or not", () => {
    const cone = { type: "cone", sides: 8 } as const;
    const flippedY = { x: false, y: true, z: false };
    const transform = BlockTransform.centered(cone, { size: { x: 1, y: 1.5, z: 1 } });
    const rounded = { ...transform, pivotOffset: { x: 0, y: -0.38, z: 0 } };
    const flipped = { ...transform, pivotOffset: { x: 0, y: 0.375, z: 0 } };

    assert.equal(BlockTransform.isCentered(transform, cone), true);
    assert.equal(BlockTransform.isCentered(rounded, cone), true);
    assert.equal(BlockTransform.isCentered(transform, { type: "box" }), false);
    assert.equal(BlockTransform.isCentered(transform, cone, flippedY), false);
    assert.equal(BlockTransform.isCentered(flipped, cone, flippedY), true);
  });

  test("resizes a pivot on the centre of mass onto the new one and keeps any other pivot", () => {
    const cone = { type: "cone", sides: 8 } as const;
    const tall = { x: 1, y: 4, z: 1 };
    const centered = BlockTransform.centered(cone, { position: { x: 2, y: 0, z: 0 } });
    const pinned = { ...centered, pivotOffset: { x: 0.5, y: 0, z: 0 } };

    assert.deepEqual(BlockTransform.resized(centered, cone, tall), {
      ...centered,
      size: tall,
      pivotOffset: { x: 0, y: -1, z: 0 }
    });
    assert.deepEqual(BlockTransform.resized(pinned, cone, tall), { ...pinned, size: tall });
  });
});
