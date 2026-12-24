// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlockRegistry,
  type BlockDefinition
} from "../../../../src/document/blocks/index.ts";
import { BlockShapeRegistry } from "../../../../src/document/blocks/shape/index.ts";
import { MISSING_BLOCKSET_ID } from "../../../../src/document/blocksets/index.ts";
import { VoxelTransform } from "../../../../src/document/geometry/index.ts";
import {
  FACE,
  FACE_AXIS,
  FACE_POSITIVE
} from "../../../../src/document/geometry/faceDirection.ts";
import { BlocksetAtlases } from "../../../../src/view/atlases/index.ts";
import { BlockVariantCache } from "../../../../src/view/meshing/variants/BlockVariantCache.ts";
import type { BlockVariant } from "../../../../src/view/meshing/variants/types.ts";
import { makeAtlasDef, registerAtlas } from "../../../helpers/atlas.ts";
import { makeBlockDef } from "../../../helpers/blocks.ts";
import { makeLogger } from "../../../helpers/fakes.ts";
import {
  CUBE_ID as kCube,
  LEAVES_ID as kLeaves,
  RAMP_ID as kRamp
} from "../../../helpers/ids.ts";
import {
  firstGeometry,
  makeMeshFixture,
  place
} from "../../../helpers/meshFixture.ts";
import { mockTexture } from "../../../helpers/mockTexture.ts";

// CONSTANTS
const kSlab = 3;
const kUnknown = 999;
const kAllFaces = 0b111111;

function makeCache(
  shapeId = "cube",
  leaves: Partial<BlockDefinition> = {}
) {
  const warnings: string[] = [];
  const blockRegistry = new BlockRegistry([
    makeBlockDef(kCube, "cube"),
    makeBlockDef(kRamp, "ramp"),
    makeBlockDef(kSlab, "slabBottom"),
    makeBlockDef(kLeaves, shapeId, leaves)
  ]);
  const atlases = new BlocksetAtlases();
  registerAtlas(atlases);
  const cache = new BlockVariantCache({
    blockRegistry,
    shapeRegistry: BlockShapeRegistry.createDefault(),
    atlases,
    logger: makeLogger(warnings)
  });
  cache.refresh();

  return { cache, blockRegistry, atlases, warnings };
}

function resolveVariant(
  cache: BlockVariantCache,
  blockId: number
): BlockVariant {
  const variant = cache.get(blockId, 0);
  assert.ok(variant);

  return variant;
}

function readTileUvs(
  variant: BlockVariant
): number[][] {
  return variant.faces.map(
    ({ uvs }) => Array.from(uvs, (uv) => Math.round(uv / 65535 * 1000) / 1000)
  );
}

describe("BlockVariantCache occlusion", () => {
  it("masks nothing for others behind a transparent block, only for itself", () => {
    const slabMask = makeCache().cache.resolveOcclusionMask(kSlab, 0);
    assert.equal(slabMask, 1 << FACE.NegY);
    for (const [shapeId, selfMask] of [["cube", kAllFaces], ["slabBottom", slabMask]] as const) {
      const { cache } = makeCache(shapeId, { alphaMode: "blend" });
      assert.equal(cache.resolveOcclusionMask(kLeaves, 0), 0);
      assert.equal(cache.resolveSelfOcclusionMask(kLeaves, 0), selfMask);
    }
  });

  it("compiles nothing for an unknown block or shape", () => {
    const { cache } = makeCache("unknownShape");
    for (const blockId of [kLeaves, kUnknown]) {
      assert.equal(cache.get(blockId, 0), null);
      assert.equal(cache.resolveOcclusionMask(blockId, 0), 0);
      assert.equal(cache.resolveSelfOcclusionMask(blockId, 0), 0);
    }
  });

  it("follows registry changes and reads the five transform bits only", () => {
    const { cache, blockRegistry } = makeCache();
    const transform = new VoxelTransform({ rotation: 1, flipX: true }).packed;
    assert.equal(
      cache.resolveOcclusionMask(kRamp, transform + 32),
      cache.resolveOcclusionMask(kRamp, transform)
    );
    assert.notEqual(cache.resolveOcclusionMask(kSlab, 0), kAllFaces);
    blockRegistry.register(makeBlockDef(kSlab, "cube", { cullCoveredFaces: false }));
    cache.refresh();
    assert.equal(cache.resolveOcclusionMask(kSlab, 0), kAllFaces);
    assert.equal(resolveVariant(cache, kSlab).keepsCoveredFaces, true);
  });

  it("keeps every transformed face on its cull side, front out, full ones occluding", () => {
    const { cache } = makeCache();
    for (const blockId of [kRamp, kSlab]) {
      for (let transform = 0; transform < 32; transform++) {
        const message = `block ${blockId}, transform ${transform}`;
        let fullFaces = 0;
        for (const { positions: p, ...face } of cache.get(blockId, transform)?.faces ?? []) {
          const a = [p[3] - p[0], p[4] - p[1], p[5] - p[2]];
          const b = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
          const facing = (((a[1] * b[2]) - (a[2] * b[1])) * face.normalX) +
            (((a[2] * b[0]) - (a[0] * b[2])) * face.normalY) +
            (((a[0] * b[1]) - (a[1] * b[0])) * face.normalZ);
          assert.ok(facing > 0, message);
          const outside = p.filter((value, index) => (
            index % 3 === FACE_AXIS[face.cull] && value !== Number(FACE_POSITIVE[face.cull])
          ));
          assert.equal(outside.length, 0, message);
          fullFaces |= face.full ? 1 << face.cull : 0;
        }
        assert.notEqual(fullFaces, 0, message);
        assert.equal(cache.resolveOcclusionMask(blockId, transform), fullFaces, message);
        assert.equal(cache.resolveSelfOcclusionMask(blockId, transform), fullFaces, message);
      }
    }
  });
});

describe("BlockVariantCache faces", () => {
  it("keeps covered faces by default only for a transparent block", () => {
    const cases: [Partial<BlockDefinition>, boolean][] = [
      [{ alphaMode: "mask" }, true],
      [{ alphaMode: "blend", cullCoveredFaces: true }, false],
      [{}, false],
      [{ cullCoveredFaces: false }, true]
    ];
    for (const [leaves, expected] of cases) {
      const { cache } = makeCache("cube", leaves);
      assert.equal(resolveVariant(cache, kLeaves).keepsCoveredFaces, expected, JSON.stringify(leaves));
    }
  });

  it("caches one front-sided copy of a double-sided face", () => {
    const { cache } = makeCache("cube", { alphaMode: "blend" });
    const [face] = resolveVariant(cache, kLeaves).faces;
    const front = cache.resolveFrontFace(face);
    assert.equal(cache.geometryKeyAt(face.slot).surface.side, "double");
    assert.equal(cache.geometryKeyAt(front.slot).surface.side, "front");
    assert.equal(front.positions, face.positions);
    assert.equal(cache.resolveFrontFace(face), front);
  });

  it("turns each face's tile a quarter clockwise, keeping it full", () => {
    const { cache } = makeCache("cube", { defaultTexture: { col: 0, row: 0, rotation: 1 } });
    const turned = resolveVariant(cache, kLeaves);
    const expected = readTileUvs(resolveVariant(cache, kCube)).map(
      (uvs) => uvs.map((_, index) => (index % 2 === 0 ? uvs[index + 1] : 1 - uvs[index - 1]))
    );
    assert.deepEqual(readTileUvs(turned), expected);
    assert.ok(turned.faces.every(({ full }) => full));
  });
});

describe("BlockVariantCache blocksets", () => {
  it("draws a block of an undeclared blockset unturned with the missing texture", () => {
    const { cache } = makeCache("cube", {
      defaultTexture: { col: 3, row: 2, rotation: 1, blocksetId: "gone" }
    });
    const variant = resolveVariant(cache, kLeaves);
    assert.equal(variant.occlusionMask, kAllFaces);
    assert.deepEqual(readTileUvs(variant), readTileUvs(resolveVariant(cache, kCube)));
    for (const { slot } of variant.faces) {
      assert.equal(cache.geometryKeyAt(slot).blocksetId, MISSING_BLOCKSET_ID);
    }
  });

  it("neither draws nor occludes until a declared blockset has its texture", () => {
    const { cache, atlases } = makeCache("cube", {
      defaultTexture: { col: 0, row: 0, blocksetId: "late" }
    });
    atlases.blocksets.add(makeAtlasDef({ id: "late" }));
    cache.refresh();
    assert.equal(cache.writeRegions(kLeaves), false);
    assert.equal(resolveVariant(cache, kLeaves).faces.length, 0);
    assert.equal(cache.resolveSelfOcclusionMask(kLeaves, 0), 0);
    atlases.registerTexture("late", mockTexture());
    cache.refresh();
    assert.equal(cache.writeRegions(kLeaves), true);
    assert.equal(cache.writeRegions(kUnknown), false);
    assert.equal(resolveVariant(cache, kLeaves).faces.length, 6);
    assert.equal(cache.resolveOcclusionMask(kLeaves, 0), kAllFaces);
  });

  it("warns once per registration about a faceTextures key its shape cannot use", () => {
    const tile = { col: 1, row: 0 };
    const { cache, blockRegistry, warnings } = makeCache("cube", { faceTextures: { negY: tile } });
    cache.get(kLeaves, 0);
    cache.get(kLeaves, 1);
    blockRegistry.register(makeBlockDef(kRamp, "ramp"));
    cache.refresh();
    cache.get(kLeaves, 0);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /shape 'cube': negY/);
    for (const faceTextures of [{ posX: tile }, { top: tile, [FACE.NegY]: tile }]) {
      blockRegistry.register(makeBlockDef(kLeaves, "cube", { faceTextures }));
      cache.refresh();
      cache.get(kLeaves, 0);
    }
    assert.equal(warnings.length, 2);
    assert.match(warnings[1], /posX/);
    const silent = makeMeshFixture({
      blocks: [makeBlockDef(kLeaves, "cube", { faceTextures: { posX: tile } })]
    });
    place(silent, [0, 0, 0], kLeaves);
    assert.equal(firstGeometry(silent).faceCount, 6);
  });
});
