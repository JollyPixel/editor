// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  IslandMap,
  NormalMapConfig,
  NormalMapGenerator,
  type IslandFace
} from "@jolly-pixel/pixel-draw.renderer";
import {
  BlockShapeRegistry,
  BlocksetDocument
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlocksetIslands } from "#src/projection/BlocksetIslands.ts";
import { makeBlockDef } from "../helpers/blocks.ts";

// CONSTANTS
const kSize = { x: 16, y: 16 };

function setup() {
  const blockset = new BlocksetDocument({
    tileSize: 8,
    blocks: [0, 1].map(
      (col) => makeBlockDef(col + 1, "cube", { defaultTexture: { col, row: 0 } })
    )
  });
  const islands = new BlocksetIslands({
    blockset,
    shapes: BlockShapeRegistry.createDefault()
  });
  const target = {
    faces: null as (() => Iterable<IslandFace>) | null,
    invalidations: 0
  };
  const release = islands.attachTo({
    useIslandFaces(faces) {
      target.faces = faces;

      return () => {
        target.faces = null;
      };
    },
    invalidateIslands: () => target.invalidations++
  });

  return {
    blockset,
    islands,
    target,
    release
  };
}

describe("BlocksetIslands", () => {
  it("keeps one island per block tile, which the normal map never samples across", () => {
    const islands = IslandMap.fromFaces(kSize, setup().islands.faces());
    const pixels = new Uint8ClampedArray(kSize.x * kSize.y * 4).map(
      (_, index) => (index % 4 === 3 || index % 64 < 32 ? 255 : 0)
    );

    const normals = NormalMapGenerator.generate({
      size: kSize,
      pixels,
      islands,
      config: NormalMapConfig.create()
    });

    assert.deepEqual([...islands.islandAt(0, 0)?.regionIds ?? []], ["block-1"]);
    assert.deepEqual([...islands.islandAt(8, 0)?.regionIds ?? []], ["block-2"]);
    assert.equal(islands.islandAt(0, 8)?.isRemainder, true);
    for (const x of [7, 8]) {
      const index = ((4 * kSize.x) + x) * 4;
      assert.deepEqual([...normals.subarray(index, index + 4)], [128, 128, 255, 255]);
    }
  });

  it("hands its faces to the pixels, and invalidates them when a block tile changes", () => {
    const { blockset, islands, target } = setup();

    blockset.defineMaterialGroup({ id: "gold", metalness: 1 });
    assert.equal(target.invalidations, 0);

    blockset.defineBlock(makeBlockDef(1, "cube", { defaultTexture: { col: 1, row: 1 } }));
    blockset.removeBlock(2);
    blockset.resizeTiles(4);
    assert.equal(target.invalidations, 3);
    assert.equal(islands.faces().length, 6);
    assert.deepEqual([...target.faces?.() ?? []], islands.faces());

    blockset.clear();
    assert.equal(target.invalidations, 4);
    assert.deepEqual(islands.faces(), []);
  });

  it("gives the islands back and stops listening once released", () => {
    const { blockset, target, release } = setup();

    release();
    blockset.removeBlock(1);
    blockset.clear();

    assert.equal(target.faces, null);
    assert.equal(target.invalidations, 0);
  });
});
