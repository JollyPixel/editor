// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlockRegistry,
  BlockShapeRegistry,
  type ResolvedBlockDefinition,
  type VoxelView
} from "@jolly-pixel/voxel.renderer";
import type {
  PixelTransparency,
  SelectionRect,
  UVGeometry
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  BlockAlphaModes,
  type BlocksetPixels
} from "../../../src/features/blocksets/BlockAlphaModes.ts";

function makeBlock(
  id: number,
  col: number,
  patch: Partial<ResolvedBlockDefinition> = {}
): ResolvedBlockDefinition {
  return {
    id,
    name: `Block${id}`,
    shapeId: "cube",
    collidable: true,
    properties: {},
    faceTextures: {},
    defaultTexture: { col, row: 0, blocksetId: "atlas" },
    ...patch
  };
}

type TileTransparencies = Partial<Record<number, PixelTransparency>>;

function makePixels(
  tiles: TileTransparencies
): BlocksetPixels {
  return {
    tileSize: 16,
    pixels: {
      transparency: (geometry: UVGeometry) => {
        const rect: SelectionRect = "rect" in geometry ? geometry.rect : geometry;

        return tiles[rect.x / 16] ?? "opaque";
      }
    }
  };
}

function setup(
  tiles: TileTransparencies = {},
  loaded = new Set(["atlas"])
) {
  const blocks = new BlockRegistry();
  const view = {
    shapes: BlockShapeRegistry.createDefault(),
    document: { blocks }
  } as unknown as VoxelView;
  const pixels = makePixels(tiles);
  const alphaModes = new BlockAlphaModes({
    view,
    resolvePixels: (blocksetId) => (loaded.has(blocksetId) ? pixels : undefined)
  });

  return { blocks, alphaModes };
}

describe("BlockAlphaModes.resolve", () => {
  it("sets a cutout on a block whose tile shows transparency", () => {
    const { alphaModes } = setup({ 1: "cutout" });

    assert.equal(alphaModes.resolve(makeBlock(1, 1)).alphaMode, "mask");
    assert.equal(
      alphaModes.resolve(makeBlock(1, 1, { alphaMode: "opaque" })).alphaMode,
      "mask"
    );
  });

  it("blends a block whose tile shows partly transparent pixels", () => {
    const { alphaModes } = setup({ 1: "translucent" });

    assert.equal(alphaModes.resolve(makeBlock(1, 1)).alphaMode, "blend");
    assert.equal(
      alphaModes.resolve(makeBlock(1, 1, { alphaMode: "opaque" })).alphaMode,
      "blend"
    );
  });

  it("keeps a cutout chosen for a partly transparent tile", () => {
    const { alphaModes } = setup({ 1: "translucent" });

    assert.equal(
      alphaModes.resolve(makeBlock(1, 1, { alphaMode: "mask" })).alphaMode,
      "mask"
    );
  });

  it("keeps a blend chosen for a tile with fully transparent pixels", () => {
    const { alphaModes } = setup({ 1: "cutout" });

    assert.equal(
      alphaModes.resolve(makeBlock(1, 1, { alphaMode: "blend" })).alphaMode,
      "blend"
    );
  });

  it("turns a blended block opaque again once its tile is opaque", () => {
    const { alphaModes } = setup();
    const block = makeBlock(1, 0, {
      alphaMode: "blend",
      side: "double",
      cullCoveredFaces: false
    });

    const resolved = alphaModes.resolve(block);
    assert.equal(resolved.alphaMode, "opaque");
    assert.equal("side" in resolved, false);
    assert.equal("cullCoveredFaces" in resolved, false);
  });

  it("returns an opaque block as it is", () => {
    const { alphaModes } = setup();

    assert.equal(alphaModes.resolve(makeBlock(1, 0)).alphaMode, undefined);
    assert.equal(
      alphaModes.resolve(makeBlock(1, 0, { alphaMode: "mask" })).alphaMode,
      "opaque"
    );
  });

  it("reads the default blockset for texture refs that name none", () => {
    const { alphaModes } = setup({ 1: "cutout" });
    const block = makeBlock(1, 1, { defaultTexture: { col: 1, row: 0 } });

    assert.equal(alphaModes.resolve(block, "atlas").alphaMode, "mask");
    assert.deepEqual(
      alphaModes.resolve(block, "atlas").defaultTexture,
      { col: 1, row: 0 }
    );
  });

  it("keeps the mode while a blockset the block reads is not loaded", () => {
    const { alphaModes } = setup({ 1: "cutout" }, new Set());

    assert.equal(alphaModes.resolve(makeBlock(1, 1)).alphaMode, undefined);
    assert.equal(
      alphaModes.resolve(makeBlock(1, 0, { alphaMode: "mask" })).alphaMode,
      "mask"
    );
  });
});

describe("BlockAlphaModes.staleIn", () => {
  it("lists only the blocks whose mode no longer matches their pixels", () => {
    const { blocks, alphaModes } = setup({ 1: "cutout", 2: "cutout" });
    blocks.register(makeBlock(1, 0));
    blocks.register(makeBlock(2, 1));
    blocks.register(makeBlock(3, 2, { alphaMode: "mask" }));
    blocks.register(makeBlock(4, 1, { alphaMode: "blend" }));

    assert.deepEqual(
      alphaModes.staleIn("atlas").map(({ id, alphaMode }) => [id, alphaMode]),
      [[2, "mask"]]
    );
  });

  it("skips the blocks outside the painted bounds", () => {
    const { blocks, alphaModes } = setup({ 1: "cutout", 2: "cutout" });
    blocks.register(makeBlock(1, 1));
    blocks.register(makeBlock(2, 2));

    const bounds = { x: 32, y: 0, width: 4, height: 4 };
    assert.deepEqual(
      alphaModes.staleIn("atlas", bounds).map(({ id }) => id),
      [2]
    );
  });

  it("lists the blocks blended by pixels that were later made opaque", () => {
    const tiles: TileTransparencies = { 1: "translucent" };
    const { blocks, alphaModes } = setup(tiles);
    blocks.register(alphaModes.resolve(makeBlock(1, 1)));
    assert.equal(blocks.get(1)?.alphaMode, "blend");

    tiles[1] = "opaque";
    assert.deepEqual(
      alphaModes.staleIn("atlas").map(({ id, alphaMode }) => [id, alphaMode]),
      [[1, "opaque"]]
    );
  });

  it("is empty for a blockset that is not loaded", () => {
    const { blocks, alphaModes } = setup({ 1: "cutout" }, new Set());
    blocks.register(makeBlock(1, 1));

    assert.deepEqual(alphaModes.staleIn("atlas"), []);
  });
});
