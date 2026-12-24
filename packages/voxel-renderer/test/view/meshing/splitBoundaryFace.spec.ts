// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { FACE } from "../../../src/document/geometry/faceDirection.ts";
import { BlockShapeRegistry } from "../../../src/document/blocks/shape/index.ts";
import { splitBoundaryFace } from "../../../src/view/meshing/neighbourhood/splitBoundaryFace.ts";
import { BlockVariantCache } from "../../../src/view/meshing/variants/BlockVariantCache.ts";
import type { BlockVariantFace } from "../../../src/view/meshing/variants/types.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import { makeMeshFixture } from "../../helpers/meshFixture.ts";

// CONSTANTS
const kSlab = 4;
const kFrontSlot = 100;

function measureArea(
  pieces: BlockVariantFace[]
): number {
  let twiceArea = 0;
  for (const { positions, vertexCount } of pieces) {
    let twicePiece = 0;
    for (let index = 0; index < vertexCount; index++) {
      const next = (index + 1) % vertexCount;
      twicePiece += (positions[(index * 3) + 1] * positions[(next * 3) + 2]) -
        (positions[(index * 3) + 2] * positions[(next * 3) + 1]);
    }
    twiceArea += Math.abs(twicePiece);
  }

  return twiceArea / 2;
}

it("splitBoundaryFace keeps the exposed area, and the covered one only on request", () => {
  const { blockRegistry, atlases } = makeMeshFixture({
    blocks: [makeBlockDef(kSlab, "slabBottom", { alphaMode: "blend" })]
  });
  const variants = new BlockVariantCache({
    blockRegistry,
    atlases,
    shapeRegistry: BlockShapeRegistry.createDefault()
  });
  const face = variants.get(1, 0)?.faces.find(({ cull }) => cull === FACE.PosX);
  const neighbour = variants.get(kSlab, 0)?.faces.find(({ cull }) => cull === FACE.NegX);
  assert.ok(face && neighbour);
  const original = structuredClone(face);
  for (const remove of [false, true]) {
    const pieces = splitBoundaryFace({ face, neighbour, frontSlot: kFrontSlot, remove });
    const exposed = pieces.filter(({ slot }) => slot === face.slot);
    const shared = pieces.filter(({ slot }) => slot === kFrontSlot);
    assert.equal(measureArea(exposed), 0.5);
    assert.equal(measureArea(shared), remove ? 0 : 0.5);
    assert.deepEqual(face, original);
    const exposedVs: number[] = [];
    for (const piece of exposed) {
      assert.equal(piece.full, false);
      assert.equal(piece.regionId, face.regionId);
      for (let index = 0; index < piece.vertexCount; index++) {
        assert.ok(piece.positions[(index * 3) + 1] >= 0.5);
        exposedVs.push(piece.uvs[(index * 2) + 1]);
      }
    }
    const span = Math.max(...exposedVs) - Math.min(...exposedVs);
    assert.ok(Math.abs(span - (65535 / 2)) <= 1);
  }
});
