// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BLOCK_PIECE_EMPTY_GROUP,
  BLOCK_PIECE_TEXTURED_GROUP,
  BlockPieces
} from "../../../src/view/meshing/BlockPieces.ts";
import { BlocksetAtlases } from "../../../src/view/atlases/index.ts";
import {
  BlockShapeRegistry,
  buildShapeGeometry,
  resolveBlockDefinition,
  type BlockDefinition
} from "../../../src/document/blocks/index.ts";
import { VoxelTransform } from "../../../src/document/geometry/index.ts";
import {
  rotateTileUv,
  BlocksetList
} from "../../../src/document/blocksets/index.ts";
import { makeAtlasDef, registerAtlas } from "../../helpers/atlas.ts";
import { mockTexture } from "../../helpers/mockTexture.ts";

function createBlock(
  patch: Partial<BlockDefinition> = {}
) {
  return resolveBlockDefinition({
    id: 1,
    name: "Block",
    shapeId: "cube",
    ...patch
  });
}

function setup(
  emptyTile?: ConstructorParameters<typeof BlockPieces>[0]["emptyTile"]
) {
  const atlases = new BlocksetAtlases({ blocksets: new BlocksetList() });
  const atlas = registerAtlas(atlases, makeAtlasDef());
  const pieces = new BlockPieces({
    shapes: BlockShapeRegistry.createDefault(),
    atlases,
    ...emptyTile === undefined ? {} : { emptyTile }
  });

  return { atlases, atlas, pieces };
}

function readUvs(
  pieces: BlockPieces,
  block: ReturnType<typeof createBlock>
): number[] {
  const geometry = pieces.buildGeometry(block);
  assert.ok(geometry);

  return Array.from(geometry.getAttribute("uv").array);
}

describe("BlockPieces", () => {
  it("keeps the geometry in block space", () => {
    const { pieces } = setup();
    const geometry = pieces.buildGeometry(createBlock({ shapeId: "ramp" }));
    assert.ok(geometry);
    geometry.computeBoundingBox();

    assert.ok(geometry.boundingBox);
    assert.deepEqual(geometry.boundingBox.min.toArray(), [0, 0, 0]);
    assert.deepEqual(geometry.boundingBox.max.toArray(), [1, 1, 1]);
  });

  it("orients the geometry with the given transform", () => {
    const { pieces } = setup();
    const block = createBlock({ shapeId: "ramp" });
    const identity = pieces.buildGeometry(block);
    assert.ok(identity);
    const turned = pieces.buildGeometry(block, new VoxelTransform({ rotation: 1 }));
    assert.ok(turned);

    assert.notDeepEqual(
      turned.getAttribute("position").array,
      identity.getAttribute("position").array
    );
    assert.deepEqual(turned.groups, identity.groups);
  });

  it("returns no geometry and no empty slot for an unknown shape", () => {
    const { pieces } = setup();
    const block = createBlock({ shapeId: "missing" });

    assert.equal(pieces.buildGeometry(block), null);
    assert.equal(pieces.resolvePiece(block), null);
    assert.deepEqual(pieces.findEmptySlots(block), []);
  });

  it("turns the tile inside the face like the chunk mesher", () => {
    const { atlas, pieces } = setup();
    const flat = createBlock({ defaultTexture: { blocksetId: "atlas", col: 1, row: 1 } });
    const turned = createBlock({
      defaultTexture: { blocksetId: "atlas", col: 1, row: 1, rotation: 1 }
    });
    const region = atlas.computeTileUvRegion(1, 1, undefined, undefined, 1);
    const geometry = pieces.buildGeometry(turned);
    assert.ok(geometry);
    const cubeShape = BlockShapeRegistry.createDefault().get("cube");
    assert.ok(cubeShape);
    const { uvs } = buildShapeGeometry(
      cubeShape
    );
    const [u, v] = rotateTileUv(uvs[0], uvs[1], 1);

    assert.notDeepEqual(readUvs(pieces, turned), readUvs(pieces, flat));
    assert.equal(
      geometry.getAttribute("uv").getX(0),
      Math.fround(region.offsetU + (u * region.scaleU))
    );
    assert.equal(
      geometry.getAttribute("uv").getY(0),
      Math.fround(region.offsetV + (v * region.scaleV))
    );
  });

  it("draws a block of an undeclared blockset with the missing texture", () => {
    const { atlases, pieces } = setup();
    const block = createBlock({ defaultTexture: { blocksetId: "gone", col: 3, row: 3 } });
    const missing = atlases.resolveAtlas("gone");
    assert.ok(missing);

    assert.equal(pieces.resolveTexture(block), missing.texture);
    assert.ok(readUvs(pieces, block).every((uv) => uv >= 0 && uv <= 1));
  });

  it("puts the slots of an empty tile in the empty group", () => {
    const { pieces } = setup(
      (ref) => ref === undefined || ref.col === 1
    );
    const block = createBlock({
      defaultTexture: { blocksetId: "atlas", col: 0, row: 0 },
      faceTextures: {
        top: { blocksetId: "atlas", col: 1, row: 0 }
      }
    });
    const geometry = pieces.buildGeometry(block);
    assert.ok(geometry);
    const groups = geometry.groups;

    assert.deepEqual(pieces.findEmptySlots(block), ["top"]);
    assert.equal(groups[2].materialIndex, BLOCK_PIECE_EMPTY_GROUP);
    assert.ok(groups
      .filter((_, index) => index !== 2)
      .every((group) => group.materialIndex === BLOCK_PIECE_TEXTURED_GROUP));
  });

  it("treats a slot without a tile as empty by default", () => {
    const { pieces } = setup();

    assert.deepEqual(pieces.findEmptySlots(createBlock()), [
      "right",
      "left",
      "top",
      "bottom",
      "front",
      "back"
    ]);
  });

  it("caches pieces per transform until the atlases change", () => {
    const { atlases, pieces } = setup();
    const block = createBlock({ defaultTexture: { blocksetId: "atlas", col: 0, row: 0 } });

    const before = pieces.resolvePiece(block);
    assert.equal(pieces.resolvePiece(block, VoxelTransform.Identity), before);
    assert.notEqual(pieces.resolvePiece(block, new VoxelTransform({ rotation: 2 })), before);

    const texture = mockTexture();
    atlases.registerTexture("atlas", texture);
    const after = pieces.resolvePiece(block);

    assert.notEqual(after, before);
    assert.equal(after?.texture, texture);
  });
});
