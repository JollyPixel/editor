// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BLOCK_PIECE_EMPTY_GROUP,
  BLOCK_PIECE_TEXTURED_GROUP,
  BlockPieces,
  type EmptyTileProbe
} from "../../../src/view/meshing/BlockPieces.ts";
import { BlocksetAtlases } from "../../../src/view/atlases/index.ts";
import {
  BlockShapeRegistry,
  resolveBlockDefinition,
  type BlockDefinition
} from "../../../src/document/blocks/index.ts";
import { VoxelTransform } from "../../../src/document/geometry/index.ts";
import { registerAtlas } from "../../helpers/atlas.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import { mockTexture } from "../../helpers/mockTexture.ts";

// CONSTANTS
const kRef = { blocksetId: "atlas", col: 1, row: 1 };

function makeBlock(
  patch: Partial<BlockDefinition> = {}
) {
  return resolveBlockDefinition(makeBlockDef(1, "cube", { defaultTexture: kRef, ...patch }));
}

function makePieces(
  emptyTile?: EmptyTileProbe
) {
  const atlases = new BlocksetAtlases();
  const atlas = registerAtlas(atlases);
  const pieces = new BlockPieces({
    shapes: BlockShapeRegistry.createDefault(),
    atlases,
    emptyTile
  });

  return { atlases, atlas, pieces };
}

function readAttribute(
  pieces: BlockPieces,
  name: string,
  ...args: Parameters<BlockPieces["buildGeometry"]>
): number[] {
  const geometry = pieces.buildGeometry(...args);
  assert.ok(geometry);

  return Array.from(geometry.getAttribute(name).array);
}

describe("BlockPieces", () => {
  it("builds a shape in block space, turned by its transform", () => {
    const { pieces } = makePieces();
    const ramp = makeBlock({ shapeId: "ramp" });
    const positions = readAttribute(pieces, "position", ramp);
    const turned = readAttribute(pieces, "position", ramp, new VoxelTransform({ rotation: 1 }));
    assert.deepEqual([Math.min(...positions), Math.max(...positions)], [0, 1]);
    assert.notDeepEqual(turned, positions);
    assert.deepEqual([Math.min(...turned), Math.max(...turned)], [0, 1]);
  });

  it("returns nothing for an unknown shape", () => {
    const { pieces } = makePieces();
    const block = makeBlock({ shapeId: "missing" });
    assert.equal(pieces.buildGeometry(block), null);
    assert.equal(pieces.resolvePiece(block), null);
    assert.deepEqual(pieces.findEmptySlots(block), []);
  });

  it("turns the tile inside the face like the chunk mesher", () => {
    const { atlas, pieces } = makePieces();
    const { offsetU, offsetV, scaleU, scaleV } = atlas.computeTileUvRegion(1, 1);
    const flat = readAttribute(pieces, "uv", makeBlock());
    const turned = readAttribute(pieces, "uv", makeBlock({
      defaultTexture: { ...kRef, rotation: 1 }
    }));
    for (let index = 0; index < flat.length; index += 2) {
      const u = (flat[index] - offsetU) / scaleU;
      const v = (flat[index + 1] - offsetV) / scaleV;
      assert.ok(Math.abs(turned[index] - (offsetU + (v * scaleU))) < 1e-6);
      assert.ok(Math.abs(turned[index + 1] - (offsetV + ((1 - u) * scaleV))) < 1e-6);
    }
  });

  it("draws a block of an undeclared blockset with the missing texture", () => {
    const { atlases, pieces } = makePieces();
    const block = makeBlock({ defaultTexture: { blocksetId: "gone", col: 3, row: 3 } });
    const missing = atlases.resolveAtlas("gone");
    assert.ok(missing);
    assert.equal(pieces.resolveTexture(block), missing.texture);
    assert.ok(readAttribute(pieces, "uv", block).every((uv) => uv >= 0 && uv <= 1));
  });

  it("puts the slots of an empty tile in the empty group", () => {
    const { pieces } = makePieces((ref) => ref?.col === 0);
    const block = makeBlock({
      faceTextures: { top: { ...kRef, col: 0 } }
    });
    assert.deepEqual(pieces.findEmptySlots(block), ["top"]);
    assert.deepEqual(
      pieces.buildGeometry(block)?.groups.map(({ materialIndex }) => materialIndex),
      [0, 1, 2, 3, 4, 5].map((slot) => (slot === 2 ? BLOCK_PIECE_EMPTY_GROUP : BLOCK_PIECE_TEXTURED_GROUP))
    );
    assert.deepEqual(
      makePieces().pieces.findEmptySlots(makeBlock({ defaultTexture: undefined })),
      ["right", "left", "top", "bottom", "front", "back"]
    );
  });

  it("caches pieces per transform until the atlases change", () => {
    const { atlases, pieces } = makePieces();
    const block = makeBlock();
    const before = pieces.resolvePiece(block);
    assert.ok(before);
    let disposed = 0;
    before.geometry.addEventListener("dispose", () => disposed++);
    assert.equal(pieces.resolvePiece(block, VoxelTransform.Identity), before);
    assert.notEqual(pieces.resolvePiece(block, new VoxelTransform({ rotation: 2 })), before);
    assert.equal(disposed, 0);
    const texture = mockTexture();
    atlases.registerTexture("atlas", texture);
    const after = pieces.resolvePiece(block);
    assert.notEqual(after, before);
    assert.equal(after?.texture, texture);
    assert.equal(disposed, 1);
  });
});
