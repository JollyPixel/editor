// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelDocument,
  VoxelView,
  type BlockAlphaMode,
  type BlockDefinition
} from "@jolly-pixel/voxel.renderer";
import type { PixelTransparency } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { BlockAlphaModes } from "../../../src/features/blocksets/BlockAlphaModes.ts";
import {
  atlasTile,
  createBlock
} from "../../helpers/blockSources.ts";

function block(
  id: number,
  col: number,
  patch: Partial<BlockDefinition> = {}
) {
  return createBlock({
    id,
    defaultTexture: atlasTile(col),
    ...patch
  });
}

function setup(
  tiles: PixelTransparency[],
  blocks: BlockDefinition[] = [],
  loaded = true
) {
  const document = new VoxelDocument({ blocks });

  return {
    document,
    alphaModes: new BlockAlphaModes({
      view: new VoxelView(document),
      resolvePixels: (blocksetId) => (loaded && blocksetId === "atlas" ? {
        tileSize: 16,
        pixels: {
          transparency: (geometry) => {
            const rect = "rect" in geometry ? geometry.rect : geometry;

            return tiles[rect.x / 16];
          }
        }
      } : undefined)
    })
  };
}

describe("BlockAlphaModes.resolve", () => {
  it("follows the pixels, but keeps a mask or a blend chosen for transparent ones", () => {
    const cases: [PixelTransparency, BlockAlphaMode | undefined, BlockAlphaMode | undefined][] = [
      ["cutout", undefined, "mask"],
      ["cutout", "opaque", "mask"],
      ["cutout", "blend", "blend"],
      ["translucent", undefined, "blend"],
      ["translucent", "opaque", "blend"],
      ["translucent", "mask", "mask"],
      ["opaque", undefined, undefined],
      ["opaque", "mask", "opaque"]
    ];

    for (const [transparency, alphaMode, expected] of cases) {
      assert.equal(
        setup([transparency]).alphaModes.resolve(block(1, 0, { alphaMode })).alphaMode,
        expected,
        `${alphaMode} on ${transparency} pixels`
      );
    }
  });

  it("drops the blend options of a block whose tile is opaque again", () => {
    const resolved = setup(["opaque"]).alphaModes.resolve(block(1, 0, {
      alphaMode: "blend",
      side: "double",
      cullCoveredFaces: false
    }));

    assert.equal(resolved.alphaMode, "opaque");
    assert.equal("side" in resolved, false);
    assert.equal("cullCoveredFaces" in resolved, false);
  });

  it("reads the default blockset for texture refs that name none", () => {
    const defaultTexture = {
      col: 0,
      row: 0
    };
    const { alphaModes } = setup(["cutout"]);
    const resolved = alphaModes.resolve(block(1, 0, { defaultTexture }), "atlas");

    assert.equal(resolved.alphaMode, "mask");
    assert.deepEqual(resolved.defaultTexture, defaultTexture);
  });

  it("keeps the mode while a blockset the block reads is not loaded", () => {
    const { alphaModes } = setup(["cutout"], [block(1, 0)], false);

    assert.equal(alphaModes.resolve(block(1, 0)).alphaMode, undefined);
    assert.equal(alphaModes.resolve(block(1, 0, { alphaMode: "mask" })).alphaMode, "mask");
    assert.deepEqual(alphaModes.staleIn("atlas"), []);
  });
});

describe("BlockAlphaModes.staleIn", () => {
  function stale(
    { alphaModes }: ReturnType<typeof setup>,
    x?: number
  ) {
    const bounds = x === undefined ? undefined : {
      x,
      y: 0,
      width: 4,
      height: 4
    };

    return alphaModes.staleIn("atlas", bounds).map(({ id, alphaMode }) => [id, alphaMode]);
  }

  it("lists the blocks whose mode no longer matches their pixels, within the painted bounds", () => {
    const session = setup(["opaque", "cutout", "cutout"], [
      block(1, 0),
      block(2, 1),
      block(3, 2, { alphaMode: "mask" }),
      block(4, 1, { alphaMode: "blend" }),
      block(5, 2)
    ]);

    assert.deepEqual(stale(session), [[2, "mask"], [5, "mask"]]);
    assert.deepEqual(stale(session, 32), [[5, "mask"]]);
  });

  it("lists the blocks blended by pixels that were later made opaque", () => {
    const tiles: PixelTransparency[] = ["translucent"];
    const session = setup(tiles);
    session.document.defineBlock(session.alphaModes.resolve(block(1, 0)));
    assert.deepEqual(stale(session), []);

    tiles[0] = "opaque";
    assert.deepEqual(stale(session), [[1, "opaque"]]);
  });
});
