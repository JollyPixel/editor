// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlockShapeRegistry,
  composeBlockId,
  type BlockDefinition
} from "@jolly-pixel/voxel.renderer";
import {
  boundingRect,
  DEFAULT_UV_SLOTS
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { BlockProjection } from "#src/projection/BlockProjection.ts";
import { makeResolvedBlockDef } from "../helpers/blocks.ts";

// CONSTANTS
const kShapes = BlockShapeRegistry.createDefault();
const kTile = { x: 0, y: 0, width: 8, height: 8 };

function project(
  shapeId: string,
  overrides: Partial<BlockDefinition> = {}
): BlockProjection {
  return new BlockProjection(
    makeResolvedBlockDef(3, shapeId, overrides),
    kShapes.get(shapeId),
    8
  );
}

describe("BlockProjection", () => {
  it("round-trips a local block id through its region id", () => {
    const { regionId } = project("cube", { id: composeBlockId(2, 7) });

    assert.equal(regionId, "block-7");
    assert.equal(BlockProjection.parseLocalBlockId(regionId), 7);
    for (const invalid of ["block-x", "other-4", "block-0", "block-65536"]) {
      assert.equal(BlockProjection.parseLocalBlockId(invalid), null, invalid);
    }
  });

  it("maps every cube face onto the block's tile, rotation included", () => {
    const plain = project("cube", { defaultTexture: { col: 1, row: 2 } }).faces();
    const turned = project("cube", { defaultTexture: { col: 0, row: 0, rotation: 1 } }).faces();

    assert.deepEqual(
      plain,
      Object.fromEntries(DEFAULT_UV_SLOTS.map((slot) => [slot, { ...kTile, x: 8, y: 16 }]))
    );
    assert.deepEqual(turned.top, { ...kTile, rotation: 1 });
  });

  it("maps a ramp side onto a triangle, and gives one island face per textured slot", () => {
    const ramp = project("ramp");
    const islands = ramp.islandFaces();

    assert.deepEqual(ramp.faces().left, { shape: "triangle", corner: "bottom-right", rect: kTile });
    assert.equal(ramp.faces().back, undefined);
    assert.equal(ramp.isBox, false);
    assert.equal(ramp.textured, true);
    assert.equal(islands.length, 5);
    assert.ok(islands.every(({ regionId }) => regionId === "block-3"));
  });

  it("projects nothing for a block whose shape is unknown", () => {
    const projection = project("missing");

    assert.equal(projection.textured, false);
    assert.equal(projection.isBox, true);
    assert.deepEqual(projection.faces(), {});
    assert.deepEqual(projection.islandFaces(), []);
  });

  it("spans a sloped top in its faces, and in its island only when it owns its texture", () => {
    const heights = [{}, { faceTextures: { top: { col: 0, row: 0 } } }].map((overrides) => {
      const ramp = project("ramp", overrides);
      const top = ramp.layout.slots.findIndex(({ slot }) => slot === "top");

      return [ramp.faces().top, ramp.stackedFaces().top, ramp.islandFaces()[top].geometry]
        .map((geometry) => boundingRect(geometry).height > 8);
    });

    assert.deepEqual(heights, [[true, false, false], [true, false, true]]);
  });
});
