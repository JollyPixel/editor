// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { DEFAULT_UV_SLOTS } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  BLOCK_SHAPE_PARAMETERS,
  BlockShape
} from "#src/model/shape/BlockShape.ts";
import { ShapeMesh } from "#src/model/shape/ShapeMesh.ts";
import type {
  BlockShapeJSON,
  MirrorAxes,
  Vector3JSON
} from "#src/model/types.ts";

// CONSTANTS
const kUnit = { x: 1, y: 1, z: 1 };
const kOrigin = { x: 0, y: 0, z: 0 };
const kCone = { type: "cone", sides: 4 } as const;
const kTorus = { type: "torus", sides: 3, ringSides: 6, thickness: 0.35 } as const;

describe("BlockShape", () => {
  test("names one UV slot per face, sides first, and tells round and pointed shapes apart", () => {
    const cases: [shape: BlockShapeJSON, slots: string[], round: boolean, pointed: boolean][] = [
      [{ type: "box" }, [...DEFAULT_UV_SLOTS], false, false],
      [{ type: "plane" }, ["top"], false, false],
      [{ type: "cylinder", sides: 3 }, ["side-0", "side-1", "side-2", "top", "bottom"], true, false],
      [kCone, ["side-0", "side-1", "side-2", "side-3", "bottom"], true, true],
      [kTorus, ["side-0", "side-1", "side-2"], true, false]
    ];
    for (const [shape, slots, round, pointed] of cases) {
      assert.deepEqual(BlockShape.slots(shape), slots);
      assert.equal(BlockShape.isRound(shape), round, shape.type);
      assert.equal(BlockShape.isPointed(shape), pointed, shape.type);
    }
    assert.deepEqual(["side-12", "top"].map(BlockShape.isSideSlot), [true, false]);
  });

  test("creates each shape with the default of the parameters it has, listed with their ranges", () => {
    const { sides, ringSides, thickness } = BLOCK_SHAPE_PARAMETERS;

    assert.deepEqual(BlockShape.create("plane"), { type: "plane" });
    assert.deepEqual(BlockShape.create("cylinder"), { type: "cylinder", sides: sides.default });
    assert.deepEqual(BlockShape.create("torus"), {
      type: "torus",
      sides: sides.default,
      ringSides: ringSides.default,
      thickness: thickness.default
    });
    assert.deepEqual(BlockShape.parameters({ type: "box" }), []);
    assert.deepEqual(BlockShape.parameters(kTorus), [
      { key: "sides", value: 3, ...sides },
      { key: "ringSides", value: 6, ...ringSides },
      { key: "thickness", value: 0.35, ...thickness }
    ]);
  });

  test("sets a parameter snapped to its step and clamped to its range, rejecting one the shape lacks", () => {
    const cases = [
      ["sides", 4.6, 5],
      ["ringSides", 99, 32],
      ["thickness", 0.62, 0.6],
      ["thickness", 0.01, 0.05]
    ] as const;
    for (const [key, value, snapped] of cases) {
      assert.deepEqual(BlockShape.withParameter(kTorus, key, value), { ...kTorus, [key]: snapped });
    }
    assert.throws(() => BlockShape.withParameter(kCone, "thickness", 0.5), RangeError);
  });

  test("tells shapes apart by their parameters as well as their type", () => {
    assert.equal(BlockShape.same(kCone, { ...kCone }), true);
    assert.equal(BlockShape.same(kCone, { ...kCone, sides: 8 }), false);
    assert.equal(BlockShape.same(kCone, { type: "cylinder", sides: 4 }), false);
    assert.equal(BlockShape.same(kTorus, { ...kTorus, thickness: 0.4 }), false);
    assert.equal(BlockShape.same({ type: "box" }, { type: "plane" }), false);
  });
});

describe("ShapeMesh", () => {
  test("puts the centre of mass of a solid where its volume is, and of a flat shape at its middle", () => {
    const cases: [shape: BlockShapeJSON, size: Vector3JSON, flip: MirrorAxes | undefined, y: number][] = [
      [{ type: "box" }, kUnit, undefined, 0],
      [{ type: "cylinder", sides: 4 }, kUnit, undefined, 0],
      [{ type: "plane" }, { x: 3, y: 1, z: 2 }, undefined, 0],
      [kCone, { x: 2, y: 4, z: 2 }, undefined, -1],
      [kCone, { x: 2, y: 4, z: 2 }, { x: false, y: true, z: false }, 1]
    ];
    for (const [shape, size, flip, y] of cases) {
      assert.deepEqual(ShapeMesh.unit(shape).centroid(size, flip), { ...kOrigin, y }, shape.type);
    }
  });

  test("is frozen", () => {
    const { positions, faces } = ShapeMesh.unit(BlockShape.box);

    for (const part of [positions, faces, faces.top, faces.top?.[0]]) {
      assert.ok(Object.isFrozen(part));
    }
  });
});
