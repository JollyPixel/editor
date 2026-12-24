// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlockShapeRegistry,
  Face,
  type BlockShape
} from "@jolly-pixel/voxel.renderer";
import { DEFAULT_UV_SLOTS } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  blockShapeUv,
  uvGeometryForSlot,
  type BlockShapeUv
} from "#src/projection/blockShapeUv.ts";

// CONSTANTS
const kShapes = BlockShapeRegistry.createDefault();
const kWhole = { u0: 0, v0: 0, u1: 1, v1: 1 };

function shapeUv(
  id: string
): BlockShapeUv {
  const shape = kShapes.get(id);
  assert.ok(shape, `missing shape ${id}`);

  return blockShapeUv(shape);
}

function customShape(
  faces: Pick<BlockShape["faces"][number], "face" | "normal" | "vertices" | "uvs">[]
): BlockShape {
  return {
    id: "custom",
    collisionHint: "trimesh",
    faces: faces.map((face) => {
      return { ...face, cull: null };
    }),
    occludes: () => false
  };
}

describe("blockShapeUv", () => {
  it("reads only a cube as a plain box, each face on the whole tile", () => {
    const cube = shapeUv("cube");

    assert.deepEqual(
      Array.from(kShapes).filter((shape) => blockShapeUv(shape).isBox).map(({ id }) => id),
      ["cube"]
    );
    assert.deepEqual(cube.activeFaces, [...DEFAULT_UV_SLOTS]);
    assert.deepEqual(cube.triangles, {});
    assert.deepEqual(
      cube.bounds,
      Object.fromEntries(DEFAULT_UV_SLOTS.map((slot) => [slot, kWhole]))
    );
  });

  it("drops the slot a ramp never renders and finds the corner of its triangular sides", () => {
    const ramp = shapeUv("ramp");

    assert.deepEqual(ramp.activeFaces, ["front", "left", "right", "top", "bottom"]);
    assert.deepEqual(ramp.triangles, { left: "bottom-right", right: "bottom-left" });
  });

  it("bounds each slot by all the quads it owns", () => {
    for (const [id, slot, bounds] of [
      ["pole", "top", { u0: 0.375, v0: 0, u1: 0.625, v1: 1 }],
      ["pole", "front", { u0: 0.375, v0: 0.375, u1: 0.625, v1: 0.625 }],
      ["slabBottom", "front", { ...kWhole, v1: 0.5 }],
      ["slabBottom", "top", kWhole],
      ["slabTop", "front", { ...kWhole, v0: 0.5 }],
      ["stair", "back", { ...kWhole, v1: 0.5 }],
      ["stair", "right", kWhole]
    ] as const) {
      assert.deepEqual(shapeUv(id).bounds[slot], bounds, `${id} ${slot}`);
    }
  });

  it("gives each stair slot one range, coplanar quads included, and compound parts", () => {
    const stair = shapeUv("stair");
    const rect = { x: 0, y: 0, width: 8, height: 8 };

    assert.deepEqual(stair.triangles, {});
    assert.deepEqual(
      ["top", "top.1", "right", "front"].map(
        (slot) => stair.faceRanges[slot]?.map(({ count }) => count)
      ),
      [[4], [4], [8], [4]]
    );
    assert.deepEqual(uvGeometryForSlot(rect, stair, "front"), rect);
    assert.partialDeepStrictEqual(
      uvGeometryForSlot(rect, stair, "right"),
      { shape: "compound", rect, parts: stair.parts.right }
    );
    const parts = stair.parts.right?.map((part) => ("rect" in part ? part.rect : part)) ?? [];
    assert.equal(parts.length, 2);
    assert.equal(parts.reduce((area, { width, height }) => area + (width * height), 0), 0.75);
  });

  it("covers the geometry of every shape with no gap or overlap between slots", () => {
    for (const shape of kShapes) {
      const { activeFaces, faceRanges } = blockShapeUv(shape);
      const ranges = activeFaces
        .flatMap((face) => faceRanges[face] ?? [])
        .toSorted((a, b) => a.start - b.start);

      let expected = 0;
      for (const { start, count } of ranges) {
        assert.equal(start, expected, shape.id);
        expected += count;
      }
      assert.ok(activeFaces.length > 0, shape.id);
      assert.equal(
        expected,
        shape.faces.reduce((total, { vertices }) => total + vertices.length, 0),
        shape.id
      );
    }
  });

  it("maps a custom shape without any per-id special case", () => {
    const wedge = blockShapeUv(customShape([
      {
        face: Face.PosX,
        normal: [1, 0, 0],
        vertices: [[1, 0, 0], [1, 1, 0], [1, 0, 1]],
        uvs: [[0, 0], [0, 1], [1, 0]]
      },
      {
        face: Face.PosZ,
        normal: [0, 0, 1],
        vertices: [[0, 0, 1], [0.5, 0, 1], [0.5, 0.5, 1]],
        uvs: [[0, 0], [0.5, 0], [0.5, 0.5]]
      }
    ]));

    assert.deepEqual(wedge.activeFaces.toSorted(), ["front", "right"]);
    assert.deepEqual(wedge.triangles, { right: "bottom-left", front: "bottom-right" });
    assert.deepEqual(wedge.bounds.front, { u0: 0, v0: 0, u1: 0.5, v1: 0.5 });
    assert.equal(wedge.faceRanges.right?.[0].count, 3);

    const empty = blockShapeUv(customShape([]));
    assert.deepEqual([empty.activeFaces, empty.faceRanges], [[], {}]);
  });
});
